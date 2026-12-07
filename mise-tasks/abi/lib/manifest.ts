/**
 * The type manifest that libghostty-vt's `ghostty_type_json()` writes, parsed one record type at a time.
 *
 * Every object is strict, so a field a new release adds fails the generator instead of being dropped.
 */

import { z } from 'zod';
import type {
	GhosttyAbi,
	GhosttyEnumLayout,
	GhosttyLayout,
	GhosttyAliasLayout,
	GhosttyArrayType,
	GhosttyBitField,
	GhosttyCallbackLayout,
	GhosttyField,
	GhosttyOpaqueLayout,
	GhosttyOptionKey,
	GhosttyPackedArm,
	GhosttyPackedLayout,
	GhosttyPackedUnion,
	GhosttyPointerType,
	GhosttyScalar,
	GhosttyStructLayout,
	GhosttyTaggedField,
	GhosttyType,
	GhosttyTypeName,
	GhosttyUnionLayout,
	GhosttyValueType,
} from '@/layout';

const scalar = z.enum([
	'bool',
	'i8',
	'u8',
	'u16',
	'u21',
	'i32',
	'u32',
	'u64',
	'f32',
	'f64',
	'void',
	'opaque',
	'function',
]) satisfies z.ZodType<GhosttyScalar>;

const typeName = z.templateLiteral(['Ghostty', z.string()]) satisfies z.ZodType<GhosttyTypeName>;

const element = z.union([scalar, typeName]);

const count = z.int().nonnegative();

const valueType = z.strictObject({ type: element }) satisfies z.ZodType<GhosttyValueType>;

const pointerType = z.strictObject({
	type: z.literal('pointer'),
	elem: element,
	const: z.boolean(),
	nullable: z.exactOptional(z.literal(true)),
}) satisfies z.ZodType<GhosttyPointerType>;

const arrayType = z.strictObject({
	type: z.literal('array'),
	elem: z.union([element, pointerType]),
	count,
}) satisfies z.ZodType<GhosttyArrayType>;

const types = [pointerType, arrayType, valueType] as const;

const anyType = z.union(types) satisfies z.ZodType<GhosttyType>;

const placement = { offset: count, size: count };

const field = z.union(
	types.map((type) => type.extend(placement)),
) satisfies z.ZodType<GhosttyField>;

const taggedField = z.strictObject({
	...placement,
	type: typeName,
	tag: z.string(),
	arms: z.record(z.string(), z.string().nullable()),
}) satisfies z.ZodType<GhosttyTaggedField>;

const recordSize = { size: count, align: count };

const struct = z.strictObject({
	kind: z.literal('struct'),
	...recordSize,
	fields: z.record(z.string(), z.union([field, taggedField])),
}) satisfies z.ZodType<GhosttyStructLayout>;

const union = z.strictObject({
	kind: z.literal('union'),
	...recordSize,
	fields: z.record(z.string(), field),
}) satisfies z.ZodType<GhosttyUnionLayout>;

const bitField = z.strictObject({
	lsb: count,
	width: count,
	type: element,
}) satisfies z.ZodType<GhosttyBitField>;

const packedArm = z.strictObject({
	kind: z.literal('packed'),
	width: count,
	bits: z.record(z.string(), bitField),
}) satisfies z.ZodType<GhosttyPackedArm>;

const packedUnion = z.strictObject({
	kind: z.literal('union'),
	lsb: count,
	width: count,
	tag: z.string(),
	arms: z.record(z.string(), packedArm),
}) satisfies z.ZodType<GhosttyPackedUnion>;

const packed = z.strictObject({
	kind: z.literal('packed'),
	...recordSize,
	underlying: z.enum(['u16', 'u64']),
	bits: z.record(z.string(), z.union([bitField, packedUnion])),
}) satisfies z.ZodType<GhosttyPackedLayout>;

const alias = z.strictObject({
	kind: z.literal('alias'),
	...recordSize,
	type: scalar,
}) satisfies z.ZodType<GhosttyAliasLayout>;

const opaque = z.strictObject({
	kind: z.literal('opaque'),
	...recordSize,
}) satisfies z.ZodType<GhosttyOpaqueLayout>;

const callback = z.strictObject({
	kind: z.literal('callback'),
	...recordSize,
	params: z.array(anyType),
	return: anyType,
}) satisfies z.ZodType<GhosttyCallbackLayout>;

const optionKey = z.union(
	types.map((type) => type.extend({ direction: z.enum(['in', 'out']) })),
) satisfies z.ZodType<GhosttyOptionKey>;

const enumeration = z.strictObject({
	kind: z.literal('enum'),
	...recordSize,
	underlying: z.literal('i32'),
	prefix: z.string(),
	values: z.record(z.string(), z.int()),
	keys: z.exactOptional(z.record(z.string(), optionKey)),
}) satisfies z.ZodType<GhosttyEnumLayout>;

/** What `ghostty_type_json()` reports: the target, the library version and every type of the C API. */
export interface Manifest {
	readonly schema: 1;
	readonly abi: GhosttyAbi;
	readonly library_version: string;
	readonly commit: string | null;
	readonly dirty: boolean | null;
	readonly types: Readonly<Record<GhosttyTypeName, GhosttyLayout>>;
}

const manifest: z.ZodType<Manifest> = z.strictObject({
	schema: z.literal(1),
	abi: z.strictObject({
		target: z.literal('wasm32'),
		os: z.string(),
		environment: z.string(),
		pointer_size: z.literal(4),
		usize_size: z.literal(4),
		max_alignment: count,
		endian: z.literal('little'),
	}) satisfies z.ZodType<GhosttyAbi>,
	library_version: z.string(),
	commit: z.string().nullable(),
	dirty: z.boolean().nullable(),
	types: z.record(
		typeName,
		z.discriminatedUnion('kind', [enumeration, struct, union, packed, alias, opaque, callback]),
	),
});

/** Every record type but the enums, which render as value maps. */
export type ManifestLayout = Exclude<GhosttyLayout, GhosttyEnumLayout>;

const moduleExports = z.looseObject({
	memory: z.instanceof(WebAssembly.Memory),
	ghostty_type_json: z.custom<() => number>(
		(value) => typeof value === 'function' && value.length === 0,
	),
});

/** Instantiates the module, calls `ghostty_type_json()` and parses the manifest it writes. */
export async function readManifest(bytes: Uint8Array<ArrayBuffer>): Promise<Manifest> {
	const { instance } = await WebAssembly.instantiate(bytes, { env: { log: () => undefined } });
	const { memory, ghostty_type_json: typeJson } = moduleExports.parse(instance.exports);
	const pointer = typeJson();
	const heap = new Uint8Array(memory.buffer);
	const text = new TextDecoder().decode(heap.subarray(pointer, heap.indexOf(0, pointer)));
	const json: unknown = JSON.parse(text);
	return manifest.parse(json);
}
