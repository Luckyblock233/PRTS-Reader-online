import { renderOperatorContent } from './operator-content.js';
import { initOperatorPreview } from './operator-card.js';
import { initOperatorFilters } from './operator-filters.js';
import { renderSpeakerResults } from './speaker-search.js';
import { readData } from '../../lib/static-data.js';
import { operatorRecordChapters, operatorRecordParts } from './operator-records.js';
import { operatorPagePath, operatorPageRoute, sitePath } from '../../lib/routes.js';
import { createIcon, decorateControl } from '../../lib/ui-controls.js';

const $ = (id) => document.getElementById(id);
const profiles = new Map();
const sectionNames = {
  archive: '干员档案',
  modules: '干员模组',
  records: '干员秘录',
  speech: '历史台词',
};

export function loadOperatorProfile(id) {
  if (!profiles.has(id)) {
    profiles.set(
      id,
      readData(`data/operators/${encodeURIComponent(id)}.json`).catch((error) => {
        profiles.delete(id);
        throw error;
      }),
    );
  }
  return profiles.get(id);
}

export function operatorForSpeaker(operators, speaker) {
  let match;
  for (const operator of operators) {
    if (!operator.names.includes(speaker)) continue;
    if (match) return null;
    match = operator;
  }
  return match ?? null;
}

export function speakerForOperator(catalog, operator) {
  return (
    [operator.name, ...operator.names].find(
      (speaker) =>
        operatorForSpeaker(catalog.operators, speaker)?.id === operator.id &&
        (catalog.speakersWithLines?.includes(speaker) ??
          catalog.chapters.some((chapter) => chapter.speakers.includes(speaker))),
    ) ?? ''
  );
}

function operatorLinks(operator, hasSpeechLink, open) {
  const links = [];
  if (!operator) return links;
  for (const [kind, available] of [
    ['archive', operator.hasArchive],
    ['modules', operator.hasModules],
    ['records', operator.recordChapters?.length],
    ['speech', hasSpeechLink],
  ]) {
    if (!available) continue;
    const link = document.createElement('a');
    link.href = operatorPagePath(operator.id, kind);
    link.textContent = sectionNames[kind];
    decorateControl(
      link,
      {
        archive: 'file-text',
        modules: 'layers',
        records: 'notebook-pen',
        speech: 'message-square',
      }[kind],
    );
    link.append(createIcon('chevron-right'));
    link.dataset.section = kind;
    bindOperatorLink(link, () => open(kind));
    links.push(link);
  }
  return links;
}

function bindOperatorLink(link, open) {
  link.onclick = (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    open();
  };
}

