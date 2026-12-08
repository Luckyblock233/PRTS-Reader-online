import { formatExcerptMarkdown } from './excerpt-export.js';
import { createLineNote, readLineNotes, writeLineNotes } from './line-notes.js';
import { plainStoryText } from './story-prose.js';
import { decorateControl, setControlLabel } from './ui-controls.js';

export function initRecordNotes({ getCatalog, getNotes, jump }) {
  const $ = (id) => document.getElementById(id);
  const details = $('recordReaderNotes');
  const editor = $('recordNoteEditor');
  const status = $('recordNoteStatus');
  const field = $('recordNoteText');
  const save = $('recordNoteSave');
  const bookmark = $('recordNoteBookmark');
  const list = $('recordNoteList');
  let chapter;
  let line;
  let context;
  let loading = false;
  let changed = false;
  let revision = 0;

  function currentNote() {
    return context?.records.find(
      (record) => record.chapterId === chapter?.id && record.index === line?.index,
    );
  }

  function renderList() {
    const records =
      context?.records.filter(
        (record) => record.chapterId === chapter?.id && (record.note || record.bookmark),
      ) ?? [];
    list.hidden = !records.length;
    list.replaceChildren(
      ...records.map((record) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = (record.note || plainStoryText(record.quote) || '已收藏段落').slice(
          0,
          52,
        );
        decorateControl(button, record.bookmark ? 'bookmark' : 'notebook-pen');
        button.onclick = () => jump(record.index);
        return button;
      }),
    );
  }

  function render() {
    if (!details.open) return;
    editor.hidden = !line || !context;
    status.textContent = !context
      ? '正在读取笔记…'
      : line
        ? ''
        : '点按正文段落可查看出处并添加笔记。';
    if (!line || !context) return;
    $('recordNoteQuote').textContent = plainStoryText(line.text).slice(0, 200) || '脚本指令';
    $('recordNoteSource').textContent =
      `${chapter.member}\n${line.pointer} · sourceId=${line.sourceId}`;
    $('recordNoteRaw').textContent = JSON.stringify(line.raw, null, 2);
    const saved = currentNote();
    field.value = saved?.note ?? '';
    save.disabled = true;
    bookmark.setAttribute('aria-pressed', String(Boolean(saved?.bookmark)));
    setControlLabel(bookmark, saved?.bookmark ? '已收藏' : '收藏段落');
  }

  function update(patch) {
    if (!line || !context) return false;
    const saved = currentNote();
    const next = {
      ...(saved ?? createLineNote(chapter, line)),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const { records, snapshot } = context;
    const index = records.indexOf(saved);
    const updated = records.slice();
    if (index < 0) updated.push(next);
    else updated[index] = next;
    try {
      writeLineNotes(snapshot.id, updated);
      if (index < 0) records.push(next);
      else records[index] = next;
      changed = true;
      status.textContent = '已保存到此浏览器。';
      return true;
    } catch {
      status.textContent = '无法写入浏览器存储。';
      return false;
    }
  }

  function saveDraft() {
    if (!line || !context || field.value === (currentNote()?.note ?? '')) return;
    if (update({ note: field.value })) {
      save.disabled = true;
      renderList();
    }
  }

  details.addEventListener('toggle', async () => {
    if (!details.open || !chapter) return;
    if (context) {
      render();
      return;
    }
    if (loading) return;
    loading = true;
    const ticket = revision;
    render();
    try {
      const { snapshot } = await getCatalog();
      if (ticket !== revision) return;
      context = { snapshot, records: getNotes ? getNotes() : readLineNotes(snapshot.id) };
      renderList();
      render();
    } catch {
      if (ticket === revision) status.textContent = '暂时无法读取笔记，请重新展开。';
    } finally {
      if (ticket === revision) loading = false;
    }
  });
  field.addEventListener('input', () => {
    save.disabled = field.value === (currentNote()?.note ?? '');
  });
  field.addEventListener('blur', saveDraft);
  save.onclick = saveDraft;
  bookmark.onclick = () => {
    const marked = !currentNote()?.bookmark;
    if (!update({ bookmark: marked, note: field.value })) return;
    save.disabled = true;
    bookmark.setAttribute('aria-pressed', String(marked));
    setControlLabel(bookmark, marked ? '已收藏' : '收藏段落');
    renderList();
  };
  $('recordNoteExport').onclick = () => {
    if (!line || !context) return;
    const { index, sourceId, pointer, speaker, text } = line;
    const link = new URL(details.dataset.excerptBase, location.origin);
    link.hash = `${chapter.id}/${index}`;
    const excerpt = formatExcerptMarkdown(context.snapshot, [
      {
        chapter,
        index,
        sourceId,
        pointer,
        speaker,
        quote: text,
        note: field.value,
        href: link.href,
      },
    ]);
    const file = URL.createObjectURL(new Blob([excerpt], { type: 'text/markdown;charset=utf-8' }));
    const download = document.createElement('a');
    download.href = file;
    download.download = `terra-excerpt-${chapter.id}-${index}.md`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(file), 1000);
  };

  return {
    saveDraft,
    setChapter(next) {
      saveDraft();
      const saved = changed;
      chapter = next;
      line = context = undefined;
      loading = changed = false;
      revision++;
      details.open = false;
      details.hidden = !chapter;
      editor.hidden = true;
      list.hidden = true;
      return saved;
    },
    select(next) {
      if (next === line) return;
      saveDraft();
      line = next;
      // A collapsed editor should never carry an unsaved value into a different line.
      field.value = currentNote()?.note ?? '';
      render();
    },
    setVisible(visible) {
      if (!visible) details.open = false;
      details.hidden = !visible;
    },
  };
}
