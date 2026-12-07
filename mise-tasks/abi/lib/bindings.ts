/**
 * Writes the TypeScript view of the libghostty-vt C API.
 *
 * Each source gives one part:
 * - the wasm's export table gives each function and its value types;
 * - the wasm's ghostty_type_json() gives each type's layout;
 * - the C headers at the release tag give the names, docs and #define values.
 */

import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readHeaders } from '@abi/headers';
import { readManifest } from '@abi/manifest';
import { bindFunctions, renderBindings, renderWasmDeclarations } from '@abi/render';
import { exportedSignatures } from '@abi/wasm-signatures';
import { $ } from 'bun';

const root = join(import.meta.dir, '..', '..', '..');
const upstream = 'https://github.com/ghostty-org/ghostty';
const GIT_TIMEOUT_MS = 120_000;

/** Runs git, which reaches the network, with a time limit. */
async function git(args: ReadonlyArray<string>): Promise<void> {
	const proc = Bun.spawn(['git', '-c', 'advice.detachedHead=false', ...args], {
		stdin: 'ignore',
		stdout: 'ignore',
		stderr: 'pipe',
		timeout: GIT_TIMEOUT_MS,
	});
	const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
	if (code !== 0) {
		throw new Error(`git ${args.join(' ')} failed (${String(proc.signalCode ?? code)}): ${stderr}`);
	}
}

/** Clones only the include/ directory of the release tag. */
async function cloneHeaders(into: string, tag: string): Promise<string> {
	const clone = join(into, 'ghostty');
	await git([
		'clone',
		'--quiet',
		'--depth',
		'1',
		'--branch',
		tag,
		'--filter=blob:none',
		'--sparse',
		upstream,
		clone,
	]);
	await git(['-C', clone, 'sparse-checkout', 'set', 'include']);
	return join(clone, 'include');
}

/**
 * Writes the bindings, or with `check` writes them to a scratch directory and reports each committed file that differs.
 */
export async function writeBindings({ check }: { readonly check: boolean }): Promise<void> {
	const builds = await Promise.all(
		['ghostty-vt', 'ghostty-vt-small'].map(async (name) => ({
			name,
			bytes: await Bun.file(join(root, 'wasm', `${name}.wasm`)).bytes(),
		})),
	);
	const [fast] = builds;
	if (fast === undefined) {
		throw new Error('wasm/ghostty-vt.wasm is missing');
	}
	const signatures = exportedSignatures(fast.bytes);
	if (!builds.every(({ bytes }) => isDeepStrictEqual(exportedSignatures(bytes), signatures))) {
		throw new Error('ghostty-vt.wasm and ghostty-vt-small.wasm export different functions');
	}
	const manifest = await readManifest(fast.bytes);
	const tag = `vt-${manifest.library_version}`;
	const enumTypes = Object.entries(manifest.types).filter(([, type]) => type.kind === 'enum');
	const enumConstants = new Map(
		enumTypes.flatMap(([, type]) =>
			type.kind === 'enum'
				? Object.entries(type.values).map(([key, value]) => [type.prefix + key, value] as const)
				: [],
		),
	);

	await using scratch = await mkdtempDisposable(join(tmpdir(), 'ghostty-vt-abi-'));
	const headers = await readHeaders(await cloneHeaders(scratch.path, tag), enumConstants);
	const bound = bindFunctions(
		signatures,
		headers.functions,
		new Set(enumTypes.map(([name]) => name)),
	);
	const outputs = [
		{
			path: 'src/generated/ghostty-vt.ts',
			text: renderBindings(`${upstream}/tree/${tag}/include`, manifest, headers, bound),
		},
		...builds.map(({ name }) => ({
			path: `wasm/${name}.wasm.d.mts`,
			text: renderWasmDeclarations(bound),
		})),
	];
	const written = await Promise.all(
		outputs.map(async ({ path, text }) => {
			const target = check ? join(scratch.path, path) : join(root, path);
			await Bun.write(target, text);
			return { path, target };
		}),
	);
	await $`oxfmt ${written.map(({ target }) => target)}`.cwd(root).quiet();

	if (!check) {
		await Bun.write(
			Bun.stdout,
			`✔ wrote ${written.map(({ target }) => relative(root, target)).join(', ')}\n`,
		);
		return;
	}
	const stale = await Promise.all(
		written.map(async ({ path, target }) =>
			(await Bun.file(target).text()) === (await Bun.file(join(root, path)).text()) ? [] : [path],
		),
	);
	if (stale.flat().length > 0) {
		await Bun.write(Bun.stderr, `✘ stale: ${stale.flat().join(', ')}; run mise run abi:generate\n`);
		process.exitCode = 1;
	}
}
