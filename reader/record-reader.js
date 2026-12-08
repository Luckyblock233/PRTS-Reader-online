import { operatorPagePath } from '../src/lib/routes.js';
import {
  firstFullyVisibleReadingIndex,
  readingIndexAt,
  stepReadingIndex,
} from './reading-session.js';
import { initRecordNotes } from './record-notes.js';
import { initScenePreview } from './scene-preview.js';
import { readData } from './static-data.js';
import { createIcon, decorateControl } from './ui-controls.js';
import {
  createStoryLine,
  hasStoryContent,
  isReadingText,
  plainStoryText,
  storyChoiceDestination,
  storyChoices,
  storyLineText,
} from './story-prose.js';

const HISTORY_KEY = 'operatorRecordReader';
const $ = (id) => document.getElementById(id);

function captureOriginScroll(trigger) {
  const containers = new Set([document.scrollingElement]);
  for (let element = trigger?.parentElement; element; element = element.parentElement) {
    if (element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth)
      containers.add(element);
  }
  return [...containers].map((element) => ({
    element,
    top: element.scrollTop,
    left: element.scrollLeft,
  }));
}

export function initRecordReader({ openImage, getCatalog, getNotes, beforeOpen, onNotesChanged }) {
  const dialog = $('recordReader');
  const back = $('recordReaderBack');
  const scroller = $('recordReaderScroll');
  const content = $('recordReaderContent');
  const title = $('recordReaderTitle');
  const owner = $('recordReaderOwner');
  const status = $('recordReaderStatus');
  const tools = $('recordReaderTools');
  const toolsToggle = tools.querySelector('summary');
  const findToggle = $('recordReaderFindToggle');
  const find = $('recordReaderFind');
  const query = $('recordReaderQuery');
  const mode = $('recordReaderMode');
  const speaker = $('recordReaderSpeaker');
  const progress = $('recordReaderProgress');
  const rows = new Map();
  let readingRows = [];
  let active;
  let chapter;
  let sceneChapter;
  let selected;
  let fromScroll = false;
  let lastEntry;
  let sequence = 0;
  let revision = 0;

  const notes = initRecordNotes({
    getCatalog,
    getNotes,
    jump(index) {
      tools.open = false;
      jump(index);
    },
  });
  const visibleIndex = () => readingIndexAt(readingRows, scroller.getBoundingClientRect().top);
  const scene = initScenePreview({
    workspace: dialog,
    scrollArea: scroller,
    panel: $('recordScene'),
    toggle: $('recordSceneToggle'),
    findRow: (index) => rows.get(index),
    visibleIndex,
    fullyVisibleIndex: (viewport, floatingWindow) =>
      firstFullyVisibleReadingIndex(readingRows, viewport, floatingWindow),
    getSelection: () => ({ line: selected, fromScroll }),
    selectVisibleLine: (index) => select(index, true),
    windowViewport: ({ left, right, bottom }) => ({
      left,
      right,
      top: scroller.getBoundingClientRect().top,
      bottom,
    }),
    isReading: () => dialog.open,
    openImage,
    preferencePrefix: 'terra-record',
    defaultEnabled: true,
    requireArtwork: true,
  });

  function select(index, byScroll = false) {
    const line = rows.has(index) ? chapter.lines[index] : null;
    if (selected !== line) {
      rows.get(selected?.index)?.classList.remove('selected');
      selected = line;
      rows.get(index)?.classList.add('selected');
      notes.select(line);
    }
    fromScroll = Boolean(line && byScroll);
    if (!byScroll) scene.refresh();
    return line;
  }

  function locate(index, moveFocus = false, center = false) {
    const exact = rows.has(index) ? index : [...rows.keys()].find((value) => value >= index);
    const row = rows.get(exact);
    if (!row) return;
    select(exact);
    const { top, height } = row.getBoundingClientRect();
    const space = center ? Math.max(12, (scroller.clientHeight - height) / 2) : 12;
    scroller.scrollTop += top - scroller.getBoundingClientRect().top - space;
    if (moveFocus) row.focus({ preventScroll: true });
  }

  function updateProgress() {
    if (progress.hidden) return;
    const remaining = scroller.scrollHeight - scroller.clientHeight;
    progress.value = remaining > 0 ? Math.round((100 * scroller.scrollTop) / remaining) : 100;
  }

  function setFindOpen(open, focus = false) {
    find.hidden = !open;
    findToggle.setAttribute('aria-expanded', String(open));
    if (open) tools.open = false;
    if (focus) (open ? query : findToggle).focus({ preventScroll: true });
  }

  function closeActiveTool() {
    if (tools.open) {
      tools.open = false;
      toolsToggle.focus({ preventScroll: true });
      return true;
    }
    if (find.hidden) return false;
    setFindOpen(false, true);
    return true;
  }

  function jump(index) {
    if (query.value || speaker.value || !hasStoryContent(chapter.lines[index])) {
      query.value = speaker.value = '';
      if (!hasStoryContent(chapter.lines[index])) mode.value = 'all';
      render();
    }
    locate(index, true, true);
  }

  function choiceGroup(line) {
    const choices = document.createElement('div');
    choices.className = 'recordChoice';
    for (const { label, target } of storyChoices(line)) {
      const destination = storyChoiceDestination(chapter, target);
      const text = plainStoryText(label);
      if (!text && !destination) continue;
      const option = document.createElement(destination ? 'button' : 'span');
      option.textContent = text || '继续';
      if (destination) {
        option.type = 'button';
        option.className = 'uiButton';
        option.append(createIcon('arrow-right'));
        option.onclick = (event) => {
          event.stopPropagation();
          jump(destination.index);
        };
      } else option.className = 'recordChoiceText';
      choices.append(option);
    }
    return choices;
  }

  function render(index, { keepScroll = false } = {}) {
    const raw = mode.value === 'raw';
    const keyword = query.value.trim();
    const needle = keyword.toLocaleLowerCase();
    const label = speaker.value;
    const previousScroll = scroller.scrollTop;
    notes.select(null);
    notes.setVisible(!raw);
    rows.clear();
    readingRows = [];
    selected = null;
    if (raw) {
      const source = document.createElement('pre');
      source.textContent = JSON.stringify(chapter.raw, null, 2);
      content.replaceChildren(source);
      setFindOpen(false);
    } else {
      for (const line of chapter.lines) {
        if ((mode.value === 'read' && !hasStoryContent(line)) || (label && line.speaker !== label))
          continue;
        const text = storyLineText(line);
        if (
          needle &&
          !`${line.speaker} ${plainStoryText(text)}`.toLocaleLowerCase().includes(needle)
        )
          continue;
        const row = createStoryLine(line, {
          text: line.kind === 'choice' && !keyword ? line.text || null : text,
          keyword: keyword || active.keyword,
        });
        row.dataset.recordIndex = line.index;
        if (isReadingText(line)) {
          row.dataset.readingIndex = line.index;
          readingRows.push(row);
        }
        row.tabIndex = -1;
        row.onclick = () => select(line.index);
        if (line.kind === 'choice') row.append(choiceGroup(line));
        rows.set(line.index, row);
      }
      content.replaceChildren(...rows.values());
    }
    status.hidden = raw || Boolean(rows.size);
    status.textContent = rows.size ? '' : '没有符合条件的段落。';
    findToggle.hidden = raw;
    findToggle.toggleAttribute('data-query-active', Boolean(keyword));
    speaker.disabled = raw;
    const summary = [
      !raw && keyword && `匹配「${keyword}」的段落 ${rows.size} 条`,
      !raw && label && `发言标签「${label}」`,
      !raw && !keyword && active.keyword && `检索定位「${active.keyword}」`,
      mode.value === 'all' && '含脚本指令',
      raw && '源 JSON',
    ].filter(Boolean);
    $('recordReaderFilterBar').hidden = !summary.length;
    $('recordReaderMatch').textContent = summary.join(' · ');
    const nextScene = raw ? null : chapter;
    if (sceneChapter !== nextScene) {
      sceneChapter = nextScene;
      scene.setChapter(sceneChapter);
    }
    if (keepScroll) scroller.scrollTop = previousScroll;
    else scroller.scrollTop = 0;
    if (Number.isInteger(index)) locate(index);
    progress.hidden = raw || Boolean(keyword || label) || !readingRows.length;
    updateProgress();
    scene.refresh();
  }

  async function load(entry) {
    const ticket = ++revision;
    status.hidden = false;
    status.textContent = '正在读取干员秘录…';
    try {
      const next = await readData(`data/chapters/${encodeURIComponent(entry.chapter.id)}.json`);
      if (ticket !== revision) return;
      chapter = next;
      notes.setChapter(chapter.meta);
      const speakers = chapter.meta.speakers ?? [];
      speaker.replaceChildren(
        new Option('全部说话人', ''),
        ...speakers.map((name) => new Option(name, name)),
      );
      speaker.value = entry.speaker ?? '';
      $('recordReaderFilters').hidden = false;
      speaker.hidden = speaker.labels[0].hidden = !speakers.length;
      render(entry.selectedIndex === undefined ? entry.index : entry.selectedIndex);
      if (entry.scrollTop !== undefined) scroller.scrollTop = entry.scrollTop;
      if (entry.selectedIndex !== undefined) fromScroll = entry.fromScroll;
      updateProgress();
      scene.refresh();
    } catch {
      if (ticket !== revision) return;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '重试';
      decorateControl(retry, 'refresh-cw');
      retry.onclick = () => load(entry);
      status.replaceChildren('暂时无法读取秘录。 ', retry);
    }
  }

  function show(entry) {
    beforeOpen?.();
    active = entry;
    entry.returning = false;
    entry.originScroll = captureOriginScroll(entry.trigger);
    title.textContent = entry.chapter.title;
    owner.textContent = entry.operator.name;
    query.value = entry.query ?? '';
    mode.value = entry.mode ?? 'read';
    setFindOpen(false);
    content.replaceChildren();
    dialog.showModal();
    back.focus({ preventScroll: true });
    scroller.scrollTop = 0;
    void load(entry);
  }

  function open(chapter, operator, { trigger, index, keyword, direct = false } = {}) {
    if (dialog.open) return;
    const entry = {
      chapter,
      operator,
      trigger: trigger ?? document.activeElement,
      index,
      keyword,
      address: location.href,
      direct,
    };
    if (!direct) {
      entry.token = `${performance.timeOrigin}:${++sequence}`;
      history.pushState({ ...history.state, [HISTORY_KEY]: entry.token }, '');
      lastEntry = entry;
    }
    show(entry);
  }

  function dismiss(restoreOrigin) {
    if (!active) return;
    const entry = active;
    active = null;
    entry.scrollTop = scroller.scrollTop;
    entry.selectedIndex = selected?.index ?? null;
    entry.fromScroll = fromScroll;
    entry.query = query.value;
    entry.speaker = speaker.value;
    entry.mode = mode.value;
    revision++;
    const notesChanged = notes.setChapter(null);
    dialog.close();
    chapter = sceneChapter = selected = null;
    rows.clear();
    readingRows = [];
    scene.setChapter(null);
    tools.open = false;
    for (const id of ['recordReaderFilters', 'recordReaderFilterBar', 'recordReaderFindToggle'])
      $(id).hidden = true;
    progress.hidden = true;
    content.replaceChildren();
    if (restoreOrigin && entry.trigger?.isConnected) entry.trigger.focus({ preventScroll: true });
    if (notesChanged) onNotesChanged?.();
    if (restoreOrigin) {
      for (const { element, top, left } of entry.originScroll) {
        if (element.isConnected) element.scrollTo({ top, left, behavior: 'instant' });
      }
    }
  }

  findToggle.onclick = () => setFindOpen(find.hidden, true);
  $('recordReaderFindClose').onclick = () => setFindOpen(false, true);
  query.addEventListener('input', () => render());
  speaker.onchange = () => render();
  mode.onchange = () => render(selected?.index, { keepScroll: true });
  $('recordReaderReset').onclick = () => {
    const index = selected?.index ?? visibleIndex();
    mode.value = 'read';
    query.value = speaker.value = '';
    active.keyword = '';
    render(index, { keepScroll: true });
    if (find.hidden) scroller.focus({ preventScroll: true });
    else query.focus({ preventScroll: true });
  };
  scroller.addEventListener('scroll', updateProgress, { passive: true });
  const progressObserver = new ResizeObserver(updateProgress);
  progressObserver.observe(scroller);
  progressObserver.observe(content);
  let appearanceAnchor;
  window.addEventListener('reader:beforeappearance', () => {
    if (!dialog.open || !scroller.scrollTop) return;
    const row = rows.get(visibleIndex());
    if (row) appearanceAnchor = { row, top: row.getBoundingClientRect().top };
  });
  window.addEventListener('reader:appearance', () => {
    if (!appearanceAnchor) return;
    const { row, top } = appearanceAnchor;
    if (row.isConnected) scroller.scrollTop += row.getBoundingClientRect().top - top;
    appearanceAnchor = null;
  });
  window.addEventListener('pagehide', notes.saveDraft);
  dialog.addEventListener('pointerdown', (event) => {
    if (tools.open && !tools.contains(event.target)) tools.open = false;
  });
  dialog.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      !event.isComposing &&
      !event.defaultPrevented &&
      closeActiveTool()
    ) {
      event.preventDefault();
      return;
    }
    if (
      event.isComposing ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !['ArrowUp', 'ArrowDown'].includes(event.key) ||
      !scroller.contains(event.target) ||
      event.target.closest('button, a, summary, input, select, textarea')
    )
      return;
    const index = stepReadingIndex(
      readingRows.map((row) => Number(row.dataset.readingIndex)),
      selected?.index ?? visibleIndex(),
      event.key === 'ArrowDown' ? 1 : -1,
    );
    if (index === null) return;
    event.preventDefault();
    locate(index, true, true);
  });

  function restoreHistory() {
    const token = history.state?.[HISTORY_KEY];
    if (token && token === lastEntry?.token && location.href === lastEntry.address) {
      if (!dialog.open) show(lastEntry);
      return true;
    }
    if (!active) return false;
    const sameOrigin = !active.direct && location.href === active.address;
    dismiss(sameOrigin);
    return sameOrigin;
  }

  function goBack() {
    if (!active || active.returning) return;
    active.returning = true;
    if (active.direct) {
      notes.saveDraft();
      location.assign(operatorPagePath(active.operator.id, 'records'));
    } else if (history.state?.[HISTORY_KEY] === active.token) history.back();
    else dismiss(true);
  }
  back.onclick = (event) => {
    if (event.detail === 1) {
      const { clientX, clientY } = event;
      const trigger = active?.trigger;
      // The next click of a double-click may land on the restored page.
      document.addEventListener(
        'click',
        (next) => {
          if (
            next.detail > 1 &&
            Math.abs(next.clientX - clientX) <= 6 &&
            Math.abs(next.clientY - clientY) <= 6
          ) {
            next.preventDefault();
            next.stopPropagation();
            if (!dialog.open && trigger?.isConnected) trigger.focus({ preventScroll: true });
          }
        },
        { capture: true, once: true },
      );
    }
    goBack();
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!closeActiveTool()) goBack();
  });
  return { open, restoreHistory, isOpen: () => dialog.open };
}
