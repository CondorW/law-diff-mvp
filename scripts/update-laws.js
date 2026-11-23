import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { createFirecrawlClient } from './lib/firecrawl.js';
import { refreshDatabase } from './lib/pipeline.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function build() {
	return new Promise((resolve, reject) => {
		const child = spawn('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
		child.once('error', reject);
		child.once('exit', (code) =>
			code === 0 ? resolve() : reject(new Error(`Build fehlgeschlagen (${code}).`))
		);
	});
}

try {
	const { values } = parseArgs({
		options: {
			force: { type: 'boolean', default: false },
			reparse: { type: 'boolean', default: false },
			'dry-run': { type: 'boolean', default: false },
			law: { type: 'string', multiple: true },
			'ttl-hours': { type: 'string', default: '24' },
			watch: { type: 'boolean', default: false },
			build: { type: 'boolean', default: false }
		}
	});
	const ttlMs = Number(values['ttl-hours']) * 3600000;
	if (!Number.isFinite(ttlMs) || ttlMs < 0 || (values.watch && ttlMs < 60000))
		throw new Error('Ungültiges Prüfintervall (Watch: mindestens eine Minute).');
	if (values.watch && values['dry-run'])
		throw new Error('--watch und --dry-run sind nicht kombinierbar.');
	const scrape =
		values['dry-run'] || values.reparse
			? undefined
			: createFirecrawlClient({ apiKey: process.env.FIRECRAWL_API_KEY });
	do {
		const report = await refreshDatabase({
			root,
			scrape,
			ttlMs,
			force: values.force,
			reparse: values.reparse,
			lawIds: values.law,
			dryRun: values['dry-run']
		});
		for (const item of report)
			console.log(
				`${item.key}: ${item.status}${item.provisions ? ` (${item.provisions} Bestimmungen; +${item.changes.added.length} / ~${item.changes.modified.length} / -${item.changes.removed.length})` : ''}`
			);
		console.log('LLM-Tokenverbrauch der Verarbeitung: 0 (deterministisches Parsing und Diffing).');
		if (values.build && !values['dry-run']) await build();
		if (values.watch) await sleep(ttlMs);
	} while (values.watch);
} catch (error) {
	console.error(
		error.message?.replaceAll(process.env.FIRECRAWL_API_KEY ?? '\0', '[REDACTED]') ??
			'Aktualisierung fehlgeschlagen.'
	);
	process.exitCode = 1;
}
