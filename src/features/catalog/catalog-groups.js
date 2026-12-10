import { chronologyYears, undatedStoryYear } from './chronology.js';

export const chapterTypeLabels = {
  MAINLINE: '主线',
  ACTIVITY: '活动',
  MINI_ACTIVITY: '小型活动',
  ROGUELIKE: '集成战略',
  EXTRA: '补充',
  NONE: '其他',
};

export function operatorRecordIds(catalog) {
  return new Set((catalog.operators ?? []).flatMap((operator) => operator.recordChapters ?? []));
}

export function catalogEventGroup(
  event,
  chapters,
  { key = `event:${event.id}`, label = event.name, date } = {},
) {
  return {
    key,
    label,
    entries: chapters.map((chapter) => ({ chapter })),
    date,
    category: chapterTypeLabels[event.type] ?? event.type,
  };
}

export function groupCatalogChapters({
  catalog,
  eventsById,
  chaptersByEvent,
  activityYears,
  storyChronology,
  sort,
  query = '',
  type,
  year,
  storylineId,
}) {
  const sections = [];
  const records = operatorRecordIds(catalog);
  const needle = query.trim().toLocaleLowerCase();
  function matches(chapter, label) {
    return (
      !records.has(chapter.id) &&
      (!type || chapter.type === type) &&
      (!needle ||
        [label, chapter.title, chapter.code, chapter.key, chapter.tag]
          .join(' ')
          .toLocaleLowerCase()
          .includes(needle))
    );
  }
  function eventGroup(event, options = {}) {
    const { label = event.name, chapters = chaptersByEvent.get(event.id) ?? [] } = options;
    const matching = chapters.filter((chapter) => matches(chapter, label));
    if (matching.length) return catalogEventGroup(event, matching, options);
  }
  function section(label, groups, options = {}) {
    const available = groups.filter(Boolean);
    if (available.length) sections.push({ label, groups: available, ...options });
  }

  if (sort === 'storyline') {
    const storyline = catalog.storylines?.find((item) => item.id === storylineId);
    let label = '';
    let groups = [];
    for (const [index, location] of (storyline?.locations ?? []).entries()) {
      if (location.type === 'MAINLINE_SPLIT') {
        section(label, groups);
        label = location.name;
        groups = [];
        continue;
      }
      const prefix = { BEFORE: '前置 · ', AFTER: '后续 · ' }[location.type] ?? '';
      const title = prefix + location.name;
      const event = eventsById.get(location.eventId);
      const key = `storyline:${storyline.id}:${index}`;
      if (event) groups.push(eventGroup(event, { key, label: title }));
      else if (!type && title.toLocaleLowerCase().includes(needle))
        groups.push({ key, label: title, entries: [] });
    }
    section(label, groups);
  } else if (sort === 'activity-year') {
    for (const { year: opened, events } of activityYears) {
      if (year && year !== opened) continue;
      section(
        `${opened} 年`,
        events.map(({ event, date }) => eventGroup(event, { date: `${opened}-${date}` })),
      );
    }
  } else if (sort === 'chronology') {
    const dated = storyChronology.dated.filter(({ chapter }) =>
      matches(chapter, eventsById.get(chapter.eventId)?.name),
    );
    const years = chronologyYears(dated, year);
    section(
      '剧情内年份',
      Array.from(years, ([storyYear, entries]) => ({
        key: `year:${storyYear}`,
        label: `${storyYear} 年`,
        category: '泰拉纪年',
        entries,
      })),
    );
    if (!year || year === undatedStoryYear) {
      const groups = [];
      for (const [id, chapters] of storyChronology.undated) {
        const event = eventsById.get(id);
        if (event) groups.push(eventGroup(event, { key: `undated:${id}`, chapters }));
      }
      section('时间待考', groups, { collapsible: !year && !needle && years.size > 0 });
    }
  } else if (sort === 'release') {
    const events = catalog.events.slice().sort((a, b) => (b.startTime ?? -1) - (a.startTime ?? -1));
    section(
      '',
      events.map((event) => eventGroup(event)),
    );
  } else {
    const events = catalog.events
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    section(
      '主线',
      events.filter((event) => event.type === 'MAINLINE').map((event) => eventGroup(event)),
    );
    section(
      '其他剧情',
      events.filter((event) => event.type !== 'MAINLINE').map((event) => eventGroup(event)),
    );
  }
  return sections;
}

export function selectCatalogGroup(groups, { chapterId, index }, previousKey) {
  return (
    groups.find(({ key }) => key === previousKey) ??
    groups.find(({ entries }) =>
      entries.some((entry) => entry.chapter.id === chapterId && entry.index === index),
    ) ??
    groups.find(({ entries }) => entries.some(({ chapter }) => chapter.id === chapterId)) ??
    groups.find(({ entries }) => entries.length) ??
    groups[0]
  );
}
