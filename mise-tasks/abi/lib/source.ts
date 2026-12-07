/**
 * The `ts` template tag, which the writers use for every block of generated TypeScript.
 */

/** A value of the `ts` tag: text, or lines that the tag joins. */
export type SourceValue = string | ReadonlyArray<string>;

/**
 * Builds a block of TypeScript from an indented template.
 *
 * It drops the first line break and the indent the template's lines share, and joins an array value with line breaks.
 * oxfmt formats the file afterwards, so the template indents only for its reader.
 */
export function ts(strings: TemplateStringsArray, ...values: ReadonlyArray<SourceValue>): string {
	const indents = strings.flatMap((part) =>
		[...part.matchAll(/\n([ \t]*)(?=\S)/g)].map(([, indent = '']) => indent.length),
	);
	const width = indents.length === 0 ? 0 : Math.min(...indents);
	const shared = new RegExp(`\\n[ \\t]{0,${String(width)}}`, 'g');
	const parts = strings.map((part) => part.replaceAll(shared, '\n'));
	const text = parts.reduce((all, part, index) => {
		const value = values[index - 1] ?? '';
		return all + (typeof value === 'string' ? value : value.join('\n')) + part;
	});
	return `${text.replace(/^\n/, '').trimEnd()}\n`;
}
