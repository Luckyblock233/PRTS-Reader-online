import assert from 'node:assert/strict';
import test from 'node:test';
import {
  operatorForSpeaker,
  operatorHash,
  operatorRoute,
  speakerForOperator,
} from '../reader/operator-library.js';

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

test('opening a profile from the directory uses an indexed name with unique ownership', () => {
  const operator = { id: 'char_001', name: '干员', names: ['干员', '共享代号', '可用代号'] };
  const other = { id: 'char_002', name: '其他干员', names: ['其他干员', '共享代号'] };
  const catalog = {
    operators: [operator, other],
    chapters: [{ speakers: ['共享代号', '可用代号'] }],
  };
  assert.equal(speakerForOperator(catalog, operator), '可用代号');
  assert.equal(speakerForOperator(catalog, other), '');
  catalog.chapters.push({ speakers: ['干员'] });
  assert.equal(speakerForOperator(catalog, operator), '干员');
});
