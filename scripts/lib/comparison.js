import DiffMatchPatch from 'diff-match-patch';
import { hash } from './provisions.js';
import { rankCandidates, selectMatches } from './matching.js';
import { resolveEvidence } from './evidence.js';
import { tokenizeDiff, DIFF_RULES_HASH } from './diff-normalization.js';

export const COMPARISON_VERSION = 5;
const escapeHtml = (text) =>
	text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

export function diffTexts(textAt, textLi) {
	const left = tokenizeDiff(textAt),
		right = tokenizeDiff(textLi);
	const keys = [...new Set([...left, ...right].map((token) => token.key))];
	if (keys.length > 60000) throw new Error('Bestimmung überschreitet das sichere Diff-Limit.');
	const ids = new Map(keys.map((key, i) => [key, String.fromCharCode(i + 1)]));
	const encode = (tokens) => tokens.map((token) => ids.get(token.key)).join('');
	const dmp = new DiffMatchPatch();
	const diffs = dmp.diff_main(encode(left), encode(right), false);
	let ai = 0,
		bi = 0,
		addedWords = 0,
		deletedWords = 0,
		ignoredSpellingVariants = 0,
		ignoredParagraphMarkers = 0;
	let hasDifference = false;
	const countWords = (tokens) =>
		tokens.filter((t) => ['word', 'number', 'marker'].includes(t.kind)).length;
	const diffHtml = diffs
		.map(([op, encoded]) => {
			const length = encoded.length;
			if (op === 0) {
				const a = left.slice(ai, ai + length),
					b = right.slice(bi, bi + length);
				for (let i = 0; i < length; i++)
					if (a[i].raw !== b[i].raw) {
						if (a[i].kind === 'marker') ignoredParagraphMarkers++;
						else if (a[i].kind === 'word') ignoredSpellingVariants++;
					}
				ai += length;
				bi += length;
				// Keep the LI original in neutral segments. Both full originals remain in their columns.
				return '<span>' + escapeHtml(b.map((t) => t.raw).join('')) + '</span>';
			}
			hasDifference = true;
			if (op === -1) {
				const removed = left.slice(ai, ai + length);
				ai += length;
				deletedWords += countWords(removed);
				return (
					'<del class="text-red-300 line-through decoration-red-200/50 transition-all duration-300 group-hover:text-red-600 group-hover:decoration-red-400">' +
					escapeHtml(removed.map((t) => t.raw).join('')) +
					'</del>'
				);
			}
			const added = right.slice(bi, bi + length);
			bi += length;
			addedWords += countWords(added);
			return (
				'<ins class="bg-green-50 text-green-900 border-b-[2px] border-green-400 no-underline font-medium">' +
				escapeHtml(added.map((t) => t.raw).join('')) +
				'</ins>'
			);
		})
		.join('');
	if (ai !== left.length || bi !== right.length)
		throw new Error('Diff hat nicht alle Quellzeichen verarbeitet.');
	return {
		diffHtml,
		stats: {
			addedWords,
			deletedWords,
			isIdentical: !hasDifference,
			isOriginalIdentical: textAt === textLi,
			ignoredSpellingVariants,
			ignoredParagraphMarkers
		}
	};
}

export function compareLaw(config, at, li, previous = null) {
	const rules = config.correspondences ?? [];
	const comparisonHash = hash(
		JSON.stringify([COMPARISON_VERSION, DIFF_RULES_HASH, config.matchStrategy, at, li, rules])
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
		const inputHash = hash(JSON.stringify([COMPARISON_VERSION, DIFF_RULES_HASH, textAt, textLi]));
		const old = previousRows.get(id);
		const diff =
			left.length && right.length
				? old?.inputHash === inputHash
					? { diffHtml: old.diffHtml, stats: old.stats }
					: diffTexts(textAt, textLi)
				: {
						diffHtml: '',
						stats: {
							addedWords: 0,
							deletedWords: 0,
							isIdentical: false,
							isOriginalIdentical: false,
							ignoredSpellingVariants: 0,
							ignoredParagraphMarkers: 0
						}
					};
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
