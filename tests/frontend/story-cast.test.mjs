import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCastTimeline, speakingSlot, storyCastAt } from '../../src/features/scenes/story-cast.js';

const command = (index, prop, attributes = {}) => ({ index, raw: { prop, attributes } });
const speech = (ref) => ({ kind: 'dialogue', speaker: '发言人', raw: { figure_art: ref } });

test('legacy portraits occupy the center or left and right and use the final pose of actions', () => {
  const cast = buildCastTimeline([
    command(2, 'Character', { name: 'amiya#1' }),
    command(4, 'Character', { name: 'amiya#2', name2: 'sora', focus: 2 }),
    command(6, 'CharacterAction', { name: 'right', type: 'move', xpos: 160, ypos: -30 }),
    command(7, 'CharacterAction', { name: 'right', type: 'zoom', scale: 1.2 }),
    command(8, 'CharacterAction', { name: 'left', type: 'shake', power: 15 }),
    command(9, 'CharacterAction', { name: 'right', type: 'exit' }),
    command(12, 'Character', { fadetime: 0.5 }),
  ]);
  assert.deepEqual(
    storyCastAt(cast, 3).actors.map(({ slot }) => slot),
    ['middle'],
  );
  assert.equal(speakingSlot(storyCastAt(cast, 5), speech('sora')), 'right');
  assert.deepEqual(storyCastAt(cast, 8).actors[1], {
    slot: 'right',
    ref: 'sora',
    x: 160,
    y: -30,
    opacity: 1,
    scale: 1.2,
  });
  assert.deepEqual(
    storyCastAt(cast, 10).actors.map(({ slot }) => slot),
    ['left'],
  );
  assert.deepEqual(storyCastAt(cast, 12).actors, []);
});

test('slot cues can move, switch expressions, hide and restore a single portrait', () => {
  const cast = buildCastTimeline([
    command(1, 'CharSlot', { slot: 'L', name: 'doctor#1$1' }),
    command(2, 'charslot', { slot: 'r', name: 'medic#1$1' }),
    command(3, 'charslot', { slot: 'left', posfrom: '0,0', posto: '-80,20' }),
    command(4, 'charslot', { slot: 'l', name: 'doctor#2$1', focus: 'l' }),
    command(5, 'charslot', { slot: 'r', action: 'zoom', scale: 1.4 }),
    command(6, 'charslot', { slot: 'R', ato: 0 }),
    command(7, 'charslot', { slot: 'r', ato: 1 }),
    command(8, 'charslot', { slot: 'l', name: 'char_empty' }),
    command(9, 'charslot', { duration: 1 }),
  ]);
  const poses = storyCastAt(cast, 5);
  assert.equal(speakingSlot(poses, speech('DOCTOR#1$1')), 'left');
  assert.deepEqual(
    poses.actors.map(({ ref, x, y, scale }) => [ref, x, y, scale]),
    [
      ['doctor#2$1', -80, 20, 1],
      ['medic#1$1', 0, 0, 1.4],
    ],
  );
  assert.equal(storyCastAt(cast, 6).actors.length, 1);
  assert.equal(storyCastAt(cast, 7).actors[1].scale, 1.4);
  assert.deepEqual(
    storyCastAt(cast, 8).actors.map(({ slot }) => slot),
    ['right'],
  );
  assert.deepEqual(storyCastAt(cast, 9).actors, []);
});

test('a shared continuation keeps cast but separate alternatives and joins clear it', () => {
  const cast = buildCastTimeline([
    command(1, 'Character', { name: 'shared' }),
    command(2, 'Decision', { values: '1;2' }),
    command(3, 'Predicate', { references: '2;1' }),
    command(5, 'Decision', { values: '1;2' }),
    command(6, 'Predicate', { references: '1' }),
    command(7, 'Character', { name: 'in_first' }),
    command(9, 'Predicate', { references: '2' }),
    command(10, 'Character', { name: 'in_second' }),
    command(12, 'Predicate', { references: '1;2' }),
  ]);
  assert.equal(storyCastAt(cast, 4).actors[0].ref, 'shared');
  assert.equal(storyCastAt(cast, 8).actors[0].ref, 'in_first');
  assert.equal(storyCastAt(cast, 11).actors[0].ref, 'in_second');
  for (const index of [null, 6, 9, 12]) assert.deepEqual(storyCastAt(cast, index).actors, []);
});

test('only a supported onstage portrait is highlighted and script focus breaks exact ties', () => {
  const cast = buildCastTimeline([
    command(1, 'Character', { name: 'guard#1', name2: 'guard#1', focus: 2 }),
    command(3, 'Character', { name: 'guard#1', name2: 'guard#1', focus: 0 }),
    command(5, 'Character', { name: 'guard#1', name2: 'guard#2', focus: 2 }),
  ]);
  assert.equal(speakingSlot(storyCastAt(cast, 2), speech('guard#1')), 'right');
  assert.equal(speakingSlot(storyCastAt(cast, 4), speech('guard#1')), null);
  assert.equal(speakingSlot(storyCastAt(cast, 6), speech('guard#1')), 'left');
  assert.equal(speakingSlot(storyCastAt(cast, 6), speech('offstage')), null);
  assert.equal(speakingSlot(storyCastAt(cast, 6), speech(null)), null);
  assert.equal(speakingSlot(storyCastAt(cast, 6), { kind: 'narration' }), null);
});

test('an explicit focus cue covers one speaking turn when dialogue has no portrait reference', () => {
  const line = (index, speaker, ref) => ({ ...speech(ref), index, speaker });
  const lines = [
    command(0, 'CharSlot', { slot: 'left', name: 'guard' }),
    command(1, 'CharSlot', { slot: 'right', name: 'visitor', focus: 'r' }),
    line(2, '访客'),
    line(3, '访客'),
    line(4, '场外人物'),
    line(5, '访客'),
    command(6, 'CharSlot', { slot: 'left', focus: 'l' }),
    line(7, '保安', 'offstage'),
    line(8, '保安'),
    command(9, 'CharSlot', { slot: 'right', focus: 'r' }),
    line(10, '访客', 'guard'),
    command(11, 'CharSlot', { slot: 'right', name: 'replacement' }),
    line(12, '保安'),
  ];
  const cast = buildCastTimeline(lines);
  const speaking = (index) => speakingSlot(storyCastAt(cast, index), lines[index], lines);

  assert.equal(speaking(2), 'right');
  assert.equal(speaking(3), 'right');
  for (const index of [4, 5, 7, 8, 12]) assert.equal(speaking(index), null);
  assert.equal(speaking(10), 'left');
});
