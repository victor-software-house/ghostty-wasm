# Declarative libghostty-vt ABI binding generator.
#
# Each fact comes from the real compiler or specification tool that owns it:
# - wasm-tools print --skeleton extracts exported wasm function signatures.
# - WebAssembly.instantiate calls ghostty_type_json() and jsonschema validates
#   it against upstream Ghostty's types.schema.json.
# - zig clang (-target wasm32-unknown-unknown -Xclang -ast-dump=json) provides
#   the C AST (functions, parameter names/types, enums, records, and structured
#   FullComment docblocks) with zero hand-rolled C parsers.
# - zig cc (-target wasm32-freestanding -dD -E and wasm32 C11 compilation)
#   discovers and evaluates every #define GHOSTTY_* directly on wasm32.
# - emit.nu renders split, tree-shakeable TypeScript modules formatted by oxfmt.

use emit.nu [render-modules, render-wasm-dts]

const root = path self ../../..
const upstream = 'https://github.com/ghostty-org/ghostty'
const pinned_commits = {'vt-1.0.2': '573c4a21e02311ae87844af26b6a7a179f82858e'}
const cache_root = path self ../../../.cache/libghostty-vt
const builds = [wasm/ghostty-vt.wasm wasm/ghostty-vt-small.wasm]
const syntax_defines = [GHOSTTY_API GHOSTTY_DEPRECATED GHOSTTY_ENUM_TYPED]

# Exported wasm function signatures via Bytecode Alliance wasm-tools.
def read-wasm-signatures [wasm: path]: nothing -> record {
    let skeleton = ^wasm-tools print --skeleton $wasm | lines
    let functions = $skeleton
        | parse --regex '^  \(func \(;(?<index>\d+);\) \(type \d+\)(?: \(param (?<params>[^)]+)\))?(?: \(result (?<result>[^)]+)\))? \.\.\.\)$'
    $skeleton
    | parse --regex '^  \(export "(?<name>\w+)" \(func (?<index>\d+)\)\)$'
    | join $functions index
    | sort-by name
    | each {|entry|
        let params = if ($entry.params | is-empty) { [] } else { $entry.params | split row ' ' }
        let result = if ($entry.result | is-empty) { null } else { $entry.result }
        {$entry.name: {params: $params, result: $result}}
    }
    | into record
}

# Instantiate a wasm module via Bun and read ghostty_type_json() verbatim.
def read-manifest [wasm: path, schema_path: path, scratch: path]: nothing -> record {
    let script = '
        const bytes = await Bun.file(process.argv[1]).bytes();
        const { instance } = await WebAssembly.instantiate(bytes, { env: { log: () => {} } });
        const ptr = instance.exports.ghostty_type_json();
        const heap = new Uint8Array(instance.exports.memory.buffer);
        const text = new TextDecoder().decode(heap.subarray(ptr, heap.indexOf(0, ptr)));
        process.stdout.write(text);
    '
    let json = ^bun -e $script $wasm
    let out = $scratch | path join $"($wasm | path basename).manifest.json"
    $json | save --force $out
    ^jsonschema validate $schema_path $out
    $json | from json
}

# Fetch (or reuse cached) pinned upstream headers and types.schema.json for `tag`.
def ensure-headers [tag: string, --force]: nothing -> path {
    let expected = $pinned_commits | get --optional $tag
    if $expected == null {
        error make {msg: $"upstream tag ($tag) has no pinned commit in pinned_commits"}
    }
    let dest = $cache_root | path join $tag
    let ready = ($dest | path join types.schema.json | path exists) and ($dest | path join include ghostty vt.h | path exists)
    if $ready and (not $force) {
        return $dest
    }
    let scratch = mktemp --directory --tmpdir ghostty-vt-fetch.XXXXXX
    try {
        let clone = $scratch | path join ghostty
        ^git -c advice.detachedHead=false clone --quiet --depth 1 --filter=blob:none --sparse --branch $tag $upstream $clone
        let rev = ^git -C $clone rev-parse HEAD | str trim
        if $rev != $expected {
            error make {msg: $"upstream tag ($tag) resolved to ($rev), expected ($expected)"}
        }
        ^git -C $clone sparse-checkout set --no-cone /include/ghostty/ /src/terminal/c/types.schema.json
        rm --recursive --force $dest
        mkdir ($dest | path join include ghostty)
        cp --recursive ($clone | path join include ghostty vt) ($dest | path join include ghostty)
        cp ($clone | path join include ghostty vt.h) ($dest | path join include ghostty)
        cp ($clone | path join src terminal c types.schema.json) ($dest | path join types.schema.json)
    } finally {
        rm --recursive --force $scratch
    }
    $dest
}

