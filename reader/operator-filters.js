import { createIcon } from './ui-controls.js';

export function matchesOperatorTags(operator, selected) {
  for (const [facet, values] of selected) {
    if (values.size && !operator[facet]?.some((value) => values.has(value))) return false;
  }
  return true;
}

export function initOperatorFilters(panel, tags, clear, onChange) {
  const fields = [...panel.querySelectorAll('select[data-operator-facet]')];
  const selected = new Map(fields.map((field) => [field.dataset.operatorFacet, new Set()]));
  const summary = panel.querySelector('summary');
  const collator = new Intl.Collator('zh-CN', { numeric: true });

  function changed() {
    tags.hidden = clear.hidden = !tags.childElementCount;
    onChange();
  }

  for (const field of fields) {
    field.addEventListener('change', () => {
      const option = field.selectedOptions[0];
      const values = selected.get(field.dataset.operatorFacet);
      if (!option?.value || values.has(option.value)) return;
      values.add(option.value);
      field.value = '';
      option.disabled = true;

      const item = document.createElement('li');
      const button = document.createElement('button');
      const label = `${field.labels[0].textContent.trim()} · ${option.label}`;
      button.type = 'button';
      button.className = 'uiButton';
      button.setAttribute('aria-label', `移除筛选 ${label}`);
      const text = document.createElement('span');
      text.textContent = label;
      button.append(text, createIcon('x'));
      button.onclick = () => {
        const neighbor = item.nextElementSibling ?? item.previousElementSibling;
        const focus = neighbor?.firstElementChild ?? (panel.open ? field : summary);
        values.delete(option.value);
        option.disabled = false;
        item.remove();
        changed();
        focus.focus({ preventScroll: true });
      };
      item.append(button);
      tags.append(item);
      changed();
    });
  }

  clear.onclick = () => {
    for (const field of fields) {
      selected.get(field.dataset.operatorFacet).clear();
      for (const option of field.options) option.disabled = false;
    }
    tags.replaceChildren();
    changed();
    summary.focus({ preventScroll: true });
  };

  function setData(operators, events) {
    const eventNames = new Map(events.map(({ id, name }) => [id, name]));
    for (const field of fields) {
      const facet = field.dataset.operatorFacet;
      const unique = new Set(operators.flatMap((operator) => operator[facet] ?? []));
      const choices = [...unique]
        .map((value) => ({ value, label: facet === 'storyEvents' ? eventNames.get(value) : value }))
        .filter(({ label }) => label)
        .sort((a, b) => collator.compare(a.label, b.label));
      field.append(...choices.map(({ label, value }) => new Option(label, value)));
      field.disabled = !choices.length;
    }
    panel.hidden = fields.every((field) => field.disabled);
  }

  return { setData, matches: (operator) => matchesOperatorTags(operator, selected) };
}
