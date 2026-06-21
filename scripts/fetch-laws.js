import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import DiffMatchPatch from 'diff-match-patch';

const OUTPUT_FILE = path.join(process.cwd(), 'src/lib/data/laws.json');

const LAWS_CONFIG = [
    { id: 'ABGB', title: 'Allgemeines bürgerliches Gesetzbuch', at: 'at_abgb.txt', li: 'li_abgb.txt' },
    { id: 'ZPO', title: 'Zivilprozessordnung', at: 'at_zpo.txt', li: 'li_zpo.txt' },
    { id: 'StPO', title: 'Strafprozessordnung', at: 'at_stpo.txt', li: 'li_stpo.txt' }
];

function cleanText(text) {
    if (!text) return '';
    return text.replace(/\s+/g, ' ').replace(/\[\d+\]/g, '').trim();
}

function normalizeForDiff(text) {
    return text.replace(/ß/g, 'ss').replace(/\bC(?!h|H)/g, 'K').replace(/(?<![sS])c(?!h|k)/g, 'k');
}

function parseAustria(filePath, lawId) {
    if (!fs.existsSync(filePath)) return new Map();
    const $ = cheerio.load(fs.readFileSync(filePath, 'utf-8'));
    const data = new Map();

    $('.documentContent').each((_, el) => {
        const textContainer = $(el).find('h3').filter(function() {
            return $(this).text().trim() === 'Text';
        }).parent();
        
        if (!textContainer.length) return;

        const rawId = $(el).find('h2.onlyScreenreader').text();
        const idMatch = rawId.match(/§\s*(\d+[a-z]?)/i);
        if (!idMatch) return;
        
        const id = idMatch[1];
        if (data.has(id)) return; 

        let title = `§ ${id}`;
        const ueberschrift = textContainer.find('.UeberschrPara, .UeberschrArt').first().text().trim();
        if (ueberschrift) title += ' ' + ueberschrift;

        let text = '';
        textContainer.find('.Abs, .Abs_small_indent, .AufzaehlungE1').each((_, p) => {
            $(p).find('.sr-only').remove();
            text += $(p).text().trim() + ' ';
        });

        if (text.length > 5) {
            data.set(id, { id: `para-${id}`, title, textAt: cleanText(text) });
        }
    });
    return data;
}

function parseLiechtenstein(filePath, lawId) {
    if (!fs.existsSync(filePath)) return new Map();
    const $ = cheerio.load(fs.readFileSync(filePath, 'utf-8'));
    const data = new Map();

    const elements = $('.art, .norm, .law-article');
    const prefixCounts = { par: 0, art: 0, norm: 0 };

    // Phase 1: Scouting - Finde das dominante Präfix des Hauptgesetzes
    elements.each((_, el) => {
        const anchor = $(el).find('a[name]').first();
        if (!anchor.length) return;
        
        const match = anchor.attr('name').match(/^(par|art|norm):(\d+[a-z]?)/i);
        if (match) {
            const prefix = match[1].toLowerCase();
            if (prefixCounts[prefix] !== undefined) prefixCounts[prefix]++;
        }
    });

    let dominantPrefix = Object.keys(prefixCounts).reduce((a, b) => prefixCounts[a] > prefixCounts[b] ? a : b);
    console.log(`  [LI-Scout] ${lawId}: Dominantes Präfix ist '${dominantPrefix}' (par: ${prefixCounts.par}, art: ${prefixCounts.art}, norm: ${prefixCounts.norm})`);

    // Phase 2: Filtering & Extraction - Ignoriere Anhänge/Einführungsgesetze
    elements.each((_, el) => {
        const anchor = $(el).find('a[name]').first();
        if (!anchor.length) return;
        
        const match = anchor.attr('name').match(/^(par|art|norm):(\d+[a-z]?)/i);
        if (!match) return;
        
        const prefix = match[1].toLowerCase();
        const id = match[2];

        // Strict Isolation: Überspringe alles, was nicht zum Hauptgesetz gehört
        if (prefix !== dominantPrefix) return;

        $(el).find('sup').remove();

        let text = '';
        $(el).find('.abs, .content').each((_, p) => text += $(p).text().trim() + ' ');

        // Kein Überschreiben zulassen, falls innerhalb des dominanten Präfixes noch Duplikate auftauchen
        if (text.length >= 2 && !data.has(id)) {
            data.set(id, { textLi: cleanText(text) });
        }
    });
    return data;
}

function buildPipeline() {
    try {
        const fullDatabase = [];
        const dmp = new DiffMatchPatch();

        console.log('🚀 Starte ETL-Pipeline & Diff-Precomputation...');

        for (const config of LAWS_CONFIG) {
            const atData = parseAustria(path.join(process.cwd(), 'data-raw', config.at), config.id);
            const liData = parseLiechtenstein(path.join(process.cwd(), 'data-raw', config.li), config.id);
            const processedParagraphs = [];

            for (const [id, atEntry] of atData.entries()) {
                const liEntry = liData.get(id);
                const textAt = atEntry.textAt;
                const textLi = liEntry ? liEntry.textLi : '[Kein Äquivalent im FL Datensatz]';

                const diffs = dmp.diff_main(normalizeForDiff(textAt), normalizeForDiff(textLi));
                dmp.diff_cleanupSemantic(diffs);

                let diffHtml = '';
                let addedWords = 0, deletedWords = 0;

                diffs.forEach(([operation, text]) => {
                    const wc = text.trim() ? text.trim().split(/\s+/).length : 0;
                    if (operation === 0) diffHtml += `<span>${text}</span>`;
                    else if (operation === -1) {
                        deletedWords += wc;
                        diffHtml += `<del class="text-red-300 line-through decoration-red-200/50 transition-all duration-300 group-hover:text-red-600 group-hover:decoration-red-400">${text}</del>`;
                    } else if (operation === 1) {
                        addedWords += wc;
                        diffHtml += `<ins class="bg-green-50 text-green-900 border-b-[2px] border-green-400 no-underline font-medium">${text}</ins>`;
                    }
                });

                processedParagraphs.push({
                    id: atEntry.id,
                    title: atEntry.title,
                    textAt, textLi, diffHtml,
                    stats: { addedWords, deletedWords, isIdentical: addedWords === 0 && deletedWords === 0 }
                });
            }

            fullDatabase.push({ id: config.id, title: config.title, paragraphs: processedParagraphs });
            console.log(`✓ ${config.id} verarbeitet (${processedParagraphs.length} Paragraphen zusammengeführt).`);
        }

        fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(fullDatabase));
        console.log(`\n✅ Pipeline abgeschlossen. Daten in ${OUTPUT_FILE} gespeichert.`);
    } catch (error) {
        console.error('\n❌ Fehler:', error);
        process.exit(1);
    }
}

buildPipeline();