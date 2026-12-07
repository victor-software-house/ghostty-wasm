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
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { readHeaders } from '@abi/headers';
import { readManifest } from '@abi/manifest';
import { bindFunctions, renderBindings, renderWasmDeclarations } from '@abi/render';
import { exportedSignatures } from '@abi/wasm-signatures';
import { $ } from 'bun';

const root = join(import.meta.dir, '..', '..');
const upstream = 'https://github.com/ghostty-org/ghostty';

const { values: options } = parseArgs({
	options: { check: { type: 'boolean', default: false } },
});

const [fast, small] = await Promise.all(
	['ghostty-vt', 'ghostty-vt-small'].map(async (name) => ({
		name,
		bytes: await Bun.file(join(root, 'wasm', `${name}.wasm`)).bytes(),
	})),
);
if (fast === undefined || small === undefined) {
	throw new Error('both wasm builds are required');
}
const signatures = exportedSignatures(fast.bytes);
if (!isDeepStrictEqual(signatures, exportedSignatures(small.bytes))) {
	throw new Error('ghostty-vt.wasm and ghostty-vt-small.wasm export different functions');
}
const manifest = await readManifest(fast.bytes);
const tag = `vt-${manifest.library_version}`;

await using scratch = await mkdtempDisposable(join(tmpdir(), 'ghostty-vt-abi-'));

async function cloneHeaders(): Promise<string> {
	const clone = join(scratch.path, 'ghostty');
	await $`git -c advice.detachedHead=false clone --quiet --depth 1 --branch ${tag} --filter=blob:none --sparse ${upstream} ${clone}`.quiet();
	await $`git -C ${clone} sparse-checkout set include`.quiet();
	return join(clone, 'include');
}

const enums = new Map(
	Object.values(manifest.types).flatMap((type) =>
		type.kind === 'enum'
			? Object.entries(type.values).map(([key, value]) => [type.prefix + key, value] as const)
			: [],
	),
);
const headers = await readHeaders(await cloneHeaders(), enums);
const bound = bindFunctions(signatures, headers.functions);

const outputs = [
	{
		path: 'src/generated/ghostty-vt.ts',
		text: renderBindings(`${upstream}/tree/${tag}/include`, manifest, headers, bound),
	},
	...[fast, small].map(({ name }) => ({
		path: `wasm/${name}.wasm.d.mts`,
		text: renderWasmDeclarations(bound),
	})),
];
const written = await Promise.all(
	outputs.map(async ({ path, text }) => {
		const target = options.check ? join(scratch.path, path) : join(root, path);
		await Bun.write(target, text);
		return { path, target };
	}),
);
await $`oxfmt ${written.map(({ target }) => target)}`.cwd(root).quiet();

const stale = options.check
	? await Promise.all(
			written.map(async ({ path, target }) =>
				(await Bun.file(target).text()) === (await Bun.file(join(root, path)).text()) ? [] : [path],
			),
		)
	: [];
if (stale.flat().length > 0) {
	await Bun.write(Bun.stderr, `✘ stale: ${stale.flat().join(', ')}; run mise run abi:generate\n`);
	process.exitCode = 1;
} else if (!options.check) {
	await Bun.write(
		Bun.stdout,
		`✔ wrote ${written.map(({ target }) => relative(root, target)).join(', ')}\n`,
	);
}
