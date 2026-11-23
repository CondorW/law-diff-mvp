import type { Law } from '$lib/laws';
import type { PageLoad } from './$types';

export const prerender = true;

// Kein 'import' mehr! Wir laden die Datei zur Laufzeit / Build-Zeit
export const load: PageLoad = async ({ fetch }) => {
	// SvelteKit fängt diesen Aufruf beim Build-Prozess ab und liest die Datei
	// extrem speichereffizient aus dem static-Ordner.
	const response = await fetch('/laws.json');

	if (!response.ok) {
		throw new Error('Gesetzes-Datenbank konnte nicht geladen werden.');
	}

	const database: Law[] = await response.json();
	if (!Array.isArray(database) || database.length === 0) {
		throw new Error('Die Gesetzes-Datenbank enthält keine Gesetze.');
	}

	return {
		database
	};
};
