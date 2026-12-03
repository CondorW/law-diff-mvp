import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { parseProvisions, hash, PARSER_VERSION } from './provisions.js';
import { compareLaw } from './comparison.js';
import { validateSourceUrl } from './firecrawl.js';
import { sourceJobs, provisionUrl } from './sources.js';

export async function readJson(file, fallback = undefined) {
	try {
		return JSON.parse(await fs.readFile(file, 'utf8'));
	} catch (error) {
		if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
		throw error;
	}
}

export async function atomicWrite(file, content) {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const tmp = `${file}.${randomUUID()}.tmp`;
	try {
		await fs.writeFile(tmp, content);
		await fs.rename(tmp, file);
	} finally {
		await fs.rm(tmp, { force: true });
	}
}

export async function loadRegistry(root) {
	const registry = await readJson(path.join(root, 'config/laws.json'));
	const ids = new Set();
	if (!Array.isArray(registry) || !registry.length) throw new Error('Leeres Quellenregister.');
	for (const law of registry) {
		if (
			!/^[A-Za-z][A-Za-z0-9-]*$/.test(law.id) ||
			ids.has(law.id) ||
			!law.title ||
			!['id', 'lexical', 'hybrid'].includes(law.matchStrategy)
		)
			throw new Error('Ungültiges Quellenregister.');
		ids.add(law.id);

		const jobKeys = new Set();
		for (const { source, jurisdiction, key } of sourceJobs(law)) {
			if (jobKeys.has(key)) throw new Error('Doppelte Quellkennung.');
			jobKeys.add(key);
			if (source.namespace && !/^[A-Za-z][A-Za-z0-9-]*$/.test(source.namespace))
				throw new Error('Ungültige zusätzliche Quellkennung.');
			validateSourceUrl(source?.url, jurisdiction);
			if (!Number.isInteger(source.minProvisions) || source.minProvisions < 1)
				throw new Error(`Mindestumfang fehlt: ${key}`);
			if (source.legacyFile && path.basename(source.legacyFile) !== source.legacyFile)
				throw new Error('Ungültiger lokaler Quellpfad.');
		}
	}
	return registry;
}

const manifestPath = (root) => path.join(root, '.law-data/manifest.json');
const snapshotPath = (root, digest) => {
	if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('Ungültige Snapshot-Referenz.');
	return path.join(root, '.law-data/snapshots', `${digest}.json`);
};

async function sourceSnapshot(
	root,
	config,
	jurisdiction,
	entry,
	source = config.sources[jurisdiction]
) {
	if (entry && (entry.url !== source.url || entry.parserVersion !== PARSER_VERSION)) {
		throw new Error(
			`Quellkonfiguration geändert: ${config.id}/${jurisdiction}. data:update bzw. data:reparse ausführen.`
		);
	}
	if (entry && entry.url === source.url && entry.parserVersion === PARSER_VERSION) {
		return readJson(snapshotPath(root, entry.snapshotHash));
	}
	if (!source.legacyFile)
		throw new Error(
			`Kein lokaler Snapshot für ${config.id}/${jurisdiction}. Zuerst npm run data:update ausführen.`
		);
	const html = await fs.readFile(path.join(root, 'data-raw', source.legacyFile), 'utf8');
	return { ...parseProvisions(html, jurisdiction, source), fetchedAt: null, origin: 'legacy' };
}

export function changesBetween(previous, next) {
	const before = new Map((previous?.provisions ?? []).map((p) => [p.key, p.hash]));
	const after = new Map(next.provisions.map((p) => [p.key, p.hash]));
	return {
		added: [...after.keys()].filter((key) => !before.has(key)),
		modified: [...after.keys()].filter(
			(key) => before.has(key) && before.get(key) !== after.get(key)
		),
		removed: [...before.keys()].filter((key) => !after.has(key))
	};
}

async function assemble(root, registry, manifest, pending = new Map()) {
	const previous = await readJson(path.join(root, 'static/laws.json'), []);
	const correspondences = await readJson(path.join(root, 'config/correspondences.json'), []);
	const result = [];
	for (const config of registry) {
		const collected = { at: [], li: [] };
		const sources = {};
		for (const { source, jurisdiction, key } of sourceJobs(config)) {
			const entry = manifest.sources[key];
			const snapshot =
				pending.get(key) ?? (await sourceSnapshot(root, config, jurisdiction, entry, source));
			const summary = {
				id: source.id ?? config.id,
				url: source.url,
				fetchedAt: snapshot.fetchedAt,
				asOf: entry?.asOf ?? snapshot.asOf,
				checkedAt: entry?.checkedAt ?? null,
				origin: snapshot.origin,
				provisionCount: snapshot.provisions.length,
				snapshotHash: entry?.snapshotHash ?? null
			};
			if (source.namespace) {
				sources[jurisdiction].additional ??= [];
				sources[jurisdiction].additional.push(summary);
				sources[jurisdiction].provisionCount += summary.provisionCount;
			} else sources[jurisdiction] = summary;
			collected[jurisdiction].push(
				...snapshot.provisions.map((p) => ({
					...p,
					sourceId: source.id ?? config.id,
					sourceUrl: provisionUrl(source, p, summary.asOf)
				}))
			);
		}
		const law = compareLaw(
			{ ...config, correspondences },
			collected.at,
			collected.li,
			previous.find((p) => p.id === config.id)
		);
		result.push({ ...law, sources });
	}
	return result;
}

