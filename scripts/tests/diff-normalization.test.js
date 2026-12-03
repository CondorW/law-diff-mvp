import test from 'node:test';
import assert from 'node:assert/strict';
import { diffTexts } from '../lib/comparison.js';

const unchanged = (a, b) => {
	const result = diffTexts(a, b);
	assert.equal(result.stats.isIdentical, true);
	assert.equal(result.stats.addedWords, 0);
	assert.equal(result.stats.deletedWords, 0);
	assert.doesNotMatch(result.diffHtml, /<(?:del|ins)\b/);
	return result;
};
const changed = (a, b) => {
	const result = diffTexts(a, b);
	assert.equal(result.stats.isIdentical, false);
	assert.match(result.diffHtml, /<(?:del|ins)\b/);
	return result;
};

test('listed historical legal spellings are neutral while the LI spelling is rendered', () => {
	const result = unchanged(
		'Daß der Eigenthümer das Urtheil beurtheilen muß.',
		'Dass der Eigentümer das Urteil beurteilen muss.'
	);
	assert.equal(result.stats.ignoredSpellingVariants, 5);
	assert.equal(result.stats.isOriginalIdentical, false);
	assert.match(result.diffHtml, /Eigentümer/);
});
test('explicit AT/LI spelling variants do not create a textual amendment', () => {
	unchanged(
		'Die Maßnahme ist ausschließlich nach Maßgabe des Beschlusses zulässig.',
		'Die Massnahme ist ausschliesslich nach Massgabe des Beschlusses zulässig.'
	);
});
test('paragraph labels (1) and 1) align only with the same number at a paragraph start', () => {
	const result = unchanged(
		'(1) Die Frist beträgt 10 Tage.\n\n(2) Das Gericht entscheidet.',
		'1) Die Frist beträgt 10 Tage.\n\n2) Das Gericht entscheidet.'
	);
	assert.equal(result.stats.ignoredParagraphMarkers, 2);
});
test('only approved spelling is hidden in a mixed substantive and orthographic amendment', () => {
	const result = changed(
		'(1) Der Eigenthümer muß 10 Tage warten.',
		'1) Der Eigentümer muss 20 Tage warten.'
	);
	assert.equal(result.stats.ignoredSpellingVariants, 2);
	assert.equal(result.stats.ignoredParagraphMarkers, 1);
	assert.match(result.diffHtml, /<del[^>]*>10<\/del>/);
	assert.match(result.diffHtml, /<ins[^>]*>20<\/ins>/);
	assert.doesNotMatch(
		result.diffHtml,
		/<(?:del|ins)[^>]*>(?:Eigenthümer|Eigentümer|muß|muss|\(1\)|1\))<\//
	);
});
test('homographs and substantive legal terminology remain visible', () => {
	for (const pair of [
		['Maße', 'Masse'],
		['Buße', 'Busse'],
		['weiße', 'weisse'],
		['Sachwalter', 'Erwachsenenvertreter'],
		['Besitz', 'Eigentum'],
		['minderjährig', 'unmündig'],
		['mußte', 'müsste'],
		['verjährt', 'verwirkt'],
		['hat', 'hatte']
	])
		changed(...pair);
});
test('numbers, negation, currency, capitalization and punctuation stay significant', () => {
	for (const pair of [
		['nicht zulässig', 'zulässig'],
		['10 Tage', '20 Tage'],
		['1,5 Prozent', '15 Prozent'],
		['100 Euro', '100 Franken'],
		['(1) Das Gericht entscheidet.', '2) Das Gericht entscheidet.'],
		['Die Person, die', 'Die Person die'],
		['Recht', 'recht']
	])
		changed(...pair);
});
test('inline references, mathematical expressions, dot-list numbering and unknown words are not folded', () => {
	for (const pair of [
		['siehe (1) im Text', 'siehe 1) im Text'],
		['(1) + 2', '1) + 2'],
		['1. Die Pflicht besteht.', '1) Die Pflicht besteht.'],
		['Die Pflicht aus § 1 gilt.', 'Die Pflicht aus § 2 gilt.'],
		['FooThBar', 'FooTBar']
	])
		changed(...pair);
});
test('quoted literals, URL paths and email identifiers are never orthographically rewritten', () => {
	for (const pair of [
		['„Eigenthümer“', '„Eigentümer“'],
		['"daß"', '"dass"'],
		['https://example.test/process', 'https://example.test/prozess'],
		['process@example.test', 'prozess@example.test']
	])
		changed(...pair);
});
test('the spelling equivalence renderer still escapes both statutory originals', () => {
	const result = diffTexts('daß <script>alert(1)</script>', 'dass <img src=x onerror=alert(1)>');
	assert.doesNotMatch(result.diffHtml, /<script>|<img/);
	assert.match(result.diffHtml, /&lt;/);
});

test('every explicit dictionary pair works in both directions without folding case changes', async () => {
	const { ORTHOGRAPHY_GROUPS } = await import('../lib/diff-normalization.js');
	for (const group of ORTHOGRAPHY_GROUPS)
		for (const variant of group.variants) {
			unchanged(variant, group.canonical);
			unchanged(group.canonical, variant);
		}
	changed('Eigenthümer', 'eigentümer');
	changed('tHeil', 'teil');
});
test('filenames and code-like identifiers stay literal', () => {
	for (const pair of [
		['process.exe', 'prozess.exe'],
		['process_id', 'prozess_id'],
		['process-2', 'prozess-2']
	])
		changed(...pair);
});
test('neutral segments and insertions reconstruct the exact LI source, including Unicode and markup', async () => {
	const { load } = await import('cheerio');
	for (const [a, b] of [
		['(1) Der Eigenthümer muß 10 Tage warten.', '1) Der Eigentümer muss 20 Tage warten.'],
		['Die Straße enthält < & >.', 'Die Strasse enthält < & >.'],
		['„daß“ 1,50 Euro', '„dass“ 2,00 Franken'],
		['A 👩‍⚖️ B', 'A 👨‍⚖️ B']
	]) {
		const result = diffTexts(a, b);
		const $ = load(result.diffHtml);
		$('del').remove();
		assert.equal($('body').text(), b);
	}
});
