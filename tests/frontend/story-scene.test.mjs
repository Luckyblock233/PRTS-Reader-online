import assert from 'node:assert/strict';
import test from 'node:test';
import { dockedReadingLineCrops } from '../../src/features/reader/reading-session.js';
import { buildSceneTimeline, sceneArtworkAt } from '../../src/features/scenes/story-scene.js';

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

const textBlock = (top, bottom, lines) => ({
  getBoundingClientRect: () => ({ top, bottom }),
  textRects: lines.map(([top, bottom]) => ({ top, bottom })),
});

const readingRow = (top, bottom, ...children) => ({
  matches: (selector) => selector === '.line',
  getBoundingClientRect: () => ({ top, bottom }),
  children,
});
const measureText = (part) => part.textRects.slice();

test('docked reading trims a cut line without cropping the intact lines of the same short paragraph', () => {
  const body = textBlock(80, 149, [
    [118, 138],
    [83, 104],
    [101, 110],
  ]);
  const rows = [readingRow(5, 71), readingRow(76, 154, body), readingRow(154, 208)];
  assert.deepEqual(dockedReadingLineCrops(rows, 100, measureText), [{ part: body, inset: 30 }]);
  assert.deepEqual(dockedReadingLineCrops(rows, 112, measureText), []);
  assert.deepEqual(dockedReadingLineCrops(rows, 154, measureText), []);
});

test('docked reading measures speaker and dialogue independently when their text overlaps vertically', () => {
  const speaker = textBlock(80, 145, [
    [88, 96],
    [103, 116],
  ]);
  const body = textBlock(80, 145, [
    [88, 109],
    [120, 140],
  ]);
  const rows = [readingRow(72, 150, speaker, body)];
  assert.deepEqual(dockedReadingLineCrops(rows, 100, measureText), [{ part: body, inset: 29 }]);
  assert.deepEqual(dockedReadingLineCrops(rows, 105, measureText), [
    { part: speaker, inset: 36 },
    { part: body, inset: 29 },
  ]);
});

test('docked reading can scroll through a long paragraph one complete line at a time', () => {
  const body = textBlock(52, 420, [
    [65, 86],
    [92, 113],
    [122, 143],
    [151, 172],
  ]);
  const rows = [readingRow(40, 434, body)];
  assert.deepEqual(dockedReadingLineCrops(rows, 100, measureText), [{ part: body, inset: 61 }]);
  assert.deepEqual(dockedReadingLineCrops(rows, 130, measureText), [{ part: body, inset: 91 }]);
  assert.deepEqual(dockedReadingLineCrops(rows, 147, measureText), []);
});
