export interface LawSource {
	id?: string;
	url: string;
	fetchedAt: string | null;
	checkedAt: string | null;
	asOf: string | null;
	origin: 'legacy' | 'firecrawl';
	provisionCount: number;
	snapshotHash: string | null;
	additional?: LawSource[];
}
export interface SourceReference {
	key: string;
	title: string;
	url: string | null;
	hash: string;
}
export interface MatchCandidate {
	key: string;
	title: string;
	score: number;
	url: string | null;
}
export interface LawParagraph {
	id: string;
	titleAt: string;
	titleLi: string;
	textAt: string;
	textLi: string;
	diffHtml: string;
	stats: {
		addedWords: number;
		deletedWords: number;
		isIdentical: boolean;
		isOriginalIdentical: boolean;
		ignoredSpellingVariants: number;
		ignoredParagraphMarkers: number;
	};
	match: {
		status: 'candidate' | 'unmatched' | 'source_checked' | 'review_required' | 'stale';
		method: 'hybrid' | 'source_checked' | null;
		score: number | null;
		relation: string | null;
		note: string | null;
		evidenceId: string | null;
		checkedAt: string | null;
		sources: string[];
		candidates: MatchCandidate[];
	};
	keyAt: string | null;
	keyLi: string | null;
	keysAt: string[];
	keysLi: string[];
	referencesAt: SourceReference[];
	referencesLi: SourceReference[];
}
export interface Law {
	id: string;
	title: string;
	paragraphs: LawParagraph[];
	sources: { at: LawSource; li: LawSource };
}