# Locate Zig's bundled freestanding C headers (`zig env`).
def zig-lib-dir []: nothing -> path {
    let line = ^zig env | lines | where $it =~ '\.lib_dir = ' | first
    $line | parse --regex '"(?<dir>[^"]+)"' | get 0.dir
}

# Flatten a Clang comment AST node into plain Markdown text.
def comment-text [node: record]: nothing -> string {
    let kind = $node.kind? | default ''
    let children = $node.inner? | default []
    match $kind {
        'TextComment' => ($node.text? | default '')
        'InlineCommandComment' => {
            let name = $node.name? | default ''
            let args = ($node.args? | default []) | str join ' '
            if ($name in [c p a e]) and ($args | is-not-empty) {
                $"`($args)`"
            } else {
                $args
            }
        }
        'VerbatimBlockLineComment' | 'VerbatimLineComment' => ($node.text? | default '' | str trim)
        'VerbatimBlockComment' => {
            let body = $children | each {|c| comment-text $c } | str join "\n"
            $"```c\n($body)\n```"
        }
        'ParagraphComment' => (
            $children
            | each {|c| comment-text $c }
            | str join ''
            | str replace --all --regex '\s+' ' '
            | str trim
        )
        _ => ($children | each {|c| comment-text $c } | where $it != '' | str join "\n")
    }
}

# Extract structured summary, @param docs, and @return text from a FullComment.
def extract-comment [decl: record]: nothing -> record {
    let full = ($decl.inner? | default []) | where kind == 'FullComment' | get --optional 0
    if $full == null {
        return {summary: '', params: {}, returns: ''}
    }
    let blocks = $full.inner? | default []
    let summary = $blocks
        | where kind == 'ParagraphComment'
        | each {|p| comment-text $p }
        | where $it != ''
        | str join "\n\n"
    let params = $blocks
        | where kind == 'ParamCommandComment'
        | each {|p|
            let name = $p.param? | default ''
            let dir = $p.direction? | default ''
            let raw = comment-text $p | str replace --all --regex '\s+' ' ' | str trim
            let doc = if $dir == 'out' and ($raw | is-not-empty) { $"\(out\) ($raw)" } else { $raw }
            {$name: $doc}
        }
        | into record
    let returns = $blocks
        | where {|b| $b.kind == 'BlockCommandComment' and ($b.name? | default '') == 'return' }
        | each {|b| comment-text $b | str replace --all --regex '\s+' ' ' | str trim }
        | where $it != ''
        | str join ' '
    {summary: $summary, params: $params, returns: $returns}
}

# Normalize a vendored header path to `ghostty/vt/...`.
def header-rel [raw: string]: nothing -> string {
    let marker = 'include/'
    if ($raw | str contains $marker) {
        $raw | split row $marker | last
    } else {
        $raw
    }
}

# Return the C return type string from a Clang function qualType `Ret (Args...)`.
def return-type-of [qual: string]: nothing -> string {
    $qual
    | split row '('
    | first
    | str replace --all --regex '\bconst\b' ''
    | str replace --all --regex '\s+' ' '
    | str replace --all ' *' '*'
    | str trim
}

# Normalize a C parameter type string for enum matching.
def clean-c-type [qual: string]: nothing -> string {
    $qual
    | str replace --all --regex '\bconst\b' ''
    | str replace --all --regex '\s+' ' '
    | str replace --all ' *' '*'
    | str trim
}

