import type { IDataObject } from 'n8n-workflow';

// Canvas elements that carry no data. Kept in step with SHAPE_TYPES in the
// MailMergic Zapier app (packages/functions/util/zapier/action_inputDesigner.ts).
const SHAPE_TYPES = [
	'rectangle',
	'circle',
	'line',
	'triangle',
	'hexagon',
	'star',
	'arrowRight',
	'arrowLeft',
	'arrowUp',
	'arrowDown',
	'whiteout',
];

export type TemplatePlaceholder = {
	type?: string;
	text?: string;
	staticImageId?: string;
};

/**
 * The data columns a template reads, once each. A field holding
 * `{{First}} {{Last}}` reads two columns, `Grade: {{Grade}}` reads one, and a
 * legacy data field without tokens reads the column named by its text.
 * Static images, shapes and plain text boxes read nothing.
 */
export function placeholderColumns(placeholders: TemplatePlaceholder[] = []): string[] {
	const columns: string[] = [];
	for (const ph of placeholders) {
		if (ph.staticImageId || SHAPE_TYPES.includes(ph.type ?? '')) continue;
		const text = (ph.text ?? '').trim();
		const tokens = [...text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1].trim());
		const names = tokens.length || ph.type === 'static' ? tokens : [text];
		for (const name of names) {
			if (name && !columns.includes(name)) columns.push(name);
		}
	}
	return columns;
}

const toText = (value: unknown): string => {
	if (value instanceof Date) return value.toISOString();
	if (typeof value === 'object' && value !== null) return JSON.stringify(value);
	return String(value);
};

/**
 * The `placeholders` array the merge endpoint expects. Empty values (null,
 * undefined) are left out so the document keeps that spot empty; with
 * `onlyColumns`, keys that are not template columns are dropped (used when
 * n8n maps the whole input item automatically).
 */
export function buildPlaceholders(
	values: IDataObject,
	onlyColumns?: string[],
): Array<{ name: string; value: string }> {
	return Object.entries(values)
		.filter(([name, value]) => value !== undefined && value !== null && name !== '')
		.filter(([name]) => !onlyColumns || onlyColumns.includes(name))
		.map(([name, value]) => ({ name, value: toText(value) }));
}
