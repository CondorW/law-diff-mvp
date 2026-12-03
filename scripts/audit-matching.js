import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, atomicWrite, loadRegistry } from './lib/pipeline.js';
import { sourceJobs } from './lib/sources.js';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
	const database = await readJson(path.join(root, 'static/laws.json'));
	const cases = await readJson(path.join(root, 'config/matching-benchmark.json'));
	const manifest = await readJson(path.join(root, '.law-data/manifest.json'));
	const registry = await loadRegistry(root);
	const results = [];
	for (const c of cases) {
		const law = database.find((l) => l.id === c.lawId);
		const row = law?.paragraphs.find((p) => c.atKeys.every((k) => p.keysAt?.includes(k)));
		const actual = row?.keysLi ?? [];
		const pass =
			Boolean(row) &&
			(!c.expectedLi ||
				JSON.stringify([...actual].sort()) === JSON.stringify([...c.expectedLi].sort())) &&
			(!c.forbiddenLi || !actual.some((k) => c.forbiddenLi.includes(k))) &&
			(!c.status || row.match.status === c.status);
		results.push({
			...c,
			pass,
			actualLi: actual,
			status: row?.match.status ?? 'missing',
			note: row?.match.note ?? null
		});
	}
	const conservation = [];
	for (const config of registry)
		for (const jurisdiction of ['at', 'li']) {
			const expected = [];
			for (const job of sourceJobs(config).filter((j) => j.jurisdiction === jurisdiction)) {
				const entry = manifest.sources[job.key];
				if (!entry || !/^[a-f0-9]{64}$/.test(entry.snapshotHash))
					throw new Error('Ungültige Snapshot-Referenz.');
				const snapshot = await readJson(
					path.join(root, '.law-data/snapshots', entry.snapshotHash + '.json')
				);
				expected.push(...snapshot.provisions.map((p) => p.key));
			}
			const actual = database
				.find((l) => l.id === config.id)
				.paragraphs.flatMap((p) => p[jurisdiction === 'at' ? 'keysAt' : 'keysLi']);
			conservation.push({
				lawId: config.id,
				jurisdiction,
				expected: expected.length,
				actual: actual.length,
				pass:
					actual.length === new Set(actual).size &&
					JSON.stringify([...actual].sort()) === JSON.stringify([...expected].sort())
			});
		}
	const family = database
		.find((l) => l.id === 'ABGB')
		.paragraphs.filter((p) =>
			p.keysAt.some(
				(k) => /^par:/.test(k) && parseInt(k.slice(4)) >= 44 && parseInt(k.slice(4)) <= 284
			)
		);
	const familySummary = Object.fromEntries(
		['source_checked', 'candidate', 'unmatched', 'review_required', 'stale'].map((status) => [
			status,
			family.filter((p) => p.match.status === status).length
		])
	);
	const report = {
		generatedAt: new Date().toISOString(),
		purpose:
			'Regressions- und Vollständigkeitsprüfung; keine juristische Freigabe oder allgemeine Genauigkeitsgarantie',
		checks: results,
		conservation,
		familySummary,
		familyReview: family.map((p) => ({
			at: p.referencesAt,
			li: p.referencesLi,
			status: p.match.status,
			note: p.match.note,
			candidates: p.match.candidates
		}))
	};
	await atomicWrite(
		path.join(root, 'static/matching-audit.json'),
		JSON.stringify(report, null, 2) + '\n'
	);
	const failures = [...results, ...conservation].filter((r) => !r.pass);
	console.log(
		`${results.length - failures.filter((r) => 'id' in r).length}/${results.length} gezielte Zuordnungsprüfungen bestanden.`
	);
	for (const r of results)
		console.log(`${r.pass ? 'OK' : 'FEHLER'} ${r.id}: ${r.actualLi.join(', ') || r.status}`);
	console.log(
		`Vollständigkeit: ${conservation.filter((c) => c.pass).length}/${conservation.length} Rechtsordnungs-/Gesetzeskorpora vollständig, ohne doppelte Bestimmungen.`
	);
	console.log('Familienrecht (AT ABGB 44–284), Vergleichszeilen:', JSON.stringify(familySummary));
	if (failures.length) process.exitCode = 1;
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
