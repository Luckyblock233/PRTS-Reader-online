import { speakerColor } from './features.js';

const kindNames = {
  dialogue: '对白',
  text: '文本指令',
  choice: '选项',
  branch: '分支标记',
  command: '脚本指令',
};

export const plainStoryText = (text) => String(text ?? '').replace(/<[^>]*>/g, '');

export function hasStoryContent(line) {
  return Boolean(line.text || line.kind === 'choice' || line.kind === 'branch');
}

export function isReadingText(line) {
  return Boolean(['dialogue', 'narration', 'text'].includes(line.kind) && line.text.trim());
}

export function storyLineText(line) {
  const attrs = line.raw.attributes || {};
  return line.text || (line.kind === 'choice' ? attrs.options : JSON.stringify(attrs));
}

function setText(parent, value, keyword) {
  const text = plainStoryText(value);
  if (!keyword) {
    parent.textContent = text;
    return;
  }
  const low = text.toLocaleLowerCase();
  const needle = keyword.toLocaleLowerCase();
  let offset = 0;
  let index = low.indexOf(needle);
  while (index !== -1) {
    const mark = document.createElement('mark');
    mark.textContent = text.slice(index, index + keyword.length);
    parent.append(text.slice(offset, index), mark);
    offset = index + keyword.length;
    index = low.indexOf(needle, offset);
  }
  parent.append(text.slice(offset));
}

export function createStoryLine(line, { text = storyLineText(line), keyword, openSpeaker } = {}) {
  const row = document.createElement('article');
  row.className = `line ${line.kind}`;
  if (line.speaker || line.kind !== 'narration') {
    const head = document.createElement('div');
    const speakerButton = Boolean(line.speaker && openSpeaker);
    const label = document.createElement(speakerButton ? 'button' : 'span');
    head.className = 'lineHead';
    if (line.speaker) {
      label.className = 'speakerName';
      row.style.setProperty('--speaker-color', speakerColor(line.speaker));
    }
    if (speakerButton) {
      label.type = 'button';
      label.setAttribute('aria-label', `查看「${line.speaker}」的角色资料`);
      label.setAttribute('aria-haspopup', 'dialog');
      label.setAttribute('aria-controls', 'operatorDialog');
      label.onclick = (event) => {
        event.stopPropagation();
        openSpeaker(label);
      };
    }
    setText(label, line.speaker || kindNames[line.kind], line.speaker ? keyword : '');
    head.append(label);
    row.append(head);
  }
  if (text !== null) {
    const paragraph = document.createElement('p');
    setText(paragraph, text, keyword);
    row.append(paragraph);
  }
  return row;
}

export function storyChoices(line) {
  const { options, values } = line.raw.attributes || {};
  const keys = String(values || '').split(';');
  return String(options || '')
    .split(';')
    .map((label, index) => ({ label, target: line.raw.targetLine?.['option' + keys[index]] }));
}

export function storyChoiceDestination(chapter, target) {
  if (!target || chapter.meta.optionTrace === false) return null;
  const id = Number(String(target).replace(/^line/, ''));
  return chapter.lines.find((line) => line.sourceId === id) ?? null;
}
