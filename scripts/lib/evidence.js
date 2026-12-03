import { hash } from './provisions.js';

// Source-checked correspondences are not a legal approval. Any changed text invalidates them.
export const evidenceHash = (p) => hash(JSON.stringify([p.title, p.text]));
export function resolveEvidence(lawId, at, li, rules = []) {
	const aMap = new Map(at.map((p) => [p.key, p]));
	const bMap = new Map(li.map((p) => [p.key, p]));
	const groups = [];
	const reservedAt = new Set();
	const reservedLi = new Set();
	const notices = new Map();
	for (const rule of rules.filter((r) => r.lawId === lawId)) {
		if (
			!rule.id ||
			!Array.isArray(rule.at) ||
			!rule.at.length ||
			!Array.isArray(rule.li) ||
			!rule.note ||
			!rule.checkedAt ||
			!Array.isArray(rule.sources) ||
			!rule.sources.length
		)
			throw new Error('Unvollständiger Zuordnungsnachweis.');
		for (const [keys, set] of [
			[rule.at, reservedAt],
			[rule.li, reservedLi]
		])
			for (const key of keys) {
				if (set.has(key))
					throw new Error(`Widersprüchliche Zuordnungsnachweise: ${rule.id}/${key}`);
				set.add(key);
			}
		const left = rule.at.map((k) => aMap.get(k));
		const right = rule.li.map((k) => bMap.get(k));
		const changed =
			left.some((p, i) => !p || rule.hashes?.at?.[rule.at[i]] !== evidenceHash(p)) ||
			right.some((p, i) => !p || rule.hashes?.li?.[rule.li[i]] !== evidenceHash(p));
		if (changed) {
			for (const key of rule.at)
				notices.set(key, {
					status: 'stale',
					note: 'Quelltext oder Bestimmung geändert: Quellenprüfung dieser Zuordnung erneuern.',
					evidenceId: rule.id
				});
			continue;
		}
		if (!right.length) {
			for (const key of rule.at)
				notices.set(key, { status: 'review_required', note: rule.note, evidenceId: rule.id });
			continue;
		}
		groups.push({
			at: left,
			li: right,
			method: 'source_checked',
			score: null,
			status: 'source_checked',
			relation: rule.relation ?? 'partial',
			note: rule.note,
			evidenceId: rule.id,
			checkedAt: rule.checkedAt,
			sources: rule.sources
		});
	}
	return { groups, reservedAt, reservedLi, notices };
}
