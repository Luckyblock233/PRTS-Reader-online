import { siteUrl } from './static-data.js';
import { initReaderNavigation, showView } from './application.js';
import { initChapterCatalog } from './chapter-catalog.js';
import { initCorpusSearch, setSearchSnapshot } from './corpus-search.js';
import { formatExcerptMarkdown } from './excerpt-export.js';
import { initOperatorLibrary } from './operator-library.js';
import { legacyOperatorPath } from '../src/lib/routes.js';
import { speakerColor } from './features.js';
import { initFigureViewer } from './figure-viewer.js';
import { initScenePreview } from './scene-preview.js';
import {
  initReadingProgress,
  initReadingSession,
  resolveReadingPosition,
  saveReadingPosition,
} from './reading-session.js';
const $ = (id) => document.getElementById(id);
const readingMain = document.querySelector('#readerView main');
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const plain = (text) => String(text ?? '').replace(/<[^>]*>/g, '');
let catalog,
  current,
  selected,
  selectedByScroll = false,
  request = 0,
  records = [],
  storageKey,
  dirty = false;
const byId = new Map();
const eventsById = new Map();
const chaptersByEvent = new Map();
let loadingChapter = false;
let searchHighlight = '';
let searchReturn;
let readerReturn;
let resumePosition = null;
let dataBase = 'data';
function updateSearchHighlight() {
  $('searchHighlightBar').hidden = !searchHighlight;
  $('searchHighlightLabel').textContent = searchHighlight
    ? `全库检索定位：${searchHighlight} · 仅高亮，保留完整上下文`
    : '';
}
function toast(s) {
  $('toast').textContent = s;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('toast').style.display = 'none'), 3000);
}
async function json(url) {
  const r = await fetch(siteUrl(url));
  if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
  return r.json();
}
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
    return true;
  } catch {
    toast('浏览器存储失败，请导出笔记备份');
    return false;
  }
}
function stamp() {
  return new Date().toISOString();
}
function rec() {
  return (
    selected && records.find((r) => r.chapterId === current.meta.id && r.index === selected.index)
  );
}
function saveDraft() {
  if (!dirty || !selected) return;
  let r = rec();
  if (!r) {
    r = {
      chapterId: current.meta.id,
      index: selected.index,
      sourceId: selected.sourceId,
      pointer: selected.pointer,
      member: current.meta.member,
      sha256: current.meta.sha256,
      quote: selected.text,
      speaker: selected.speaker,
      note: '',
      bookmark: false,
      updatedAt: stamp(),
    };
    records.push(r);
  }
  r.note = $('note').value;
  r.updatedAt = stamp();
  dirty = false;
  persist();
  renderNotes();
}
function renderNotes() {
  const saved = records.filter((r) => r.note || r.bookmark);
  $('noteCount').textContent = saved.length;
  $('exportSavedExcerpts').disabled = !saved.length;
  const list = $('noteList');
  list.replaceChildren();
  for (const r of saved.reverse()) {
    const c = byId.get(r.chapterId);
    const b = make(
      'button',
      'noteItem',
      (r.bookmark ? '★ ' : '') + (r.note || plain(r.quote) || '已收藏段落').slice(0, 70),
    );
    b.append(make('small', '', `${c?.title || r.chapterId} · #${r.index}`));
    b.onclick = () => navigate(r.chapterId, r.index);
    list.append(b);
  }
}
function highlight(parent, text, q) {
  text = plain(text);
  if (!q) {
    parent.textContent = text;
    return;
  }
  const low = text.toLocaleLowerCase(),
    needle = q.toLocaleLowerCase();
  let pos = 0,
    i;
  while ((i = low.indexOf(needle, pos)) !== -1) {
    parent.append(
      document.createTextNode(text.slice(pos, i)),
      make('mark', '', text.slice(i, i + q.length)),
    );
    pos = i + q.length;
  }
  parent.append(document.createTextNode(text.slice(pos)));
}
const kindName = {
  dialogue: '对白',
  narration: '无发言标签文本',
  text: '文本指令',
  choice: '选项',
  branch: '分支标记',
  command: '脚本指令',
};
function renderContent() {
  if (!current) return;
  updateSearchHighlight();
  const root = $('content'),
    mode = $('mode').value,
    q = $('find').value.trim(),
    speaker = $('speaker').value,
    highlightQuery = q || searchHighlight;
  const filterStatus = [
    q && `匹配「${q}」的段落`,
    speaker && `发言标签「${speaker}」`,
    mode === 'all' && '含脚本指令',
    mode === 'raw' && '源 JSON',
  ].filter(Boolean);
  $('readerFilterBar').hidden = !filterStatus.length;
  $('filterStatus').textContent = filterStatus.join(' · ');
  root.replaceChildren();
  if (mode === 'raw') {
    root.append(make('pre', '', JSON.stringify(current.raw, null, 2)));
    readingProgress.refresh();
    scenePreview.refresh();
    return;
  }
  let count = 0;
  for (const l of current.lines) {
    if (mode === 'read' && !l.text && !['choice', 'branch'].includes(l.kind)) continue;
    if (speaker && l.speaker !== speaker) continue;
    const attrs = l.raw.attributes || {};
    const text = l.text || (l.kind === 'choice' ? attrs.options : JSON.stringify(attrs));
    if (q && !(l.speaker + ' ' + text).toLocaleLowerCase().includes(q.toLocaleLowerCase()))
      continue;
    count++;
    const row = make('article', `line ${l.kind}`);
    if (selected?.index === l.index) {
      row.classList.add('selected');
      row.classList.toggle('scrollSelected', selectedByScroll);
    }
    row.id = 'line-' + l.index;
    if (l.text.trim() && ['dialogue', 'narration', 'text'].includes(l.kind))
      row.dataset.readingIndex = l.index;
    if (l.speaker) row.style.setProperty('--speaker-color', speakerColor(l.speaker));
    row.tabIndex = 0;
    const head = make('div', 'lineHead');
    if (l.speaker) {
      const label = make('button', 'speakerName');
      label.type = 'button';
      label.setAttribute('aria-label', `查看「${l.speaker}」的角色资料`);
      label.setAttribute('aria-haspopup', 'dialog');
      label.setAttribute('aria-controls', 'operatorDialog');
      highlight(label, l.speaker, highlightQuery);
      label.onclick = (event) => {
        event.stopPropagation();
        operatorLibrary.show({ speaker: l.speaker, line: l, chapter: current }, label);
      };
      head.append(label);
    } else head.append(make('span', '', kindName[l.kind]));
    head.append(make('span', 'lineNo', `#${l.index} · 源 ${l.sourceId ?? '—'}`));
    row.append(head);
    const p = make('p');
    highlight(p, text, highlightQuery);
    row.append(p);
    if (l.kind === 'choice') {
      const opts = String(attrs.options || '').split(';'),
        values = String(attrs.values || '').split(';');
      opts.forEach((opt, i) => {
        const target = l.raw.targetLine?.['option' + values[i]];
        const b = make('button', '', opt + (target ? ` → ${target}` : ' · 无可靠跳转'));
        b.onclick = (e) => {
          e.stopPropagation();
          if (current.meta.optionTrace === false) return toast('上游 OPTIONTRACE=false，仅供查看');
          const rawId = Number(String(target).replace(/^line/, ''));
          const dest = current.lines.find((x) => x.sourceId === rawId);
          if (!target || !dest) return toast('上游未提供可用目标');
          jump(dest.index);
        };
        row.append(b);
      });
    }
    row.onclick = () => selectLine(l.index);
    row.onkeydown = (e) => {
      if (e.target !== row) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectLine(l.index);
      }
    };
    root.append(row);
  }
  if (!count) root.append(make('div', 'empty', '当前条件下没有段落。可清除筛选。'));
  readingProgress.refresh();
  scenePreview.refresh();
}
function rememberPosition(index, anchorIndex, anchorOffset) {
  resumePosition = { chapterId: current.meta.id, index, anchorIndex, anchorOffset };
  saveReadingPosition(catalog.snapshot.id, current.meta, index, anchorIndex, anchorOffset);
}
function renderLineSelection() {
  $('selection').textContent = selected
    ? `${current.meta.member}\n${selected.pointer} · sourceId=${selected.sourceId}`
    : '请选择段落';
  $('selectedQuote').textContent = selected
    ? plain(selected.text).slice(0, 240) || '此段为脚本指令'
    : '请选择段落';
  $('exportExcerpt').disabled = !selected;
  $('lineRaw').textContent = selected ? JSON.stringify(selected.raw, null, 2) : '';
  $('note').value = rec()?.note || '';
  $('bookmark').textContent = rec()?.bookmark ? '★ 已收藏' : '☆ 收藏段落';
}
function selectLine(index, { preserveLocation = false, fromScroll = false } = {}) {
  const line = index === null ? null : current.lines[index];
  if (!line && !(fromScroll && index === null)) return null;
  const previousRow = selected && $('line-' + selected.index);
  const row = line && $('line-' + index);
  const anchorTop =
    fromScroll && previousRow && !selectedByScroll ? row?.getBoundingClientRect().top : undefined;
  saveDraft();
  previousRow?.classList.remove('selected', 'scrollSelected');
  selected = line;
  selectedByScroll = Boolean(line && fromScroll);
  row?.classList.add('selected');
  row?.classList.toggle('scrollSelected', fromScroll);
  renderLineSelection();
  if (fromScroll) {
    // Removing an explicitly selected row's source label can change the layout above the viewport.
    if (anchorTop !== undefined) {
      const offset = row.getBoundingClientRect().top - anchorTop;
      if (offset) readingMain.scrollTop += offset;
    }
    return selected;
  }
  if (!preserveLocation)
    history.replaceState(history.state, '', `${location.pathname}#${current.meta.id}/${index}`);
  scenePreview.refresh();
  rememberPosition(index, resumePosition?.anchorIndex, resumePosition?.anchorOffset);
}
function jump(index, selectionOptions) {
  if (!current || !Number.isInteger(index) || index < 0 || index >= current.lines.length) return;
  $('speaker').value = '';
  $('find').value = '';
  if ($('mode').value === 'raw') $('mode').value = 'all';
  const target = current.lines[index];
  if (target && !target.text && !['choice', 'branch'].includes(target.kind))
    $('mode').value = 'all';
  renderContent();
  selectLine(index, selectionOptions);
  $('line-' + index)?.scrollIntoView({ block: 'center', behavior: 'instant' });
}
function renderChapterContext(meta) {
  const siblings = chaptersByEvent.get(meta.eventId);
  const position = siblings.findIndex(({ id }) => id === meta.id);
  const event = eventsById.get(meta.eventId)?.name || '其他剧情';
  $('title').textContent = meta.title;
  $('breadcrumbTitle').textContent = [meta.code, meta.title].filter(Boolean).join(' · ');
  const phase = $('breadcrumbPhase');
  phase.hidden = meta.tag !== '行动前' && meta.tag !== '行动后';
  phase.textContent = phase.hidden ? '' : `· ${meta.tag}`;
  $('chapterEvent').textContent = event;
  $('subtitle').textContent = `${meta.textCount} 条含文本记录 · ${meta.speakers.length} 个发言标签`;

  const currentTitle = $('railCurrentTitle');
  currentTitle.textContent = meta.title;
  $('railGroupName').textContent = [event, meta.code, meta.tag].filter(Boolean).join(' · ');
  $('railChapterPosition').textContent = `${position + 1} / ${siblings.length}`;
  const list = $('railChapters');
  const restoreFocus = list.contains(document.activeElement);
  const previewLimit = 3;
  const first = Math.max(0, Math.min(position - 1, siblings.length - previewLimit));
  const nearby = siblings
    .slice(first, first + previewLimit)
    .filter((chapter) => chapter.id !== meta.id)
    .map((chapter) => {
      const row = make('li');
      const entry = make('button', 'railChapter', chapter.title);
      const label = [chapter.code, chapter.tag].filter(Boolean).join(' · ');
      if (label) entry.append(make('small', '', label));
      entry.type = 'button';
      entry.onclick = () => navigate(chapter.id);
      row.append(entry);
      return row;
    });
  list.replaceChildren(...nearby);
  $('railNearby').hidden = !nearby.length;
  $('railGroupCatalog').hidden = siblings.length <= previewLimit;
  $('railGroupCatalogLabel').textContent = `查看本组 ${siblings.length} 篇`;
  $('railContext').hidden = false;
  if (restoreFocus) currentTitle.focus({ preventScroll: true });

  for (const [control, chapter] of [
    ['prev', siblings[position - 1]],
    ['next', siblings[position + 1]],
  ]) {
    const button = $(control);
    button.disabled = !chapter;
    button.title = chapter?.title ?? '';
    button.onclick = chapter ? () => navigate(chapter.id) : null;
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const heading = $('readerCoverHeading');
    for (const animation of heading.getAnimations()) animation.cancel();
    heading.animate(
      [
        { opacity: 0, transform: 'translateY(7px)' },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: 220,
        easing: 'ease-out',
      },
    );
  }
}
async function navigate(
  id,
  index,
  {
    keyword = '',
    fromSearch = false,
    anchorIndex,
    anchorOffset,
    preserveLocation = false,
    fromScroll = false,
  } = {},
) {
  if (!byId.has(id)) return;
  readingProgress.flush();
  saveDraft();
  showView('reader');
  $('backToSearch').hidden = !fromSearch;
  if (!preserveLocation && !fromSearch && history.state?.searchResult)
    history.replaceState(null, '');
  const version = ++request;
  loadingChapter = true;
  try {
    const c = await json(`${dataBase}/chapters/${id}.json`);
    if (version !== request) return;
    current = c;
    scenePreview.setChapter(c);
    selected = null;
    selectedByScroll = false;
    resumePosition = { chapterId: id, index: null };
    searchHighlight = typeof keyword === 'string' ? keyword.trim() : '';
    $('brief').open = false;
    renderLineSelection();
    $('speaker').replaceChildren(make('option', '', '全部说话人'));
    $('speaker').firstChild.value = '';
    for (const s of c.meta.speakers) {
      const o = make('option', '', s);
      o.value = s;
      $('speaker').append(o);
    }
    $('find').value = '';
    renderChapterContext(c.meta);
    $('briefText').textContent = plain(c.brief) || '未提供';
    $('summaryText').textContent =
      typeof c.summary === 'string' ? c.summary : JSON.stringify(c.summary ?? '未提供');
    $('notice').hidden = !c.meta.hasChoices && c.meta.optionTrace !== false;
    $('noticeTitle').textContent =
      c.meta.optionTrace === false ? '分支跳转不可靠' : '含分支，按原文件顺序阅读';
    $('noticeDetail').textContent =
      c.meta.optionTrace === false
        ? '上游标记 OPTIONTRACE=false。分支追踪不可靠，请在源 JSON 中人工核对。'
        : '本篇含选项：正文按文件顺序展示全部分支，点击选项可跳转对应记录。';
    renderContent();
    if (Number.isInteger(index) && index >= 0 && index < c.lines.length)
      jump(index, { preserveLocation, fromScroll });
    else {
      readingMain.scrollTop = 0;
      if (!preserveLocation) history.replaceState(null, '', location.pathname + '#' + id);
      rememberPosition(null);
    }
    readingProgress.restore(anchorIndex, anchorOffset);
    if (anchorIndex !== undefined) {
      scenePreview.refresh();
      rememberPosition(selected?.index ?? null, anchorIndex, anchorOffset);
    }
    try {
      localStorage.setItem(storageKey + '-last', id);
    } catch {}
  } catch (e) {
    toast('读取章节失败：' + e.message);
  } finally {
    if (version === request) loadingChapter = false;
  }
}
for (const id of ['mode', 'speaker', 'find'])
  $(id).addEventListener(id === 'find' ? 'input' : 'change', renderContent);
