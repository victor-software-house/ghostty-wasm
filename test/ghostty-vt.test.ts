import { describe, expect, test } from 'bun:test';
import { CryptoHasher } from 'bun';
import {
	GHOSTTY_SUCCESS,
	GHOSTTY_VT_SHA256,
	GHOSTTY_VT_SMALL_SHA256,
	GHOSTTY_VT_VERSION,
	RS_CELL_FG_COLOR,
	RS_CELL_GRAPHEMES_UTF8,
	RS_DATA_DIRTY,
	RS_DATA_ROW_ITERATOR,
	RS_DIRTY_FALSE,
	RS_ROW_CELLS,
} from '@/abi';
import { allocOpaqueHandle, loadGhosttyVt, parseHexRgb, smallWasmUrl, wasmUrl } from '@/loader';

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

			expect(api.ghostty_render_state_update(rs, term)).toBe(GHOSTTY_SUCCESS);
			expect(api.ghostty_render_state_get(rs, RS_DATA_DIRTY, scratch)).toBe(GHOSTTY_SUCCESS);
			const dirty = new DataView(api.memory.buffer).getInt32(scratch, true);
			expect(dirty).not.toBe(RS_DIRTY_FALSE);

			new DataView(api.memory.buffer).setUint32(handleBuf, rowIt, true);
			expect(api.ghostty_render_state_get(rs, RS_DATA_ROW_ITERATOR, handleBuf)).toBe(
				GHOSTTY_SUCCESS,
			);
			expect(api.ghostty_render_state_row_iterator_next(rowIt)).not.toBe(0);

			new DataView(api.memory.buffer).setUint32(handleBuf, rowCells, true);
			expect(api.ghostty_render_state_row_get(rowIt, RS_ROW_CELLS, handleBuf)).toBe(
				GHOSTTY_SUCCESS,
			);

			let text = '';
			let firstFg: readonly [number, number, number] | null = null;
			const decoder = new TextDecoder();
			while (api.ghostty_render_state_row_cells_next(rowCells) !== 0) {
				const view = new DataView(api.memory.buffer);
				view.setUint32(gbufPtr, utf8Ptr, true);
				view.setUint32(gbufPtr + 4, 64, true);
				view.setUint32(gbufPtr + 8, 0, true);
				if (
					api.ghostty_render_state_row_cells_get(rowCells, RS_CELL_GRAPHEMES_UTF8, gbufPtr) ===
					GHOSTTY_SUCCESS
				) {
					const len = new DataView(api.memory.buffer).getUint32(gbufPtr + 8, true);
					if (len > 0) {
						text += decoder.decode(new Uint8Array(api.memory.buffer, utf8Ptr, len));
					}
				}
				if (
					firstFg === null &&
					api.ghostty_render_state_row_cells_get(rowCells, RS_CELL_FG_COLOR, fgPtr) ===
						GHOSTTY_SUCCESS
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
});
