# Automated upstream Ghostty libghostty-vt release discovery, cryptographic
# minisign verification, and metadata synchronization.

use abi.nu [refresh, write]

const root = path self ../../..
const config_path = path self ../../../.config/ghostty-vt.toml

def parse-semver [version: string]: nothing -> list<int> {
    $version | split row '.' | each {|part| $part | into int }
}

def compare-semver [a: list<int>, b: list<int>]: nothing -> int {
    for i in 0..2 {
        let av = $a | get $i
        let bv = $b | get $i
        if $av < $bv { return (-1) }
        if $av > $bv { return 1 }
    }
    0
}

# List stable upstream tags matching `tag_prefix` + `X.Y.Z`, returning newest first.
def fetch-upstream-tags [cfg: record]: nothing -> table {
    let prefix = $cfg.upstream.tag_prefix
    let pattern = $"refs/tags/($prefix)*"
    let raw = ^git ls-remote --tags $cfg.upstream.repository $pattern | lines
    let deref = $raw
        | parse --regex '^(?<commit>[0-9a-f]{40})\trefs/tags/(?<tag>[^\^]+)\^\{\}$'
    let direct = $raw
        | parse --regex '^(?<commit>[0-9a-f]{40})\trefs/tags/(?<tag>[^\^]+)$'
    let by_tag = $direct
        | each {|row|
            let peeled = $deref | where tag == $row.tag
            if ($peeled | is-empty) { $row } else { $peeled | first }
        }
    let semver_re = '^' + $prefix + '(?<version>[0-9]+\.[0-9]+\.[0-9]+)$'
    $by_tag
        | each {|row|
            let parsed = $row.tag | parse --regex $semver_re
            if ($parsed | is-empty) {
                null
            } else {
                let ver = $parsed | first | get version
                let nums = parse-semver $ver
                {
                    tag: $row.tag
                    version: $ver
                    commit: $row.commit
                    major: ($nums | get 0)
                    minor: ($nums | get 1)
                    patch: ($nums | get 2)
                }
            }
        }
        | compact
        | sort-by major minor patch --reverse
}

def download-file [url: string, dest: path] {
    ^curl -fsSL --retry 3 --retry-delay 2 $url -o $dest
}

def parse-sha256sums [file: path]: nothing -> record {
    open --raw $file
        | lines
        | where {|line| ($line | str trim | is-not-empty) }
        | each {|line|
            let parts = $line | parse --regex '^(?<hash>[0-9a-f]{64})\s+\*?(?<name>.+)$'
            if ($parts | is-empty) {
                error make {msg: $"unexpected SHA256SUMS line: ($line)"}
            }
            let row = $parts | first
            {($row.name | str trim): $row.hash}
        }
        | reduce {|it, acc| $acc | merge $it }
}

def update-config [cfg: record, target: record, hashes: record] {
    let updated_builds = $cfg.builds | each {|build|
        $build | update sha256 ($hashes | get $build.name)
    }
    let updated = $cfg
        | upsert upstream.version $target.version
        | upsert upstream.tag $target.tag
        | upsert upstream.commit $target.commit
        | upsert builds $updated_builds
    let header = "# Pinned libghostty-vt release, wasm files, and ABI build config.\n\n"
    ($header + ($updated | to toml)) | save --force $config_path
    ^tombi format $config_path
}

def update-doc-urls [file: path, tag_prefix: string, old_ver: string, new_ver: string, old_builds: list, new_hashes: record] {
    mut text = open --raw $file
    $text = ($text
        | str replace --all $"($tag_prefix)($old_ver)" $"($tag_prefix)($new_ver)"
        | str replace --all $"libghostty-vt/($old_ver)/" $"libghostty-vt/($new_ver)/"
        | str replace --all $"ghostty-vt-($old_ver)" $"ghostty-vt-($new_ver)")
    for build in $old_builds {
        let next_hash = $new_hashes | get $build.name
        $text = ($text | str replace --all $build.sha256 $next_hash)
    }
    $text | save --force $file
}

def changeset-level [old_ver: string, new_ver: string]: nothing -> string {
    let old = parse-semver $old_ver
    let next = parse-semver $new_ver
    if (($next | get 0) > ($old | get 0)) or (($next | get 1) > ($old | get 1)) {
        'minor'
    } else {
        'patch'
    }
}

def write-github-output [kv: record] {
    let out_file = $env.GITHUB_OUTPUT? | default ''
    if ($out_file | is-empty) {
        return
    }
    let lines = $kv | transpose key val | each {|r| $"($r.key)=($r.val)" } | str join "\n"
    $"($lines)\n" | save --append $out_file
}

