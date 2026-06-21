import lawsData from '$lib/data/laws.json';
import DiffMatchPatch from 'diff-match-patch';

export const prerender = true;

interface LawDefinition {
    id: string;
    title: string;
    textAt: string;
    textLi: string;
}

function normalizeForDiff(text: string): string {
    return text
        .replace(/ß/g, 'ss')
        .replace(/\bC(?!h|H)/g, 'K')
        .replace(/(?<![sS])c(?!h|k)/g, 'k');
}

export function load() {
    const dmp = new DiffMatchPatch();
    const typedLaws = lawsData as LawDefinition[];
    
    const processedLaws = typedLaws.map(law => {
        const normAt = normalizeForDiff(law.textAt);
        const normLi = normalizeForDiff(law.textLi);

        const diffs = dmp.diff_main(normAt, normLi);
        dmp.diff_cleanupSemantic(diffs);

        let diffHtml = '';
        let addedWords = 0;
        let deletedWords = 0;

        diffs.forEach(([operation, text]) => {
            // Grober Word-Count für die Delta-Badges
            const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

            if (operation === 0) {
                diffHtml += `<span>${text}</span>`;
            } else if (operation === -1) {
                deletedWords += wordCount;
                // Innovation: Ghost Deletion - Kein Layout-Shift, stark ausgeblichen, wird bei Hover auf dem Parent sichtbar
                diffHtml += `<del class="text-red-300 line-through decoration-red-200/50 transition-all duration-300 group-hover:text-red-600 group-hover:decoration-red-400">${text}</del>`;
            } else if (operation === 1) {
                addedWords += wordCount;
                // Innovation: Seamless Insertion - Subtiler Hintergrund, starke Bottom-Border für Lesbarkeit ohne Jitter
                diffHtml += `<ins class="bg-green-50 text-green-900 border-b-[2px] border-green-400 no-underline font-medium">${text}</ins>`;
            }
        });

        const isIdentical = addedWords === 0 && deletedWords === 0;

        return {
            id: law.id,
            title: law.title,
            textAt: law.textAt,
            textLi: law.textLi,
            diffHtml,
            stats: { addedWords, deletedWords, isIdentical }
        };
    });

    return {
        laws: processedLaws
    };
}