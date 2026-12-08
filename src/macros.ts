/**
 * Function-like macros of the libghostty-vt headers, which the wasm cannot export.
 *
 * Each doc comment names the macro and its header.
 */

import {
	GHOSTTY_STYLE_UNDERLINE_MASK,
	GHOSTTY_STYLE_UNDERLINE_SHIFT,
	GHOSTTY_VT_VERSION_MAJOR,
	GHOSTTY_VT_VERSION_MINOR,
	GHOSTTY_VT_VERSION_PATCH,
} from '@/generated/defines';
import { GhosttyColorPaletteMask } from '@/generated/layouts';
import type { GhosttyStructLayout } from '@/layout';

const PALETTE_WORD_BYTES = 8;

/** `GHOSTTY_COLOR_PALETTE_MASK_WORD` in `ghostty/vt/color.h`: the word of the mask that stores an index. */
export function ghosttyColorPaletteMaskWord(index: number): number {
	return index >> 6;
}

/** `GHOSTTY_COLOR_PALETTE_MASK_BIT` in `ghostty/vt/color.h`: the bit of an index in its word. */
export function ghosttyColorPaletteMaskBit(index: number): bigint {
	return 1n << BigInt(index & 63);
}

function paletteWordOffset(mask: number, index: number): number {
	return (
		mask +
		GhosttyColorPaletteMask.fields.bits.offset +
		ghosttyColorPaletteMaskWord(index) * PALETTE_WORD_BYTES
	);
}

/** `GHOSTTY_COLOR_PALETTE_MASK_SET` in `ghostty/vt/color.h`, on the `GhosttyColorPaletteMask` at `mask`. */
export function ghosttyColorPaletteMaskSet(view: DataView, mask: number, index: number): void {
	const at = paletteWordOffset(mask, index);
	view.setBigUint64(at, view.getBigUint64(at, true) | ghosttyColorPaletteMaskBit(index), true);
}

/** `GHOSTTY_COLOR_PALETTE_MASK_UNSET` in `ghostty/vt/color.h`, on the `GhosttyColorPaletteMask` at `mask`. */
export function ghosttyColorPaletteMaskUnset(view: DataView, mask: number, index: number): void {
	const at = paletteWordOffset(mask, index);
	view.setBigUint64(at, view.getBigUint64(at, true) & ~ghosttyColorPaletteMaskBit(index), true);
}

/** `GHOSTTY_COLOR_PALETTE_MASK_IS_SET` in `ghostty/vt/color.h`, on the `GhosttyColorPaletteMask` at `mask`. */
export function ghosttyColorPaletteMaskIsSet(view: DataView, mask: number, index: number): boolean {
	return (
		(view.getBigUint64(paletteWordOffset(mask, index), true) &
			ghosttyColorPaletteMaskBit(index)) !==
		0n
	);
}

/** `GHOSTTY_STYLE_UNDERLINE` in `ghostty/vt/style.h`: the `GhosttySgrUnderline` in a style's flags. */
export function ghosttyStyleUnderline(flags: number): number {
	return (flags & GHOSTTY_STYLE_UNDERLINE_MASK) >> GHOSTTY_STYLE_UNDERLINE_SHIFT;
}

/** `GHOSTTY_VT_VERSION_AT_LEAST` in `ghostty/vt/version.h`. */
export function ghosttyVtVersionAtLeast(major: number, minor: number, patch: number): boolean {
	const version = [GHOSTTY_VT_VERSION_MAJOR, GHOSTTY_VT_VERSION_MINOR, GHOSTTY_VT_VERSION_PATCH];
	const wanted = [major, minor, patch];
	const differs = version.findIndex((part, index) => part !== wanted[index]);
	return differs === -1 || (version[differs] ?? 0) > (wanted[differs] ?? 0);
}

/** A struct that starts with its own `size` field, as the options structs of the C API do. */
export type GhosttySizedLayout = GhosttyStructLayout & {
	readonly fields: { readonly size: { readonly offset: 0 } };
};

/**
 * `GHOSTTY_INIT_SIZED` in `ghostty/vt/types.h`: zeroes the struct at `pointer` and sets its `size` field.
 */
export function ghosttyInitSized(
	view: DataView,
	pointer: number,
	layout: GhosttySizedLayout,
): void {
	new Uint8Array(view.buffer, view.byteOffset + pointer, layout.size).fill(0);
	view.setUint32(pointer, layout.size, true);
}
