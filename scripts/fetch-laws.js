import { fileURLToPath } from 'node:url';
import { buildLocalDatabase } from './lib/pipeline.js';

const root = fileURLToPath(new URL('../', import.meta.url));
try {
	const database = await buildLocalDatabase(root);
	console.log(
		`Lokaler Datenstand erstellt: ${database.length} Gesetze, ${database.reduce((sum, law) => sum + law.paragraphs.length, 0)} Vergleichszeilen. Keine API-Aufrufe.`
	);
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