# Parse vendored headers through Clang 22 (-target wasm32-unknown-unknown JSON AST).
def read-clang-ast [include_dir: path]: nothing -> record {
    let zig_lib = zig-lib-dir
    let raw = (
        ^zig clang
        -target wasm32-unknown-unknown
        -fsyntax-only
        -fparse-all-comments
        -Xclang -ast-dump=json
        -isystem ($zig_lib | path join include)
        -isystem ($zig_lib | path join libc include generic-musl)
        -I $include_dir
        ($include_dir | path join ghostty vt.h)
    ) | from json

    let top = $raw.inner? | default []

    let functions = $top
        | where {|n|
            $n.kind == 'FunctionDecl' and (($n.name? | default '') | str starts-with 'ghostty_') and (($n.storageClass? | default '') != 'static')
        }
        | each {|f|
            let name = $f.name
            let file_raw = $f.range?.begin?.expansionLoc?.file? | default ($f.loc?.file? | default ($f.loc?.includedFrom?.file? | default 'ghostty/vt.h'))
            let header = header-rel $file_raw
            let ret = return-type-of ($f.type?.qualType? | default 'void ()')
            let doc = extract-comment $f
            let params = ($f.inner? | default [])
                | where kind == 'ParmVarDecl'
                | enumerate
                | each {|entry|
                    let p = $entry.item
                    let pname = $p.name? | default $"arg($entry.index)"
                    let ptype = clean-c-type ($p.type?.qualType? | default '')
                    {
                        name: $pname
                        type: $ptype
                        doc: ($doc.params | get --optional $pname | default '')
                    }
                }
            let sig_params = $params | each {|p| $"($p.type) ($p.name)" } | str join ', '
            {
                $name: {
                    name: $name
                    header: $header
                    returns: $ret
                    declaration: $"($ret) ($name)\(($sig_params)\)"
                    params: $params
                    summary: $doc.summary
                    return_doc: $doc.returns
                }
            }
        }
        | into record

    let type_docs = $top
        | where {|n|
            ($n.kind in [EnumDecl RecordDecl TypedefDecl]) and (($n.name? | default '') | str starts-with 'Ghostty')
        }
        | each {|t|
            let name = $t.name
            let file_raw = $t.loc?.file? | default ($t.range?.begin?.file? | default '')
            let header = if ($file_raw | is-empty) { null } else { header-rel $file_raw }
            let doc = extract-comment $t
            let members = ($t.inner? | default [])
                | where {|m| $m.kind in [EnumConstantDecl FieldDecl] and (($m.name? | default '') | is-not-empty) }
                | each {|m| {($m.name): (extract-comment $m).summary} }
                | into record
            {$name: {header: $header, summary: $doc.summary, members: $members}}
        }
        | into record

    {functions: $functions, type_docs: $type_docs}
}

# Discover every `#define GHOSTTY_*` via `zig cc -target wasm32-freestanding -dD -E`
# so Clang's own preprocessor resolves `#ifdef` branches and source file headers.
def discover-defines [include_dir: path]: nothing -> record {
    let lines = (
        ^zig cc
        -target wasm32-freestanding
        -dD -E
        -I $include_dir
        ($include_dir | path join ghostty vt.h)
    ) | lines

    mut current_file = 'ghostty/vt.h'
    mut values = []
    mut macros = []
    mut seen = {}

    for line in $lines {
        if ($line | str starts-with '# ') {
            let parsed = $line | parse --regex '^# \d+ "(?<file>[^"]+)"'
            if ($parsed | is-not-empty) {
                let f = $parsed | get 0.file
                if ($f | str contains 'ghostty/vt') {
                    $current_file = (header-rel $f)
                }
            }
            continue
        }
        if not ($line =~ '^#define GHOSTTY_') {
            continue
        }
        let m = $line | parse --regex '^#define (?<name>GHOSTTY_[A-Z0-9_]+)(?<fn>\([^)]*\))?(?:[ \t]+(?<body>.*))?$'
        if ($m | is-empty) {
            error make {msg: $"unparsed #define line in ($current_file): ($line)"}
        }
        let row = $m | get 0
        let name = $row.name
        if ($name in $syntax_defines) or ($name =~ '^GHOSTTY_VT_\w+_H$') or ($name in $seen) {
            continue
        }
        $seen = ($seen | insert $name true)
        if ($row.fn | is-not-empty) {
            $macros = ($macros | append {name: $name, header: $current_file})
        } else if ($row.body | str trim | is-not-empty) {
            $values = ($values | append {name: $name, header: $current_file, body: ($row.body | str trim)})
        }
    }

    {
        values: ($values | sort-by name)
        macros: ($macros | sort-by name)
    }
}

