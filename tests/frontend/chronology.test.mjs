import assert from 'node:assert/strict';
import test from 'node:test';
import { chronologyYears, indexStoryChronology, undatedStoryYear } from '../../src/features/catalog/chronology.js';

const chapters = [
  { id: 'arc', eventId: 'one', lineCount: 20 },
  { id: 'late', eventId: 'one', lineCount: 10 },
  { id: 'unknown', eventId: 'two', lineCount: 5 },
];

test('dated chapter locations sort by fictional time and retain each era of a chapter', () => {
  const index = indexStoryChronology(chapters, [
    { chapterId: 'arc', index: 4, year: 1097, endYear: 1097 },
    { chapterId: 'arc', index: 15, year: 1095, endYear: 1095 },
    { chapterId: 'late', index: 2, year: 1097, month: 11, day: 12, endYear: 1098 },
    { chapterId: 'unknown', index: 5, year: 1098, endYear: 1098 },
    { chapterId: 'absent', index: 1, year: 1099, endYear: 1099 },
  ]);
  assert.deepEqual(index.years, [1095, 1097, 1098]);
  assert.deepEqual(
    index.dated.map(({ index }) => index),
    [15, 2, 4],
  );
  assert.deepEqual(index.undated.get('two'), [chapters[2]]);
  assert.deepEqual([...chronologyYears(index.dated, '').keys()], [1095, 1097]);
  assert.deepEqual(chronologyYears(index.dated, '1098').get(1098), [index.dated[1]]);
  assert.equal(chronologyYears(index.dated, undatedStoryYear).size, 0);
});

test('projected catalogs without chronology still list every chapter under pending dates', () => {
  const index = indexStoryChronology(chapters);
  assert.deepEqual(index.dated, []);
  assert.deepEqual([...index.undated.values()].flat(), chapters);
});
