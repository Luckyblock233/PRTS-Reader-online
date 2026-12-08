import { operatorPagePath } from '../src/lib/routes.js';
import { RECORD_READER_READY, RECORD_READER_RETURN, recordReaderUrl } from './operator-records.js';

const HISTORY_KEY = 'operatorRecordReader';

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

export function initRecordReader({ beforeOpen, afterClose } = {}) {
  const dialog = document.getElementById('recordReader');
  const title = document.getElementById('recordReaderTitle');
  const waiting = document.getElementById('recordReaderWaiting');
  const loadingBack = document.getElementById('recordReaderLoadingBack');
  const host = document.getElementById('recordReaderHost');
  let active;
  let lastEntry;
  let mountedEntry;
  let frame;
  let sequence = 0;

  function show(entry) {
    beforeOpen?.();
    active = entry;
    entry.returning = false;
    entry.originScroll = captureOriginScroll(entry.trigger);
    title.textContent = entry.chapter.title;
    if (mountedEntry !== entry) {
      mountedEntry = entry;
      waiting.hidden = false;
      frame = document.createElement('iframe');
      frame.id = 'recordReaderFrame';
      frame.title = `${entry.chapter.title} · 干员秘录`;
      frame.src = recordReaderUrl(entry.chapter.id, entry.index, entry.keyword);
      host.replaceChildren(frame);
    }
    dialog.showModal();
    (waiting.hidden ? frame : loadingBack).focus({ preventScroll: true });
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
    dialog.close();
    if (restoreOrigin && entry.trigger?.isConnected) entry.trigger.focus({ preventScroll: true });
    afterClose?.();
    if (restoreOrigin) {
      for (const { element, top, left } of entry.originScroll) {
        if (element.isConnected) element.scrollTo({ top, left, behavior: 'instant' });
      }
    }
    window.dispatchEvent(new Event('reader:recordclosed'));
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

  function guardDoubleClick(x, y) {
    const trigger = active?.trigger;
    document.addEventListener(
      'click',
      (next) => {
        if (next.detail <= 1 || Math.abs(next.clientX - x) > 6 || Math.abs(next.clientY - y) > 6)
          return;
        next.preventDefault();
        next.stopPropagation();
        if (!dialog.open && trigger?.isConnected) trigger.focus({ preventScroll: true });
      },
      { capture: true, once: true },
    );
  }

  function goBack() {
    if (!active || active.returning) return;
    active.returning = true;
    if (active.direct) location.assign(operatorPagePath(active.operator.id, 'records'));
    else if (history.state?.[HISTORY_KEY] === active.token) history.back();
    else dismiss(true);
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frame?.contentWindow) return;
    if (event.data?.type === RECORD_READER_READY) {
      waiting.hidden = true;
      if (dialog.open) frame.focus({ preventScroll: true });
    } else if (event.data?.type === RECORD_READER_RETURN && dialog.open) {
      const { x, y } = event.data;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const rect = frame.getBoundingClientRect();
        guardDoubleClick(x + rect.left, y + rect.top);
      }
      goBack();
    }
  });
  loadingBack.onclick = (event) => {
    if (event.detail === 1) guardDoubleClick(event.clientX, event.clientY);
    goBack();
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    goBack();
  });
  return { open, restoreHistory, isOpen: () => dialog.open };
}
