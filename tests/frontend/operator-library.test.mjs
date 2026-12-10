import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorForSpeaker, speakerForOperator } from '../../src/features/operators/operator-library.js';
import {
  buildOperatorFacet,
  matchesOperatorTags,
  operatorFacetPages,
  sortOperatorFacetChoices,
} from '../../src/features/operators/operator-filters.js';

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
  catalog.speakersWithLines = ['共享代号', '可用代号'];
  assert.equal(speakerForOperator(catalog, operator), '可用代号');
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
  assert.equal(
    matchesOperatorTags({ professions: ['近卫'], birthplaces: ['炎'] }, selected, 'difference'),
    false,
  );
  assert.equal(
    matchesOperatorTags({ professions: ['近卫', '医疗'] }, selected, 'difference'),
    false,
  );
  const base = { facet: 'birthplaces', value: '炎' };
  assert.equal(matchesOperatorTags(oneLocation, selected, 'difference', base), true);
  assert.equal(matchesOperatorTags(some, selected, 'difference', base), false);
  for (const mode of ['category', 'intersection', 'union', 'difference']) {
    assert.equal(matchesOperatorTags({}, new Map(), mode), true);
  }
});

test('facet pages group unique tags in order using their rendered heights', () => {
  const races = Array.from({ length: 25 }, (_, index) => `族群 ${25 - index}`);
  const { choices } = buildOperatorFacet('races', [{ races }, { races: [races[0]] }], []);
  const heights = choices.map((_, index) => (index % 2 ? 64 : 44));
  const pages = operatorFacetPages(heights, 108);
  assert.equal(pages.length, 13);
  assert.ok(pages.every(({ start, end }) => end - start <= 2));
  assert.deepEqual(
    pages.flatMap(({ start, end }) => choices.slice(start, end).map(({ value }) => value)),
    races,
  );
  assert.deepEqual(operatorFacetPages([44, 64, 44], 107), [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
    { start: 2, end: 3 },
  ]);
  assert.deepEqual(operatorFacetPages([80, 44, 44], 50), [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
    { start: 2, end: 3 },
  ]);
  assert.deepEqual(operatorFacetPages([], 108), []);
});

test('all release years include dated and undated events of the current story type', () => {
  const operators = [{ storyEvents: ['activity', 'earlier', 'main', 'undated', 'missing'] }];
  const events = [
    {
      id: 'activity',
      name: '新年活动',
      type: 'ACTIVITY',
      startTime: Date.parse('2020-12-31T16:00:00Z') / 1000,
    },
    {
      id: 'earlier',
      name: '旧活动',
      type: 'ACTIVITY',
      startTime: Date.parse('2020-12-31T15:59:59Z') / 1000,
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
  const years = story.types[1].years;
  assert.deepEqual(
    years.map(({ id }) => id),
    ['all', '2021', '2020', 'undated'],
  );
  assert.deepEqual(
    new Set(years[0].choices.map(({ value }) => value)),
    new Set(['activity', 'earlier', 'undated']),
  );
  assert.deepEqual(
    years.slice(1).map(({ choices }) => choices.map(({ value }) => value)),
    [['activity'], ['earlier'], ['undated']],
  );
  assert.equal(story.choices.length, 4);
  const eventOrder = (direction) =>
    sortOperatorFacetChoices(years[0].choices, 'opening', direction).map(({ value }) => value);
  assert.deepEqual(eventOrder('asc'), ['earlier', 'activity', 'undated']);
  assert.deepEqual(eventOrder('desc'), ['activity', 'earlier', 'undated']);
});

test('facet ordering uses the initial, associated operator count or latest known release', () => {
  const operators = [
    { name: '早期干员', races: ['角族', '共选'], releaseDate: '2022-01-01' },
    { name: '同期甲', races: ['角族'], releaseDate: '2025-01-01' },
    { name: '同期乙', races: ['角族'], releaseDate: '2025-01-01' },
    { name: '同期甲', races: ['角族'], releaseDate: '2025-01-01' },
    { name: '海民干员', races: ['海民'], releaseDate: '2019-01-01' },
    { name: '日期不详', races: ['无日期'] },
  ];
  const initials = { 角族: 'J', 共选: 'G', 海民: 'H', 无日期: 'W' };
  const { choices } = buildOperatorFacet('races', operators, [], initials);
  const values = (orderBy, direction) =>
    sortOperatorFacetChoices(choices, orderBy, direction).map(({ value }) => value);
  assert.deepEqual(values('initial', 'asc'), ['共选', '海民', '角族', '无日期']);
  assert.deepEqual(values('initial', 'desc'), ['无日期', '角族', '海民', '共选']);
  assert.equal(values('count', 'desc')[0], '角族');
  assert.equal(values('count', 'asc').at(-1), '角族');
  assert.deepEqual(values('operatorRelease', 'desc'), ['角族', '共选', '海民', '无日期']);
  assert.deepEqual(values('operatorRelease', 'asc'), ['海民', '共选', '角族', '无日期']);
  const latestRace = choices.find(({ value }) => value === '角族');
  assert.equal(latestRace.latestOperatorRelease, '2025-01-01');
  assert.deepEqual(latestRace.latestOperatorNames, new Set(['同期甲', '同期乙']));
  assert.equal(choices.find(({ value }) => value === '无日期').latestOperatorNames, undefined);
});
