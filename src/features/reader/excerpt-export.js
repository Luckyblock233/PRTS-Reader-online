function oneLine(value) {
  return typeof value === 'string' ? value.replace(/[\r\n\t]+/g, ' ').trim() : '';
}

function escapeMarkdown(text) {
  return text.replace(/[\\`*_~<>[\]&|]/g, '\\$&');
}

function codeSpan(text) {
  const runs = text.match(/`+/g) || [];
  const fence = '`'.repeat(Math.max(0, ...runs.map((run) => run.length)) + 1);
  const body = text.startsWith('`') || text.endsWith('`') ? ` ${text} ` : text;
  return fence + body + fence;
}

function link(label, value) {
  if (typeof value !== 'string' || /[\s\\<>\u0000-\u001f\u007f]/u.test(value)) return '';
  if (!/^https?:\/\//i.test(value) && !/^\/(?!\/)/.test(value)) return '';
  return `[${escapeMarkdown(label)}](<${value.replaceAll('&', '&amp;')}>)`;
}

function quoteBlock(text) {
  const lines = text.replace(/\r\n?/g, '\n').trimEnd().split('\n');
  return lines
    .map((line, index) => {
      if (!line.trim()) return '>';
      const content = escapeMarkdown(line.replace(/^[ \t]+|[ \t]+$/g, ''))
        .replace(/^[#+=-]/, '\\$&')
        .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
      return `> ${content}${lines[index + 1]?.trim() ? '\\' : ''}`;
    })
    .join('\n');
}

export function formatExcerptMarkdown(snapshot, entries) {
  const blocks = ['# 剧情摘录'];
  const version = oneLine(snapshot.releaseTag);
  const release = link(version || '数据发布记录', snapshot.releaseUrl);
  const snapshotId = oneLine(snapshot.id);
  const provenance = [];
  if (release || version) provenance.push(`- 数据版本 ${release || codeSpan(version)}`);
  if (snapshotId) provenance.push(`- 数据快照 SHA-256 ${codeSpan(snapshotId)}`);
  if (provenance.length) blocks.push(provenance.join('\n'));

  for (const entry of entries) {
    const chapter = entry.chapter || {};
    const chapterName = [chapter.code, chapter.title].map(oneLine).filter(Boolean).join(' ');
    const title = [oneLine(entry.eventName), chapterName, oneLine(chapter.tag)]
      .filter(Boolean)
      .join(' · ');
    blocks.push(`## ${escapeMarkdown(title || '剧情段落')}`);

    const location = [
      link('打开原段落', entry.href),
      Number.isInteger(entry.index) ? `段落下标 ${entry.index}` : '',
      Number.isInteger(entry.sourceId) ? `源行号 ${entry.sourceId}` : '',
    ].filter(Boolean);
    if (location.length) blocks.push(location.join(' · '));

    const fields = [
      ['源成员路径', chapter.member],
      ['JSON Pointer', entry.pointer],
      ['源文件 SHA-256', chapter.sha256],
    ];
    const source = fields.flatMap(([label, value]) => {
      const text = oneLine(value);
      return text ? [`- ${label} ${codeSpan(text)}`] : [];
    });
    if (source.length) blocks.push(source.join('\n'));

    const speaker = oneLine(entry.speaker);
    if (speaker) blocks.push(`**发言标签** ${escapeMarkdown(speaker)}`);
    const quote = typeof entry.quote === 'string' ? entry.quote.replace(/<[^>]*>/g, '') : '';
    if (quote.trim()) blocks.push(quoteBlock(quote));
    if (typeof entry.note === 'string' && entry.note.trim()) {
      blocks.push('**笔记**', quoteBlock(entry.note));
    }
  }
  return blocks.join('\n\n') + '\n';
}
