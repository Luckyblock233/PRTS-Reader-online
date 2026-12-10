import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasStoryContent,
  plainStoryText,
  storyChoiceDestination,
  storyChoices,
  storyLineText,
} from '../../src/features/reader/story-prose.js';

test('reading surfaces keep story text and choices while skipping empty stage directions', () => {
  assert.equal(hasStoryContent({ kind: 'command', text: '' }), false);
  assert.equal(hasStoryContent({ kind: 'dialogue', text: '白天见。' }), true);
  assert.equal(hasStoryContent({ kind: 'branch', text: '' }), true);
  const choice = {
    kind: 'choice',
    text: '',
    raw: { attributes: { options: '留下;离开', values: 'A;B' }, targetLine: { optionA: 'line8' } },
  };
  assert.equal(hasStoryContent(choice), true);
  assert.deepEqual(storyChoices(choice), [
    { label: '留下', target: 'line8' },
    { label: '离开', target: undefined },
  ]);
  assert.equal(storyLineText(choice), '留下;离开');
  assert.equal(plainStoryText('<i>白天见。</i>'), '白天见。');
});

test('record choices resolve by source line and honor unreliable branch metadata', () => {
  const target = { index: 1, sourceId: 8 };
  const chapter = { meta: {}, lines: [{ index: 8, sourceId: 4 }, target] };
  assert.equal(storyChoiceDestination(chapter, 'line8'), target);
  assert.equal(storyChoiceDestination(chapter, 'line7'), null);
  chapter.meta.optionTrace = false;
  assert.equal(storyChoiceDestination(chapter, 'line8'), null);
});
