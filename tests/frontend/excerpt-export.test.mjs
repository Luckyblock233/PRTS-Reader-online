import assert from 'node:assert/strict';
import test from 'node:test';
import { formatExcerptMarkdown } from '../../src/features/reader/excerpt-export.js';

const snapshot = {
  id: 'snapshot-hash',
  releaseTag: 'data-zh-CN',
  releaseUrl: 'https://example.com/releases/data-zh-CN',
};
const entry = {
  chapter: {
    title: '序章',
    code: '0-1',
    tag: '行动前',
    member: 'zh_CN/gamedata/story/0-1.json',
    sha256: 'source-file-hash',
  },
  eventName: '黑暗时代',
  index: 0,
  sourceId: 0,
  pointer: '/storyList/0',
  speaker: '阿米娅',
  quote: '<@lv.item>第一句</>\r\n第二句',
  note: '第一行\n第二行\n\n新一段',
  href: 'https://example.com/PRTS-Reader-online/reader/#chapter/0',
};

test('includes the release, both hashes, exact source location and multiline text', () => {
  const markdown = formatExcerptMarkdown(snapshot, [entry]);
  assert.ok(markdown.includes('[data-zh-CN](<https://example.com/releases/data-zh-CN>)'));
  assert.ok(markdown.includes('- 数据快照 SHA-256 `snapshot-hash`'));
  assert.ok(markdown.includes('## 黑暗时代 · 0-1 序章 · 行动前'));
  assert.ok(
    markdown.includes('[打开原段落](<https://example.com/PRTS-Reader-online/reader/#chapter/0>)'),
  );
  assert.ok(markdown.includes('段落下标 0 · 源行号 0'));
  assert.ok(markdown.includes('- 源成员路径 `zh_CN/gamedata/story/0-1.json`'));
  assert.ok(markdown.includes('- JSON Pointer `/storyList/0`'));
  assert.ok(markdown.includes('- 源文件 SHA-256 `source-file-hash`'));
  assert.ok(markdown.includes('**发言标签** 阿米娅'));
  assert.ok(markdown.includes('> 第一句\\\n> 第二句\n'));
  assert.ok(markdown.includes('> 第一行\\\n> 第二行\n>\n> 新一段\n'));
});

test('preserves input order in a batch and omits fields unavailable in old notes', () => {
  const legacy = {
    chapter: { title: '旧篇章' },
    index: 6,
    note: '旧笔记正文',
    href: '/PRTS-Reader-online/reader/#old/6',
  };
  const markdown = formatExcerptMarkdown(snapshot, [entry, legacy]);
  assert.ok(markdown.indexOf('## 黑暗时代') < markdown.indexOf('## 旧篇章'));
  const legacySection = markdown.slice(markdown.indexOf('## 旧篇章'));
  assert.ok(legacySection.includes('[打开原段落](</PRTS-Reader-online/reader/#old/6>)'));
  assert.ok(legacySection.includes('> 旧笔记正文'));
  assert.doesNotMatch(legacySection, /undefined|null|源行号|发言标签|JSON Pointer/);
});

test('keeps imported text and provenance from creating active Markdown or HTML', () => {
  const value = formatExcerptMarkdown({ ...snapshot, releaseUrl: 'javascript:alert(1)' }, [
    {
      ...entry,
      chapter: { title: 'x\n# 重写标题', member: 'a`][x](x)', sha256: 'sha' },
      speaker: '[name]',
      pointer: '/storyList/`0`',
      href: '//example.com',
      note: '# 标题\n- 列表\n1. 序号\n---\n<script>alert(1)</script>\n[链接](javascript:alert(1))\n~~~',
    },
  ]);
  assert.doesNotMatch(value, /\]\(<(?:javascript:|\/\/)/);
  assert.ok(value.includes('## 黑暗时代 · x # 重写标题'));
  assert.ok(value.includes('**发言标签** \\[name\\]'));
  assert.ok(value.includes('- 源成员路径 ``a`][x](x)``'));
  assert.ok(value.includes('- JSON Pointer `` /storyList/`0` ``'));
  assert.ok(value.includes('> \\# 标题\\\n> \\- 列表\\\n> 1\\. 序号\\\n> \\---\\'));
  assert.ok(value.includes('> \\<script\\>alert(1)\\</script\\>'));
  assert.ok(value.includes('> \\[链接\\](javascript:alert(1))'));
  assert.ok(value.includes('> \\~\\~\\~\n'));
  const entityUrl = formatExcerptMarkdown(snapshot, [{ ...entry, href: '/&sol;example.com' }]);
  assert.ok(entityUrl.includes('[打开原段落](</&amp;sol;example.com>)'));
});