# Check upstream Ghostty for a newer libghostty-vt release and update all pinned
# binaries, signatures, config, docs, generated ABI bindings, and changeset.
export def bump [--version: string = '', --dry-run] {
    let cfg = open $config_path
    let tags = fetch-upstream-tags $cfg
    if ($tags | is-empty) {
        error make {msg: $"no stable ($cfg.upstream.tag_prefix)X.Y.Z tags found on ($cfg.upstream.repository)"}
    }
    let target = if ($version | is-empty) {
        $tags | first
    } else {
        let matched = $tags | where version == $version
        if ($matched | is-empty) {
            error make {msg: $"upstream tag ($cfg.upstream.tag_prefix)($version) not found on ($cfg.upstream.repository)"}
        }
        $matched | first
    }

    let cur = parse-semver $cfg.upstream.version
    let tgt = [$target.major $target.minor $target.patch]
    let cmp = compare-semver $tgt $cur
    if $cmp < 0 {
        error make {msg: $"refusing to downgrade libghostty-vt ($cfg.upstream.version) -> ($target.version)"}
    }
    if $cmp == 0 {
        if $target.commit != $cfg.upstream.commit {
            error make {msg: $"upstream tag ($target.tag) moved from ($cfg.upstream.commit) to ($target.commit); refusing silent retag"}
        }
        print $"✔ up to date at libghostty-vt ($cfg.upstream.version) \(($cfg.upstream.tag)@($cfg.upstream.commit | str substring 0..11)\)"
        write-github-output {updated: 'false', version: $cfg.upstream.version, tag: $cfg.upstream.tag}
        return
    }

    if $dry_run {
        print $"▲ update available: ($cfg.upstream.version) -> ($target.version) \(($target.tag)@($target.commit | str substring 0..11)\)"
        write-github-output {updated: 'true', version: $target.version, tag: $target.tag}
        return
    }

    let scratch = mktemp --directory --tmpdir ghostty-vt-bump.XXXXXX
    try {
        let base_url = $"($cfg.upstream.release_base_url)/($target.version)"
        let sums_path = $scratch | path join SHA256SUMS
        let sums_sig = $scratch | path join SHA256SUMS.minisig
        download-file $"($base_url)/SHA256SUMS" $sums_path
        download-file $"($base_url)/SHA256SUMS.minisig" $sums_sig
        ^minisign -V -q -P $cfg.upstream.minisign_pubkey -m $sums_path -x $sums_sig
        let sums = parse-sha256sums $sums_path

        mut staged = []
        mut new_hashes = {}
        for build in $cfg.builds {
            let upstream_name = $build.upstream_template | str replace --all '{version}' $target.version
            let wasm_tmp = $scratch | path join $upstream_name
            let sig_tmp = $scratch | path join $"($upstream_name).minisig"
            download-file $"($base_url)/($upstream_name)" $wasm_tmp
            download-file $"($base_url)/($upstream_name).minisig" $sig_tmp
            ^minisign -V -q -P $cfg.upstream.minisign_pubkey -m $wasm_tmp -x $sig_tmp

            let actual = open --raw $wasm_tmp | hash sha256
            let expected = $sums | get -o $upstream_name
            if $expected == null {
                error make {msg: $"($upstream_name) missing from upstream SHA256SUMS"}
            }
            if $actual != $expected {
                error make {msg: $"($upstream_name) SHA-256 ($actual) != SHA256SUMS ($expected)"}
            }
            $staged = ($staged | append {build: $build, wasm: $wasm_tmp, sig: $sig_tmp})
            $new_hashes = ($new_hashes | insert $build.name $actual)
        }

        for entry in $staged {
            cp $entry.wasm ($root | path join $entry.build.path)
            cp $entry.sig ($root | path join $entry.build.minisig)
        }

        let old_ver = $cfg.upstream.version
        update-config $cfg $target $new_hashes
        update-doc-urls ($root | path join README.md) $cfg.upstream.tag_prefix $old_ver $target.version $cfg.builds $new_hashes
        update-doc-urls ($root | path join THIRD-PARTY-NOTICES.md) $cfg.upstream.tag_prefix $old_ver $target.version $cfg.builds $new_hashes

        refresh
        write

        let level = changeset-level $old_ver $target.version
        let slug = $target.version | str replace --all '.' '-'
        let changeset_path = $root | path join .changeset $"bump-libghostty-vt-($slug).md"
        let fragment = $"---\n\"@victor-software-house/ghostty-wasm\": ($level)\n---\n\nUpdate `libghostty-vt` to ($target.version) from upstream tag `($target.tag)`.\n"
        $fragment | save --force $changeset_path

        write-github-output {
            updated: 'true'
            old_version: $old_ver
            version: $target.version
            tag: $target.tag
            commit: $target.commit
        }
        print $"✔ updated libghostty-vt ($old_ver) -> ($target.version)"
    } finally {
        rm --recursive --force $scratch
    }
}
