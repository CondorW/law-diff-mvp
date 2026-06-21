import lawsData from 'lib/data/laws.json';
import DiffMatchPatch from 'diff-match-patch';

export const prerender = true;

interface LawDefinition {
    id: string;
    title: string;
    textAt: string;
    textLi: string;
}

export function load() {
    const dmp = new DiffMatchPatch();
    
    // Typsicheres Casting des importierten JSON
    const typedLaws = lawsData as LawDefinition[];
    
    const processedLaws = typedLaws.map(law => {
        const diffs = dmp.diff_main(law.textAt, law.textLi);
        dmp.diff_cleanupSemantic(diffs);

        let htmlAt = '';
        let htmlLi = '';

        diffs.forEach(([operation, text]) => {
            if (operation === 0) {
                htmlAt += text;
                htmlLi += text;
            } else if (operation === -1) {
                htmlAt += `<del class="bg-red-200 text-red-900 no-underline px-1 rounded">${text}</del>`;
            } else if (operation === 1) {
                htmlLi += `<ins class="bg-green-200 text-green-900 no-underline px-1 rounded">${text}</ins>`;
            }
        });

        return {
            id: law.id,
            title: law.title,
            htmlAt,
            htmlLi
        };
    });

    return {
        laws: processedLaws
    };
}