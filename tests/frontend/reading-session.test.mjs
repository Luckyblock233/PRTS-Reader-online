import test from 'node:test';
import assert from 'node:assert/strict';
import {
  firstFullyVisibleReadingIndex,
  readReadingHistory,
  stepReadingIndex,
  resolveReadingPosition,
  saveReadingPosition,
} from '../../src/features/reader/reading-session.js';

const chapters=[{id:'one',sha256:'hash-1',lineCount:12,type:'MAINLINE'},{id:'two',sha256:'hash-2',lineCount:20}];
const saved={chapterId:'two',sourceHash:'hash-2',index:9};
test('up/down follows visible text indices, skipping hidden rows and commands',()=>{
  assert.equal(stepReadingIndex([2,7,98,100],98,1),100);
  assert.equal(stepReadingIndex([2,7,98,100],98,-1),7);
  assert.equal(stepReadingIndex([2,7,100],98,1),100);
  assert.equal(stepReadingIndex([2,7,100],98,-1),7);
});
const readingViewport = { left: 40, right: 600, top: 100, bottom: 300 };
const readingRow = (index, top, bottom) => ({
  dataset: { readingIndex: index },
  getBoundingClientRect: () => ({ left: 60, right: 580, top, bottom }),
});

test('automatic selection starts at the first complete row below the reading edge', () => {
  const rows = [readingRow(1, 10, 60), readingRow(3, 60, 140), readingRow(5, 140, 180)];
  assert.equal(firstFullyVisibleReadingIndex(rows, readingViewport), 5);
  assert.equal(firstFullyVisibleReadingIndex(rows.slice(0, 2), readingViewport), null);
  assert.equal(firstFullyVisibleReadingIndex([readingRow(7, 100, 300)], readingViewport), 7);
  assert.equal(firstFullyVisibleReadingIndex([readingRow(7, 100, 301)], readingViewport), null);
});

test('floating scenes only obstruct rows they overlap', () => {
  const rows = [readingRow(5, 110, 150), readingRow(7, 150, 210), readingRow(9, 210, 270)];
  const floating = { left: 400, right: 600, top: 125, bottom: 210 };
  assert.equal(firstFullyVisibleReadingIndex(rows, readingViewport, floating), 9);
  assert.equal(
    firstFullyVisibleReadingIndex(rows, readingViewport, { ...floating, left: 580 }),
    5,
  );
  assert.equal(
    firstFullyVisibleReadingIndex(rows, { ...readingViewport, bottom: 269 }, floating),
    null,
  );
});

