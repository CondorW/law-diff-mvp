import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseProvisions, hash } from '../lib/provisions.js';
import { compareLaw, diffTexts } from '../lib/comparison.js';
import { refreshDatabase, readJson, buildLocalDatabase } from '../lib/pipeline.js';
import { createFirecrawlClient, validateSourceUrl } from '../lib/firecrawl.js';
import { load } from 'cheerio';

const atHtml = (body, n = '1') =>
	`<div class="documentContent"><h2 class="onlyScreenreader">§ ${n}</h2><div><h3>Text</h3><div class="contentBlock"><h4 class="UeberschrPara">Titel</h4>${body}</div></div></div>`;
const liHtml = (body, n = '1') =>
	`<div class="art"><a name="par:${n}"></a>§ ${n}<div class="sacht">Titel</div>${body}</div>`;
const provision = (number, text) => ({
	key: `par:${number}`,
	number,
	title: `§ ${number}`,
	text,
	hash: hash(text)
});
const longText =
	'Das Gericht hat die Parteien vor seiner Entscheidung über den Antrag im Verfahren persönlich anzuhören.';

test('RIS retains nested lists, tables, superscripts and bracketed numbers once', () => {
	const html = atHtml(
		'<div class="Abs">(1)<span class="sr-only">Absatz eins</span>Fläche m<sup>2</sup> [12]<div class="ZifferE1">a) Erster Punkt</div></div><table><tr><td>Schwelle</td><td>100</td></tr></table>',
		'12aa'
	);
	const p = parseProvisions(html, 'at').provisions[0];
	assert.equal(p.key, 'par:12aa');
	assert.match(p.text, /\(1\)Fläche m2 \[12\]/);
	assert.equal(p.text.match(/Erster Punkt/g).length, 1);
	assert.match(p.text, /Schwelle 100/);
	assert.doesNotMatch(p.text, /Absatz eins|Titel/);
});

test('LI removes actual footnotes but retains nested text and scientific superscripts', () => {
	const html =
		liHtml(
			'<a href="#fn1" name="fr1"><sup>1</sup></a><div class="abs">1) Fläche m<sup>2</sup><div class="lit">a) Punkt [7]</div></div>'
		) + '<div class="art"><a name="art:1"></a><div class="abs">Anhang</div></div>';
	const ps = parseProvisions(html, 'li').provisions;
	assert.equal(ps.length, 1);
	assert.match(ps[0].text, /1\) Fläche m2/);
	assert.equal(ps[0].text.match(/Punkt/g).length, 1);
	assert.match(ps[0].text, /\[7\]/);
	assert.doesNotMatch(ps[0].text, /Titel|Anhang|§/);
});

test('bad source structures fail closed', () => {
	assert.throws(() => parseProvisions('<h1>Access denied</h1>', 'at'), /Unvollständige Quelle/);
	assert.throws(
		() => parseProvisions(atHtml('<p>Text</p>') + atHtml('<p>Anderer Text</p>'), 'at'),
		/Doppelte Bestimmung/
	);
	assert.throws(() => parseProvisions(liHtml(''), 'li'), /Leerer Gesetzestext/);
	assert.throws(
		() => parseProvisions(atHtml('<p>Text</p>'), 'at', { minProvisions: 20 }),
		/Unvollständige Quelle/
	);
});

test('word diff suppresses approved spelling while retaining numbers and HTML safety', () => {
	const diff = diffTexts(
		'Straße 100 <script>alert(1)</script>',
		'Strasse 101 <img src=x onerror=alert(1)>'
	);
	assert.equal(diff.stats.isIdentical, false);
	assert.ok(diff.stats.addedWords > 0);
	assert.ok(diff.stats.deletedWords > 0);
	assert.equal(diff.stats.ignoredSpellingVariants, 1);
	assert.doesNotMatch(diff.diffHtml, /<del[^>]*>Straße<\/del>/);
	assert.match(diff.diffHtml, /Strasse/);
	assert.match(diff.diffHtml, /&lt;/);
	const html = load(diff.diffHtml);
	assert.equal(html('script, img').length, 0);
	assert.doesNotMatch(diff.diffHtml, /<script>|<img/);
	assert.equal(diffTexts('gleicher Text', 'gleicher Text').stats.isIdentical, true);
});

