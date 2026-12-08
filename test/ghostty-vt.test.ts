import { describe, expect, test } from 'bun:test';
import { CryptoHasher } from 'bun';
import { loadGhosttyVt } from '@/full';
import { GHOSTTY_VT_SHA256, GHOSTTY_VT_SMALL_SHA256 } from '@/generated/abi';
import {
	GHOSTTY_MODE_INSERT,
	GHOSTTY_MODE_ORIGIN,
	GHOSTTY_STYLE_UNDERLINE_SHIFT,
	GHOSTTY_VT_MACROS,
	GHOSTTY_VT_VERSION,
} from '@/generated/defines';
import {
	GhosttyFormatterOption,
	GhosttyPointTag,
	GhosttyRenderStateData,
	GhosttyRenderStateDirty,
	GhosttyRenderStateRowCellsData,
	GhosttyRenderStateRowData,
	GhosttyResult,
	GhosttySelectionGestureEventOption,
	GhosttySelectionGestureEventType,
	GhosttySgrUnderline,
	GhosttyTerminalData,
	GhosttyTerminalOption,
} from '@/generated/enums';
import { GHOSTTY_VT_FUNCTIONS } from '@/generated/functions';
import {
	GHOSTTY_VT_TYPES,
	GhosttyColorPaletteMask,
	GhosttyGridRef,
	GhosttyPoint,
	GhosttyPointCoordinate,
	GhosttySelection,
	GhosttyTerminalSelectWordOptions,
} from '@/generated/layouts';
import {
	ghosttyColorPaletteMaskIsSet,
	ghosttyColorPaletteMaskSet,
	ghosttyColorPaletteMaskUnset,
	ghosttyInitSized,
	ghosttyStyleUnderline,
	ghosttyVtVersionAtLeast,
} from '@/macros';
import { ghosttyModeAnsi, ghosttyModeNew, ghosttyModeValue } from '@/modes';
import { allocOpaqueHandle, instantiateGhosttyVt, parseHexRgb } from '@/runtime';
import { loadGhosttyVtSmall, smallWasmUrl } from '@/small';
import { wasmUrl } from '@/wasm-url';

