import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chapterArtworks,
  createStoryArtworkResolver,
  storyArtworkDetails,
} from '../reader/story-art.js';

function cue(index, prop, image) {
  return {
    index,
    pointer: `/storyList/${index}`,
    sourceId: index + 15,
    raw: { prop, attributes: { image } },
  };
}

test('only explicit static artwork references enter the gallery, in first-use order', () => {
  const lines = [
    cue(2, 'Image', 'CG_Hall'),
    cue(3, 'ImageTween', 'cg_other'),
    cue(4, 'image', 'cg_hall'),
    cue(5, 'Background', 'cg_hall'),
    cue(6, 'Image'),
    cue(7, 'Background', 'street'),
  ];
  const artworks = chapterArtworks(lines);
  assert.deepEqual(
    artworks.map(({ kind, ref, index }) => [kind, ref, index]),
    [
      ['image', 'CG_Hall', 2],
      ['background', 'cg_hall', 5],
      ['background', 'street', 7],
    ],
  );
  const chapter = { member: 'zh_CN/gamedata/story/chapter.json' };
  const record = storyArtworkDetails(artworks[0], chapter, '/image.png');
  assert.equal(record.field, 'Image');
  assert.equal(record.pointer, '/storyList/2');
  assert.equal(record.sourceId, 17);
  assert.equal(record.member, chapter.member);
});

test('artwork links use the matching layer and actual filename from the pinned tree', () => {
  const resolve = createStoryArtworkResolver({
    repo: 'owner/assets',
    commit: 'pinned',
    directories: {
      image: { path: 'avg/images', files: ['CG_Hall.png', 'Test.png', 'test.png'] },
      background: { path: 'avg/backgrounds', files: ['street.png'] },
    },
  });
  assert.equal(
    resolve({ kind: 'image', ref: 'cg_hall' }),
    'https://raw.githubusercontent.com/owner/assets/pinned/avg/images/CG_Hall.png',
  );
  assert.equal(resolve({ kind: 'background', ref: 'cg_hall' }), null);
  assert.equal(resolve({ kind: 'image', ref: 'TEST' }), null);
  assert.equal(
    resolve({ kind: 'image', ref: 'Test' }),
    'https://raw.githubusercontent.com/owner/assets/pinned/avg/images/Test.png',
  );
  assert.equal(resolve({ kind: 'background', ref: '../street' }), null);
});
