export interface LawSource {
	url: string;
	fetchedAt: string | null;
	checkedAt: string | null;
	asOf: string | null;
	origin: 'legacy' | 'firecrawl';
	provisionCount: number;
	snapshotHash: string | null;
}

export interface LawParagraph {
	id: string;
	titleAt: string;
	titleLi: string;
	textAt: string;
	textLi: string;
	diffHtml: string;
	stats: { addedWords: number; deletedWords: number; isIdentical: boolean };
	match: {
		status: 'candidate' | 'unmatched';
		method: 'number' | 'lexical' | null;
		score: number | null;
	};
	keyAt: string | null;
	keyLi: string | null;
}

export interface Law {
	id: string;
	title: string;
	paragraphs: LawParagraph[];
	sources: { at: LawSource; li: LawSource };
}