test('unmatched provisions from BOTH jurisdictions stay visible without placeholder diffs', () => {
	const law = compareLaw(
		{ id: 'X', title: 'X', matchStrategy: 'id' },
		[provision('1', 'Nur AT')],
		[provision('2', 'Nur LI')]
	);
	assert.equal(law.paragraphs.length, 2);
	assert.equal(law.paragraphs[0].textLi, '');
	assert.equal(law.paragraphs[1].textAt, '');
	assert.equal(law.paragraphs[1].textLi, 'Nur LI');
	assert.equal(law.paragraphs[0].stats.addedWords, 0);
	assert.equal(law.paragraphs[1].stats.deletedWords, 0);
});

test('unique renumbered provision is a lexical suggestion, never a legal equivalence claim', () => {
	const law = compareLaw(
		{ id: 'X', title: 'X', matchStrategy: 'lexical' },
		[provision('1', longText)],
		[provision('99', longText)]
	);
	assert.equal(law.paragraphs.length, 1);
	assert.equal(law.paragraphs[0].keyLi, 'par:99');
	assert.equal(law.paragraphs[0].match.status, 'candidate');
	assert.equal(law.paragraphs[0].match.score, 1);
});

test('ambiguous and short boilerplate is not forced into a pairing', () => {
	const at = [provision('1', longText), provision('2', longText), provision('3', 'Aufgehoben')];
	const li = [provision('5', longText), provision('6', 'Aufgehoben')];
	for (const input of [at, [...at].reverse()]) {
		const law = compareLaw({ id: 'X', title: 'X', matchStrategy: 'lexical' }, input, li);
		assert.equal(law.paragraphs.length, 5);
		assert.ok(law.paragraphs.every((p) => p.match.status === 'unmatched'));
	}
});

test('official unpinned legal source URLs only', () => {
	assert.doesNotThrow(() =>
		validateSourceUrl('https://www.gesetze.li/konso/html/1988037000', 'li')
	);
	for (const url of [
		'http://127.0.0.1/',
		'https://www.gesetze.li.evil.test/konso/html/123',
		'https://www.gesetze.li/konso/html/123?version=2'
	])
		assert.throws(() => validateSourceUrl(url, 'li'));
});

const registry = [
	{
		id: 'X',
		title: 'Testgesetz',
		matchStrategy: 'id',
		sources: {
			at: {
				url: 'https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=1',
				minProvisions: 1
			},
			li: { url: 'https://www.gesetze.li/konso/html/123', minProvisions: 1 }
		}
	}
];
async function temp(t) {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'law-diff-test-'));
	t.after(() => fs.rm(root, { recursive: true, force: true }));
	return root;
}

test('incremental refresh: TTL avoids requests, unchanged snapshots reused, changed paragraphs tracked', async (t) => {
	const root = await temp(t);
	let requests = 0;
	let modified = false;
	const scrape = async (url) => {
		requests++;
		return {
			html: url.includes('ris.bka')
				? atHtml('<p>Frist: 10 Tage.</p>')
				: liHtml(`<div class="abs">Frist: ${modified ? 20 : 10} Tage.</div>`)
		};
	};
	const run = (extra = {}) =>
		refreshDatabase({
			root,
			registry,
			scrape,
			now: new Date('2026-11-23T10:00:00Z'),
			log: () => {},
			...extra
		});
	await run();
	assert.equal(requests, 2);
	const first = await readJson(path.join(root, '.law-data/manifest.json'));
	const cached = await run();
	assert.equal(requests, 2);
	assert.ok(cached.every((r) => r.status === 'cached'));
	const same = await run({ force: true });
	assert.ok(same.every((r) => r.status === 'unchanged'));
	const sameManifest = await readJson(path.join(root, '.law-data/manifest.json'));
	assert.equal(sameManifest.sources['X-li'].snapshotHash, first.sources['X-li'].snapshotHash);
	modified = true;
	const changed = await run({ force: true });
	assert.deepEqual(changed.find((r) => r.key === 'X-li').changes.modified, ['par:1']);
	const output = await readJson(path.join(root, 'static/laws.json'));
	const changedRow = output[0].paragraphs.find((p) => p.keyLi === 'par:1');
	assert.match(changedRow.textLi, /20 Tage/);
	assert.equal(changedRow.stats.isIdentical, false);
});