# Evaluate every object-like `#define GHOSTTY_*` on real wasm32-freestanding via
# zig cc (C11 _Generic) + WebAssembly.instantiate — zero host ABI mismatch and
# handles static inline helpers like ghostty_mode_new() cleanly.
def evaluate-defines-wasm32 [defines: list<record>, include_dir: path, scratch: path]: nothing -> record {
    let c_path = $scratch | path join eval_defines.c
    let wasm_path = $scratch | path join eval_defines.wasm

    let fns = $defines | each {|d|
        let n = $d.name
        [
            $"__attribute__\(\(export_name\(\"k_($n)\"\)\)\) int32_t k_($n)\(void\) { return _Generic\(\(($n)\), char *: 2, const char *: 2, default: 1\); }"
            $"__attribute__\(\(export_name\(\"n_($n)\"\)\)\) int64_t n_($n)\(void\) { return \(int64_t\)_Generic\(\(($n)\), char *: 0, const char *: 0, default: ($n)\); }"
            $"__attribute__\(\(export_name\(\"s_($n)\"\)\)\) const char *s_($n)\(void\) { return _Generic\(\(($n)\), char *: ($n), const char *: ($n), default: \"\"\); }"
        ] | str join "\n"
    } | str join "\n"

    let source = ([
        '#include <ghostty/vt.h>'
        '#include <stdint.h>'
        $fns
    ] | str join "\n\n")
    $source | save --force $c_path

    ^zig cc -target wasm32-freestanding -std=c11 -O2 -nostdlib -Wl,--no-entry -I $include_dir $c_path -o $wasm_path

    let names_json = $defines | get name | to json
    let runner = '
        const bytes = await Bun.file(process.argv[1]).bytes();
        const names = JSON.parse(process.argv[2]);
        const { instance } = await WebAssembly.instantiate(bytes);
        const exp = instance.exports;
        const heap = new Uint8Array(exp.memory.buffer);
        const dec = new TextDecoder();
        const out = {};
        for (const name of names) {
            const kind = exp[`k_${name}`]();
            if (kind === 2) {
                const ptr = exp[`s_${name}`]();
                out[name] = dec.decode(heap.subarray(ptr, heap.indexOf(0, ptr)));
            } else {
                const val = exp[`n_${name}`]();
                const num = Number(val);
                if (!Number.isSafeInteger(num)) {
                    throw new RangeError(`define ${name} overflows JS safe integer: ${String(val)}`);
                }
                out[name] = num;
            }
        }
        process.stdout.write(JSON.stringify(out));
    '
    ^bun -e $runner $wasm_path $names_json | from json
}

def value-type [wasm: string, c_type: string, enums: list<string>]: nothing -> string {
    match $wasm {
        'i64' => 'bigint'
        'i32' if ($c_type in $enums) => $c_type
        _ => 'number'
    }
}

# Pair every exported wasm function with its Clang AST C declaration.
def bind-functions [signatures: record, ast_fns: record, enums: list<string>]: nothing -> list<record> {
    let wasm_names = $signatures | columns
    let ast_names = $ast_fns | columns
    let only_wasm = $wasm_names | where $it not-in $ast_names
    let only_ast = $ast_names | where $it not-in $wasm_names
    if ($only_wasm | is-not-empty) or ($only_ast | is-not-empty) {
        error make {msg: $"header AST and wasm exports differ. Only wasm: ($only_wasm | str join ', '). Only headers: ($only_ast | str join ', ')"}
    }
    $wasm_names | sort | each {|name|
        let sig = $signatures | get $name
        let fn = $ast_fns | get $name
        let returns_ptr = ($sig.params | length) == ($fn.params | length) + 1 and $sig.result == null and $fn.returns != 'void'
        let c_params = if $returns_ptr {
            [{name: result_ptr, type: $"($fn.returns)*", doc: $"Writes the returned `($fn.returns)` to this pointer."}] ++ $fn.params
        } else {
            $fn.params
        }
        if ($c_params | length) != ($sig.params | length) {
            error make {msg: $"($name) takes ($sig.params | length) wasm params, but AST names ($c_params | length)"}
        }
        let params = $c_params | zip $sig.params | each {|pair|
            let p = $pair.0
            let w = $pair.1
            {
                name: ($p.name | str camel-case)
                type: (value-type $w $p.type $enums)
                wasm: (if $w == 'i64' { 'bigint' } else { 'number' })
                doc: $p.doc
            }
        }
        let result = if $sig.result == null { 'void' } else { value-type $sig.result $fn.returns $enums }
        let wasm_result = match $sig.result {
            null => 'void'
            'i64' => 'bigint'
            _ => 'number'
        }
        {
            name: $name
            header: $fn.header
            declaration: $fn.declaration
            summary: $fn.summary
            return_doc: $fn.return_doc
            arity: ($sig.params | length)
            params: $params
            result: $result
            wasm_result: $wasm_result
            signature: $sig
        }
    }
}