describe('@victor-software-house/ghostty-wasm', () => {
	test('bundled full and small wasm match verified SHA-256 digests', async () => {
		const fullBytes = await Bun.file(wasmUrl).bytes();
		const fullDigest = new CryptoHasher('sha256').update(fullBytes).digest('hex');
		const smallBytes = await Bun.file(smallWasmUrl).bytes();
		const smallDigest = new CryptoHasher('sha256').update(smallBytes).digest('hex');
		expect(GHOSTTY_VT_VERSION).toBe('1.0.2');
		expect(fullDigest).toBe(GHOSTTY_VT_SHA256);
		expect(smallDigest).toBe(GHOSTTY_VT_SMALL_SHA256);
	});

	test('the function table names every function both builds export, with its parameter count', async () => {
		for (const url of [wasmUrl, smallWasmUrl]) {
			const module = await WebAssembly.compile(await Bun.file(url).bytes());
			const { exports } = await WebAssembly.instantiate(module);
			const exported = WebAssembly.Module.exports(module)
				.filter((entry) => entry.kind === 'function')
				.map((entry) => entry.name)
				.sort();
			expect(Object.keys(GHOSTTY_VT_FUNCTIONS).sort()).toEqual(exported);
			for (const [name, signature] of Object.entries(GHOSTTY_VT_FUNCTIONS)) {
				const fn = exports[name];
				expect(typeof fn === 'function' ? fn.length : -1).toBe(signature.params.length);
			}
		}
	});

	test('the types table equals what ghostty_type_json() reports', async () => {
		const api = await loadGhosttyVt();
		const pointer = api.ghostty_type_json();
		const heap = new Uint8Array(api.memory.buffer);
		const manifest: unknown = JSON.parse(
			new TextDecoder().decode(heap.subarray(pointer, heap.indexOf(0, pointer))),
		);
		expect(manifest).toHaveProperty('types', GHOSTTY_VT_TYPES);
		expect(Object.keys(GHOSTTY_VT_TYPES).length).toBe(216);
	});

	test('selects a word with a double click and copies it with the formatter', async () => {
		const api = await loadGhosttyVt();
		const term = allocOpaqueHandle(api, (slot) => api.ghostty_terminal_new(0, slot, 40, 4));
		const gesture = allocOpaqueHandle(api, (slot) => api.ghostty_selection_gesture_new(0, slot));
		const press = allocOpaqueHandle(api, (slot) =>
			api.ghostty_selection_gesture_event_new(0, slot, GhosttySelectionGestureEventType.PRESS),
		);
		const release = allocOpaqueHandle(api, (slot) =>
			api.ghostty_selection_gesture_event_new(0, slot, GhosttySelectionGestureEventType.RELEASE),
		);
		const formatter = allocOpaqueHandle(api, (slot) =>
			api.ghostty_formatter_terminal_new(0, slot, term),
		);
		const point = api.ghostty_wasm_alloc(GhosttyPoint.size);
		const ref = api.ghostty_wasm_alloc(GhosttyGridRef.size);
		const selection = api.ghostty_wasm_alloc(GhosttySelection.size);
		const scratch = api.ghostty_wasm_alloc(16);
		try {
			const input = new TextEncoder().encode('hello foo(bar) baz');
			const inputPtr = api.ghostty_wasm_alloc(input.length);
			new Uint8Array(api.memory.buffer, inputPtr, input.length).set(input);
			api.ghostty_terminal_vt_write(term, inputPtr, input.length);
			api.ghostty_wasm_free(inputPtr, input.length);

			const view = (): DataView => new DataView(api.memory.buffer);
			view().setUint32(point + GhosttyPoint.fields.tag.offset, GhosttyPointTag.VIEWPORT, true);
			view().setUint16(
				point + GhosttyPoint.fields.value.offset + GhosttyPointCoordinate.fields.x.offset,
				7,
				true,
			);
			view().setUint32(
				point + GhosttyPoint.fields.value.offset + GhosttyPointCoordinate.fields.y.offset,
				0,
				true,
			);
			expect(api.ghostty_terminal_grid_ref(term, point, ref)).toBe(GhosttyResult.SUCCESS);
			expect(
				api.ghostty_selection_gesture_event_set(press, GhosttySelectionGestureEventOption.REF, ref),
			).toBe(GhosttyResult.SUCCESS);
			view().setBigUint64(scratch, 500_000_000n, true);
			api.ghostty_selection_gesture_event_set(
				press,
				GhosttySelectionGestureEventOption.REPEAT_INTERVAL_NS,
				scratch,
			);
			const click = (ms: bigint): number => {
				view().setBigUint64(scratch, ms * 1_000_000n, true);
				api.ghostty_selection_gesture_event_set(
					press,
					GhosttySelectionGestureEventOption.TIME_NS,
					scratch,
				);
				const rc = api.ghostty_selection_gesture_event(gesture, term, press, selection);
				api.ghostty_selection_gesture_event(gesture, term, release, 0);
				return rc;
			};
			expect(click(1000n)).toBe(GhosttyResult.NO_VALUE);
			expect(click(1100n)).toBe(GhosttyResult.SUCCESS);
			expect(api.ghostty_terminal_set(term, GhosttyTerminalOption.SELECTION, selection)).toBe(
				GhosttyResult.SUCCESS,
			);

			expect(api.ghostty_terminal_get(term, GhosttyTerminalData.SELECTION, selection)).toBe(
				GhosttyResult.SUCCESS,
			);
			expect(
				api.ghostty_formatter_set(formatter, GhosttyFormatterOption.SELECTION, selection),
			).toBe(GhosttyResult.SUCCESS);
			expect(api.ghostty_formatter_format_alloc(formatter, 0, scratch, scratch + 4)).toBe(
				GhosttyResult.SUCCESS,
			);
			const textPtr = view().getUint32(scratch, true);
			const textLen = view().getUint32(scratch + 4, true);
			expect(new TextDecoder().decode(new Uint8Array(api.memory.buffer, textPtr, textLen))).toBe(
				'foo',
			);
			api.ghostty_free(0, textPtr, textLen);
		} finally {
			api.ghostty_wasm_free(scratch, 16);
			api.ghostty_wasm_free(selection, GhosttySelection.size);
			api.ghostty_wasm_free(ref, GhosttyGridRef.size);
			api.ghostty_wasm_free(point, GhosttyPoint.size);
			api.ghostty_formatter_free(formatter);
			api.ghostty_selection_gesture_event_free(release);
			api.ghostty_selection_gesture_event_free(press);
			api.ghostty_selection_gesture_free(gesture, term);
			api.ghostty_terminal_free(term);
		}
	});

	test('the mode helpers pack modes as the generated defines do', () => {
		expect(ghosttyModeNew(4, true)).toBe(GHOSTTY_MODE_INSERT);
		expect(ghosttyModeNew(6, false)).toBe(GHOSTTY_MODE_ORIGIN);
		expect(ghosttyModeValue(GHOSTTY_MODE_INSERT)).toBe(4);
		expect(ghosttyModeAnsi(GHOSTTY_MODE_INSERT)).toBe(true);
		expect(ghosttyModeAnsi(GHOSTTY_MODE_ORIGIN)).toBe(false);
	});

	test('64-bit and float values keep their wasm types', () => {
		const wide = Object.entries(GHOSTTY_VT_FUNCTIONS).filter(([, { params, result }]) =>
			[...params, result].some((value) => value !== null && value !== 'i32'),
		);
		expect(Object.fromEntries(wide)).toEqual({
			ghostty_cell_get: { params: ['i64', 'i32', 'i32'], result: 'i32' },
			ghostty_cell_get_multi: { params: ['i64', 'i32', 'i32', 'i32', 'i32'], result: 'i32' },
			ghostty_color_contrast: { params: ['i32', 'i32'], result: 'f64' },
			ghostty_color_luminance: { params: ['i32'], result: 'f64' },
			ghostty_color_perceived_luminance: { params: ['i32'], result: 'f64' },
			ghostty_kitty_graphics_animation_tick: { params: ['i32', 'i64', 'i32'], result: 'i32' },
			ghostty_row_get: { params: ['i64', 'i32', 'i32'], result: 'i32' },
			ghostty_row_get_multi: { params: ['i64', 'i32', 'i32', 'i32', 'i32'], result: 'i32' },
		});
	});

	test('src/macros.ts has a function for each function-like macro', async () => {
		const exported = new Set(
			Object.entries(await import('@/macros')).flatMap(([name, value]) =>
				typeof value === 'function' ? [name] : [],
			),
		);
		const names = Object.keys(GHOSTTY_VT_MACROS).map((name) =>
			name.toLowerCase().replaceAll(/_([a-z])/g, (_, char: string) => char.toUpperCase()),
		);
		expect(names.filter((name) => !exported.has(name))).toEqual([]);
	});

	test('the macro helpers match the C macros', () => {
		const view = new DataView(new ArrayBuffer(GhosttyColorPaletteMask.size + 8));
		ghosttyColorPaletteMaskSet(view, 8, 200);
		expect(ghosttyColorPaletteMaskIsSet(view, 8, 200)).toBe(true);
		expect(ghosttyColorPaletteMaskIsSet(view, 8, 199)).toBe(false);
		expect(view.getBigUint64(8 + 3 * 8, true)).toBe(1n << 8n);
		ghosttyColorPaletteMaskUnset(view, 8, 200);
		expect(ghosttyColorPaletteMaskIsSet(view, 8, 200)).toBe(false);

		expect(ghosttyStyleUnderline(GhosttySgrUnderline.CURLY << GHOSTTY_STYLE_UNDERLINE_SHIFT)).toBe(
			GhosttySgrUnderline.CURLY,
		);
		expect(ghosttyVtVersionAtLeast(1, 0, 2)).toBe(true);
		expect(ghosttyVtVersionAtLeast(1, 0, 3)).toBe(false);
		expect(ghosttyVtVersionAtLeast(0, 9, 9)).toBe(true);

		const options = new DataView(new ArrayBuffer(8 + GhosttyTerminalSelectWordOptions.size), 4);
		options.setUint8(4 + GhosttyTerminalSelectWordOptions.size - 1, 0xff);
		ghosttyInitSized(options, 4, GhosttyTerminalSelectWordOptions);
		expect(options.getUint32(4, true)).toBe(GhosttyTerminalSelectWordOptions.size);
		expect(options.getUint8(4 + GhosttyTerminalSelectWordOptions.size - 1)).toBe(0);
	});

	test('instantiates small variant cleanly', async () => {
		const api = await loadGhosttyVt(smallWasmUrl);
		const term = allocOpaqueHandle(api, (slot) => api.ghostty_terminal_new(0, slot, 80, 24));
		api.ghostty_terminal_free(term);
	});

	test('instantiates libghostty-vt and renders ANSI SGR cells', async () => {
		const api = await loadGhosttyVt();
		const term = allocOpaqueHandle(api, (slot) => api.ghostty_terminal_new(0, slot, 40, 10));
		const rs = allocOpaqueHandle(api, (slot) => api.ghostty_render_state_new(0, slot));
		const rowIt = allocOpaqueHandle(api, (slot) =>
			api.ghostty_render_state_row_iterator_new(0, slot),
		);
		const rowCells = allocOpaqueHandle(api, (slot) =>
			api.ghostty_render_state_row_cells_new(0, slot),
		);
		const scratch = api.ghostty_wasm_alloc(64);
		const handleBuf = api.ghostty_wasm_alloc(8);
		const fgPtr = api.ghostty_wasm_alloc(4);
		const gbufPtr = api.ghostty_wasm_alloc(12);
		const utf8Ptr = api.ghostty_wasm_alloc(64);

		try {
			const input = new TextEncoder().encode('\u001b[38;2;255;128;64mhello\u001b[0m');
			const inputPtr = api.ghostty_wasm_alloc(input.length);
			try {
				new Uint8Array(api.memory.buffer, inputPtr, input.length).set(input);
				api.ghostty_terminal_vt_write(term, inputPtr, input.length);
			} finally {
				api.ghostty_wasm_free(inputPtr, input.length);
			}

			expect(api.ghostty_render_state_update(rs, term)).toBe(GhosttyResult.SUCCESS);
			expect(api.ghostty_render_state_get(rs, GhosttyRenderStateData.DIRTY, scratch)).toBe(
				GhosttyResult.SUCCESS,
			);
			const dirty = new DataView(api.memory.buffer).getInt32(scratch, true);
			expect(dirty).not.toBe(GhosttyRenderStateDirty.FALSE);

			new DataView(api.memory.buffer).setUint32(handleBuf, rowIt, true);
			expect(api.ghostty_render_state_get(rs, GhosttyRenderStateData.ROW_ITERATOR, handleBuf)).toBe(
				GhosttyResult.SUCCESS,
			);
			expect(api.ghostty_render_state_row_iterator_next(rowIt)).not.toBe(0);

			new DataView(api.memory.buffer).setUint32(handleBuf, rowCells, true);
			expect(
				api.ghostty_render_state_row_get(rowIt, GhosttyRenderStateRowData.CELLS, handleBuf),
			).toBe(GhosttyResult.SUCCESS);

			let text = '';
			let firstFg: readonly [number, number, number] | null = null;
			const decoder = new TextDecoder();
			while (api.ghostty_render_state_row_cells_next(rowCells) !== 0) {
				const view = new DataView(api.memory.buffer);
				view.setUint32(gbufPtr, utf8Ptr, true);
				view.setUint32(gbufPtr + 4, 64, true);
				view.setUint32(gbufPtr + 8, 0, true);
				if (
					api.ghostty_render_state_row_cells_get(
						rowCells,
						GhosttyRenderStateRowCellsData.GRAPHEMES_UTF8,
						gbufPtr,
					) === GhosttyResult.SUCCESS
				) {
					const len = new DataView(api.memory.buffer).getUint32(gbufPtr + 8, true);
					if (len > 0) {
						text += decoder.decode(new Uint8Array(api.memory.buffer, utf8Ptr, len));
					}
				}
				if (
					firstFg === null &&
					api.ghostty_render_state_row_cells_get(
						rowCells,
						GhosttyRenderStateRowCellsData.FG_COLOR,
						fgPtr,
					) === GhosttyResult.SUCCESS
				) {
					const bytes = new Uint8Array(api.memory.buffer, fgPtr, 3);
					firstFg = [bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0];
				}
			}

			expect(text).toBe('hello');
			expect(firstFg).toEqual([255, 128, 64]);
		} finally {
			api.ghostty_wasm_free(utf8Ptr, 64);
			api.ghostty_wasm_free(gbufPtr, 12);
			api.ghostty_wasm_free(fgPtr, 4);
			api.ghostty_wasm_free(handleBuf, 8);
			api.ghostty_wasm_free(scratch, 64);
			api.ghostty_render_state_row_cells_free(rowCells);
			api.ghostty_render_state_row_iterator_free(rowIt);
			api.ghostty_render_state_free(rs);
			api.ghostty_terminal_free(term);
		}
	});

	test('parseHexRgb parses 6-digit hex and falls back safely', () => {
		expect(parseHexRgb('#ff8040')).toEqual({ r: 255, g: 128, b: 64 });
		expect(parseHexRgb('invalid')).toEqual({ r: 13, g: 17, b: 23 });
	});

	test('instantiateGhosttyVt loads an explicit small wasm source without referencing wasmUrl', async () => {
		const api = await instantiateGhosttyVt(smallWasmUrl);
		expect(api.ghostty_type_json()).toBeGreaterThan(0);
		const fromRelativePath = await instantiateGhosttyVt('wasm/ghostty-vt-small.wasm');
		expect(fromRelativePath.ghostty_type_json()).toBeGreaterThan(0);
		const runtimeSource = await Bun.file(new URL('../src/runtime.ts', import.meta.url)).text();
		expect(runtimeSource).not.toContain('../wasm/');
		expect(runtimeSource).not.toContain('import.meta.url');
	});

	test('subpath entries isolate full and small wasm URL references', async () => {
		const smallApi = await loadGhosttyVtSmall();
		expect(smallApi.ghostty_type_json()).toBeGreaterThan(0);

		const bindingsSrc = await Bun.file(new URL('../src/bindings.ts', import.meta.url)).text();
		const smallSrc = await Bun.file(new URL('../src/small.ts', import.meta.url)).text();
		const fullSrc = await Bun.file(new URL('../src/full.ts', import.meta.url)).text();

		expect(bindingsSrc).not.toContain('wasm-url');
		expect(bindingsSrc).not.toContain('@/loader');
		expect(smallSrc).not.toContain('@/wasm-url');
		expect(smallSrc).not.toContain('@/loader');
		expect(fullSrc).not.toContain('@/small-wasm-url');
	});
});