test('partial remote failure preserves the public dataset and source manifest', async (t) => {
	const root = await temp(t);
	const good = (url) =>
		Promise.resolve({
			html: url.includes('ris.bka')
				? atHtml('<p>Original</p>')
				: liHtml('<div class="abs">Original</div>')
		});
	await refreshDatabase({ root, registry, scrape: good, log: () => {} });
	const dataset = await fs.readFile(path.join(root, 'static/laws.json'), 'utf8');
	const manifest = await fs.readFile(path.join(root, '.law-data/manifest.json'), 'utf8');
	await assert.rejects(
		refreshDatabase({
			root,
			registry,
			force: true,
			log: () => {},
			scrape: async (url) => {
				if (url.includes('gesetze.li')) throw new Error('Netzwerkfehler');
				return { html: atHtml('<p>Geänderte Quelle</p>') };
			}
		}),
		/Netzwerkfehler/
	);
	assert.equal(await fs.readFile(path.join(root, 'static/laws.json'), 'utf8'), dataset);
	assert.equal(await fs.readFile(path.join(root, '.law-data/manifest.json'), 'utf8'), manifest);
	await assert.rejects(fs.stat(path.join(root, '.law-data/update.lock')), { code: 'ENOENT' });
});

test('dry run never calls Firecrawl and concurrent updaters are refused', async (t) => {
	const root = await temp(t);
	const report = await refreshDatabase({
		root,
		registry,
		dryRun: true,
		scrape: () => assert.fail('unexpected request')
	});
	assert.equal(report.length, 2);
	await fs.writeFile(path.join(root, '.law-data/update.lock'), 'active');
	await assert.rejects(refreshDatabase({ root, registry, dryRun: true }), /läuft bereits/);
});

test('Firecrawl uses no LLM extraction and retries throttling, never invalid credentials', async () => {
	let attempts = 0;
	const scrape = createFirecrawlClient({
		apiKey: 'test-secret',
		wait: async () => {},
		fetchImpl: async (url, options) => {
			assert.equal(url, 'https://api.firecrawl.dev/v2/scrape');
			const body = JSON.parse(options.body);
			assert.deepEqual(body.formats, ['rawHtml']);
			assert.equal(body.maxAge, 0);
			attempts++;
			return attempts === 1
				? new Response('', { status: 429 })
				: Response.json({
						success: true,
						data: { rawHtml: '<p>Text</p>', metadata: { statusCode: 200 } }
					});
		}
	});
	assert.equal((await scrape(registry[0].sources.li.url)).html, '<p>Text</p>');
	assert.equal(attempts, 2);
	let invalidAttempts = 0;
	const invalid = createFirecrawlClient({
		apiKey: 'test-secret',
		fetchImpl: async () => {
			invalidAttempts++;
			return new Response('bad key', { status: 401 });
		}
	});
	await assert.rejects(invalid('https://www.gesetze.li/konso/html/123'), /HTTP 401/);
	assert.equal(invalidAttempts, 1);
});

test('LI collective repeal ranges remain separate source provisions', () => {
	const html =
		liHtml('<div class="abs">Aufgehoben</div>', '29 bis 32') +
		liHtml('<div class="abs">Aufgehoben</div>', '34 und 35');
	const provisions = parseProvisions(html, 'li').provisions;
	assert.equal(provisions.length, 2);
	assert.equal(provisions[0].key, 'par:29 bis 32');
	assert.equal(provisions[0].text, 'Aufgehoben');
	assert.equal(provisions[1].text, 'Aufgehoben');
});

