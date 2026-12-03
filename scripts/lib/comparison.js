import DiffMatchPatch from 'diff-match-patch';
import { hash } from './provisions.js';
import { rankCandidates, selectMatches } from './matching.js';
import { resolveEvidence } from './evidence.js';

export const COMPARISON_VERSION = 4;
const escapeHtml = (text) =>
	text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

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

export function compareLaw(config, at, li, previous = null) {
	const rules = config.correspondences ?? [];
	const comparisonHash = hash(
		JSON.stringify([COMPARISON_VERSION, config.matchStrategy, at, li, rules])
	);
	if (previous?.comparisonHash === comparisonHash)
		return { id: config.id, title: config.title, paragraphs: previous.paragraphs, comparisonHash };
	if (!['id', 'lexical', 'hybrid'].includes(config.matchStrategy))
		throw new Error('Unbekannte Zuordnungsstrategie.');
	const evidence = resolveEvidence(config.id, at, li, rules);
	const availableAt = at.filter((p) => !evidence.reservedAt.has(p.key));
	const availableLi = li.filter((p) => !evidence.reservedLi.has(p.key));
	const rankings = rankCandidates(availableAt, availableLi);
	const matches = selectMatches(availableAt, availableLi, rankings);
	const groups = new Map(evidence.groups.flatMap((g) => g.at.map((p) => [p.key, g])));
	const usedAt = new Set();
	const usedLi = new Set();
	const paragraphs = [];
	const previousRows = new Map((previous?.paragraphs ?? []).map((p) => [p.id, p]));
	const joined = (ps) =>
		ps.length === 1 ? ps[0].text : ps.map((p) => p.title + '\n' + p.text).join('\n\n');
	const references = (ps) =>
		ps.map((p) => ({ key: p.key, title: p.title, url: p.sourceUrl ?? null, hash: p.hash }));
	const add = (left, right, match = {}) => {
		const a = left[0],
			b = right[0];
		const id = a
			? `at-${a.key.replace(/[^a-z0-9]+/gi, '-')}`
			: `li-${b.key.replace(/[^a-z0-9]+/gi, '-')}`;
		for (const p of left) usedAt.add(p.key);
		for (const p of right) usedLi.add(p.key);
		const textAt = joined(left),
			textLi = joined(right);
		const inputHash = hash(JSON.stringify([COMPARISON_VERSION, textAt, textLi]));
		const old = previousRows.get(id);
		const diff =
			left.length && right.length
				? old?.inputHash === inputHash
					? { diffHtml: old.diffHtml, stats: old.stats }
					: diffTexts(textAt, textLi)
				: { diffHtml: '', stats: { addedWords: 0, deletedWords: 0, isIdentical: false } };
		const candidates = (a ? (rankings.get(a.key) ?? []) : [])
			.filter((c) => c.score >= 0.32)
			.slice(0, 3)
			.map((c) => ({
				key: c.other.key,
				title: c.other.title,
				score: Math.round(c.score * 1000) / 1000,
				url: c.other.sourceUrl ?? null
			}));
		paragraphs.push({
			id,
			titleAt: left.map((p) => p.title).join(' + ') || 'Nicht zugeordnet in AT',
			titleLi: right.map((p) => p.title).join(' + ') || 'Nicht zugeordnet in LI',
			textAt,
			textLi,
			...diff,
			inputHash,
			keyAt: a?.key ?? null,
			keyLi: b?.key ?? null,
			keysAt: left.map((p) => p.key),
			keysLi: right.map((p) => p.key),
			referencesAt: references(left),
			referencesLi: references(right),
			match: {
				status: match.status ?? (a && b ? 'candidate' : 'unmatched'),
				method: match.method ?? null,
				score: match.score ?? null,
				relation: match.relation ?? null,
				note: match.note ?? null,
				evidenceId: match.evidenceId ?? null,
				checkedAt: match.checkedAt ?? null,
				sources: match.sources ?? [],
				candidates: a && !b ? candidates : []
			}
		});
	};
	for (const a of at) {
		if (usedAt.has(a.key)) continue;
		const group = groups.get(a.key);
		if (group) {
			add(group.at, group.li, group);
			continue;
		}
		const match = matches.get(a.key);
		add([a], match ? [match.other] : [], evidence.notices.get(a.key) ?? match ?? {});
	}
	for (const b of li) if (!usedLi.has(b.key)) add([], [b]);
	// Conservation invariant: a provision must never disappear or occur in two comparisons.
	if (usedAt.size !== at.length || usedLi.size !== li.length)
		throw new Error('Zuordnung verletzt die Vollständigkeit der Quelldaten.');
	return { id: config.id, title: config.title, paragraphs, comparisonHash };
}
