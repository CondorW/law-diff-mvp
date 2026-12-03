import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const table = JSON.parse(
	readFileSync(new URL('../../config/orthography.json', import.meta.url), 'utf8')
);
export const DIFF_RULES_HASH = createHash('sha256').update(JSON.stringify(table)).digest('hex');
export const ORTHOGRAPHY_GROUPS = table.groups;
const equivalents = new Map();
const protectedWords = new Set(table.protectedWords);
for (const group of table.groups) {
	if (!group.canonical || !Array.isArray(group.variants) || !group.variants.length)
		throw new Error('Ungültige Schreibvariantentabelle.');
	for (const word of [group.canonical, ...group.variants]) {
		if (!/^[\p{Ll}]+(?:-[\p{Ll}]+)*$/u.test(word) || protectedWords.has(word))
			throw new Error('Unzulässige Schreibvariante: ' + word);
		const existing = equivalents.get(word);
		if (existing && existing !== group.canonical)
			throw new Error('Mehrdeutige Schreibvariante: ' + word);
		equivalents.set(word, group.canonical);
	}
}
for (const [word, canonical] of equivalents)
	if (equivalents.get(canonical) !== canonical)
		throw new Error('Verkettete Schreibvariante: ' + word);

const capitalize = (word) => word[0].toLocaleUpperCase('de') + word.slice(1);
function spellingForm(raw) {
	const lower = raw.toLocaleLowerCase('de');
	const target = equivalents.get(lower);
	if (!target) return raw;
	if (raw === lower) return target;
	if (raw === capitalize(lower) || raw === lower.split('-').map(capitalize).join('-'))
		return capitalize(target);
	if (/^[\p{Lu}-]+$/u.test(raw)) return target.toLocaleUpperCase('de');
	return raw; // Unexpected mixed case and identifiers remain literal.
}

export function tokenizeDiff(text) {
	const lexer =
		/https?:\/\/[^\s<>"„“”«»]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|[\p{L}_][\p{L}\p{M}\p{N}_-]*(?:\.[\p{L}\p{M}\p{N}_-]+)+|[\p{L}_][\p{L}\p{M}\p{N}_]*(?:-[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)*|\p{N}+(?:[.,]\p{N}+)*|\s+|[\s\S]/uy;
	const tokens = [];
	let offset = 0,
		lineStart = true;
	const quotes = [];
	while (offset < text.length) {
		if (lineStart && !quotes.length) {
			const marker = text
				.slice(offset)
				.match(/^(?:\(([1-9]\d{0,3}[a-z]?)\)|([1-9]\d{0,3}[a-z]?)\))(?=[\t ]+(?:\p{L}|[„"«]))/u);
			if (marker) {
				tokens.push({
					raw: marker[0],
					key: 'paragraph:' + (marker[1] ?? marker[2]),
					kind: 'marker'
				});
				offset += marker[0].length;
				lineStart = false;
				continue;
			}
		}
		lexer.lastIndex = offset;
		const match = lexer.exec(text);
		if (!match) throw new Error('Nicht lesbares Zeichen im Gesetzestext bei Position ' + offset);
		const raw = match[0];
		const word = /^\p{L}[\p{L}\p{M}]*(?:-\p{L}[\p{L}\p{M}]*)*$/u.test(raw);
		const number = /^\p{N}+(?:[.,]\p{N}+)*$/u.test(raw);
		const kind = word ? 'word' : number ? 'number' : /^\s+$/u.test(raw) ? 'space' : 'literal';
		const canonical = word && !quotes.length ? spellingForm(raw) : raw;
		tokens.push({ raw, key: kind + ':' + canonical, kind });
		if (raw === '"') {
			if (quotes.at(-1) === '"') quotes.pop();
			else quotes.push('"');
		} else if (raw === '„') quotes.push('“');
		else if (raw === '«') quotes.push('»');
		else if (raw === '“') {
			if (quotes.at(-1) === '“') quotes.pop();
			else quotes.push('”');
		} else if (raw === '”' || raw === '»') {
			if (quotes.at(-1) === raw) quotes.pop();
		}
		if (kind === 'space') {
			if (raw.includes('\n')) lineStart = /\n[\t ]*$/.test(raw);
		} else lineStart = false;
		offset += raw.length;
	}
	return tokens;
}