test('boundaries do not loop or cross chapters',()=>{
  assert.equal(stepReadingIndex([2,7],7,1),null);
  assert.equal(stepReadingIndex([2,7],2,-1),null);
  assert.equal(stepReadingIndex([],null,1),null);
  assert.equal(stepReadingIndex([2,7],null,1),2);
});
test('opening the root restores saved chapter and paragraph',()=>{
  assert.deepEqual(resolveReadingPosition(chapters,'',saved,'one'),{chapterId:'two',index:9});
});
test('an explicit valid deep link wins over a stored paragraph',()=>{
  assert.deepEqual(resolveReadingPosition(chapters,'#one/7',saved),{chapterId:'one',index:7});
  assert.deepEqual(resolveReadingPosition(chapters,'#two/0',saved),{chapterId:'two',index:0});
});
test('a chapter-only link resumes only that same chapter',()=>{
  assert.deepEqual(resolveReadingPosition(chapters,'#two',saved),{chapterId:'two',index:9});
  assert.deepEqual(resolveReadingPosition(chapters,'#one',saved),{chapterId:'one',index:null});
});
test('scrolling resumes at a separate anchor while an explicit paragraph still wins', () => {
  const scrolled = { ...saved, anchorIndex: 14 };
  const position = { chapterId: 'two', index: 9, anchorIndex: 14 };
  assert.deepEqual(resolveReadingPosition(chapters, '', scrolled), position);
  assert.deepEqual(resolveReadingPosition(chapters, '#two', scrolled), position);
  assert.deepEqual(resolveReadingPosition(chapters, '#two/9', scrolled), { chapterId: 'two', index: 9 });
  assert.deepEqual(resolveReadingPosition(chapters, '#one', scrolled), { chapterId: 'one', index: null });
  assert.deepEqual(resolveReadingPosition(chapters, '', { ...scrolled, anchorIndex: 20 }), { chapterId: 'two', index: 9 });
  assert.deepEqual(resolveReadingPosition(chapters, '', { ...scrolled, sourceHash: 'outdated' }), { chapterId: 'one', index: null });
  assert.deepEqual(resolveReadingPosition(chapters, '', { ...scrolled, index: null, anchorIndex: 0 }), { chapterId: 'two', index: null, anchorIndex: 0 });
});
test('the same browser history entry restores the position within the visible paragraph', () => {
  const entry = { ...saved, anchorIndex: 14, anchorOffset: -27 };
  const position = { chapterId: 'two', index: 9, anchorIndex: 14, anchorOffset: -27 };
  const options = { resumeEntry: true };

  assert.deepEqual(resolveReadingPosition(chapters, '', entry), position);
  assert.deepEqual(resolveReadingPosition(chapters, '#two/9', entry, null, options), position);
  assert.deepEqual(resolveReadingPosition(chapters, '#two/9', entry), { chapterId: 'two', index: 9 });
  assert.deepEqual(resolveReadingPosition(chapters, '#two/5', entry, null, options), {
    chapterId: 'two',
    index: 5,
  });
  assert.deepEqual(
    resolveReadingPosition(chapters, '#two/9', { ...entry, sourceHash: 'outdated' }, null, options),
    { chapterId: 'two', index: 9 },
  );
});
test('history resumes a paragraph selected by scrolling without rewriting the explicit link', () => {
  const entry = {
    ...saved,
    index: 14,
    anchorIndex: 14,
    anchorOffset: -10,
    entryHash: '#two/9',
    fromScroll: true,
  };
  const options = { resumeEntry: true };

  const restored = { chapterId: 'two', index: 14, anchorIndex: 14, anchorOffset: -10, fromScroll: true };

  assert.deepEqual(resolveReadingPosition(chapters, '#two/9', entry, null, options), restored);
  assert.deepEqual(
    resolveReadingPosition(chapters, '#two', { ...entry, entryHash: '#two' }, null, options),
    restored,
  );
  assert.deepEqual(resolveReadingPosition(chapters, '#two/9', entry), { chapterId: 'two', index: 9 });
  assert.deepEqual(resolveReadingPosition(chapters, '#two/5', entry, null, options), {
    chapterId: 'two',
    index: 5,
  });
});
test('mismatched source hash, invalid saved paragraph, and unknown chapters are ignored',()=>{
  for(const bad of [{...saved,sourceHash:'old'},{...saved,index:20},{...saved,index:-1},{...saved,chapterId:'absent'}]){
    assert.deepEqual(resolveReadingPosition(chapters,'',bad,'one'),{chapterId:'one',index:null});
  }
});
test('malformed and out-of-bounds deep links do not become an invalid selection',()=>{
  for(const hash of ['#one/12','#one/-1','#one/NaN','#one/999999999999999999999']){
    assert.deepEqual(resolveReadingPosition(chapters,hash,saved),{chapterId:'one',index:null});
  }
});
test('old chapter-only history still works',()=>{
  assert.deepEqual(resolveReadingPosition(chapters,'',null,'two'),{chapterId:'two',index:null});
});
test('reading history uses the saved position and only the last chapter from legacy storage', () => {
  const entries = new Map([
    ['terra-source-notes-snapshot-last', 'one'],
    ['terra-reading-position-snapshot', JSON.stringify(saved)],
  ]);
  const reads = new Set();
  globalThis.localStorage = {
    getItem(key) {
      reads.add(key);
      return entries.get(key) ?? null;
    },
  };
  try {
    const { previous, last } = readReadingHistory('snapshot');
    assert.deepEqual(resolveReadingPosition(chapters, '', previous, last), {
      chapterId: 'two',
      index: 9,
    });
    entries.set('terra-reading-position-snapshot', '{');
    assert.equal(readReadingHistory('snapshot').last, 'one');
    assert.deepEqual(reads, new Set(entries.keys()));
  } finally {
    delete globalThis.localStorage;
  }
});
test('selection is persisted immediately with snapshot and source hash',()=>{
  let written;
  globalThis.localStorage={setItem:(key,value)=>{written={key,value:JSON.parse(value)}}};
  try {
    saveReadingPosition('snapshot',chapters[1],9,14,-27);
    assert.equal(written.key,'terra-reading-position-snapshot');
    assert.equal(written.value.index,9);
    assert.equal(written.value.anchorIndex,14);
    assert.equal(written.value.anchorOffset,-27);
    assert.equal(written.value.sourceHash,'hash-2');
    assert.equal(written.value.chapterId,'two');
  } finally {delete globalThis.localStorage}
});