export function initOperatorLibrary(
  loadCatalog,
  openLine,
  { standalone = false, openImage, readRecord, recordLinkTarget } = {},
) {
  const dialog = standalone ? null : $('operatorDialog');
  const scroll = standalone ? document.scrollingElement : $('operatorScroll');
  const title = $('operatorTitle');
  const identityKind = $('operatorIdentityKind');
  const identityMeta = $('operatorIdentityMeta');
  const sectionTitle = $('operatorSectionTitle');
  const directoryControls = $('operatorDirectoryControls');
  const directory = $('operatorDirectory');
  const detail = $('operatorDetail');
  const back = $('backToOperatorList');
  const query = $('operatorQuery');
  const list = $('operatorList');
  const status = $('operatorStatus');
  const body = $('operatorBody');
  const speech = $('operatorSpeech');
  const sections = $('operatorSections');
  const preview = initOperatorPreview(openImage);
  const filters = initOperatorFilters({
    panel: $('operatorFilters'),
    toggle: $('operatorFiltersToggle'),
    tags: $('operatorFilterTags'),
    clear: $('clearOperatorFilters'),
    summary: $('operatorFilterSummary'),
    onChange: refreshDirectory,
  });
  const names = new Map();
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  let operators;
  let catalog;
  let chaptersById;
  let loadingCatalog;
  let directoryRendered = false;
  let origin;
  let directoryReturn;
  let subject;
  let version = 0;

  function prepareDirectory() {
    loadingCatalog ??= Promise.resolve()
      .then(loadCatalog)
      .then((source) => {
        catalog = source;
        chaptersById = new Map(catalog.chapters.map((chapter) => [chapter.id, chapter]));
        operators = (catalog.operators ?? [])
          .slice()
          .sort((a, b) => collator.compare(a.name, b.name));
        for (const operator of operators)
          names.set(operator.name, (names.get(operator.name) ?? 0) + 1);
        filters.setData(operators, catalog.events, catalog.operatorTagInitials);
      })
      .catch((error) => {
        loadingCatalog = null;
        throw error;
      });
    return loadingCatalog;
  }

  function renderList() {
    if (!operators) return;
    const needle = query.value.trim().toLocaleLowerCase();
    const matches = operators.filter(
      (op) =>
        filters.matches(op) &&
        [op.id, ...op.names].some((name) => name.toLocaleLowerCase().includes(needle)),
    );
    filters.setResultCount(matches.length);
    query.disabled = !operators.length;
    $('operatorCount').textContent = !operators.length
      ? '当前数据快照没有收录干员资料。'
      : matches.length
        ? `${matches.length} 位干员`
        : '没有匹配的干员。';
    const rows = matches.map((operator) => {
      const row = document.createElement('li');
      const link = document.createElement('a');
      const name = document.createElement('strong');
      const available = document.createElement('span');
      link.href = operatorPagePath(operator.id);
      name.textContent = operator.name;
      const sources = [
        operator.hasArchive && '档案',
        operator.hasModules && '模组',
        operator.recordChapters?.length && '秘录',
        names.get(operator.name) > 1 && operator.id,
      ];
      available.textContent = sources.filter(Boolean).join(' · ');
      link.append(name, available, createIcon('chevron-right'));
      bindOperatorLink(link, () => openRecord(operator.id, link));
      row.append(link);
      return row;
    });
    list.replaceChildren(...rows);
    directoryRendered = true;
  }

  function pushRoute(id, kind) {
    if (!standalone) return;
    const path = operatorPagePath(id, kind);
    if (path !== location.pathname + location.search + location.hash)
      history.pushState(null, '', path);
  }

  function openRecord(id, trigger) {
    pushRoute(id);
    show({ id }, trigger);
  }

  function refreshDirectory() {
    renderList();
    scroll.scrollTop = 0;
  }
  query.addEventListener('input', refreshDirectory);
  bindOperatorLink(back, () => openRecord(null));

  function close(restoreFocus = true) {
    if (!dialog?.open) return;
    filters.close(false);
    const previous = origin;
    origin = null;
    subject = null;
    version++;
    preview.clear();
    dialog.close();
    if (!restoreFocus) return;
    previous?.onClose?.();
    if (previous?.trigger?.isConnected) previous.trigger.focus({ preventScroll: true });
  }

  if (dialog) {
    $('operatorClose').onclick = () => close();
    query.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        close();
      }
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close();
    });
    window.addEventListener('reader:viewchange', () => close(false));
  }

  async function renderDetail(operator, kind, ticket) {
    if (!operator) {
      status.textContent = '当前快照未收录这位干员的资料。';
      return;
    }
    status.textContent = '正在读取干员资料…';
    try {
      const detail = await loadOperatorProfile(operator.id);
      if (ticket !== version) return;
      body.replaceChildren(renderOperatorContent(detail, kind));
      status.textContent = '';
    } catch (error) {
      if (ticket !== version) return;
      status.textContent = `资料读取失败：${error.message}`;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '重试读取资料';
      decorateControl(retry, 'refresh-cw');
      retry.onclick = () => {
        body.replaceChildren();
        renderDetail(operator, kind, ticket);
      };
      body.append(retry);
    }
  }

  function renderRecords(operator) {
    const records = operatorRecordChapters(operator, chaptersById);
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '当前快照暂无干员秘录。';
      return empty;
    }
    const list = document.createElement('ol');
    list.className = 'operatorRoster operatorRecordList';
    for (const chapter of records) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const parts = operatorRecordParts(chapter, operator, chaptersById);
      link.href = sitePath(`reader/#${chapter.id}`);
      const title = document.createElement('span');
      title.textContent =
        parts.length > 1
          ? `${chapter.title}（第 ${parts.indexOf(chapter) + 1} 篇）`
          : chapter.title;
      link.append(title, createIcon('chevron-right'));
      if (readRecord) {
        link.setAttribute('aria-haspopup', 'dialog');
        link.setAttribute('aria-controls', 'recordReader');
        bindOperatorLink(link, () => readRecord(chapter, operator, { trigger: link }));
      } else if (recordLinkTarget) {
        link.target = recordLinkTarget;
        link.rel = 'noopener';
      }
      item.append(link);
      list.append(item);
    }
    return list;
  }

  function showSection(kind) {
    if (!subject || subject.kind === kind) return;
    if (subject.kind === 'speech') subject.speechScroll = scroll.scrollTop;
    subject.kind = kind;
    const ticket = ++version;
    const showSpeech = kind === 'speech';
    sectionTitle.textContent = sectionNames[kind];
    for (const link of sections.querySelectorAll('a')) {
      if (link.dataset.section === kind) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    sections.querySelector('button')?.setAttribute('aria-pressed', String(showSpeech));
    status.textContent = '';
    body.hidden = showSpeech;
    speech.hidden = !showSpeech;
    if (showSpeech) {
      if (!speech.hasChildNodes()) renderSpeakerResults(speech, catalog, subject.speaker, openLine);
    } else if (kind === 'records') {
      body.replaceChildren(renderRecords(subject.operator));
    } else {
      body.replaceChildren();
      renderDetail(subject.operator, kind, ticket);
    }
    scroll.scrollTop = showSpeech ? subject.speechScroll : 0;
  }

  async function show(
    { id, kind, speaker = '', line, chapter },
    trigger = document.activeElement,
    onClose,
  ) {
    const ticket = ++version;
    const isDirectory = !id && !speaker;
    if (dialog && !dialog.open) {
      origin = { trigger, onClose };
      directoryReturn = null;
    } else if (!isDirectory && !directory.hidden && directoryRendered) {
      directoryReturn = {
        trigger: directory.contains(trigger) ? trigger : null,
        scrollTop: scroll.scrollTop,
      };
    }
    if (onClose && origin) origin.onClose = onClose;
    subject = null;
    preview.clear();
    title.textContent = speaker || '干员资料';
    identityKind.hidden = isDirectory;
    identityKind.textContent = speaker ? '发言标签' : '干员记录';
    identityMeta.hidden = true;
    identityMeta.textContent = '';
    sectionTitle.textContent = isDirectory ? '已收录干员' : '人物资料';
    back.hidden = isDirectory || !id;
    if (!isDirectory) filters.close(false);
    directoryControls.hidden = !isDirectory;
    directory.hidden = !isDirectory;
    detail.hidden = isDirectory;
    sections.replaceChildren();
    sections.hidden = true;
    body.replaceChildren();
    speech.replaceChildren();
    speech.hidden = true;
    status.textContent = '';
    if (dialog && !dialog.open) dialog.showModal();
    scroll.scrollTop = isDirectory ? (directoryReturn?.scrollTop ?? 0) : 0;
    if (trigger) {
      const focusTarget = (isDirectory && directoryReturn?.trigger) || title;
      focusTarget.focus({ preventScroll: true });
    }
    if (isDirectory) directoryReturn = null;

    if (!operators) {
      const message = isDirectory ? $('operatorCount') : status;
      query.disabled = true;
      message.textContent = '正在读取干员资料…';
      try {
        await prepareDirectory();
      } catch (error) {
        if (ticket === version) message.textContent = `资料读取失败：${error.message}`;
        return;
      }
    }
    if (ticket !== version) return;
    if (isDirectory) {
      if (!directoryRendered) renderList();
      return;
    }
    const entry = id
      ? operators.find((candidate) => candidate.id === id)
      : operatorForSpeaker(operators, speaker);
    title.textContent = (entry?.name ?? speaker) || '干员资料';
    if (entry) {
      identityKind.textContent = '干员记录';
      identityMeta.textContent = [
        entry.id,
        speaker && speaker !== entry.name && `发言标签「${speaker}」`,
      ]
        .filter(Boolean)
        .join(' · ');
      identityMeta.hidden = false;
    }
    back.hidden = !entry && !id;
    const label = speaker || (entry && speakerForOperator(catalog, entry));
    subject = { operator: entry, speaker: label, speechScroll: 0 };
    const links = operatorLinks(entry, standalone && !!label, (section) => {
      pushRoute(entry.id, section);
      showSection(section);
    });
    if (label && !standalone) {
      const history = document.createElement('button');
      history.type = 'button';
      history.textContent = sectionNames.speech;
      decorateControl(history, 'message-square');
      history.append(createIcon('chevron-right'));
      history.setAttribute('aria-controls', 'operatorSpeech');
      history.onclick = () => showSection('speech');
      links.push(history);
    }
    sections.replaceChildren(...links);
    sections.hidden = !links.length;
    const requestedKind = kind === 'speech' && !label ? null : kind;
    showSection(requestedKind ?? links[0]?.dataset.section ?? (label ? 'speech' : 'archive'));
    if (entry) {
      const opening = subject;
      loadOperatorProfile(entry.id)
        .then((profile) => {
          if (subject === opening) preview.show(profile, line, chapter);
        })
        .catch(() => {
          // The active archive or module displays the profile error itself.
        });
    } else {
      preview.show(null, line, chapter);
    }
  }

  if (standalone) {
    const showLocation = (trigger) =>
      show(operatorPageRoute(location.hash) ?? { id: null }, trigger);
    window.addEventListener('hashchange', () => showLocation());
    showLocation(null);
  }

  return { show, close };
}
