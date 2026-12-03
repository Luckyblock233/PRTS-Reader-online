import { groupActivityReleases } from './activity-calendar.js';
import { chronologyYears, indexStoryChronology, undatedStoryYear } from './chronology.js';

const $ = (id) => document.getElementById(id);
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function initChapterCatalog({ getPosition, onSelect, eventsById, chaptersByEvent }) {
  const dialog = $('chapterPanel');
  const trigger = $('catalogToggle');
  const tree = $('tree');
  const scroll = $('catalogScroll');
  let catalog;
  let activityYears;
  let storyChronology;
  let renderedPosition;

  function revealCurrentChapter() {
    const chapter = tree.querySelector('[aria-current="true"]');
    if (!chapter || chapter.closest('.chronologyUndated:not([open])')) return;
    const bounds = scroll.getBoundingClientRect();
    const target = chapter.getBoundingClientRect();
    scroll.scrollTop += target.top - bounds.top - (scroll.clientHeight - target.height) / 2;
  }

  function choose(id, index) {
    dialog.close();
    onSelect(id, index);
  }

  function renderTree({ chapterId, index: activeIndex }, reveal = false) {
    const q = $('catalogSearch').value.trim().toLocaleLowerCase();
    const type = $('type').value;
    const pendingDatesOpen = Boolean(tree.querySelector('.chronologyUndated[open]'));
    tree.replaceChildren();
    const sort = $('sort').value;
    const isStoryline = sort === 'storyline';
    const isActivityYear = sort === 'activity-year';
    const isChronology = sort === 'chronology';
    $('storylinePicker').hidden = !isStoryline;
    $('activityYearPicker').hidden = !isActivityYear;
    $('chronologyPicker').hidden = !isChronology;
    let total = 0;
    function matchesChapter(c, label) {
      return (
        (!type || c.type === type) &&
        (!q || [label, c.title, c.code, c.key, c.tag].join(' ').toLocaleLowerCase().includes(q))
      );
    }
    function appendEvent(
      ev,
      label = ev.name,
      parent = tree,
      releaseDate,
      chapterList = chaptersByEvent.get(ev.id) || [],
    ) {
      const chapters = chapterList.filter((c) => matchesChapter(c, label));
      if (!chapters.length) return;
      total += chapters.length;
      const d = make('details');
      d.open = Boolean(q || chapters.some((c) => c.id === chapterId));
      const s = make('summary', '', label);
      s.append(make('span', '', chapters.length));
      if (releaseDate) {
        const date = make('time', 'activityDate', releaseDate.slice(5));
        date.dateTime = releaseDate;
        s.append(date);
      }
      const entries = make('div', 'catalogEntries');
      d.append(s, entries);
      for (const c of chapters) {
        const b = make(
          'button',
          'chapter' + (c.id === chapterId ? ' active' : ''),
          `${c.code} ${c.title}`,
        );
        b.append(make('small', '', c.tag || c.type));
        b.type = 'button';
        if (c.id === chapterId) b.setAttribute('aria-current', 'true');
        b.onclick = () => choose(c.id);
        entries.append(b);
      }
      parent.append(d);
    }
    if (isStoryline) {
      const storyline = catalog.storylines?.find((line) => line.id === $('storylineSelect').value);
      for (const location of storyline?.locations || []) {
        if (location.type === 'MAINLINE_SPLIT') {
          if (!q && !type) tree.append(make('h3', 'storylineSplit', location.name));
          continue;
        }
        const prefix = { BEFORE: '前置 · ', AFTER: '后续 · ' }[location.type] || '';
        const label = prefix + location.name;
        const event = eventsById.get(location.eventId);
        if (event) appendEvent(event, label);
        else if (!type && label.toLocaleLowerCase().includes(q)) {
          tree.append(make('p', 'hint', `${label} · 暂无关联章节`));
        }
      }
    } else if (isActivityYear) {
      const yearFilter = $('activityYear').value;
      for (const { year, events } of activityYears) {
        if (yearFilter && yearFilter !== year) continue;
        const group = make('section');
        group.append(make('h3', 'activityYearHeading', `${year} 年`));
        for (const { event, date } of events)
          appendEvent(event, event.name, group, `${year}-${date}`);
        if (group.childElementCount > 1) tree.append(group);
      }
    } else if (isChronology) {
      const yearFilter = $('chronologyYear').value;
      const matches = storyChronology.dated.filter(({ chapter }) =>
        matchesChapter(chapter, eventsById.get(chapter.eventId)?.name),
      );
      const groups = chronologyYears(matches, yearFilter);
      const currentMarkers = [...groups.values()]
        .flat()
        .filter(({ chapter }) => chapter.id === chapterId);
      const activeMarker =
        currentMarkers.find(({ index }) => index === activeIndex) ?? currentMarkers[0];
      for (const [year, markers] of groups) {
        total += markers.length;
        const group = make('details', 'chronologyYear');
        group.open = Boolean(
          yearFilter || q || markers.includes(activeMarker) || !tree.childElementCount,
        );
        const heading = make('summary', '', `${year} 年`);
        heading.append(make('span', '', markers.length));
        const entries = make('div', 'catalogEntries');
        group.append(heading, entries);
        for (const marker of markers) {
          const { chapter, index, label, reference } = marker;
          const event = eventsById.get(chapter.eventId);
          const row = make('div', 'chronologyEntry');
          const button = make(
            'button',
            `chapter chronologyChapter${marker === activeMarker ? ' active' : ''}`,
          );
          button.append(make('span', 'chronologyDate', label));
          button.append(document.createTextNode(`${chapter.code} ${chapter.title}`.trim()));
          button.append(make('small', '', [event?.name, chapter.tag].filter(Boolean).join(' · ')));
          button.type = 'button';
          if (marker === activeMarker) button.setAttribute('aria-current', 'true');
          button.onclick = () => choose(chapter.id, index);
          row.append(button);
          if (typeof reference?.url === 'string' && reference.url.startsWith('https://')) {
            const source = make('a', 'chronologyReference', '年表参考');
            source.href = reference.url;
            source.title = reference.title;
            source.target = '_blank';
            source.rel = 'noopener noreferrer';
            row.append(source);
          }
          entries.append(row);
        }
        tree.append(group);
      }
      if (!yearFilter || yearFilter === undatedStoryYear) {
        const undated = make('details', 'chronologyUndated');
        const start = total;
        for (const [eventId, chapters] of storyChronology.undated) {
          const event = eventsById.get(eventId);
          if (event) appendEvent(event, event.name, undated, undefined, chapters);
        }
        if (total > start) {
          const heading = make('summary', '', '时间待考');
          heading.append(make('span', '', total - start));
          undated.prepend(heading);
          undated.open = Boolean(pendingDatesOpen || yearFilter || q || !groups.size);
          tree.append(undated);
        }
      }
    } else {
      const events = catalog.events.slice();
      if (sort === 'release') events.sort((a, b) => (b.startTime ?? -1) - (a.startTime ?? -1));
      else
        events.sort(
          (a, b) =>
            (a.type === 'MAINLINE' ? -1 : 1) - (b.type === 'MAINLINE' ? -1 : 1) ||
            a.id.localeCompare(b.id, undefined, { numeric: true }),
        );
      for (const event of events) appendEvent(event);
    }
    if (!total) tree.append(make('p', 'hint', isActivityYear ? '没有匹配的活动' : '没有匹配章节'));
    renderedPosition = { chapterId, index: activeIndex };
    scroll.scrollTop = 0;
    if (reveal) revealCurrentChapter();
  }

  function setData(data) {
    catalog = data;
    if (catalog.storylines?.length) {
      $('storylineOption').hidden = false;
      $('storylineOption').disabled = false;
      for (const storyline of catalog.storylines) {
        const option = make('option', '', storyline.name);
        option.value = storyline.id;
        $('storylineSelect').append(option);
      }
    }
    for (const t of [...new Set(catalog.chapters.map((c) => c.type))].sort()) {
      const o = make(
        'option',
        '',
        {
          MAINLINE: '主线',
          ACTIVITY: '活动',
          MINI_ACTIVITY: '小型活动',
          ROGUELIKE: '集成战略',
          EXTRA: '补充',
          NONE: '其他 / 密录',
        }[t] || t,
      );
      o.value = t;
      $('type').append(o);
    }
    activityYears = groupActivityReleases(catalog.events);
    for (const { year } of activityYears) {
      const option = make('option', '', `${year} 年`);
      option.value = year;
      $('activityYear').append(option);
    }
    storyChronology = indexStoryChronology(catalog.chapters, catalog.chronology);
    const chronologyOptions = $('chronologyYear');
    for (const year of storyChronology.years) {
      const option = make('option', '', `${year} 年`);
      option.value = String(year);
      chronologyOptions.append(option);
    }
    const undatedOption = make('option', '', '时间待考');
    undatedOption.value = undatedStoryYear;
    chronologyOptions.append(undatedOption);
    trigger.disabled = false;
  }

  trigger.onclick = () => {
    if (!catalog || dialog.open) return;
    dialog.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    const position = getPosition();
    if (
      !renderedPosition ||
      renderedPosition.chapterId !== position.chapterId ||
      ($('sort').value === 'chronology' && renderedPosition.index !== position.index)
    ) {
      renderTree(position, true);
    }
  };
  $('catalogClose').onclick = () => dialog.close();
  $('catalogSearch').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) {
      // Search inputs otherwise consume Escape to clear the query.
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    trigger.setAttribute('aria-expanded', 'false');
    if (!document.querySelector('dialog[open]')) trigger.focus({ preventScroll: true });
  });
  window.addEventListener('reader:viewchange', () => {
    if (dialog.open) dialog.close();
  });
  $('catalogBackToTop').onclick = () => {
    scroll.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };
  for (const id of [
    'type',
    'sort',
    'catalogSearch',
    'storylineSelect',
    'activityYear',
    'chronologyYear',
  ])
    $(id).addEventListener(id === 'catalogSearch' ? 'input' : 'change', () => {
      if (dialog.open) renderTree(getPosition());
    });
  return { setData };
}
