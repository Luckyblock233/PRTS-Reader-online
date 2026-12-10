import assert from 'node:assert/strict';
import test from 'node:test';
import { createCharacterMatcher } from '../../src/features/reader/character-mentions.js';
import { characterNamesAppendix, parseCharacterNames } from '../../src/lib/character-names.js';

test('mentions resolve to the longest name with a profile or recorded speech', () => {
  const match = createCharacterMatcher({
    operators: [
      { id: 'char_amiya', names: ['阿米娅', 'Amiya', '共享代号', '同名干员'] },
      { id: 'char_other', names: ['同名干员', '共享代号'] },
    ],
    chapters: [{ speakers: ['阿米娅', '阿米', '“特蕾西娅”', '空标签', '感染者', '共享代号'] }],
    speakersWithLines: ['阿米娅', '阿米', '“特蕾西娅”', '感染者', '共享代号'],
    characterNames: ['阿米娅', '阿米', 'Amiya', '特蕾西娅', '空标签', '共享代号', '同名干员'],
  });
  const text = '阿米娅与特蕾西娅，Amiya和阿米娅，空标签、感染者、同名干员与共享代号。';
  const mentions = [...match(text)];
  assert.deepEqual(
    mentions.map(({ name, target }) => [name, target]),
    [
      ['阿米娅', { id: 'char_amiya', speaker: '阿米娅' }],
      ['特蕾西娅', { speaker: '“特蕾西娅”' }],
      ['Amiya', { id: 'char_amiya' }],
      ['阿米娅', { id: 'char_amiya', speaker: '阿米娅' }],
      ['共享代号', { speaker: '共享代号' }],
    ],
  );
  for (const { index, name } of mentions)
    assert.equal(text.slice(index, index + name.length), name);
});

test('Latin codenames match whole tokens and punctuation in names stays literal', () => {
  const match = createCharacterMatcher({
    chapters: [{ speakers: ['W', 'D.D.D.', 'Lancet-2'] }],
    characterNames: ['W', 'D.D.D.', 'Lancet-2'],
  });
  const text = 'W和D.D.D.去找Lancet-2。Who、AW、DaDbDc及Lancet-20。';
  assert.deepEqual(
    [...match(text)].map(({ name }) => name),
    ['W', 'D.D.D.', 'Lancet-2'],
  );
});

test('one-character Chinese names can stand alone or be recognized in chapter context', () => {
  const match = createCharacterMatcher({
    chapters: [{ speakers: ['年', '夕', '阿'] }],
    characterNames: ['年', '夕', '阿'],
  });
  const text = '年和夕说：“阿”，三年后再看夕阳。';
  assert.deepEqual(
    [...match(text)].map(({ name }) => name),
    ['阿'],
  );
  assert.deepEqual(
    [...match(text, ['年', '夕'])].map(({ name }) => name),
    ['年', '夕', '阿'],
  );
});

test('a whitelist comment disables names even with a profile or a normalized speech label', () => {
  const operators = [{ id: 'char_dorian', names: ['格拉尼', 'Grani'] }];
  const chapters = [{ speakers: ['格拉尼', '“可萝尔”'] }];
  const source = '格拉尼\r\n # 格拉尼 # 保留原名\r\n# “可萝尔”\r\nGrani # 英文拼写\r\n';
  const characterNames = [...parseCharacterNames(source)]
    .filter(([, enabled]) => enabled)
    .map(([name]) => name);
  const text = '格拉尼、可萝尔与Grani。';
  assert.deepEqual([...createCharacterMatcher({ operators, chapters })(text)], []);
  assert.deepEqual(
    [...createCharacterMatcher({ operators, chapters, characterNames })(text)].map(
      ({ name }) => name,
    ),
    ['Grani'],
  );
});

test('a sync appends new normalized names once and preserves existing notes and line endings', () => {
  const source = '\ufeff## 人名说明\r\n# 格拉尼 # 已屏蔽\r\n可萝尔 # 仍启用';
  const speakers = [
    '可萝尔',
    '“格拉尼”',
    '  凯尔希',
    '凯尔希',
    '“阿米娅”',
    '？？？',
    '凯尔希&阿米娅',
  ];
  const appendix = characterNamesAppendix(source, speakers);
  assert.equal(appendix, '\r\n凯尔希\r\n阿米娅\r\n');
  assert.equal(characterNamesAppendix(source + appendix, speakers), '');
  assert.deepEqual(
    [...parseCharacterNames(source + appendix)],
    [
      ['格拉尼', false],
      ['可萝尔', true],
      ['凯尔希', true],
      ['阿米娅', true],
    ],
  );
});
