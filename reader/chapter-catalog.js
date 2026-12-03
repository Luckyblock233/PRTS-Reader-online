import { groupActivityReleases } from './activity-calendar.js';
import { chapterTypeLabels, groupCatalogChapters, selectCatalogGroup } from './catalog-groups.js';
import { indexStoryChronology, undatedStoryYear } from './chronology.js';

const $ = (id) => document.getElementById(id);
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function revealIn(scroller, target) {
  if (!target || !scroller.clientHeight) return;
  const frame = scroller.getBoundingClientRect();
  const row = target.getBoundingClientRect();
  if (row.top < frame.top || row.bottom > frame.bottom)
    scroller.scrollTop += row.top - frame.top - (frame.height - row.height) / 2;
}

export function initChapterCatalog({ getPosition, onSelect, eventsById, chaptersByEvent }) {
  const dialog = $('chapterPanel');
  const trigger = $('catalogToggle');
  const tree = $('tree');
  const search = $('catalogSearch');
  const sortControl = $('sort');
  const typeControl = $('type');
  const reset = $('catalogReset');
  const indexScroll = $('catalogIndexScroll');
  const scroll = $('catalogScroll');
  const entries = $('catalogEntries');
  const title = $('catalogGroupTitle');
  const context = $('catalogGroupContext');
  const count = $('catalogGroupCount');
  const narrow = matchMedia('(max-width: 760px)');
  let catalog;
  let activityYears;
  let storyChronology;
  let renderedPosition;
  let selectedGroup;
  let selectedButton;
  let indexReturnScroll = 0;

  function choose(id, index) {
    dialog.close();
    onSelect(id, index);
  }

  function chapterRow(entry, isCurrent) {
    const { chapter, index, label, reference } = entry;
    const row = make('li', 'catalogEntry');
    const button = make('button', 'catalogChapter');
    button.type = 'button';
    const fallback = chapterTypeLabels[chapter.type] ?? chapter.type;
    const code = label || chapter.code || chapter.tag || fallback;
    const metadata = label
      ? [chapter.code, eventsById.get(chapter.eventId)?.name, chapter.tag]
      : [chapter.tag !== code && (chapter.tag || fallback)];
    const description = make('span', 'catalogChapterTitle', chapter.title);
    const descriptionMeta = metadata.filter(Boolean).join(' · ');
    if (descriptionMeta) description.append(make('small', 'catalogChapterMeta', descriptionMeta));
    const marker = make('span', 'catalogChapterMarker', isCurrent ? '在读' : '↗');
    marker.setAttribute('aria-hidden', 'true');
    button.append(make('span', 'catalogChapterCode', code), description, marker);
    if (isCurrent) button.setAttribute('aria-current', 'true');
    button.onclick = () => choose(chapter.id, index);
    row.append(button);
    if (typeof reference?.url === 'string' && reference.url.startsWith('https://')) {
      const link = make('a', 'chronologyReference', '年表参考');
      link.href = reference.url;
      link.title = reference.title;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
    }
    return row;
  }

  function showGroup(group, button, position) {
    selectedButton?.removeAttribute('aria-current');
    selectedGroup = group;
    selectedButton = button;
    button?.setAttribute('aria-current', 'true');
    title.textContent = group?.label ?? '没有匹配的篇章';
    context.textContent = [group?.category, group?.date].filter(Boolean).join(' · ');
    context.hidden = !context.textContent;
    const amount = group?.entries.length ?? 0;
    count.textContent = amount
      ? `${amount} ${group.entries[0].index === undefined ? '篇' : '条纪年定位'}`
      : '';
    count.hidden = !count.textContent;
    if (group?.entries.length) {
      const ledger = make('ol', 'catalogLedger');
      const related = group.entries.filter(({ chapter }) => chapter.id === position.chapterId);
      const current = related.find(({ index }) => index === position.index) ?? related[0];
      for (const entry of group.entries) ledger.append(chapterRow(entry, entry === current));
      entries.replaceChildren(ledger);
    } else {
      entries.replaceChildren(
        make('p', 'hint', group ? '暂无关联章节。' : '试试其他关键词或筛选条件。'),
      );
    }
    scroll.scrollTop = 0;
    revealIn(scroll, entries.querySelector('[aria-current]'));
  }

  function renderIndex(position, preferredKey) {
    const sort = sortControl.value;
    reset.disabled = !search.value && !typeControl.value && sort === 'source';
    const keepUndatedOpen = tree.querySelector('.catalogUndated')?.open;
    $('storylinePicker').hidden = sort !== 'storyline';
    $('activityYearPicker').hidden = sort !== 'activity-year';
    $('chronologyPicker').hidden = sort !== 'chronology';
    const sections = groupCatalogChapters({
      catalog,
      eventsById,
      chaptersByEvent,
      activityYears,
      storyChronology,
      sort,
      query: search.value,
      type: typeControl.value,
      year: sort === 'chronology' ? $('chronologyYear').value : $('activityYear').value,
      storylineId: $('storylineSelect').value,
    });
    const groups = sections.flatMap((section) => section.groups);
    const target = selectCatalogGroup(groups, position, preferredKey);
    const total = groups.reduce((sum, group) => sum + group.entries.length, 0);
    $('catalogMatchCount').textContent = `${groups.length} 组 · ${total} 条目`;
    const index = document.createDocumentFragment();
    let targetButton;
    for (const section of sections) {
      const block = make(section.collapsible ? 'details' : 'section');
      if (section.collapsible) {
        block.className = 'catalogUndated';
        block.open = Boolean(keepUndatedOpen || section.groups.includes(target));
        block.append(make('summary', 'catalogIndexLabel', section.label));
      } else if (section.label) {
        block.append(make('h4', 'catalogIndexLabel', section.label));
      }
      for (const group of section.groups) {
        const button = make('button', 'catalogGroup');
        button.type = 'button';
        button.setAttribute('aria-controls', 'catalogStage');
        const amount = group.entries.length;
        const unit = group.entries[0]?.index === undefined ? '篇' : '条';
        const meta = make('span', 'catalogGroupMeta', amount ? `${amount} ${unit}` : '暂无');
        if (group.date) {
          const time = make('time', '', group.date.slice(5));
          time.dateTime = group.date;
          meta.append(time);
        }
        button.append(make('span', '', group.label), meta);
        button.onclick = (event) => {
          indexReturnScroll = indexScroll.scrollTop;
          dialog.dataset.step = 'chapters';
          showGroup(group, button, renderedPosition);
          if (narrow.matches || event.detail === 0) title.focus({ preventScroll: true });
        };
        if (group === target) targetButton = button;
        block.append(button);
      }
      index.append(block);
    }
    if (!groups.length)
      index.append(make('p', 'hint', '没有匹配的分组。可以换个关键词或重置筛选。'));
    tree.replaceChildren(index);
    renderedPosition = position;
    indexReturnScroll = 0;
    indexScroll.scrollTop = 0;
    showGroup(target, targetButton, position);
    revealIn(indexScroll, targetButton);
  }

  function addOption(select, value, label) {
    const option = make('option', '', label);
    option.value = value;
    $(select).append(option);
  }

  function setData(data) {
    catalog = data;
    if (catalog.storylines?.length) {
      $('storylineOption').hidden = false;
      $('storylineOption').disabled = false;
      for (const storyline of catalog.storylines)
        addOption('storylineSelect', storyline.id, storyline.name);
    }
    for (const type of [...new Set(catalog.chapters.map((chapter) => chapter.type))].sort())
      addOption('type', type, chapterTypeLabels[type] ?? type);
    activityYears = groupActivityReleases(catalog.events);
    for (const { year } of activityYears) addOption('activityYear', year, `${year} 年`);
    storyChronology = indexStoryChronology(catalog.chapters, catalog.chronology);
    for (const year of storyChronology.years) addOption('chronologyYear', year, `${year} 年`);
    addOption('chronologyYear', undatedStoryYear, '时间待考');
    trigger.disabled = false;
  }

  trigger.onclick = () => {
    if (!catalog || dialog.open) return;
    dialog.dataset.step = 'groups';
    dialog.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    const position = getPosition();
    if (
      !renderedPosition ||
      renderedPosition.chapterId !== position.chapterId ||
      (sortControl.value === 'chronology' && renderedPosition.index !== position.index)
    ) {
      renderIndex(position);
    } else revealIn(indexScroll, selectedButton);
  };
  $('catalogGroupsBack').onclick = () => {
    dialog.dataset.step = 'groups';
    indexScroll.scrollTop = indexReturnScroll;
    (selectedButton ?? search).focus({ preventScroll: true });
    revealIn(indexScroll, selectedButton);
  };
  reset.onclick = () => {
    search.value = '';
    sortControl.value = 'source';
    typeControl.value = '';
    $('storylineSelect').selectedIndex = 0;
    $('activityYear').value = '';
    $('chronologyYear').value = '';
    dialog.dataset.step = 'groups';
    renderIndex(getPosition());
    (selectedButton ?? indexScroll).focus({ preventScroll: true });
  };
  $('catalogClose').onclick = () => dialog.close();
  search.addEventListener('keydown', (event) => {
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
    indexScroll.scrollTo({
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
      if (dialog.open) renderIndex(getPosition(), selectedGroup?.key);
    });
  return { setData };
}
