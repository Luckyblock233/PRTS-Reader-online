import { operatorPagePath } from '../src/lib/routes.js';
import { readData } from './static-data.js';
import { createIcon, decorateControl } from './ui-controls.js';
import {
  createStoryLine,
  hasStoryContent,
  storyChoiceDestination,
  storyChoices,
} from './story-prose.js';

const HISTORY_KEY = 'operatorRecordReader';
const $ = (id) => document.getElementById(id);

export function initRecordReader() {
  const dialog = $('recordReader');
  const back = $('recordReaderBack');
  const scroller = $('recordReaderScroll');
  const content = $('recordReaderContent');
  const title = $('recordReaderTitle');
  const owner = $('recordReaderOwner');
  const status = $('recordReaderStatus');
  let active;
  let lastEntry;
  let sequence = 0;
  let revision = 0;

  async function load(entry) {
    const ticket = ++revision;
    status.hidden = false;
    status.textContent = '正在读取干员秘录…';
    try {
      const chapter = await readData(`data/chapters/${encodeURIComponent(entry.chapter.id)}.json`);
      if (ticket !== revision) return;
      const rows = [];

      function locate(index, moveFocus = false) {
        const row = rows.find((row) => Number(row.dataset.recordIndex) >= index);
        if (!row) return;
        content.querySelector('.selected')?.classList.remove('selected');
        row.classList.add('selected');
        scroller.scrollTop +=
          row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
        if (moveFocus) row.focus({ preventScroll: true });
      }

      for (const line of chapter.lines) {
        if (!hasStoryContent(line)) continue;
        const row = createStoryLine(line, {
          text: line.kind === 'choice' ? line.text || null : undefined,
          keyword: entry.keyword,
        });
        row.dataset.recordIndex = line.index;
        row.tabIndex = -1;
        if (line.kind === 'choice') {
          const choices = document.createElement('div');
          choices.className = 'recordChoice';
          for (const { label, target } of storyChoices(line)) {
            const destination = storyChoiceDestination(chapter, target);
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.disabled = !destination;
            if (destination) {
              button.classList.add('uiButton');
              button.append(createIcon('arrow-right'));
              button.onclick = () => locate(destination.index, true);
            }
            choices.append(button);
          }
          row.append(choices);
        }
        rows.push(row);
      }
      content.replaceChildren(...rows);
      status.hidden = Boolean(rows.length);
      status.textContent = rows.length ? '' : '这篇秘录暂无可读段落。';
      if (Number.isInteger(entry.index)) locate(entry.index);
      if (entry.scrollTop !== undefined) scroller.scrollTop = entry.scrollTop;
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
    active = entry;
    entry.returning = false;
    entry.originScroll = document.scrollingElement.scrollTop;
    title.textContent = entry.chapter.title;
    owner.textContent = entry.operator.name;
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
    revision++;
    dialog.close();
    content.replaceChildren();
    if (!restoreOrigin) return;
    document.scrollingElement.scrollTo({ top: entry.originScroll, behavior: 'instant' });
    if (entry.trigger?.isConnected) entry.trigger.focus({ preventScroll: true });
  }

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
    if (active.direct) location.assign(operatorPagePath(active.operator.id, 'records'));
    else if (history.state?.[HISTORY_KEY] === active.token) history.back();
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
    goBack();
  });
  return { open, restoreHistory, isOpen: () => dialog.open };
}
