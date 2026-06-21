import lawsData from '$lib/data/laws.json';
export const prerender = true;

// Wir laden die JSON-Datei direkt, ohne jegliche CPU-intensive Bearbeitung
export function load() {
    return {
        database: lawsData
    };
}