import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';

const AT_FILE = path.join(process.cwd(), 'data-raw', 'at_abgb.txt');
const LI_FILE = path.join(process.cwd(), 'data-raw', 'li_abgb.txt');
const OUTPUT_FILE = path.join(process.cwd(), 'src/lib/data/laws.json');

function cleanText(text) {
    if (!text) return '';
    return text
        .replace(/\s+/g, ' ') 
        .replace(/\[\d+\]/g, '') 
        .trim();
}

function parseAustria() {
    console.log('Parsing Austria (RIS)...');
    if (!fs.existsSync(AT_FILE)) {
        console.warn(`❌ Fehlt: ${AT_FILE}.`);
        return new Map();
    }

    const html = fs.readFileSync(AT_FILE, 'utf-8');
    const $ = cheerio.load(html);
    const data = new Map();

    $('.documentContent').each((_, el) => {
        const rawId = $(el).find('h2.onlyScreenreader').text();
        const idMatch = rawId.match(/§\s*(\d+[a-z]?)/i);
        
        if (!idMatch) return;
        const id = idMatch[1];
        
        // Der Fix: Wenn wir diesen Paragraphen schon haben (echtes ABGB), 
        // ignorieren wir alle späteren Duplikate (Schlussbestimmungen).
        if (data.has(id)) return;

        let title = `§ ${id}`;
        const ueberschrift = $(el).find('.UeberschrPara').first().text().trim();
        if (ueberschrift) {
            title += ' ' + ueberschrift;
        }

        let text = '';
        $(el).find('.Abs, .Abs_small_indent, .AufzaehlungE1').each((_, p) => {
            $(p).find('.sr-only').remove();
            text += $(p).text().trim() + ' ';
        });

        if (text.length > 5) {
            data.set(id, { id: `para-${id}`, title, textAt: cleanText(text) });
        }
    });

    console.log(`✓ ${data.size} österreichische Paragraphen extrahiert.`);
    return data;
}

function parseLiechtenstein() {
    console.log('Parsing Liechtenstein (Lilex)...');
    if (!fs.existsSync(LI_FILE)) {
        console.warn(`❌ Fehlt: ${LI_FILE}.`);
        return new Map();
    }

    const html = fs.readFileSync(LI_FILE, 'utf-8');
    const $ = cheerio.load(html);
    const data = new Map();

    $('.art').each((_, el) => {
        const anchor = $(el).find('a[name^="par:"]');
        if (!anchor.length) return;

        const id = anchor.attr('name').replace('par:', '');
        
        $(el).find('sup').remove();

        let text = '';
        $(el).find('.abs').each((_, p) => {
            text += $(p).text().trim() + ' ';
        });

        if (text.length >= 2) {
            data.set(id, { textLi: cleanText(text) });
        }
    });

    console.log(`✓ ${data.size} liechtensteinische Paragraphen extrahiert.`);
    return data;
}

function buildPipeline() {
    try {
        const atData = parseAustria();
        const liData = parseLiechtenstein();
        const mergedLaws = [];

        for (const [id, atEntry] of atData.entries()) {
            const liEntry = liData.get(id);
            
            mergedLaws.push({
                id: atEntry.id,
                title: atEntry.title,
                textAt: atEntry.textAt,
                textLi: liEntry ? liEntry.textLi : '[Kein Äquivalent im FL Datensatz gefunden]'
            });
        }

        fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(mergedLaws, null, 2));
        
        console.log(`\n🚀 Pipeline erfolgreich. ${mergedLaws.length} Paragraphen in ${OUTPUT_FILE} geschrieben.`);

    } catch (error) {
        console.error('\n❌ Fehler in der ETL-Pipeline:', error);
        process.exit(1);
    }
}

buildPipeline();