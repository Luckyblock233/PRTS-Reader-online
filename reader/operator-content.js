function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function appendEntry(section, entry, forms) {
  const body = element('div', 'operatorEntry');
  if (forms.length) {
    body.append(element('p', 'operatorMeta', `适用形态 ${forms.join('、')}`));
  }
  if (entry.unlock) {
    body.append(element('p', 'operatorMeta', `游戏内解锁 ${entry.unlock}`));
  }
  body.append(element('p', 'operatorNarrative', entry.text));
  if (entry.pointer) {
    const source = element('details', 'operatorSource');
    source.append(element('summary', '', '源记录位置'), element('code', '', entry.pointer));
    body.append(source);
  }
  section.append(body);
}

export function renderOperatorContent(detail, kind) {
  const fragment = document.createDocumentFragment();
  const formNames = new Map(detail.forms.map((form) => [form.id, form.name]));
  const multipleForms = formNames.size > 1;
  const nameForm = (id) => formNames.get(id) || id;

  if (kind === 'modules') {
    for (const record of detail.modules) {
      const section = element('section', 'operatorRecord');
      section.append(element('h2', '', record.name));
      const form = record.formId && nameForm(record.formId);
      const forms = form && (multipleForms || form !== detail.name) ? [form] : [];
      appendEntry(section, record, forms);
      fragment.append(section);
    }
  } else {
    for (const record of detail.archive) {
      const section = element('section', 'operatorRecord');
      section.append(element('h2', '', record.title));
      for (const entry of record.entries) {
        const forms = entry.forms
          .map(nameForm)
          .filter((form) => multipleForms || form !== detail.name);
        appendEntry(section, entry, forms);
      }
      fragment.append(section);
    }
  }

  if (!fragment.hasChildNodes()) {
    const empty = kind === 'modules' ? '当前快照暂无模组资料。' : '当前快照暂无干员档案。';
    fragment.append(element('p', 'muted', empty));
  }
  return fragment;
}
