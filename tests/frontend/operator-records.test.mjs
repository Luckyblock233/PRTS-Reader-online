import assert from 'node:assert/strict';
import test from 'node:test';
import {
  operatorRecordParts,
  recordReaderRequest,
  recordReaderUrl,
} from '../../src/features/operators/operator-records.js';

test('record paging only includes parts of the same title and operator', () => {
  const first = { id: 'first', title: '鲜花香水' };
  const second = { id: 'second', title: first.title };
  const other = { id: 'other', title: '另一个故事' };
  const otherOperator = { id: 'different-owner', title: first.title };
  const chapters = new Map(
    [first, second, other, otherOperator].map((chapter) => [chapter.id, chapter]),
  );
  const operator = { recordChapters: ['first', 'other', 'missing', 'second'] };
  assert.deepEqual(operatorRecordParts(first, operator, chapters), [first, second]);
  assert.deepEqual(operatorRecordParts(other, operator, chapters), [other]);
});

test('record links keep the highlighted search phrase in the fragment', () => {
  const link = new URL(recordReaderUrl('story', 0, '你好 & 谢谢'), 'https://example.com');
  assert.equal(link.pathname, '/reader/record/');
  assert.equal(link.search, '');
  assert.deepEqual(recordReaderRequest(link.hash), {
    chapterId: 'story',
    index: 0,
    keyword: '你好 & 谢谢',
  });
  assert.equal(recordReaderRequest('#chapter=story&line=invalid').index, null);
});
