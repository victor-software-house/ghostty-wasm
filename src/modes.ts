/**
 * The `static inline` mode helpers of `ghostty/vt/modes.h`, which the wasm does not export.
 *
 * A `GhosttyMode` packs the mode number in its low 15 bits and sets bit 15 for an ANSI mode.
 */

const MODE_VALUE_MASK = 0x7f_ff;
const MODE_ANSI_BIT = 0x80_00;

/** `ghostty_mode_new`: packs a mode number and whether it is an ANSI mode. */
export function ghosttyModeNew(value: number, ansi: boolean): number {
	return (value & MODE_VALUE_MASK) | (ansi ? MODE_ANSI_BIT : 0);
}

/** `ghostty_mode_value`: the mode number. */
export function ghosttyModeValue(mode: number): number {
	return mode & MODE_VALUE_MASK;
}

/** `ghostty_mode_ansi`: whether the mode is an ANSI mode. */
export function ghosttyModeAnsi(mode: number): boolean {
	return (mode & MODE_ANSI_BIT) !== 0;
}