test('offline reparse uses the archive without renewing the remote check date', async (t) => {
	const root = await temp(t);
	const scrape = async (url) => ({
		html: url.includes('ris.bka')
			? atHtml('<p>Archivierter Text</p>')
			: liHtml('<div class="abs">Archivierter Text</div>')
	});
	const firstDate = new Date('2026-11-23T10:00:00Z');
	await refreshDatabase({ root, registry, scrape, now: firstDate, log: () => {} });
	await refreshDatabase({
		root,
		registry,
		reparse: true,
		now: new Date('2026-11-24T10:00:00Z'),
		scrape: () => assert.fail('unexpected request'),
		log: () => {}
	});
	const manifest = await readJson(path.join(root, '.law-data/manifest.json'));
	assert.equal(manifest.sources['X-li'].checkedAt, firstDate.toISOString());
});

test('RIS separates structural paragraph labels and reports heading-only amendments', () => {
	const html = atHtml('<div class="Abs"><span class="Absatzzahl">(1)</span>Eine Pflicht.</div>');
	const p = parseProvisions(html, 'at').provisions[0];
	assert.equal(p.text, '(1) Eine Pflicht.');
	const renamed = parseProvisions(html.replace('>Titel<', '>Neuer Titel<'), 'at').provisions[0];
	assert.equal(renamed.text, p.text);
	assert.notEqual(renamed.hash, p.hash);
	assert.throws(
		() => parseProvisions(atHtml('<p>Pflicht</p>', '???'), 'at'),
		/Unbekannte Paragraphenbezeichnung/
	);
});

test('large unexplained source shrinkage never replaces the working dataset', async (t) => {
	const root = await temp(t);
	let truncated = false;
	const scrape = async (url) => ({
		html: Array.from({ length: truncated ? 1 : 12 }, (_, i) =>
			url.includes('ris.bka')
				? atHtml('<p>Gesetzestext</p>', String(i + 1))
				: liHtml('<div class="abs">Gesetzestext</div>', String(i + 1))
		).join('')
	});
	await refreshDatabase({ root, registry, scrape, log: () => {} });
	const before = await fs.readFile(path.join(root, 'static/laws.json'), 'utf8');
	truncated = true;
	await assert.rejects(
		refreshDatabase({ root, registry, scrape, force: true, log: () => {} }),
		/mehr als 10 %/
	);
	assert.equal(await fs.readFile(path.join(root, 'static/laws.json'), 'utf8'), before);
});

test('offline rebuild respects the same writer lock as remote refresh', async (t) => {
	const root = await temp(t);
	await fs.mkdir(path.join(root, '.law-data'));
	await fs.writeFile(path.join(root, '.law-data/update.lock'), 'active');
	await assert.rejects(buildLocalDatabase(root), /läuft bereits/);
});

test('related LI article source is collected under its own namespace and refreshed atomically', async (t) => {
	const root = await temp(t);
	const extended = structuredClone(registry);
	extended[0].sources.li.additional = [
		{
			id: 'EheG',
			title: 'Ehegesetz',
			url: 'https://www.gesetze.li/konso/html/1974020000',
			kind: 'art',
			minProvisions: 1
		}
	];
	let requests = 0;
	await refreshDatabase({
		root,
		registry: extended,
		log: () => {},
		scrape: async (url) => {
			requests++;
			return {
				html: url.includes('1974020000')
					? '<div class="art"><a name="art:1"></a>Art. 1<div class="sacht">Wesen der Ehe</div><div class="abs">Die Ehe ist eine durch Vertrag begründete Gemeinschaft zweier Menschen.</div></div>'
					: url.includes('ris.bka')
						? atHtml('<p>Ein Gesetzestext.</p>')
						: liHtml('<div class="abs">Ein Gesetzestext.</div>')
			};
		}
	});
	const db = await readJson(path.join(root, 'static/laws.json'));
	assert.equal(requests, 3);
	assert.equal(db[0].sources.li.provisionCount, 2);
	assert.ok(db[0].paragraphs.some((p) => p.keysLi.includes('EheG/art:1')));
	assert.equal(db[0].sources.li.additional[0].id, 'EheG');
});
