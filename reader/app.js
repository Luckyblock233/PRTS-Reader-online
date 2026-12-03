import { siteUrl } from './static-data.js';
import { groupActivityReleases } from './activity-calendar.js';
import { initReaderNavigation, showView } from './application.js';
import { initChapterGallery } from './chapter-gallery.js';
import { chronologyYears, indexStoryChronology, undatedStoryYear } from './chronology.js';
import { initCorpusSearch, setSearchSnapshot } from './corpus-search.js';
import { formatExcerptMarkdown } from './excerpt-export.js';
import { initOperatorLibrary, operatorRoute } from './operator-library.js';
import { speakerColor, showFigure, clearFigure, setFigureSnapshot } from './features.js';
import { initFigureViewer } from './figure-viewer.js';
import { initScenePreview } from './scene-preview.js';
import {
  initReadingProgress,
  initReadingSession,
  revealCurrentChapter,
  resolveReadingPosition,
  saveReadingPosition,
} from './reading-session.js';
const $ = (id) => document.getElementById(id);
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
  request = 0,
  records = [],
  storageKey,
  dirty = false;
const byId = new Map();
const eventsById = new Map();
const chaptersByEvent = new Map();
let activityYears = [];
let storyChronology;
let loadingChapter = false;
let searchHighlight = '';
let searchReturn;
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
function renderTree(activeIndex = selected?.index) {
  const q = $('catalogSearch').value.trim().toLocaleLowerCase();
  const type = $('type').value;
  const tree = $('tree');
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
    d.open = !!q || ev.id === current?.meta.eventId;
    const s = make('summary', '', label);
    s.append(make('span', '', chapters.length));
    if (releaseDate) {
      const date = make('time', 'activityDate', releaseDate.slice(5));
      date.dateTime = releaseDate;
      s.append(date);
    }
    d.append(s);
    for (const c of chapters) {
      const b = make(
        'button',
        'chapter' + (c.id === current?.meta.id ? ' active' : ''),
        `${c.code} ${c.title}`,
      );
      b.append(make('small', '', c.tag || c.type));
      b.onclick = () => navigate(c.id);
      d.append(b);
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
      .filter(({ chapter }) => chapter.id === current?.meta.id);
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
      group.append(heading);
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
        button.onclick = () => navigate(chapter.id, index);
        row.append(button);
        if (typeof reference?.url === 'string' && reference.url.startsWith('https://')) {
          const source = make('a', 'chronologyReference', '年表参考');
          source.href = reference.url;
          source.title = reference.title;
          source.target = '_blank';
          source.rel = 'noopener noreferrer';
          row.append(source);
        }
        group.append(row);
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
  revealCurrentChapter();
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
  $('filterStatus').hidden = !q && !speaker && mode === 'read';
  $('filterStatus').textContent =
    [
      q && '仅显示匹配「' + q + '」的段落',
      speaker && '说话人：' + speaker,
      mode !== 'read' && '正在显示脚本或源记录',
    ]
      .filter(Boolean)
      .join(' · ') + ' · 在「筛选与原文」中恢复正文';
  root.replaceChildren();
  if (mode === 'raw') {
    root.append(make('pre', '', JSON.stringify(current.raw, null, 2)));
    readingProgress.refresh();
    scenePreview.followViewport();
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
    const row = make('article', `line ${l.kind}${selected?.index === l.index ? ' selected' : ''}`);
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
        operatorLibrary.show({ speaker: l.speaker, line: l }, label);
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
  scenePreview.followViewport();
}
function rememberPosition(index, anchorIndex) {
  resumePosition = { chapterId: current.meta.id, index, anchorIndex };
  saveReadingPosition(catalog.snapshot.id, current.meta, index, anchorIndex);
}
function selectLine(index, preserveLocation = false) {
  saveDraft();
  selected = current.lines[index];
  if (!selected) return;
  document.querySelectorAll('.line.selected').forEach((e) => e.classList.remove('selected'));
  $('line-' + index)?.classList.add('selected');
  $('selection').textContent =
    `${current.meta.member}\n${selected.pointer} · sourceId=${selected.sourceId}`;
  $('selectedQuote').textContent = plain(selected.text).slice(0, 240) || '此段为脚本指令';
  $('exportExcerpt').disabled = false;
  $('lineRaw').textContent = JSON.stringify(selected.raw, null, 2);
  $('note').value = rec()?.note || '';
  $('bookmark').textContent = rec()?.bookmark ? '★ 已收藏' : '☆ 收藏段落';
  if (!preserveLocation)
    history.replaceState(history.state, '', `${location.pathname}#${current.meta.id}/${index}`);
  showFigure(selected, current.meta);
  scenePreview.focusAt(index);
  rememberPosition(index, resumePosition?.anchorIndex);
}
function jump(index, preserveLocation = false) {
  if (!current || !Number.isInteger(index) || index < 0 || index >= current.lines.length) return;
  $('speaker').value = '';
  $('find').value = '';
  if ($('mode').value === 'raw') $('mode').value = 'all';
  const target = current.lines[index];
  if (target && !target.text && !['choice', 'branch'].includes(target.kind))
    $('mode').value = 'all';
  renderContent();
  selectLine(index, preserveLocation);
  $('line-' + index)?.scrollIntoView({ block: 'center', behavior: 'instant' });
}
async function navigate(
  id,
  index,
  { keyword = '', fromSearch = false, anchorIndex, preserveLocation = false } = {},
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
    $('chapterGalleryOpen').disabled = false;
    selected = null;
    resumePosition = { chapterId: id, index: null };
    searchHighlight = typeof keyword === 'string' ? keyword.trim() : '';
    clearFigure();
    $('brief').open = false;
    $('note').value = '';
    $('selection').textContent = '请选择段落';
    $('selectedQuote').textContent = '请选择段落';
    $('exportExcerpt').disabled = true;
    $('lineRaw').textContent = '';
    $('speaker').replaceChildren(make('option', '', '全部说话人'));
    $('speaker').firstChild.value = '';
    for (const s of c.meta.speakers) {
      const o = make('option', '', s);
      o.value = s;
      $('speaker').append(o);
    }
    $('find').value = '';
    const ev = eventsById.get(c.meta.eventId);
    $('title').textContent = c.meta.title;
    $('breadcrumb').textContent = `${ev?.name || '其他'} / ${c.meta.code || c.meta.tag || '剧情'}`;
    $('subtitle').textContent =
      `${c.meta.tag || c.meta.type} · ${c.meta.textCount} 条含文本记录 · ${c.meta.speakers.length} 个发言标签`;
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
    const siblings = chaptersByEvent.get(c.meta.eventId);
    const pos = siblings.findIndex((x) => x.id === id);
    $('prev').disabled = pos === 0;
    $('next').disabled = pos === siblings.length - 1;
    $('prev').onclick = () => navigate(siblings[pos - 1].id);
    $('next').onclick = () => navigate(siblings[pos + 1].id);
    renderTree(index);
    renderContent();
    if (Number.isInteger(index) && index >= 0 && index < c.lines.length)
      jump(index, preserveLocation);
    else {
      document.querySelector('main').scrollTop = 0;
      if (!preserveLocation) history.replaceState(null, '', location.pathname + '#' + id);
      rememberPosition(null);
    }
    readingProgress.restore(anchorIndex);
    if (anchorIndex !== undefined) {
      scenePreview.followViewport();
      rememberPosition(selected?.index ?? null, anchorIndex);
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
for (const id of [
  'type',
  'sort',
  'catalogSearch',
  'storylineSelect',
  'activityYear',
  'chronologyYear',
])
  $(id).addEventListener(
    id === 'catalogSearch' ? 'input' : 'change',
    () => catalog && renderTree(),
  );
$('clearFilters').onclick = () => {
  $('speaker').value = '';
  $('find').value = '';
  renderContent();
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
initChapterGallery({
  getChapter: () => (isReading() ? current : null),
  openImage,
  locate(index) {
    jump(index);
    $('line-' + index)?.focus({ preventScroll: true });
  },
});
const readingProgress = initReadingProgress({
  isProse,
  isTracking: () => isReading() && isProse(),
  saveAnchor: (anchorIndex) => {
    if (anchorIndex !== resumePosition?.anchorIndex)
      rememberPosition(selected?.index ?? null, anchorIndex);
  },
});
const scenePreview = initScenePreview({
  visibleIndex: readingProgress.visibleIndex,
  isReading,
  openImage,
});
initReadingSession({
  getSelected: () => selected,
  selectLine,
  isLoading: () => !isReading(),
  notify: toast,
});
function pushReaderLocation(hash) {
  if (location.hash === hash) return;
  if (isReading() && current && resumePosition?.chapterId === current.meta.id) {
    history.replaceState(
      { ...history.state, readerPosition: { ...resumePosition, sourceHash: current.meta.sha256 } },
      '',
    );
  }
  history.pushState(null, '', location.pathname + hash);
}
function openPage(view, push = true) {
  readingProgress.flush();
  saveDraft();
  if (push) pushReaderLocation('#' + view);
  request++;
  loadingChapter = false;
  showView(view);
}
function resumeReader() {
  if (!catalog) return toast('资料库尚未载入');
  if (current) {
    if (document.documentElement.dataset.view === 'reader') return;
    showView('reader');
    history.pushState(
      null,
      '',
      location.pathname + '#' + current.meta.id + (selected ? '/' + selected.index : ''),
    );
    return;
  }
  if (resumePosition) navigate(resumePosition.chapterId, resumePosition.index, resumePosition);
}
function openSearch(query = '', field = 'all') {
  openPage('search');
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
  openSearch(params.get('q') || '', params.get('field') === 'text' ? 'text' : 'all');
}
const operatorLibrary = initOperatorLibrary(
  () => catalog,
  (id, index) => {
    readingProgress.flush();
    pushReaderLocation(`#${id}/${index}`);
    navigate(id, index);
  },
);
function openOperators(hash = '#operators', trigger = $('operatorNav')) {
  if (!catalog) return toast('资料库尚未载入');
  const route = operatorRoute(hash);
  if (route) operatorLibrary.show(route, trigger);
}
function operatorRouteFromUrl() {
  const route = operatorRoute(location.hash);
  if (route) return route;
  const speaker = new URLSearchParams(location.search).get('speaker');
  return speaker && location.hash === '#search' ? { speaker, kind: 'speech' } : null;
}
function openOperatorsFromUrl(route) {
  const address = location.href;
  operatorLibrary.show(route, $('operatorNav'), () => {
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
initReaderNavigation({ read: resumeReader, search: openSearch, operators: openOperators });
function restoreHistory() {
  if (!catalog) return;
  const hash = location.hash;
  const route = operatorRouteFromUrl();
  if (route) return openOperatorsFromUrl(route);
  operatorLibrary.close(false);
  if (hash === '#home') return location.assign(siteUrl(''));
  if (!hash || hash === '#reader') return resumeReader();
  if (hash === '#search') return openSearchFromUrl();
  if (!byId.has(hash.slice(1).split('/')[0])) return;
  const target = resolveReadingPosition(catalog.chapters, hash, null, null);
  const fromSearch = !!searchReturn && history.state?.searchResult === searchReturn.url;
  const previous = history.state?.readerPosition;
  const anchorIndex =
    previous?.chapterId === target.chapterId
      ? resolveReadingPosition(catalog.chapters, '', previous).anchorIndex
      : undefined;
  navigate(target.chapterId, target.index ?? (anchorIndex !== undefined ? previous.index : null), {
    keyword: fromSearch ? history.state.searchKeyword : '',
    fromSearch,
    anchorIndex,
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
try {
  dataBase = 'data';
  catalog = await json(dataBase + '/catalog.json');
  setSearchSnapshot(catalog.snapshot.id);
  setFigureSnapshot(catalog.snapshot.id);
  for (const event of catalog.events) eventsById.set(event.id, event);
  for (const chapter of catalog.chapters) {
    byId.set(chapter.id, chapter);
    if (!chaptersByEvent.has(chapter.eventId)) chaptersByEvent.set(chapter.eventId, []);
    chaptersByEvent.get(chapter.eventId).push(chapter);
  }
  if (catalog.storylines?.length) {
    $('storylineOption').hidden = false;
    $('storylineOption').disabled = false;
    for (const storyline of catalog.storylines) {
      const option = make('option', '', storyline.name);
      option.value = storyline.id;
      $('storylineSelect').append(option);
    }
  }
  storageKey = 'terra-source-notes-' + catalog.snapshot.id;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    records = Array.isArray(saved) ? saved : [];
  } catch {
    toast('无法读取浏览器笔记，请从导出文件恢复');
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
  renderTree();
  renderNotes();
  let last, previous;
  try {
    last = localStorage.getItem(storageKey + '-last');
    previous = JSON.parse(
      localStorage.getItem('terra-reading-position-' + catalog.snapshot.id) || 'null',
    );
  } catch {}
  resumePosition = resolveReadingPosition(catalog.chapters, '', previous, last);
  const initialOperatorRoute = operatorRouteFromUrl();
  if (initialOperatorRoute) {
    await navigate(resumePosition.chapterId, resumePosition.index, {
      ...resumePosition,
      preserveLocation: true,
    });
    const route = operatorRouteFromUrl();
    if (route) openOperatorsFromUrl(route);
  } else if (byId.has(location.hash.slice(1).split('/')[0])) {
    const initial = resolveReadingPosition(catalog.chapters, location.hash, previous, last);
    await navigate(initial.chapterId, initial.index, initial);
  } else if (location.hash === '#search' || new URLSearchParams(location.search).has('q')) {
    openSearchFromUrl();
  } else {
    await navigate(resumePosition.chapterId, resumePosition.index, resumePosition);
  }
} catch (e) {
  $('content').textContent = '资料库加载失败，请检查网络连接后刷新页面。\n' + e.message;
}
