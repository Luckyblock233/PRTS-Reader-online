import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorPortraitForm } from '../reader/operator-card.js';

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
