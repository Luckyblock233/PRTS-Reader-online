import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorPortraitForm, speakerPortraitLine } from '../../src/features/operators/operator-card.js';

test('operator card portraits require a single valid reference to a profile form', () => {
  const caster = { id: 'char_002_amiya', name: '术师' };
  const guard = { id: 'char_1001_amiya2', name: '近卫' };
  const forms = [caster, guard];

  assert.equal(operatorPortraitForm('char_002_amiya_1#4', forms), caster);
  assert.equal(operatorPortraitForm('AVG_1001_AMIYA2_1#2$1', forms), guard);
  const utage = { id: 'char_337_utage', name: '宴' };
  assert.equal(operatorPortraitForm('char_337_utage_summer_1#3', [utage]), utage);

  for (const ref of [
    undefined,
    'avg_npc_293_1#3$1',
    'char_002_amiya2_1#4',
    'char_010_chen_1#4',
    '../char_002_amiya_1#4',
    'char_002_amiya_1#4 ',
    'char_002_amiya_1#4\n',
    'char_002_amiya_1#4,char_1001_amiya2_1',
    'char_002_amiya_1#4#5',
  ]) {
    assert.equal(operatorPortraitForm(ref, forms), null, ref);
  }
});

test('story character portraits use the selected reference or a consistent chapter match', () => {
  const dialogue = (index, ref, speaker = '莱昂图索') => ({
    index,
    speaker,
    raw: { figure_art: ref },
  });
  const earlier = dialogue(4, 'avg_npc_1541_1#2$1');
  const nearby = dialogue(10, 'avg_npc_1541_1#4$1');
  const otherSpeaker = dialogue(8, 'avg_npc_1542_1#1$1', '乔万娜');
  const missing = dialogue(9);
  const differentPortrait = dialogue(12, 'avg_427_vigil_1#1$1');

  assert.equal(speakerPortraitLine(earlier, [differentPortrait]), earlier);
  assert.equal(speakerPortraitLine(missing, [earlier, otherSpeaker, nearby]), nearby);
  assert.equal(speakerPortraitLine(missing, [nearby, differentPortrait]), null);
  assert.equal(speakerPortraitLine(missing, [otherSpeaker]), null);
});
