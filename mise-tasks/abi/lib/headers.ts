/**
 * Reads the libghostty-vt C headers: each function's declaration and doc summary, and each #define.
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { match, P } from 'ts-pattern';
import { ghosttyModeNew } from '@/modes';

export interface HeaderParam {
	readonly name: string;
	/** The C type without `const`, such as `GhosttyTerminalData` or `uint8_t*`. */
	readonly type: string;
}

export interface HeaderFunction {
	readonly file: string;
	readonly declaration: string;
	readonly returns: string;
	readonly params: ReadonlyArray<HeaderParam>;
	readonly summary: string;
}

export interface HeaderDefine {
	readonly file: string;
	readonly value: number | string;
	readonly note: string;
}

export interface Headers {
	readonly functions: ReadonlyMap<string, HeaderFunction>;
	readonly defines: ReadonlyMap<string, HeaderDefine>;
	/** Each function-like macro, with the header that defines it. */
	readonly macros: ReadonlyMap<string, string>;
}

/** Defines whose body is C syntax, such as `: int` or a compiler attribute, which no constant can hold. */
const SYNTAX_DEFINES: ReadonlySet<string> = new Set([
	'GHOSTTY_API',
	'GHOSTTY_DEPRECATED',
	'GHOSTTY_ENUM_TYPED',
]);

const INCLUDE_GUARD = /^GHOSTTY_VT_\w+_H$/;

const INT_MAX = 2_147_483_647;

const DECLARATION =
	/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?^GHOSTTY_API\s+([^;{]*?)\b(ghostty_\w+)\s*\(([^;]*?)\)\s*;/gm;

const DEFINE = /^[ \t]*#[ \t]*define[ \t]+(GHOSTTY_[A-Z0-9_]+)(\()?[ \t]*((?:[^\n\\]|\\\n)*)$/gm;

/** Any line that defines a `GHOSTTY_` name, however it is spaced. */
const DEFINE_LINE = /^[ \t]*#[ \t]*define[ \t]+GHOSTTY_/gm;

const TOKEN =
	/\s*(?:(?<number>0[xX][\dA-Fa-f]+|\d+)[LUlu]*|"(?<string>[^"]*)"|(?<word>[A-Z_a-z]\w*)|(?<symbol><<|[&(),|]))/gy;

type Token =
	| { readonly kind: 'number'; readonly value: number }
	| { readonly kind: 'string'; readonly value: string }
	| { readonly kind: 'word'; readonly value: string }
	| { readonly kind: 'symbol'; readonly value: string };

function tokenize(body: string): ReadonlyArray<Token> {
	const tokens = [...body.matchAll(TOKEN)];
	if (
		tokens
			.map(([text]) => text)
			.join('')
			.trim() !== body.trim()
	) {
		throw new SyntaxError(`cannot read the #define body ${body}`);
	}
	return tokens.map(({ groups = {} }): Token => {
		const { number, string, word, symbol = '' } = groups;
		return match({ number, string, word })
			.with(
				{ number: P.string },
				({ number: text }) => ({ kind: 'number', value: Number(text) }) as const,
			)
			.with({ string: P.string }, ({ string: text }) => ({ kind: 'string', value: text }) as const)
			.with({ word: P.string }, ({ word: text }) => ({ kind: 'word', value: text }) as const)
			.otherwise(() => ({ kind: 'symbol', value: symbol }) as const);
	});
}

function integer(value: number | string): number {
	if (typeof value === 'string') {
		throw new TypeError(`a string in an integer expression: ${value}`);
	}
	return value;
}

/**
 * Evaluates one #define body as the C preprocessor and compiler would.
 *
 * It reads integers, strings, other defines, enum constants, casts, `|`, `<<`, `INT_MAX`
 * and the `ghostty_mode_new()` inline helper.
 */
class DefineExpression {
	readonly #tokens: ReadonlyArray<Token>;
	readonly #lookup: (name: string) => number | string;
	#at = 0;

	constructor(body: string, lookup: (name: string) => number | string) {
		this.#tokens = tokenize(body);
		this.#lookup = lookup;
	}

