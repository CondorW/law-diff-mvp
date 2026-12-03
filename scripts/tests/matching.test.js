import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareLaw } from '../lib/comparison.js';
const correspondences = JSON.parse(
	readFileSync(new URL('../../config/correspondences.json', import.meta.url))
);
const fixtures = JSON.parse(
	readFileSync(new URL('./fixtures/matching-cases.json', import.meta.url))
);
const row = (law, n) => law.paragraphs.find((p) => (p.keysAt ?? [p.keyAt]).includes('par:' + n));
for (const [law, at, li] of [
	['ABGB', '138', '137b'],
	['ZPO', '19', '19'],
	['StPO', '398', '246'],
	['StGB', '153b', '153a'],
	['StGB', '220b', '220']
]) {
	test(`real-source regression: ${law} AT ${at} -> LI ${li}`, () => {
		const f = fixtures[law];
		const output = compareLaw(
			{
				id: law,
				title: law,
				correspondences,
				matchStrategy: law === 'ABGB' || law === 'StGB' ? 'id' : 'lexical'
			},
			f.at,
			f.li
		);
		assert.ok((row(output, at).keysLi ?? [row(output, at).keyLi]).includes('par:' + li));
	});
}
test('family-law paragraph numbers and repeal markers never establish an automatic correspondence', () => {
	const f = fixtures.ABGB;
	const law = compareLaw(
		{ id: 'ABGB', title: 'ABGB', correspondences, matchStrategy: 'id' },
		f.at,
		f.li
	);
	for (const n of ['138', '158', '177', '186', '187', '214', '268', '284'])
		assert.notEqual(row(law, n).keyLi, 'par:' + n, `unsafe same-number pair at ${n}`);
});
test('criminal-law same-number collisions do not pair unrelated offences', () => {
	const f = fixtures.StGB;
	const law = compareLaw(
		{ id: 'StGB', title: 'StGB', correspondences, matchStrategy: 'id' },
		f.at,
		f.li
	);
	assert.notEqual(row(law, '153a').keyLi, 'par:153a');
	assert.notEqual(row(law, '219').keyLi, 'par:219');
	assert.notEqual(row(law, '219').keyLi, 'par:218');
});

test('source-checked mappings expire rather than silently falling back after an amendment', () => {
	const f = structuredClone(fixtures.ABGB);
	f.at.find((p) => p.key === 'par:138').text += ' Neue Voraussetzung.';
	const output = compareLaw(
		{ id: 'ABGB', title: 'ABGB', matchStrategy: 'hybrid', correspondences },
		f.at,
		f.li
	);
	assert.equal(row(output, '138').keyLi, null);
	assert.equal(row(output, '138').match.status, 'stale');
});

test('many-to-one correspondence preserves every provision exactly once', () => {
	const f = fixtures.ABGB;
	const output = compareLaw(
		{ id: 'ABGB', title: 'ABGB', matchStrategy: 'hybrid', correspondences },
		f.at,
		f.li
	);
	const r = row(output, '186');
	assert.deepEqual(r.keysAt, ['par:186', 'par:187']);
	assert.deepEqual(r.keysLi, ['par:177a']);
	for (const [side, input] of [
		['At', f.at],
		['Li', f.li]
	]) {
		const keys = output.paragraphs.flatMap((p) => p['keys' + side]);
		assert.equal(keys.length, input.length);
		assert.equal(new Set(keys).size, input.length);
	}
});

test('conflicting source-checked mappings fail closed', () => {
	const f = fixtures.ABGB;
	const r = correspondences.find((r) => r.lawId === 'ABGB' && r.at.includes('par:138'));
	assert.throws(
		() =>
			compareLaw(
				{
					id: 'ABGB',
					title: 'ABGB',
					matchStrategy: 'hybrid',
					correspondences: [r, { ...r, id: 'conflict' }]
				},
				f.at,
				f.li
			),
		/Widersprüchliche/
	);
});

test('repealed and active text sharing a number cannot be paired', () => {
	const a = {
		key: 'par:7',
		number: '7',
		title: '§ 7',
		text: 'Das minderjährige Kind hat Anspruch auf Pflege, Erziehung, Betreuung und Schutz seiner Rechte.'
	};
	const b = { key: 'par:7', number: '7', title: '§ 7', text: 'Aufgehoben' };
	const output = compareLaw({ id: 'X', title: 'X', matchStrategy: 'id' }, [a], [b]);
	assert.equal(output.paragraphs.length, 2);
	assert.equal(output.paragraphs[0].keyLi, null);
});

test('German orthographic retrieval does not change the displayed original texts', () => {
	const a = {
		key: 'par:1',
		number: '1',
		title: '§ 1',
		text: 'Das Gericht kann die Theilnahme der Parteien und die Vertheidigung in diesem Verfahren durch Urtheil regeln.'
	};
	const b = {
		key: 'par:99',
		number: '99',
		title: '§ 99',
		text: 'Das Gericht kann die Teilnahme der Parteien und die Verteidigung in diesem Verfahren durch Urteil regeln.'
	};
	const output = compareLaw({ id: 'X', title: 'X', matchStrategy: 'hybrid' }, [a], [b]);
	assert.equal(output.paragraphs[0].keyLi, 'par:99');
	assert.match(output.paragraphs[0].textAt, /Theilnahme/);
	assert.match(output.paragraphs[0].textLi, /Teilnahme/);
});

test('article source namespaces cannot collide with a paragraph in the principal law', () => {
	const a = {
		key: 'par:1',
		number: '1',
		title: '§ 1',
		text: 'Eine Bestimmung über öffentliche Rechte.'
	};
	const b = { key: 'EheG/art:1', number: '1', title: 'EheG Art. 1', text: 'Aufgehoben' };
	const output = compareLaw({ id: 'X', title: 'X', matchStrategy: 'hybrid' }, [a], [b]);
	assert.equal(output.paragraphs.length, 2);
});

test('citation normalization retains the substantive sentence after a section reference', () => {
	const a = {
		key: 'par:1',
		number: '1',
		title: '§ 1',
		text: 'Nach § 1 sind Adoption und Kindeswohl vorrangig zu beachten.'
	};
	const b = {
		key: 'par:99',
		number: '99',
		title: '§ 99',
		text: 'Nach § 99 sind Adoption und Kindeswohl vorrangig zu beachten.'
	};
	const output = compareLaw({ id: 'X', title: 'X', matchStrategy: 'hybrid' }, [a], [b]);
	assert.equal(output.paragraphs[0].keyLi, 'par:99');
});
