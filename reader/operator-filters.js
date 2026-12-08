import { activityReleaseDate } from './activity-calendar.js';
import { chapterTypeLabels } from './catalog-groups.js';
import { createIcon } from './ui-controls.js';

const collator = new Intl.Collator('zh-CN', { numeric: true });
const groupSize = 12;
const modeLabels = {
  category: '按类别匹配',
  intersection: '取交',
  union: '取并',
  difference: '取差',
};
const modeRules = {
  category: '同类满足任一项，不同类别同时满足。',
  intersection: '同时满足每一个已选标签。',
  union: '满足任意一个已选标签。',
  difference: '匹配差集基准，并排除匹配其余任一标签的干员。',
};

export function matchesOperatorTags(operator, selected, mode = 'category', base) {
  if (mode === 'category') {
    for (const [facet, values] of selected) {
      if (values.size && !operator[facet]?.some((value) => values.has(value))) return false;
    }
    return true;
  }

  const tags = [...selected].flatMap(([facet, values]) =>
    [...values].map((value) => ({ facet, value })),
  );
  if (!tags.length) return true;
  const matches = ({ facet, value }) => Boolean(operator[facet]?.includes(value));
  if (mode === 'intersection') return tags.every(matches);
  if (mode === 'union') return tags.some(matches);
  const included =
    tags.find((tag) => tag.facet === base?.facet && tag.value === base?.value) ?? tags[0];
  return matches(included) && tags.every((tag) => tag === included || !matches(tag));
}

export function buildOperatorFacet(facet, operators, events) {
  const values = new Set(operators.flatMap((operator) => operator[facet] ?? []));
  if (facet !== 'storyEvents') {
    const choices = [...values]
      .sort(collator.compare)
      .map((value) => ({ facet, value, label: value }));
    const groups = [];
    if (choices.length > groupSize) {
      for (let offset = 0; offset < choices.length; offset += groupSize) {
        const members = choices.slice(offset, offset + groupSize);
        groups.push({
          id: String(offset),
          label:
            members.length === 1
              ? members[0].label
              : `${members[0].label} 至 ${members.at(-1).label}`,
          choices: members,
        });
      }
    }
    return { choices, groups, types: [] };
  }

  const byType = new Map();
  const choices = [];
  for (const event of events) {
    if (!values.has(event.id) || !event.name) continue;
    const type = event.type || 'NONE';
    const typeLabel = chapterTypeLabels[type] ?? '其他';
    const year = activityReleaseDate(event.startTime)?.year ?? '';
    const yearLabel = year ? `${year} 年` : '未注明开放年份';
    const choice = {
      facet,
      value: event.id,
      label: event.name,
      detail: `${typeLabel} · ${yearLabel}`,
    };
    if (!byType.has(type)) byType.set(type, new Map());
    const years = byType.get(type);
    if (!years.has(year)) years.set(year, { id: year || 'undated', label: yearLabel, choices: [] });
    years.get(year).choices.push(choice);
    choices.push(choice);
  }
  const byLabel = (a, b) =>
    collator.compare(a.label, b.label) || collator.compare(a.value, b.value);
  choices.sort(byLabel);
  const types = [...byType].map(([id, years]) => ({
    id,
    label: chapterTypeLabels[id] ?? '其他',
    groups: [...years.entries()]
      .sort(([a], [b]) => collator.compare(b, a))
      .map(([, group]) => ({ ...group, choices: group.choices.sort(byLabel) })),
  }));
  const typeOrder = Object.keys(chapterTypeLabels);
  types.sort((a, b) => {
    const order = (id) => (typeOrder.includes(id) ? typeOrder.indexOf(id) : typeOrder.length);
    return order(a.id) - order(b.id) || collator.compare(a.label, b.label);
  });
  return { choices, groups: [], types };
}

const choiceKey = ({ facet, value }) => `${facet}:${value}`;

