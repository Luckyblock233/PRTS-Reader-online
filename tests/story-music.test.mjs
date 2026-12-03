import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMusicTimeline,
  createStoryMusicResolver,
  storyMusicAt,
} from '../reader/story-music.js';

function line(index, prop, attributes = {}) {
  return { index, raw: { prop, attributes } };
}

test('music follows playback and stop commands while volume changes keep the same track', () => {
  const changes = buildMusicTimeline([
    line(2, 'PlayMusic', { key: '$hall_loop', intro: '$hall_intro', volume: 0.6 }),
    line(6, 'PlaySound', { key: '$footstep' }),
    line(9, 'musicvolume', { volume: 0 }),
    line(13, 'MusicVolume', { volume: '0.45' }),
    line(16, 'MusicVolume', { volume: '' }),
    line(20, 'stopMusic'),
    line(24, 'musicVolume', { volume: 1 }),
    line(28, 'playmusic', { key: '$street_loop' }),
  ]);
  assert.equal(storyMusicAt(changes, 1), null);
  const hall = storyMusicAt(changes, 2);
  assert.deepEqual(hall, { track: { key: '$hall_loop', intro: '$hall_intro' }, volume: 0.6 });
  assert.equal(storyMusicAt(changes, 8), hall);
  assert.equal(storyMusicAt(changes, 10).volume, 0);
  assert.equal(storyMusicAt(changes, 18).volume, 0.45);
  assert.equal(storyMusicAt(changes, 18).track, hall.track);
  assert.equal(storyMusicAt(changes, 26), null);
  assert.deepEqual(storyMusicAt(changes, 40), {
    track: { key: '$street_loop', intro: '' },
    volume: 1,
  });
  assert.equal(storyMusicAt(changes, null), null);
});

test('only a confirmed continuation carries music through a branch boundary', () => {
  const music = buildMusicTimeline([
    line(1, 'PlayMusic', { key: '$hall_loop' }),
    line(3, 'Decision', { values: '1' }),
    line(4, 'Predicate', { references: '1' }),
    line(6, 'Decision', { values: '1;2' }),
    line(7, 'Predicate', { references: '1' }),
    line(9, 'PlayMusic', { key: '$branch_loop' }),
    line(11, 'Predicate', { references: '2' }),
    line(13, 'PlayMusic', { key: '$other_loop' }),
    line(16, 'EndOfOpt'),
  ]);
  assert.equal(storyMusicAt(music, 4).track.key, '$hall_loop');
  assert.equal(storyMusicAt(music, 8), null);
  assert.equal(storyMusicAt(music, 10).track.key, '$branch_loop');
  assert.equal(storyMusicAt(music, 12), null);
  assert.equal(storyMusicAt(music, 14).track.key, '$other_loop');
  assert.equal(storyMusicAt(music, 16), null);
});

test('music aliases and literal paths resolve against the pinned files', () => {
  const resolve = createStoryMusicResolver({
    repo: 'owner/audio',
    commit: 'fixed',
    files: ['music/avg/m_hall_intro.mp3', 'music/avg/m_hall_loop.mp3', 'dialog/d_ekg.mp3'],
    variables: {
      hall_intro: 'Sound_Beta_2/Music/avg/M_Hall_Intro',
      hall_loop: 'Sound_Beta_2/Music/avg/m_hall_loop',
      unindexed: 'Sound_Beta_2/Music/another_folder/m_hall_loop',
    },
  });
  const root = 'https://raw.githubusercontent.com/owner/audio/fixed/';
  assert.deepEqual(resolve({ key: '$hall_loop', intro: '$hall_intro' }), {
    intro: root + 'music/avg/m_hall_intro.mp3',
    loop: root + 'music/avg/m_hall_loop.mp3',
  });
  assert.deepEqual(resolve({ key: '$hall_loop', intro: '$hall_loop' }), {
    intro: null,
    loop: root + 'music/avg/m_hall_loop.mp3',
  });
  assert.deepEqual(resolve({ key: 'Audio/Sound_Beta_2/Dialog/d_ekg', intro: '$missing' }), {
    intro: null,
    loop: root + 'dialog/d_ekg.mp3',
  });
  assert.equal(resolve({ key: '$unindexed', intro: '$hall_intro' }), null);
  assert.equal(resolve({ key: 'Sound_Beta_2/Music/../dialog/d_ekg' }), null);
});