export async function buildLocalDatabase(root) {
	const release = await acquireLock(root, new Date());
	try {
		const registry = await loadRegistry(root);
		const manifest = await readJson(manifestPath(root), { sources: {} });
		const database = await assemble(root, registry, manifest);
		await atomicWrite(path.join(root, 'static/laws.json'), JSON.stringify(database));
		return database;
	} finally {
		await release();
	}
}

async function acquireLock(root, now) {
	const dataRoot = path.join(root, '.law-data');
	await fs.mkdir(dataRoot, { recursive: true });
	let lock;
	try {
		lock = await fs.open(path.join(dataRoot, 'update.lock'), 'wx');
	} catch (error) {
		if (error.code === 'EEXIST')
			throw new Error('Eine Datenaktualisierung läuft bereits (.law-data/update.lock).', {
				cause: error
			});
		throw error;
	}
	try {
		await lock.writeFile(JSON.stringify({ pid: process.pid, startedAt: now.toISOString() }));
	} catch (error) {
		await lock.close();
		await fs.rm(path.join(dataRoot, 'update.lock'), { force: true });
		throw error;
	}
	return async () => {
		await lock.close();
		await fs.rm(path.join(dataRoot, 'update.lock'), { force: true });
	};
}

export async function refreshDatabase({
	root,
	registry,
	scrape,
	now = new Date(),
	ttlMs = 86400000,
	force = false,
	reparse = false,
	lawIds = [],
	dryRun = false,
	log = console.log
}) {
	const dataRoot = path.join(root, '.law-data');
	const configs = registry ?? (await loadRegistry(root));
	for (const id of lawIds)
		if (!configs.some((c) => c.id === id)) throw new Error(`Unbekanntes Gesetz: ${id}`);
	if (!Number.isFinite(ttlMs) || ttlMs < 0) throw new Error('Ungültiges Prüfintervall.');
	const jobs = configs.filter((c) => !lawIds.length || lawIds.includes(c.id)).flatMap(sourceJobs);
	const release = await acquireLock(root, now);
	try {
		const manifest = await readJson(manifestPath(root), { version: 1, sources: {} });
		const nextManifest = structuredClone(manifest);
		const pending = new Map();
		const report = [];
		for (const job of jobs) {
			const { jurisdiction, key, source } = job;
			validateSourceUrl(source.url, jurisdiction);
			const before = manifest.sources[key];
			const age = now.getTime() - Date.parse(before?.checkedAt);
			const due =
				reparse ||
				force ||
				!before ||
				before.url !== source.url ||
				before.parserVersion !== PARSER_VERSION ||
				!Number.isFinite(age) ||
				age < 0 ||
				age >= ttlMs;
			if (!due) {
				report.push({ key, status: 'cached' });
				continue;
			}
			if (dryRun) {
				report.push({ key, status: 'due', url: source.url });
				continue;
			}
			log(`Prüfe ${key} …`);
			if (reparse && (!before || before.url !== source.url))
				throw new Error(`Kein passendes Quellarchiv für ${key}; data:update ausführen.`);
			const { html, warning } = reparse
				? {
						html: gunzipSync(
							await fs.readFile(path.join(dataRoot, 'raw', `${before.rawHash}.html.gz`))
						).toString('utf8'),
						warning: false
					}
				: await scrape(source.url);
			if (warning)
				throw new Error(`Firecrawl meldet eine Warnung für ${key}; Quelle vor Übernahme prüfen.`);
			const parsed = parseProvisions(html, jurisdiction, source);
			const previous =
				before && before.url === source.url
					? await readJson(snapshotPath(root, before.snapshotHash))
					: null;
			if (previous && parsed.provisions.length < previous.provisions.length * 0.9)
				throw new Error(
					`Umfang von ${key} um mehr als 10 % gefallen; manuelle Quellenprüfung erforderlich.`
				);
			const contentHash = hash(JSON.stringify([PARSER_VERSION, parsed.provisions]));
			const unchanged = before?.contentHash === contentHash && before.url === source.url;
			const snapshot = unchanged
				? previous
				: {
						...parsed,
						fetchedAt: reparse ? previous.fetchedAt : now.toISOString(),
						origin: 'firecrawl',
						url: source.url
					};
			const snapshotHash = unchanged ? before.snapshotHash : hash(JSON.stringify(snapshot));
			const delta = changesBetween(previous, parsed);
			nextManifest.sources[key] = {
				url: source.url,
				checkedAt: reparse ? before.checkedAt : now.toISOString(),
				asOf: parsed.asOf,
				snapshotHash,
				contentHash,
				rawHash: hash(html),
				parserVersion: PARSER_VERSION,
				changes: delta
			};
			pending.set(key, snapshot);
			// Immutable artifacts may remain if a later source fails validation.
			await atomicWrite(snapshotPath(root, snapshotHash), JSON.stringify(snapshot));
			await atomicWrite(path.join(dataRoot, 'raw', `${hash(html)}.html.gz`), gzipSync(html));
			report.push({
				key,
				status: unchanged ? 'unchanged' : 'updated',
				provisions: parsed.provisions.length,
				changes: delta
			});
		}
		if (dryRun) return report;
		// Complete all parsing and comparisons before changing the public dataset.
		const database = await assemble(root, configs, nextManifest, pending);
		await atomicWrite(manifestPath(root), JSON.stringify(nextManifest, null, 2) + '\n');
		await atomicWrite(path.join(root, 'static/laws.json'), JSON.stringify(database));
		return report;
	} finally {
		await release();
	}
}