function clearFilters() {
  $('speaker').value = '';
  $('find').value = '';
  renderContent();
}
$('clearFilters').onclick = clearFilters;
$('readerResetView').onclick = () => {
  const index = resumePosition?.anchorIndex ?? selected?.index ?? null;
  $('mode').value = 'read';
  clearFilters();
  readingProgress.restore(index);
  const target = Number.isInteger(index) ? $('line-' + index) : $('readerFindToggle');
  (target?.getClientRects().length ? target : $('readerRailToggle')).focus({ preventScroll: true });
};
$('note').oninput = () => (dirty = true);
$('note').onblur = saveDraft;
$('saveNote').onclick = () => {
  if (!selected) return toast('请先选择段落');
  saveDraft();
  toast('观察已保存到当前浏览器');
};
$('bookmark').onclick = () => {
  if (!selected) return toast('请先选择段落');
  dirty = true;
  saveDraft();
  const r = rec();
  r.bookmark = !r.bookmark;
  r.updatedAt = stamp();
  persist();
  renderNotes();
  $('bookmark').textContent = r.bookmark ? '★ 已收藏' : '☆ 收藏段落';
};
function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = make('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('export').onclick = () => {
  if (!catalog) return;
  saveDraft();
  const content = JSON.stringify(
    {
      schemaVersion: 'reader-notes/v1',
      snapshotId: catalog.snapshot.id,
      exportedAt: stamp(),
      records,
    },
    null,
    2,
  );
  downloadFile(content, 'terra-notes.json', 'application/json');
};
function exportExcerpts(entries, filename) {
  const link = new URL($('notesPane').dataset.excerptBase, location.origin);
  const cited = entries.map(({ chapter, ...entry }) => {
    link.hash = `${chapter.id}/${entry.index}`;
    return { ...entry, chapter, eventName: eventsById.get(chapter.eventId)?.name, href: link.href };
  });
  downloadFile(
    formatExcerptMarkdown(catalog.snapshot, cited),
    filename,
    'text/markdown;charset=utf-8',
  );
}
$('exportExcerpt').onclick = () => {
  if (!selected) return;
  const { index, sourceId, pointer, speaker, text } = selected;
  exportExcerpts(
    [
      {
        chapter: current.meta,
        index,
        sourceId,
        pointer,
        speaker,
        quote: text,
        note: $('note').value,
      },
    ],
    `terra-excerpt-${current.meta.id}-${index}.md`,
  );
};
$('exportSavedExcerpts').onclick = () => {
  saveDraft();
  const entries = [];
  for (const record of records) {
    if (!record.note && !record.bookmark) continue;
    const chapter = byId.get(record.chapterId);
    if (chapter) entries.push({ ...record, chapter });
  }
  if (entries.length) exportExcerpts(entries, 'terra-excerpts.md');
};
$('import').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f || !catalog) return;
  try {
    if (f.size > 5e6) throw Error('文件超过 5 MB');
    const data = JSON.parse(await f.text());
    if (
      data.schemaVersion !== 'reader-notes/v1' ||
      data.snapshotId !== catalog.snapshot.id ||
      !Array.isArray(data.records)
    )
      throw Error('格式或数据快照不匹配');
    const imported = [];
    for (const r of data.records) {
      const c = byId.get(r.chapterId);
      if (
        !c ||
        !Number.isInteger(r.index) ||
        r.index < 0 ||
        r.index >= c.lineCount ||
        r.sha256 !== c.sha256 ||
        r.member !== c.member ||
        r.pointer !== `/storyList/${r.index}` ||
        typeof r.note !== 'string' ||
        typeof r.bookmark !== 'boolean' ||
        typeof r.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(r.updatedAt))
      )
        throw Error('存在无效的段落记录');
      imported.push(r);
    }
    saveDraft();
    for (const r of imported) {
      const i = records.findIndex((x) => x.chapterId === r.chapterId && x.index === r.index);
      if (i < 0) records.push(r);
      else if (Date.parse(r.updatedAt) > Date.parse(records[i].updatedAt)) records[i] = r;
    }
    persist();
    renderNotes();
    if (selected) selectLine(selected.index);
    toast('已按段落合并笔记');
  } catch (e) {
    toast('导入失败：' + e.message);
  } finally {
    $('import').value = '';
  }
};
window.addEventListener('beforeunload', saveDraft);
window.addEventListener('pagehide', saveDraft);
const openImage = initFigureViewer();
const isProse = () => $('mode').value === 'read' && !$('speaker').value && !$('find').value.trim();
const isReading = () => !loadingChapter && document.documentElement.dataset.view === 'reader';
const chapterCatalog = initChapterCatalog({
  getPosition: () => ({ chapterId: current?.meta.id, index: selected?.index }),
  onSelect: navigate,
  eventsById,
  chaptersByEvent,
  chaptersById: byId,
});
const readingProgress = initReadingProgress({
  isProse,
  isTracking: () => isReading() && isProse(),
  saveAnchor: (anchorIndex, anchorOffset) => {
    const index = selected?.index ?? null;
    if (
      index !== resumePosition?.index ||
      anchorIndex !== resumePosition?.anchorIndex ||
      anchorOffset !== resumePosition?.anchorOffset
    )
      rememberPosition(index, anchorIndex, anchorOffset);
  },
});
const scenePreview = initScenePreview({
  visibleIndex: readingProgress.visibleIndex,
  fullyVisibleIndex: readingProgress.fullyVisibleIndex,
  getSelection: () => ({ line: selected, fromScroll: selectedByScroll }),
  selectVisibleLine: (index) => selectLine(index, { fromScroll: true }),
  isReading,
  openImage,
});
initReadingSession({
  getSelected: () => selected,
  selectLine,
  isLoading: () => !isReading(),
  notify: toast,
});
function rememberReaderEntry() {
  if (!isReading() || !current || resumePosition?.chapterId !== current.meta.id) return;
  readingProgress.flush();
  history.replaceState(
    {
      ...history.state,
      readerPosition: {
        ...resumePosition,
        entryHash: location.hash,
        fromScroll: selectedByScroll && selected?.index === resumePosition.index,
        sourceHash: current.meta.sha256,
      },
    },
    '',
  );
}
function pushReaderLocation(hash) {
  if (location.hash === hash) return;
  rememberReaderEntry();
  history.pushState(null, '', location.pathname + hash);
}
function openPage(view, push = true) {
  readingProgress.flush();
  saveDraft();
  if (push && view === 'search' && isReading() && current) {
    readerReturn = { address: location.href, chapter: current, scrollTop: readingMain.scrollTop };
  }
  if (push) pushReaderLocation('#' + view);
  request++;
  loadingChapter = false;
  showView(view);
}
function showCurrentReader() {
  showView('reader');
  if (readerReturn?.chapter === current) {
    readingMain.scrollTop = readerReturn.scrollTop;
    readingProgress.refresh();
    scenePreview.refresh();
  }
}
function resumeReader() {
  if (!catalog) return toast('资料库尚未载入');
  if (current) {
    if (document.documentElement.dataset.view === 'reader') return;
    showCurrentReader();
    history.pushState(
      null,
      '',
      location.pathname + '#' + current.meta.id + (selected ? '/' + selected.index : ''),
    );
    return;
  }
  if (resumePosition) navigate(resumePosition.chapterId, resumePosition.index, resumePosition);
}
function openSearch(query = '', field = 'all', push = true) {
  openPage('search', push);
  searchReturn = null;
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (field === 'text') params.set('field', field);
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + '#search');
  if (query) {
    $('globalQuery').value = query;
    $('searchField').value = field;
    $('searchGo').click();
  }
  $('globalQuery').focus({ preventScroll: true });
  $('searchView').scrollTop = 0;
}
function rememberSearchResults(button) {
  searchReturn = { url: location.href, scrollTop: $('searchView').scrollTop, button };
}
function openSearchResult(id, index, query, button = document.activeElement) {
  rememberSearchResults(button);
  history.pushState(
    { searchResult: searchReturn.url, searchKeyword: query },
    '',
    `${location.pathname}#${id}/${index}`,
  );
  navigate(id, index, { keyword: query, fromSearch: true });
}
function openSearchFromUrl() {
  if (searchReturn?.url === location.href) {
    openPage('search', false);
    const target = searchReturn.button;
    (target?.isConnected ? target : $('searchTitle')).focus({ preventScroll: true });
    $('searchView').scrollTop = searchReturn.scrollTop;
    return;
  }
  const params = new URLSearchParams(location.search);
  openSearch(params.get('q') || '', params.get('field') === 'text' ? 'text' : 'all', false);
}
const operatorLibrary = initOperatorLibrary(
  () => catalog,
  (id, index) => {
    readingProgress.flush();
    pushReaderLocation(`#${id}/${index}`);
    navigate(id, index);
  },
  { openImage },
);
function redirectOperatorBookmark() {
  const path = legacyOperatorPath(location.hash);
  if (!path) return false;
  location.replace(path);
  return true;
}
function speakerRouteFromUrl() {
  const speaker = new URLSearchParams(location.search).get('speaker');
  return speaker && location.hash === '#search' ? { speaker, kind: 'speech' } : null;
}
function openSpeakerFromUrl(route) {
  const address = location.href;
  const trigger = [$('readerSiteToggle'), $('readerRailToggle'), $('operatorNav')].find(
    (button) => button.getClientRects().length,
  );
  operatorLibrary.show(route, trigger, () => {
    if (location.href !== address) return;
    const search = document.documentElement.dataset.view === 'search';
    const background = search
      ? location.search + '#search'
      : current
        ? '#' + current.meta.id + (selected ? '/' + selected.index : '')
        : '';
    history.replaceState(history.state, '', location.pathname + background);
  });
}
$('backToSearch').onclick = () => history.back();
initReaderNavigation({ read: resumeReader, search: openSearch, leave: rememberReaderEntry });
function resolveReaderLocation(hash, saved, legacyId) {
  const entry = history.state?.readerPosition;
  const useEntry = entry?.chapterId === hash.slice(1).split('/')[0];
  return resolveReadingPosition(catalog.chapters, hash, useEntry ? entry : saved, legacyId, {
    resumeEntry: useEntry,
  });
}
function restoreHistory() {
  if (redirectOperatorBookmark() || !catalog) return;
  const hash = location.hash;
  const route = speakerRouteFromUrl();
  if (route) return openSpeakerFromUrl(route);
  operatorLibrary.close(false);
  if (hash === '#home') return location.assign(siteUrl(''));
  if (!hash || hash === '#reader') return resumeReader();
  if (hash === '#search') return openSearchFromUrl();
  if (!byId.has(hash.slice(1).split('/')[0])) return;
  if (
    document.documentElement.dataset.view === 'search' &&
    readerReturn?.address === location.href &&
    readerReturn.chapter === current
  )
    return showCurrentReader();
  const target = resolveReaderLocation(hash);
  const fromSearch = !!searchReturn && history.state?.searchResult === searchReturn.url;
  navigate(target.chapterId, target.index, {
    ...target,
    keyword: fromSearch ? history.state.searchKeyword : '',
    fromSearch,
  });
}
let historyTimer;
for (const event of ['popstate', 'hashchange'])
  window.addEventListener(event, () => {
    clearTimeout(historyTimer);
    historyTimer = setTimeout(restoreHistory, 0);
  });
