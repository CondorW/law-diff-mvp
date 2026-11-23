import DiffMatchPatch from 'diff-match-patch';
import { hash } from './provisions.js';

export const COMPARISON_VERSION = 1;
const escapeHtml = (text) =>
	text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

// Multiset overlap of whole words. Orthographic folding is ONLY used for candidate retrieval.
function words(text) {
	return (
		text
			.toLocaleLowerCase('de')
			.replace(/ß/g, 'ss')
			.match(/[\p{L}\p{N}]+/gu) ?? []
	);
}

function vector(text) {
	const result = new Map();
	for (const word of words(text)) result.set(word, (result.get(word) ?? 0) + 1);
	return result;
}

function similarity(a, b) {
	let common = 0;
	let total = 0;
	for (const [word, count] of a) {
		total += count;
		common += Math.min(count, b.get(word) ?? 0);
	}
	for (const count of b.values()) total += count;
	return total ? (2 * common) / total : 0;
}

export function diffTexts(textAt, textLi) {
	const dmp = new DiffMatchPatch();
	// Diff whole words (including their whitespace), preserving exact source spelling.
	const tokens = [
		...new Set(
			[...textAt.matchAll(/\s+|[^\s]+/gu), ...textLi.matchAll(/\s+|[^\s]+/gu)].map((m) => m[0])
		)
	];
	if (tokens.length > 60000) throw new Error('Bestimmung überschreitet das sichere Diff-Limit.');
	const ids = new Map(tokens.map((token, i) => [token, String.fromCharCode(i + 1)]));
	const encode = (text) =>
		(text.match(/\s+|[^\s]+/gu) ?? []).map((token) => ids.get(token)).join('');
	const diffs = dmp.diff_main(encode(textAt), encode(textLi), false);
	let addedWords = 0;
	let deletedWords = 0;
	const diffHtml = diffs
		.map(([op, encoded]) => {
			const text = encoded
				.split('')
				.map((char) => tokens[char.charCodeAt(0) - 1])
				.join('');
			const count = (text.match(/\S+/gu) ?? []).length;
			const safe = escapeHtml(text);
			if (op === -1) {
				deletedWords += count;
				return `<del class="text-red-300 line-through decoration-red-200/50 transition-all duration-300 group-hover:text-red-600 group-hover:decoration-red-400">${safe}</del>`;
			}
			if (op === 1) {
				addedWords += count;
				return `<ins class="bg-green-50 text-green-900 border-b-[2px] border-green-400 no-underline font-medium">${safe}</ins>`;
			}
			return `<span>${safe}</span>`;
		})
		.join('');
	return { diffHtml, stats: { addedWords, deletedWords, isIdentical: textAt === textLi } };
}

function pairProvisions(at, li, strategy) {
	const matches = new Map();
	if (strategy === 'id') {
		const byKey = new Map(li.map((p) => [p.key, p]));
		for (const p of at) {
			const other = byKey.get(p.key);
			if (other) matches.set(p.key, { other, method: 'number', score: null });
		}
		return matches;
	}
	if (strategy !== 'lexical') throw new Error(`Unbekannte Zuordnungsstrategie: ${strategy}`);
	const eligibleLi = li.filter((p) => words(p.text).length >= 12);
	const vectors = eligibleLi.map((p) => vector(p.text));
	const reverse = new Map();
	const forward = new Map();
	for (const p of at) {
		const v = vector(p.text);
		// Very short boilerplate and repeal markers cannot establish an equivalence.
		if (words(p.text).length < 12) continue;
		const candidates = eligibleLi
			.map((other, i) => ({ other, score: similarity(v, vectors[i]) }))
			.sort((a, b) => b.score - a.score || a.other.key.localeCompare(b.other.key));
		const best = candidates[0];
		for (const c of candidates) {
			const previous = reverse.get(c.other.key) ?? [];
			previous.push({ key: p.key, score: c.score });
			previous.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
			reverse.set(c.other.key, previous.slice(0, 2));
		}
		if (!best || best.score < 0.65 || best.score - (candidates[1]?.score ?? 0) < 0.08) continue;
		forward.set(p.key, best);
	}
	for (const [key, candidate] of forward) {
		const back = reverse.get(candidate.other.key);
		if (back?.[0].key === key && back[0].score - (back[1]?.score ?? 0) >= 0.08) {
			matches.set(key, { ...candidate, method: 'lexical' });
		}
	}
	return matches;
}

export function compareLaw(config, at, li, previous = null) {
	const comparisonHash = hash(JSON.stringify([COMPARISON_VERSION, config.matchStrategy, at, li]));
	if (previous?.comparisonHash === comparisonHash) {
		return { id: config.id, title: config.title, paragraphs: previous.paragraphs, comparisonHash };
	}
	const matches = pairProvisions(at, li, config.matchStrategy);
	const usedLi = new Set();
	const previousRows = new Map((previous?.paragraphs ?? []).map((p) => [p.id, p]));
	const paragraphs = [];
	const add = (a, b, match) => {
		const id = a ? `at-${a.number}` : `li-${b.number}`;
		const textAt = a?.text ?? '';
		const textLi = b?.text ?? '';
		const inputHash = hash(JSON.stringify([COMPARISON_VERSION, a?.hash, b?.hash, match]));
		const cached = previousRows.get(id);
		const diff =
			cached?.inputHash === inputHash
				? { diffHtml: cached.diffHtml, stats: cached.stats }
				: diffTexts(textAt, textLi);
		paragraphs.push({
			id,
			titleAt: a?.title ?? 'Nicht zugeordnet in AT',
			titleLi: b?.title ?? 'Nicht zugeordnet in LI',
			textAt,
			textLi,
			...diff,
			inputHash,
			match: {
				status: a && b ? 'candidate' : 'unmatched',
				method: match?.method ?? null,
				score: match?.score ?? null
			},
			keyAt: a?.key ?? null,
			keyLi: b?.key ?? null
		});
	};
	for (const a of at) {
		const match = matches.get(a.key);
		if (match) usedLi.add(match.other.key);
		add(a, match?.other, match);
	}
	for (const b of li) if (!usedLi.has(b.key)) add(null, b, null);
	return { id: config.id, title: config.title, paragraphs, comparisonHash };
}
