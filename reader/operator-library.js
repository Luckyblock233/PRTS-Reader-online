import { renderOperatorContent } from './operator-content.js';
import { readData } from './static-data.js';

const $ = (id) => document.getElementById(id);
const profiles = new Map();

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

export function operatorRoute(hash) {
  const route = /^#operators(?:\/([a-zA-Z0-9_-]+)(?:\/(archive|modules))?)?$/.exec(hash);
  return route ? { id: route[1] ?? null, kind: route[2] ?? null } : null;
}

export function operatorHash(id, kind) {
  return id ? `#operators/${encodeURIComponent(id)}${kind ? '/' + kind : ''}` : '#operators';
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

export function operatorLinks(operator, open, selectedKind = null) {
  const links = [];
  if (!operator) return links;
  for (const [kind, available, title] of [
    ['archive', operator.hasArchive, '干员档案'],
    ['modules', operator.hasModules, '干员模组'],
  ]) {
    if (!available) continue;
    const link = document.createElement('a');
    const hash = operatorHash(operator.id, kind);
    link.href = hash;
    link.textContent = title;
    if (kind === selectedKind) link.setAttribute('aria-current', 'page');
    linkOperatorNavigation(link, () => open(hash, link));
    links.push(link);
  }
  return links;
}

function linkOperatorNavigation(link, open) {
  link.onclick = (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    open();
  };
}

export function initOperatorLibrary(open, backToResults) {
  const title = $('operatorTitle');
  const query = $('operatorQuery');
  const list = $('operatorList');
  const status = $('operatorStatus');
  const body = $('operatorBody');
  const names = new Map();
  let operators = [];
  let version = 0;
  const collator = new Intl.Collator('zh-CN', { numeric: true });

  function renderList() {
    const needle = query.value.trim().toLocaleLowerCase();
    const matches = operators.filter((op) =>
      [op.id, ...op.names].some((name) => name.toLocaleLowerCase().includes(needle)),
    );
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
      const hash = operatorHash(operator.id);
      link.href = hash;
      name.textContent = operator.name;
      const sources = [
        operator.hasArchive && '档案',
        operator.hasModules && '模组',
        names.get(operator.name) > 1 && operator.id,
      ];
      available.textContent = sources.filter(Boolean).join(' · ');
      link.append(name, available);
      linkOperatorNavigation(link, () => open(hash));
      row.append(link);
      return row;
    });
    list.replaceChildren(...rows);
  }

  query.addEventListener('input', renderList);
  linkOperatorNavigation($('backToOperatorList'), () => open('#operators'));
  $('backToSpeakerResults').onclick = backToResults;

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
      retry.onclick = () => {
        body.replaceChildren();
        renderDetail(operator, kind, ticket);
      };
      body.append(retry);
    }
  }

  return {
    setOperators(source) {
      operators = source.slice().sort((a, b) => collator.compare(a.name, b.name));
      for (const operator of operators)
        names.set(operator.name, (names.get(operator.name) ?? 0) + 1);
    },
    show(route, fromSearch) {
      const ticket = ++version;
      const { id, kind } = route;
      const operator = id ? operators.find((entry) => entry.id === id) : null;
      const section = kind ?? (operator?.hasArchive ? 'archive' : 'modules');
      title.textContent = operator?.name ?? '干员资料';
      $('operatorBackLinks').hidden = !id && !fromSearch;
      $('backToOperatorList').hidden = !id;
      $('backToSpeakerResults').hidden = !fromSearch;
      $('operatorDirectory').hidden = !!id;
      $('operatorDetail').hidden = !id;
      if (id) {
        body.replaceChildren();
        const sections = $('operatorSections');
        const links = operatorLinks(operator, (hash) => open(hash, 'replace'), section);
        sections.replaceChildren(...links);
        sections.hidden = !links.length;
        renderDetail(operator, section, ticket);
      } else renderList();
      $('operatorView').scrollTop = 0;
      title.focus({ preventScroll: true });
    },
  };
}