initCorpusSearch(openSearchResult);
$('clearSearchHighlight').onclick = () => {
  searchHighlight = '';
  renderContent();
  if (selected) $('line-' + selected.index)?.focus({ preventScroll: true });
};
async function loadReader() {
  dataBase = 'data';
  catalog = await json(dataBase + '/catalog.json');
  window.dispatchEvent(new Event('archive:catalog'));
  setSearchSnapshot(catalog.snapshot.id);
  for (const event of catalog.events) eventsById.set(event.id, event);
  for (const chapter of catalog.chapters) {
    byId.set(chapter.id, chapter);
    if (!chaptersByEvent.has(chapter.eventId)) chaptersByEvent.set(chapter.eventId, []);
    chaptersByEvent.get(chapter.eventId).push(chapter);
  }
  chapterCatalog.setData(catalog);
  storageKey = 'terra-source-notes-' + catalog.snapshot.id;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    records = Array.isArray(saved) ? saved : [];
  } catch {
    toast('无法读取浏览器笔记，请从导出文件恢复');
  }
  renderNotes();
  let last, previous;
  try {
    last = localStorage.getItem(storageKey + '-last');
    previous = JSON.parse(
      localStorage.getItem('terra-reading-position-' + catalog.snapshot.id) || 'null',
    );
  } catch {}
  resumePosition = resolveReadingPosition(catalog.chapters, '', previous, last);
  if (speakerRouteFromUrl()) {
    await navigate(resumePosition.chapterId, resumePosition.index, {
      ...resumePosition,
      preserveLocation: true,
    });
    const route = speakerRouteFromUrl();
    window.dispatchEvent(new Event('archive:ready'));
    if (route) openSpeakerFromUrl(route);
  } else if (byId.has(location.hash.slice(1).split('/')[0])) {
    const initial = resolveReaderLocation(location.hash, previous, last);
    await navigate(initial.chapterId, initial.index, initial);
  } else if (location.hash === '#search' || new URLSearchParams(location.search).has('q')) {
    window.dispatchEvent(new Event('archive:ready'));
    openSearchFromUrl();
  } else {
    await navigate(resumePosition.chapterId, resumePosition.index, resumePosition);
  }
}
try {
  if (!redirectOperatorBookmark()) await loadReader();
} catch (e) {
  $('content').textContent = '资料库加载失败，请检查网络连接后刷新页面。\n' + e.message;
} finally {
  window.dispatchEvent(new Event('archive:ready'));
}
