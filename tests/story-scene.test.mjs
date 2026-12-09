import assert from 'node:assert/strict';
import test from 'node:test';
import { dockedReadingRowCrop } from '../reader/reading-session.js';
import { buildSceneTimeline, sceneArtworkAt } from '../reader/story-scene.js';

function line(index, prop, attributes = {}) {
  return { index, raw: { prop, attributes }, sourceId: index + 10, pointer: `/storyList/${index}` };
}

test('scenes keep independent background and illustration layers and respect explicit clears', () => {
  const scenes = buildSceneTimeline([
    line(4, 'Background', { image: 'hall' }),
    line(7, 'Image', { image: 'notice' }),
    line(12, 'ImageTween'),
    line(13, 'background', { image: 'street' }),
    line(18, 'Image', { fadetime: 0 }),
    line(21, 'Background', { image: '' }),
    line(32, 'Background', { image: 'street' }),
  ]);
  assert.equal(sceneArtworkAt(scenes, 3), null);
  assert.equal(sceneArtworkAt(scenes, 4).ref, 'hall');
  assert.deepEqual(sceneArtworkAt(scenes, 16), {
    kind: 'image',
    ref: 'notice',
    index: 7,
    pointer: '/storyList/7',
    sourceId: 17,
  });
  assert.equal(sceneArtworkAt(scenes, 18).ref, 'street');
  assert.equal(sceneArtworkAt(scenes, 18).index, 13);
  assert.equal(sceneArtworkAt(scenes, 29), null);
  assert.equal(sceneArtworkAt(scenes, 42).index, 32);
  assert.equal(sceneArtworkAt(scenes, null), null);
});

test('a confirmed continuation keeps the scene while ambiguous branches reset it', () => {
  const scenes = buildSceneTimeline([
    line(4, 'Background', { image: 'hall' }),
    line(6, 'Decision', { values: '1' }),
    line(7, 'Predicate', { references: '1' }),
    line(11, 'Decision', { values: '1;2' }),
    line(13, 'Predicate', { references: '1' }),
    line(14, 'Image', { image: 'branch_one' }),
    line(17, 'Predicate', { references: '2' }),
    line(19, 'Background', { image: 'branch_two' }),
    line(24, 'Predicate', { references: '1;2' }),
    line(30, 'Background', { image: 'aftermath' }),
    line(35, 'LargeBG', { imagegroup: 'composite' }),
    line(40, 'Image', { image: 'later' }),
  ]);
  for (const index of [7, 10, 12]) assert.equal(sceneArtworkAt(scenes, index).ref, 'hall');
  assert.equal(sceneArtworkAt(scenes, 13), null);
  assert.equal(sceneArtworkAt(scenes, 16).ref, 'branch_one');
  assert.equal(sceneArtworkAt(scenes, 18), null);
  assert.equal(sceneArtworkAt(scenes, 22).ref, 'branch_two');
  assert.equal(sceneArtworkAt(scenes, 26), null);
  assert.equal(sceneArtworkAt(scenes, 31).ref, 'aftermath');
  assert.equal(sceneArtworkAt(scenes, 36), null);
  assert.equal(sceneArtworkAt(scenes, 41).ref, 'later');
});

const readingRow = (top, bottom) => ({
  matches: (selector) => selector === '.line',
  getBoundingClientRect: () => ({ top, bottom }),
});

test('the docked scene hides only the row crossing the top of its reading viewport', () => {
  const edge = { top: 100, bottom: 350 };
  const covered = readingRow(80, 149);
  const complete = readingRow(149, 208);
  const rows = [readingRow(5, 71), covered, complete, readingRow(335, 400)];
  assert.deepEqual(dockedReadingRowCrop(rows, edge), {
    row: covered,
    inset: '100%',
    covered: true,
  });
  assert.equal(dockedReadingRowCrop(rows, { ...edge, top: 149 }), null);
  assert.equal(dockedReadingRowCrop(rows, { ...edge, top: 401 }), null);
});

test('a paragraph taller than the docked viewport keeps its complete text lines readable', () => {
  const long = readingRow(40, 420);
  const textLines = () => [
    { top: 116, bottom: 133 },
    { top: 82, bottom: 104 },
    { top: 101, bottom: 110 },
  ];
  assert.deepEqual(dockedReadingRowCrop([long], { top: 100, bottom: 350 }, textLines), {
    row: long,
    inset: '70px',
    covered: false,
  });
  assert.equal(dockedReadingRowCrop([long], { top: 114, bottom: 350 }, textLines), null);
});