	evaluate(): number | string {
		const value = this.#or();
		if (this.#at !== this.#tokens.length) {
			throw new SyntaxError('unread tokens after a #define value');
		}
		return value;
	}

	#peek(offset = 0): Token | undefined {
		return this.#tokens[this.#at + offset];
	}

	#next(): Token {
		const token = this.#peek();
		if (token === undefined) {
			throw new SyntaxError('a #define value ends early');
		}
		this.#at += 1;
		return token;
	}

	#expect(symbol: string): void {
		const token = this.#next();
		if (token.kind !== 'symbol' || token.value !== symbol) {
			throw new SyntaxError(`expected ${symbol} in a #define value`);
		}
	}

	#or(): number | string {
		const first = this.#shift();
		const rest: Array<number> = [];
		while (this.#peek()?.value === '|') {
			this.#next();
			rest.push(integer(this.#shift()));
		}
		return rest.length === 0
			? first
			: rest.reduce((all, part) => (all | part) >>> 0, integer(first));
	}

	#shift(): number | string {
		const first = this.#primary();
		const shifts: Array<number> = [];
		while (this.#peek()?.value === '<<') {
			this.#next();
			shifts.push(integer(this.#primary()));
		}
		return shifts.length === 0 ? first : shifts.reduce((all, by) => all * 2 ** by, integer(first));
	}

	#primary(): number | string {
		return match(this.#next())
			.with({ kind: P.union('number', 'string') }, ({ value }) => value)
			.with({ kind: 'word', value: 'INT_MAX' }, () => INT_MAX)
			.with({ kind: 'word', value: 'ghostty_mode_new' }, () => this.#modeNew())
			.with({ kind: 'word' }, ({ value }) => this.#lookup(value))
			.with({ kind: 'symbol', value: '(' }, () => this.#parenthesised())
			.otherwise(({ value }) => {
				throw new SyntaxError(`unexpected ${String(value)} in a #define value`);
			});
	}

	/** A cast such as `(GhosttyStyleFlags)` applies to the value after it; other parentheses group. */
	#parenthesised(): number | string {
		const name = this.#peek();
		if (name?.kind === 'word' && name.value.startsWith('Ghostty') && this.#peek(1)?.value === ')') {
			this.#at += 2;
			return this.#primary();
		}
		const value = this.#or();
		this.#expect(')');
		return value;
	}

	/** `ghostty_mode_new(value, ansi)` in `ghostty/vt/modes.h`. */
	#modeNew(): number {
		this.#expect('(');
		const value = integer(this.#or());
		this.#expect(',');
		const ansi = this.#next().value === 'true';
		this.#expect(')');
		return ghosttyModeNew(value, ansi);
	}
}

/** The first paragraph of a doc comment, on one line. */
function summaryOf(comment: string): string {
	const lines = comment
		.replace(/^\/\*\*/, '')
		.replace(/\*\/\s*$/, '')
		.split('\n')
		.map((line) => line.replace(/^\s*\*\s?/, '').trim());
	const start = lines.findIndex((line) => line !== '' && !line.startsWith('@'));
	const paragraph = start === -1 ? [] : lines.slice(start);
	const end = paragraph.findIndex((line) => line === '' || line.startsWith('@'));
	return (end === -1 ? paragraph : paragraph.slice(0, end))
		.join(' ')
		.replaceAll('*/', String.raw`*\/`);
}

function compact(text: string): string {
	return text.replaceAll(/\s+/g, ' ').replaceAll(' *', '*').trim();
}

function readParam(param: string): HeaderParam {
	const found = /^(.*?)(\w+)\s*(?:\[[^\]]*\])?$/.exec(param);
	if (found === null) {
		throw new SyntaxError(`cannot read the parameter ${param}`);
	}
	const [, type = '', name = ''] = found;
	return { name, type: compact(type.replaceAll(/\bconst\b/g, '')) };
}

function readFunction(
	file: string,
	[, comment = '', returns = '', name = '', list = '']: RegExpExecArray,
): HeaderFunction {
	if (list.includes('(')) {
		throw new SyntaxError(
			`${name} takes a function pointer type, which the parameter reader does not split`,
		);
	}
	const params = compact(list)
		.split(',')
		.map((param) => param.trim())
		.filter((param) => param !== 'void');
	return {
		file,
		declaration: `${compact(returns)} ${name}(${params.join(', ')})`,
		returns: compact(returns.replaceAll(/\bconst\b/g, '')),
		params: params.map((param) => readParam(param)),
		summary: summaryOf(comment),
	};
}

async function headerFiles(include: string): Promise<ReadonlyArray<string>> {
	const entries = await readdir(join(include, 'ghostty', 'vt'), {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((entry) => entry.isFile() && entry.name.endsWith('.h'))
		.map((entry) => join(entry.parentPath, entry.name))
		.toSorted();
}

interface DefineBody {
	readonly file: string;
	readonly note: string;
	readonly body: string;
}

/** One `#define GHOSTTY_*` line, with its continuation lines joined. */
interface DefineLine {
	readonly file: string;
	readonly name: string;
	readonly takesParameters: boolean;
	readonly body: string;
}

/** Reads every `#define GHOSTTY_*` of a header, and fails when a line escapes the reader. */
function defineLines(file: string, text: string): ReadonlyArray<DefineLine> {
	const found = [...text.matchAll(DEFINE)];
	const lines = text.match(DEFINE_LINE)?.length ?? 0;
	if (found.length !== lines) {
		throw new SyntaxError(
			`${file} has ${String(lines)} #define GHOSTTY_ lines, but the reader read ${String(found.length)}`,
		);
	}
	return found.map(([, name = '', parameters, body = '']) => ({
		file,
		name,
		takesParameters: parameters !== undefined,
		body: body.replaceAll('\\\n', ' '),
	}));
}

/** The value of a define, or nothing for an include guard. */
function valueBody({ file, name, body }: DefineLine): Array<readonly [string, DefineBody]> {
	const value = body.replaceAll(/\/\*.*?\*\//g, '').trim();
	if (value === '' && INCLUDE_GUARD.test(name)) {
		return [];
	}
	const note = /\/\*\*<\s*(.*?)\s*\*\//.exec(body)?.[1] ?? '';
	return [[name, { file, note, body: value }] as const];
}

/**
 * Reads every `GHOSTTY_API` declaration and every `#define GHOSTTY_*` under `include/ghostty/vt`.
 *
 * `enums` maps each enum constant's C name to its value, for defines built from them.
 */
export async function readHeaders(
	include: string,
	enums: ReadonlyMap<string, number>,
): Promise<Headers> {
	const sources = await Promise.all(
		(await headerFiles(include)).map(async (path) => ({
			file: path.slice(include.length + 1),
			text: await Bun.file(path).text(),
		})),
	);
	const functions = new Map(
		sources.flatMap(({ file, text }) =>
			[...text.matchAll(DECLARATION)].map(
				(found) => [found[3] ?? '', readFunction(file, found)] as const,
			),
		),
	);
	const lines = sources
		.flatMap(({ file, text }) => defineLines(file, text))
		.filter(({ name }) => !SYNTAX_DEFINES.has(name));
	const macros = new Map(
		lines.flatMap(({ file, name, takesParameters }) =>
			takesParameters ? [[name, file] as const] : [],
		),
	);
	const bodies = new Map(lines.flatMap((line) => (line.takesParameters ? [] : valueBody(line))));
	const defines = new Map<string, HeaderDefine>();
	const resolve = (name: string): number | string => {
		const known = enums.get(name) ?? defines.get(name)?.value;
		if (known !== undefined) {
			return known;
		}
		const define = bodies.get(name);
		if (define === undefined) {
			throw new ReferenceError(`${name} is neither an enum constant nor a #define`);
		}
		const value = new DefineExpression(define.body, resolve).evaluate();
		defines.set(name, { file: define.file, note: define.note, value });
		return value;
	};
	for (const name of bodies.keys()) {
		resolve(name);
	}
	return {
		functions,
		defines: new Map([...defines].toSorted(([a], [b]) => a.localeCompare(b))),
		macros: new Map([...macros].toSorted(([a], [b]) => a.localeCompare(b))),
	};
}
