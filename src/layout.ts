/**
 * The shape of the type records that libghostty-vt's `ghostty_type_json()` reports.
 *
 * Every layout in `@/generated/ghostty-vt` satisfies one of these types.
 * Offsets and sizes are in bytes on wasm32; packed fields are in bits.
 */

/** A value type that is not a named Ghostty type. */
export type GhosttyScalar =
	| 'bool'
	| 'i8'
	| 'u8'
	| 'u16'
	| 'u21'
	| 'i32'
	| 'u32'
	| 'u64'
	| 'f32'
	| 'f64'
	| 'void'
	| 'opaque'
	| 'function';

/** A named type of the C API, such as `GhosttyPoint`. */
export type GhosttyTypeName = `Ghostty${string}`;

/** What a pointer or array refers to. */
export type GhosttyElement = GhosttyScalar | GhosttyTypeName;

/** A value of a scalar or named type. */
export interface GhosttyValueType {
	readonly type: GhosttyElement;
}

/** A pointer; `nullable` is present only when the pointer may be null. */
export interface GhosttyPointerType {
	readonly type: 'pointer';
	readonly elem: GhosttyElement;
	readonly const: boolean;
	readonly nullable?: true;
}

/** A fixed-length array. */
export interface GhosttyArrayType {
	readonly type: 'array';
	readonly elem: GhosttyElement | GhosttyPointerType;
	readonly count: number;
}

/** The type of a field, a callback parameter or an option value. */
export type GhosttyType = GhosttyValueType | GhosttyPointerType | GhosttyArrayType;

interface GhosttyPlacement {
	readonly offset: number;
	readonly size: number;
}

/** A struct or union field. */
export type GhosttyField = GhosttyType & GhosttyPlacement;

/**
 * A union field whose active member the `tag` field selects.
 *
 * `arms` maps each tag name to its union member, or to null when that tag carries no value.
 */
export interface GhosttyTaggedField extends GhosttyPlacement {
	readonly type: GhosttyTypeName;
	readonly tag: string;
	readonly arms: Readonly<Record<string, string | null>>;
}

interface GhosttyRecordSize {
	readonly size: number;
	readonly align: number;
}

/** A C struct. */
export interface GhosttyStructLayout extends GhosttyRecordSize {
	readonly kind: 'struct';
	readonly fields: Readonly<Record<string, GhosttyField | GhosttyTaggedField>>;
}

/** A C union; every field starts at offset 0. */
export interface GhosttyUnionLayout extends GhosttyRecordSize {
	readonly kind: 'union';
	readonly fields: Readonly<Record<string, GhosttyField>>;
}

/** A bit field of a packed integer. */
export interface GhosttyBitField {
	readonly lsb: number;
	readonly width: number;
	readonly type: GhosttyElement;
}

/** One member of a packed union: its own bit fields, from bit 0 of the union. */
export interface GhosttyPackedArm {
	readonly kind: 'packed';
	readonly width: number;
	readonly bits: Readonly<Record<string, GhosttyBitField>>;
}

/** A packed union whose active member the `tag` bit field selects. */
export interface GhosttyPackedUnion {
	readonly kind: 'union';
	readonly lsb: number;
	readonly width: number;
	readonly tag: string;
	readonly arms: Readonly<Record<string, GhosttyPackedArm>>;
}

/** An integer of bit fields, such as `GhosttyCell`. */
export interface GhosttyPackedLayout extends GhosttyRecordSize {
	readonly kind: 'packed';
	readonly underlying: 'u16' | 'u64';
	readonly bits: Readonly<Record<string, GhosttyBitField | GhosttyPackedUnion>>;
}

/** A typedef of a scalar, such as `GhosttyColorPaletteIndex`. */
export interface GhosttyAliasLayout extends GhosttyRecordSize {
	readonly kind: 'alias';
	readonly type: GhosttyScalar;
}

/** A handle the library owns; only its pointer size is known. */
export interface GhosttyOpaqueLayout extends GhosttyRecordSize {
	readonly kind: 'opaque';
}

/** A function pointer type. */
export interface GhosttyCallbackLayout extends GhosttyRecordSize {
	readonly kind: 'callback';
	readonly params: ReadonlyArray<GhosttyType>;
	readonly return: GhosttyType;
}

/** The value an option or data key of an enum reads or writes. */
export type GhosttyOptionKey = GhosttyType & { readonly direction: 'in' | 'out' };

/** The value type of each key of an option or data enum, such as `GhosttyBuildInfo`. */
export type GhosttyOptionKeys = Readonly<Record<string, GhosttyOptionKey>>;

/** A C enum; `prefix` and a key of `values` make the C name of each constant. */
export interface GhosttyEnumLayout extends GhosttyRecordSize {
	readonly kind: 'enum';
	readonly underlying: 'i32';
	readonly prefix: string;
	readonly values: Readonly<Record<string, number>>;
	readonly keys?: GhosttyOptionKeys;
}

/** Any record of `ghostty_type_json()`. */
export type GhosttyLayout =
	| GhosttyEnumLayout
	| GhosttyStructLayout
	| GhosttyUnionLayout
	| GhosttyPackedLayout
	| GhosttyAliasLayout
	| GhosttyOpaqueLayout
	| GhosttyCallbackLayout;

/** The target the module was built for. */
export interface GhosttyAbi {
	readonly target: 'wasm32';
	readonly os: string;
	readonly environment: string;
	readonly pointer_size: 4;
	readonly usize_size: 4;
	readonly max_alignment: number;
	readonly endian: 'little';
}