# Refresh cached upstream headers and types.schema.json from upstream Ghostty tag.
export def refresh [] {
    let fast = $root | path join ($builds | first)
    let script = '
        const bytes = await Bun.file(process.argv[1]).bytes();
        const { instance } = await WebAssembly.instantiate(bytes, { env: { log: () => {} } });
        const ptr = instance.exports.ghostty_type_json();
        const heap = new Uint8Array(instance.exports.memory.buffer);
        const manifest = JSON.parse(new TextDecoder().decode(heap.subarray(ptr, heap.indexOf(0, ptr))));
        process.stdout.write(manifest.library_version);
    '
    let version = ^bun -e $script $fast
    let tag = $"vt-($version)"
    let dest = ensure-headers $tag --force
    print $"✔ refreshed ($dest) from ($tag)"
}

# Generate all split binding modules and wasm declaration files (or check freshness).
export def write [--check] {
    let scratch = mktemp --directory --tmpdir ghostty-vt-abi.XXXXXX
    try {
        let wasm_paths = $builds | each {|b| $root | path join $b }
        let sigs = $wasm_paths | each {|w| read-wasm-signatures $w }
        if ($sigs | uniq | length) != 1 {
            error make {msg: $"($builds | str join ' and ') export different functions"}
        }
        let version_script = '
            const bytes = await Bun.file(process.argv[1]).bytes();
            const { instance } = await WebAssembly.instantiate(bytes, { env: { log: () => {} } });
            const ptr = instance.exports.ghostty_type_json();
            const heap = new Uint8Array(instance.exports.memory.buffer);
            const manifest = JSON.parse(new TextDecoder().decode(heap.subarray(ptr, heap.indexOf(0, ptr))));
            process.stdout.write(manifest.library_version);
        '
        let version = ^bun -e $version_script ($wasm_paths | first)
        let header_dir = ensure-headers $"vt-($version)"
        let schema_path = $header_dir | path join types.schema.json
        let manifests = $wasm_paths | each {|w| read-manifest $w $schema_path $scratch }
        if ($manifests | uniq | length) != 1 {
            error make {msg: $"($builds | str join ' and ') report different type manifests"}
        }
        let manifest = $manifests | first
        let include_dir = $header_dir | path join include
        let ast = read-clang-ast $include_dir
        let raw_defs = discover-defines $include_dir
        let eval_defs = evaluate-defines-wasm32 $raw_defs.values $include_dir $scratch
        let defines = $raw_defs.values | each {|d|
            $d | insert value ($eval_defs | get $d.name)
        }
        let enums = $manifest.types | transpose name layout | where layout.kind == 'enum' | get name
        let bound = bind-functions ($sigs | first) $ast.functions $enums
        let source = $"($upstream)/tree/vt-($manifest.library_version)/include"

        let modules = render-modules $source $manifest $ast.type_docs $defines $raw_defs.macros $bound
        let dts = render-wasm-dts $bound
        let outputs = $modules ++ [
            {path: 'wasm/ghostty-vt.wasm.d.mts', text: $dts}
            {path: 'wasm/ghostty-vt-small.wasm.d.mts', text: $dts}
        ]

        let written = $outputs | each {|out|
            let target = if $check { $scratch | path join $out.path } else { $root | path join $out.path }
            mkdir ($target | path dirname)
            $out.text | save --force $target
            $out | insert target $target
        }

        ^oxfmt --config ($root | path join .oxfmtrc.json) ...$written.target

        if $check {
            let stale = $written | where {|o|
                let existing = $root | path join $o.path
                (not ($existing | path exists)) or ((open --raw $o.target) != (open --raw $existing))
            } | get path
            if ($stale | is-not-empty) {
                error make {msg: $"stale generated files: ($stale | str join ', '); run mise run abi:generate"}
            }
            print $"✔ verified ($written | length) generated ABI files"
        } else {
            print $"✔ wrote ($written.path | str join ', ')"
        }
    } finally {
        rm --recursive --force $scratch
    }
}
