export const GHOSTTY_VT_VERSION = '1.0.2';

/** SHA-256 digest of the default `ReleaseFast` build (`ghostty-vt-1.0.2.wasm`). */
export const GHOSTTY_VT_SHA256 = '96b619798ad941835cb29326182a46fd68a0aa948ee13c1b16e9bae9d1c84031';

/** SHA-256 digest of the `ReleaseSmall` build (`ghostty-vt-1.0.2-small.wasm`). */
export const GHOSTTY_VT_SMALL_SHA256 =
	'db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a';

export interface RgbColor {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

export interface ScrollbarInfo {
	readonly total: number;
	readonly offset: number;
	readonly len: number;
}

export interface CursorState {
	readonly x: number;
	readonly y: number;
	readonly visible: boolean;
	readonly inViewport: boolean;
	readonly style: number;
}

// ABI constants verified from `ghostty_type_json()` on libghostty-vt 1.0.2.
export const GHOSTTY_SUCCESS = 0;
export const TERM_OPT_COLOR_FG = 12;
export const TERM_OPT_COLOR_BG = 13;
export const TERM_OPT_COLOR_CURSOR = 14;
export const TERM_OPT_SCROLLBACK_MAX_LINES = 29;
export const TERM_DATA_SCROLLBAR = 9;

export const SCROLL_TOP = 0;
export const SCROLL_BOTTOM = 1;
export const SCROLL_DELTA = 2;

export const RS_DIRTY_FALSE = 0;
export const RS_DIRTY_PARTIAL = 1;
export const RS_DIRTY_FULL = 2;

export const RS_DATA_COLS = 1;
export const RS_DATA_ROWS = 2;
export const RS_DATA_DIRTY = 3;
export const RS_DATA_ROW_ITERATOR = 4;
export const RS_DATA_CURSOR = 18;
export const RS_DATA_COLORS = 19;

export const RS_ROW_DIRTY = 1;
export const RS_ROW_CELLS = 3;
export const RS_ROW_VIEWPORT_Y = 6;

export const RS_CELL_RAW = 1;
export const RS_CELL_STYLE = 2;
export const RS_CELL_BG_COLOR = 5;
export const RS_CELL_FG_COLOR = 6;
export const RS_CELL_HAS_STYLING = 8;
export const RS_CELL_GRAPHEMES_UTF8 = 9;

export const CELL_DATA_WIDE = 3;
export const CELL_WIDE_WIDE = 1;
export const CELL_WIDE_SPACER_TAIL = 2;

export const STYLE_FLAG_BOLD: number = 1 << 0;
export const STYLE_FLAG_ITALIC: number = 1 << 1;
export const STYLE_FLAG_FAINT: number = 1 << 2;
export const STYLE_FLAG_INVERSE: number = 1 << 4;
export const STYLE_FLAG_INVISIBLE: number = 1 << 5;
export const STYLE_FLAG_STRIKETHROUGH: number = 1 << 6;
export const STYLE_FLAG_UNDERLINE_MASK: number = 0x7 << 8;

export interface LibGhosttyVtExports {
	readonly memory: WebAssembly.Memory;
	readonly ghostty_wasm_alloc: (len: number) => number;
	readonly ghostty_wasm_free: (ptr: number, len: number) => void;
	readonly ghostty_wasm_alloc_opaque: () => number;
	readonly ghostty_wasm_free_opaque: (ptr: number) => void;
	readonly ghostty_wasm_take_opaque: (ptr: number) => number;
	readonly ghostty_terminal_new: (alloc: number, out: number, cols: number, rows: number) => number;
	readonly ghostty_terminal_free: (term: number) => void;
	readonly ghostty_terminal_reset: (term: number) => void;
	readonly ghostty_terminal_resize: (
		term: number,
		cols: number,
		rows: number,
		cellW: number,
		cellH: number,
	) => number;
	readonly ghostty_terminal_vt_write: (term: number, ptr: number, len: number) => void;
	readonly ghostty_terminal_set: (term: number, opt: number, valPtr: number) => number;
	readonly ghostty_terminal_get: (term: number, data: number, outPtr: number) => number;
	readonly ghostty_terminal_scroll_viewport: (term: number, scrollPtr: number) => void;
	readonly ghostty_render_state_new: (alloc: number, out: number) => number;
	readonly ghostty_render_state_free: (rs: number) => void;
	readonly ghostty_render_state_update: (rs: number, term: number) => number;
	readonly ghostty_render_state_clean: (rs: number) => void;
	readonly ghostty_render_state_get: (rs: number, data: number, outPtr: number) => number;
	readonly ghostty_render_state_row_iterator_new: (alloc: number, out: number) => number;
	readonly ghostty_render_state_row_iterator_free: (it: number) => void;
	readonly ghostty_render_state_row_iterator_next: (it: number) => number;
	readonly ghostty_render_state_row_iterator_next_dirty: (it: number, outDirty: number) => number;
	readonly ghostty_render_state_row_get: (it: number, data: number, outPtr: number) => number;
	readonly ghostty_render_state_row_cells_new: (alloc: number, out: number) => number;
	readonly ghostty_render_state_row_cells_free: (cells: number) => void;
	readonly ghostty_render_state_row_cells_next: (cells: number) => number;
	readonly ghostty_render_state_row_cells_get: (
		cells: number,
		data: number,
		outPtr: number,
	) => number;
	readonly ghostty_cell_get: (cell: number, data: number, outPtr: number) => number;
}
