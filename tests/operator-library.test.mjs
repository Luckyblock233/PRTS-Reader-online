import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorForSpeaker, operatorHash, operatorRoute } from '../reader/operator-library.js';

test('operator links round trip through sharing and page reload', () => {
  assert.deepEqual(operatorRoute(operatorHash()), { id: null, kind: null });
  assert.deepEqual(operatorRoute(operatorHash('char_002_amiya', 'modules')), {
    id: 'char_002_amiya',
    kind: 'modules',
  });
  assert.equal(operatorRoute('#operators/../archive'), null);
  assert.equal(operatorRoute('#any-chapter/5'), null);
});

test('speaker links require a unique, exact source name or alias', () => {
  const amiya = { id: 'char_002_amiya', names: ['阿米娅', 'Amiya'] };
  const other = { id: 'temporary', names: ['Amiya', '临时角色'] };
  assert.equal(operatorForSpeaker([amiya], '阿米娅'), amiya);
  assert.equal(operatorForSpeaker([amiya], 'Amiya'), amiya);
  assert.equal(operatorForSpeaker([amiya, other], 'Amiya'), null);
  for (const label of ['小阿米娅', '阿米娅？', '？？？']) {
    assert.equal(operatorForSpeaker([amiya], label), null);
  }
});