export function initOperatorFilters({ panel, toggle, tags, clear, summary, onChange }) {
  const inside = (id) => panel.querySelector(`#${id}`);
  const heading = inside('operatorFacetTitle');
  const nav = [...panel.querySelectorAll('[data-operator-facet]')];
  const labels = new Map(
    nav.map((button) => [button.dataset.operatorFacet, button.querySelector('strong').textContent]),
  );
  const mode = inside('operatorFilterMode');
  const base = inside('operatorDifferenceBase');
  const selectedList = inside('operatorFilterSelection');
  const query = inside('operatorFacetQuery');
  const type = inside('operatorFacetType');
  const group = inside('operatorFacetGroup');
  const optionList = inside('operatorFacetValues');
  const scroll = inside('operatorFacetScroll');
  const back = inside('operatorFacetBack');
  const closeButton = inside('operatorFiltersClose');
  const narrow = matchMedia('(max-width: 760px)');
  const selected = new Map();
  const models = new Map();
  const visibleChoices = new Map();
  let facet;
  let selectedByFacet = new Map();

  function labelOf(tag) {
    return `${labels.get(tag.facet)} · ${tag.label}`;
  }

  function renderChips(list) {
    list.replaceChildren(
      ...[...selected].map(([key, tag]) => {
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'uiButton';
        button.setAttribute('aria-label', `移除筛选 ${labelOf(tag)}`);
        const label = document.createElement('span');
        label.textContent = labelOf(tag);
        button.append(label, createIcon('x'));
        button.onclick = () => {
          const index = [...list.children].indexOf(row);
          selected.delete(key);
          syncSelection();
          const neighbor = list.children[Math.min(index, list.children.length - 1)];
          (neighbor?.firstElementChild ?? (list === selectedList ? mode : toggle)).focus({
            preventScroll: true,
          });
        };
        row.append(button);
        return row;
      }),
    );
  }

  function updateCategoryCounts() {
    for (const button of nav) {
      const key = button.dataset.operatorFacet;
      const count = selectedByFacet.get(key)?.size ?? 0;
      const available = models.get(key).choices.length;
      button.querySelector('[data-facet-count]').textContent = count
        ? `已选 ${count} 项`
        : `${available} 个标签`;
    }
  }

  function updateChoice(button, tag) {
    const active = selected.has(choiceKey(tag));
    button.setAttribute('aria-pressed', String(active));
    button.lastElementChild.replaceWith(createIcon(active ? 'check' : 'plus'));
  }

  function syncSelection() {
    selectedByFacet = new Map();
    for (const { facet, value } of selected.values()) {
      if (!selectedByFacet.has(facet)) selectedByFacet.set(facet, new Set());
      selectedByFacet.get(facet).add(value);
    }
    const previousBase = base.value;
    base.replaceChildren(...[...selected].map(([key, tag]) => new Option(labelOf(tag), key)));
    if (selected.has(previousBase)) base.value = previousBase;
    inside('operatorDifferenceBaseLabel').hidden = mode.value !== 'difference' || selected.size < 2;
    inside('operatorFilterRule').textContent = modeRules[mode.value];
    inside('operatorFilterPicked').hidden =
      tags.hidden =
      clear.hidden =
      summary.hidden =
        !selected.size;
    summary.textContent = `${modeLabels[mode.value]} · ${selected.size} 个标签`;
    renderChips(tags);
    renderChips(selectedList);
    for (const [button, tag] of visibleChoices) updateChoice(button, tag);
    updateCategoryCounts();
    onChange();
  }

  function groupsForType() {
    const model = models.get(facet);
    return model.types.find(({ id }) => id === type.value)?.groups ?? model.groups;
  }

  function renderValues() {
    const needle = query.value.trim().toLocaleLowerCase();
    const model = models.get(facet);
    const groups = groupsForType();
    const choices = needle
      ? model.choices.filter((tag) =>
          `${tag.label} ${tag.detail ?? ''}`.toLocaleLowerCase().includes(needle),
        )
      : (groups.find(({ id }) => id === group.value)?.choices ?? model.choices);
    type.disabled = group.disabled = Boolean(needle);
    visibleChoices.clear();
    optionList.replaceChildren(
      ...choices.map((tag) => {
        const row = document.createElement('li');
        const button = document.createElement('button');
        const label = document.createElement('span');
        const title = document.createElement('strong');
        button.className = 'catalogGroup';
        button.type = 'button';
        label.className = 'catalogGroupLabel';
        title.textContent = tag.label;
        label.append(title);
        if (tag.detail) {
          const metadata = document.createElement('span');
          metadata.className = 'catalogGroupKind';
          metadata.textContent = tag.detail;
          label.append(metadata);
        }
        const key = choiceKey(tag);
        const active = selected.has(key);
        button.setAttribute('aria-pressed', String(active));
        button.append(label, createIcon(active ? 'check' : 'plus'));
        button.onclick = () => {
          if (selected.has(key)) selected.delete(key);
          else selected.set(key, tag);
          syncSelection();
        };
        visibleChoices.set(button, tag);
        row.append(button);
        return row;
      }),
    );
    inside('operatorFacetEmpty').hidden = Boolean(choices.length);
    scroll.scrollTop = 0;
  }

  function updateGroups() {
    const groups = groupsForType();
    group.replaceChildren(...groups.map(({ id, label }) => new Option(label, id)));
    inside('operatorFacetGroupLabel').hidden = groups.length < 2;
    inside('operatorFacetGroupName').textContent =
      facet === 'storyEvents' ? '国服开放年份' : '标签范围';
    renderValues();
  }

  function chooseFacet(button, focus = false) {
    const next = button.dataset.operatorFacet;
    if (facet !== next) {
      facet = next;
      query.value = '';
      heading.textContent = labels.get(facet);
      for (const item of nav) item.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'true');
      const { types } = models.get(facet);
      type.replaceChildren(...types.map(({ id, label }) => new Option(label, id)));
      inside('operatorFacetTypeLabel').hidden = types.length < 2;
      updateGroups();
    }
    if (focus && narrow.matches) {
      panel.dataset.step = 'values';
      heading.focus({ preventScroll: true });
    }
  }

  function close(restoreFocus = true) {
    if (!panel.open) return;
    panel.close();
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  for (const button of nav) button.onclick = () => chooseFacet(button, true);
  back.onclick = () => {
    panel.dataset.step = 'categories';
    nav.find((button) => button.dataset.operatorFacet === facet).focus({ preventScroll: true });
  };
  toggle.onclick = () => {
    panel.dataset.step = 'categories';
    panel.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    closeButton.focus({ preventScroll: true });
  };
  closeButton.onclick = () => close();
  panel.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  query.addEventListener('input', renderValues);
  query.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    close();
  });
  type.onchange = updateGroups;
  group.onchange = renderValues;
  mode.onchange = syncSelection;
  base.onchange = onChange;
  for (const button of [clear, inside('operatorFilterReset')]) {
    button.onclick = () => {
      selected.clear();
      syncSelection();
      (panel.open ? mode : toggle).focus({ preventScroll: true });
    };
  }

  return {
    close,
    setData(operators, events) {
      for (const button of nav) {
        const key = button.dataset.operatorFacet;
        const model = buildOperatorFacet(key, operators, events);
        models.set(key, model);
        button.hidden = !model.choices.length;
      }
      facet = undefined;
      const first = nav.find((button) => !button.hidden);
      toggle.hidden = !first;
      if (first) chooseFacet(first);
      updateCategoryCounts();
    },
    setResultCount(count) {
      inside('operatorFilterMatchCount').textContent = `匹配 ${count} 位干员`;
    },
    matches: (operator) =>
      matchesOperatorTags(operator, selectedByFacet, mode.value, selected.get(base.value)),
  };
}
