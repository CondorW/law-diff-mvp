// Candidate retrieval only. Scores describe textual evidence, never legal equivalence.
const STOP = new Set(
	'aber alle als also am an auch auf aus bei bis das dass dem den der des die dies diese dieser dieses durch ein eine einem einen einer eines er es für hat haben im in ist mit nach oder sind so sowie über um und vom von vor werden wird zu zum zur'.split(
		' '
	)
);
export const isRepealed = (text) =>
	/^(?:\(?Anm\.?\s*:?\s*)?(?:aufgehoben|gegenstandslos|entfällt|ausser kraft|außer kraft)\b/i.test(
		text.trim()
	) && text.trim().length < 180;

function tokens(text) {
	const plain = text
		.toLocaleLowerCase('de')
		.normalize('NFC')
		.replace(/ß/g, 'ss')
		.replace(/\((?:bgbl|lgbl)[^)]*\)/g, ' ')
		.replace(
			/§{1,2}\s*\d+[a-z]*(?:\s*(?:,|und|bis|–|-)\s*\d+[a-z]*)*(?:\s*(?:Abs\.?|Z(?:iff)?\.?)\s*\d+[a-z]*)?/gi,
			' '
		)
		.replace(/th/g, 't')
		.replace(/bey/g, 'bei')
		.replace(/sey/g, 'sei');
	return (plain.match(/[\p{L}]+/gu) ?? [])
		.filter((w) => w.length > 2 && !STOP.has(w))
		.map((w) => (w.length > 5 ? w.replace(/(?:ern|en|em|es|er|e|n|s)$/, '') : w));
}
const vector = (text) => {
	const map = new Map();
	for (const w of tokens(text)) map.set(w, (map.get(w) ?? 0) + 1);
	return map;
};
const heading = (p) =>
	(p.title ?? '').replace(
		/^(?:[A-Za-z]+\s+)?(?:§{1,2}|Art\.)\s*\d+[a-z]*(?:\s+(?:bis|und)\s+\d+[a-z]*)?\s*[–-]?\s*/i,
		''
	);
function overlap(a, b) {
	let common = 0;
	for (const w of a.keys()) if (b.has(w)) common++;
	return common;
}

export function rankCandidates(at, li) {
	const all = [...at, ...li];
	const vectors = all.map((p) => vector(p.text));
	const signatures = all.map((p) => tokens(p.text).join(' '));
	const repealed = all.map((p) => isRepealed(p.text));
	const frequency = new Map();
	for (const v of vectors) for (const w of v.keys()) frequency.set(w, (frequency.get(w) ?? 0) + 1);
	const weight = (w) => 1 + Math.log((all.length + 1) / ((frequency.get(w) ?? 0) + 1));
	const weighted = (v) => {
		const result = new Map();
		for (const [w, c] of v) result.set(w, Math.sqrt(c) * weight(w));
		return result;
	};
	const weightedVectors = vectors.map(weighted);
	const magnitude = (a) => {
		let n = 0;
		for (const c of a.values()) n += c * c;
		return n;
	};
	const magnitudes = weightedVectors.map(magnitude);
	const cos = (a, b, an = magnitude(a), bn = magnitude(b)) => {
		let dot = 0;
		if (a.size > b.size) [a, b] = [b, a];
		for (const [w, c] of a) dot += c * (b.get(w) ?? 0);
		return an && bn ? dot / Math.sqrt(an * bn) : 0;
	};
	const headings = all.map((p) => vector(heading(p)));
	const result = new Map();
	const reverse = new Map();
	for (let ai = 0; ai < at.length; ai++) {
		const a = at[ai];
		if (repealed[ai]) {
			result.set(a.key, []);
			continue;
		}
		const ranked = [];
		for (let bi = 0; bi < li.length; bi++) {
			const b = li[bi];
			if (repealed[at.length + bi]) continue;
			const index = at.length + bi;
			const shared = overlap(vectors[ai], vectors[index]);
			if (!shared) continue;
			const bodyScore = cos(
				weightedVectors[ai],
				weightedVectors[index],
				magnitudes[ai],
				magnitudes[index]
			);
			const titleScore = cos(headings[ai], headings[index]);
			const exact = signatures[ai] === signatures[index];
			let score = bodyScore;
			if (headings[ai].size && headings[index].size)
				score = titleScore === 0 ? score * 0.82 : Math.min(1, 0.9 * score + 0.1 * titleScore);
			// Number is a weak tie-breaker only after independent content evidence.
			if (a.key === b.key && bodyScore >= 0.55) score = Math.min(1, score + 0.02);
			if (exact && vectors[ai].size >= 3) score = 1;
			ranked.push({ other: b, score, bodyScore, titleScore, shared, exact });
			if (score >= 0.6) {
				const r = reverse.get(b.key) ?? [];
				r.push({ key: a.key, score });
				r.sort((x, y) => y.score - x.score || x.key.localeCompare(y.key));
				reverse.set(b.key, r.slice(0, 2));
			}
		}
		ranked.sort((a, b) => b.score - a.score || a.other.key.localeCompare(b.other.key));
		result.set(a.key, ranked.slice(0, 5));
	}
	result.reverse = reverse;
	return result;
}

export function selectMatches(at, li, rankings) {
	const reverse = rankings.reverse;
	const matches = new Map();
	for (const a of at) {
		const candidates = rankings.get(a.key) ?? [];
		const best = candidates[0];
		if (!best) continue;
		const back = reverse.get(best.other.key);
		const margin = best.score - (candidates[1]?.score ?? 0);
		if (
			best.shared >= 3 &&
			best.score >= 0.74 &&
			margin >= 0.06 &&
			back?.[0].key === a.key &&
			back[0].score - (back[1]?.score ?? 0) >= 0.06
		)
			matches.set(a.key, { ...best, method: 'hybrid' });
	}
	return matches;
}
