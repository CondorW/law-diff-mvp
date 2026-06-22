export const prerender = true;

// Kein 'import' mehr! Wir laden die Datei zur Laufzeit / Build-Zeit
export async function load({ fetch }) {
    // SvelteKit fängt diesen Aufruf beim Build-Prozess ab und liest die Datei 
    // extrem speichereffizient aus dem static-Ordner.
    const response = await fetch('/laws.json');
    
    if (!response.ok) {
        throw new Error('Gesetzes-Datenbank konnte nicht geladen werden.');
    }

    const database = await response.json();

    return {
        database
    };
}