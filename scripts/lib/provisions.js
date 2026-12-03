import * as cheerio from 'cheerio';
import { createHash } from 'node:crypto';

export const PARSER_VERSION = 4;
export const hash = (text) => createHash('sha256').update(text).digest('hex');

// Only typographic whitespace is normalized. Spelling, numbers and punctuation stay intact.
export function cleanText(text) {
	return text
		.normalize('NFC')
		.replace(/\r\n?/g, '\n')
		.replace(/\u00a0/g, ' ')
		.split('\n')
		.map((line) => line.replace(/[\t\f\v ]+/g, ' ').trim())
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function bodyText($, node) {
	const copy = node.clone();
	copy.find('script, style, .sr-only, h3, h4, h5, .sacht, .tit').remove();
	// Remove actual footnote links, never mathematical superscripts or all bracketed numbers.
	copy.find('a[href*="#fn"], a[name^="fr"]').remove();
	copy.find('.Absatzzahl').after(' ');
	copy.find('br').replaceWith('\n');
	copy.find('td, th').append(' ');
	copy.find('p, div, li, tr').prepend('\n').append('\n');
	return cleanText(copy.text());
}

function insert(result, number, title, text, anchor, kind = 'par', namespace = '') {
	const key = `${namespace ? namespace + '/' : ''}${kind}:${number}`;
	if (result.has(key)) throw new Error(`Doppelte Bestimmung ${key}; Quelle muss geprüft werden.`);
	if (!text) throw new Error(`Leerer Gesetzestext bei ${key}; Veröffentlichung abgebrochen.`);
	const cleanTitle = cleanText(title);
	result.set(key, {
		key,
		number,
		title: cleanTitle,
		text,
		anchor,
		hash: hash(JSON.stringify([cleanTitle, text]))
	});
}

export function parseProvisions(
	html,
	jurisdiction,
	{ minProvisions = 1, kind = 'par', namespace = '' } = {}
) {
	if (!['par', 'art'].includes(kind) || (jurisdiction === 'at' && kind !== 'par'))
		throw new Error('Nicht unterstützter Bestimmungstyp.');
	const $ = cheerio.load(html);
	const provisions = new Map();
	if (jurisdiction === 'at') {
		$('.documentContent').each((_, element) => {
			const node = $(element);
			const label = node.find('h2.onlyScreenreader').first().text();
			const match = label.match(/^\s*§\.?\s*(\d+[a-z]*)\.?\s*$/i);
			if (!match && /^\s*§/.test(label))
				throw new Error(`Unbekannte Paragraphenbezeichnung: ${label.trim()}`);
			// § 0 contains promulgation metadata; articles of amending acts are separate laws.
			if (!match || match[1] === '0') return;
			const container = node
				.find('h3')
				.filter((_, heading) => $(heading).text().trim() === 'Text')
				.parent()
				.first();
			if (!container.length) throw new Error(`Textcontainer fehlt: ${label.trim()}`);
			const number = match[1].toLowerCase();
			const heading = container.find('.UeberschrPara').first().clone();
			heading.find('.sr-only').remove();
			const caption = cleanText(heading.text());
			const title =
				caption && !/^§\.?\s*\d/.test(caption) ? `§ ${number} – ${caption}` : `§ ${number}`;
			insert(provisions, number, title, bodyText($, container), null);
		});
	} else if (jurisdiction === 'li') {
		$('.art, .norm, .law-article').each((_, element) => {
			const node = $(element);
			const anchor = node.find('a[name]').first().attr('name') ?? '';
			const match = anchor.match(new RegExp(`^${kind}:(.+)$`, 'i'));
			// Explicit namespace: do not silently mix annex articles into the principal statute.
			if (!match) return;
			const number = match[1].toLowerCase();
			if (!/^\d+[a-z]*(?:(?:\s+(?:bis|und)\s+|[-–])\d+[a-z]*)?$/i.test(number)) {
				throw new Error(`Unbekannte Paragraphenbezeichnung: ${anchor}`);
			}
			const captionNode = node.find('.sacht').first().clone();
			captionNode.find('a[href*="#fn"], a[name^="fr"]').remove();
			const caption = cleanText(captionNode.text());
			const labelPattern = number.replace(/\s+/g, '\\s+');
			const text = bodyText($, node)
				.replace(new RegExp(`^(?:§{1,2}|Art)\\.?\\s*${labelPattern}\\.?\\s*`, 'i'), '')
				.trim();
			insert(
				provisions,
				number,
				`${namespace ? namespace + ' ' : ''}${kind === 'art' ? 'Art.' : '§'} ${number}${caption ? ` – ${caption}` : ''}`,
				text,
				anchor,
				kind,
				namespace
			);
		});
	} else throw new Error(`Unbekannte Rechtsordnung: ${jurisdiction}`);

	if (provisions.size < minProvisions) {
		throw new Error(
			`Unvollständige Quelle (${jurisdiction}): ${provisions.size} statt mindestens ${minProvisions} Bestimmungen.`
		);
	}
	const dateMatch = $('title, h1')
		.text()
		.match(/Fassung vom (\d{2})\.(\d{2})\.(\d{4})/);
	const asOf = dateMatch ? `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}` : null;
	return { provisions: [...provisions.values()], asOf };
}
