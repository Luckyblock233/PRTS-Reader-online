import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorForSpeaker, speakerForOperator } from '../reader/operator-library.js';
import { buildOperatorFacet, matchesOperatorTags } from '../reader/operator-filters.js';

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

test('operator tags match any value in each selected facet and require every selected facet', () => {
  const operator = {
    professions: ['术师', '医疗'],
    birthplaces: ['雷姆必拓'],
    races: ['卡特斯', '奇美拉'],
    storyEvents: ['event1', 'event2'],
  };
  const tags = new Map([
    ['professions', new Set(['狙击', '医疗'])],
    ['birthplaces', new Set(['雷姆必拓'])],
    ['races', new Set(['卡特斯'])],
    ['storyEvents', new Set(['event2'])],
  ]);
  assert.equal(matchesOperatorTags(operator, tags), true);
  tags.set('storyEvents', new Set(['event3']));
  assert.equal(matchesOperatorTags(operator, tags), false);
  tags.get('storyEvents').clear();
  assert.equal(matchesOperatorTags(operator, tags), true);
  assert.equal(matchesOperatorTags({}, tags), false);
  assert.equal(matchesOperatorTags({}, new Map()), true);
});

test('tag intersection, union and difference match individual tags across or within facets', () => {
  const selected = new Map([
    ['professions', new Set(['近卫', '医疗'])],
    ['birthplaces', new Set(['炎'])],
  ]);
  const all = { professions: ['近卫', '医疗'], birthplaces: ['炎'] };
  const some = { professions: ['近卫'] };
  const oneLocation = { birthplaces: ['炎'] };
  assert.equal(matchesOperatorTags(all, selected, 'intersection'), true);
  assert.equal(matchesOperatorTags(some, selected, 'intersection'), false);
  assert.equal(matchesOperatorTags(some, selected, 'union'), true);
  assert.equal(matchesOperatorTags({}, selected, 'union'), false);
  assert.equal(matchesOperatorTags(some, selected, 'difference'), true);
  assert.equal(matchesOperatorTags(all, selected, 'difference'), false);
  const base = { facet: 'birthplaces', value: '炎' };
  assert.equal(matchesOperatorTags(oneLocation, selected, 'difference', base), true);
  assert.equal(matchesOperatorTags(some, selected, 'difference', base), false);
  for (const mode of ['category', 'intersection', 'union', 'difference']) {
    assert.equal(matchesOperatorTags({}, new Map(), mode), true);
  }
});

test('long facet lists split into ranges and story events group by type and Beijing release year', () => {
  const races = Array.from({ length: 25 }, (_, index) => `族群 ${index + 1}`);
  const operators = [{ races, storyEvents: ['activity', 'main', 'undated', 'missing'] }];
  const race = buildOperatorFacet('races', operators, []);
  assert.deepEqual(
    race.groups.map(({ choices }) => choices.length),
    [12, 12, 1],
  );
  assert.deepEqual(
    race.groups.flatMap(({ choices }) => choices.map(({ value }) => value)),
    races,
  );
  const events = [
    {
      id: 'activity',
      name: '新年活动',
      type: 'ACTIVITY',
      startTime: Date.parse('2020-12-31T16:00:00Z') / 1000,
    },
    { id: 'undated', name: '无日期活动', type: 'ACTIVITY', startTime: 0 },
    { id: 'main', name: '主线', type: 'MAINLINE', startTime: 0 },
    { id: 'unused', name: '无人关联', type: 'ACTIVITY', startTime: 0 },
  ];
  const story = buildOperatorFacet('storyEvents', operators, events);
  assert.deepEqual(
    story.types.map(({ id }) => id),
    ['MAINLINE', 'ACTIVITY'],
  );
  assert.deepEqual(
    story.types[1].groups.map(({ id }) => id),
    ['2021', 'undated'],
  );
  assert.equal(story.choices.length, 3);
});
