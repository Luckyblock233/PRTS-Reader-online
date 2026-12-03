import { renderOperatorContent } from './operator-content.js';
import { readData, siteUrl } from './static-data.js';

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
    link.href = profileUrl(hash);
    link.textContent = title;
    if (kind === selectedKind) link.setAttribute('aria-current', 'page');
    if (!selectedKind) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', 'operatorDialog');
    }
    bindOperatorLink(link, () => open(hash, link));
    links.push(link);
  }
  return links;
}

function profileUrl(hash) {
  return siteUrl('reader/') + hash;
}

export function bindOperatorLink(link, open) {
  link.onclick = (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    open();
  };
}

export function initOperatorLibrary(loadOperators) {
  const dialog = $('operatorDialog');
  const scroll = $('operatorScroll');
  const title = $('operatorTitle');
  const directory = $('operatorDirectory');
  const detail = $('operatorDetail');
  const back = $('backToOperatorList');
  const query = $('operatorQuery');
  const list = $('operatorList');
  const status = $('operatorStatus');
  const body = $('operatorBody');
  const names = new Map();
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  let operators;
  let loadingOperators;
  let directoryRendered = false;
  let origin;
  let directoryReturn;
  let version = 0;

  function prepareDirectory() {
    loadingOperators ??= Promise.resolve()
      .then(loadOperators)
      .then((source) => {
        operators = source.slice().sort((a, b) => collator.compare(a.name, b.name));
        for (const operator of operators)
          names.set(operator.name, (names.get(operator.name) ?? 0) + 1);
      })
      .catch((error) => {
        loadingOperators = null;
        throw error;
      });
    return loadingOperators;
  }

  function renderList() {
    if (!operators) return;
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
      link.href = profileUrl(hash);
      name.textContent = operator.name;
      const sources = [
        operator.hasArchive && '档案',
        operator.hasModules && '模组',
        names.get(operator.name) > 1 && operator.id,
      ];
      available.textContent = sources.filter(Boolean).join(' · ');
      link.append(name, available);
      bindOperatorLink(link, () => show(operatorRoute(hash), link));
      row.append(link);
      return row;
    });
    list.replaceChildren(...rows);
    directoryRendered = true;
  }

  query.addEventListener('input', renderList);
  back.href = profileUrl('#operators');
  bindOperatorLink(back, () => show(operatorRoute('#operators')));

  function close(restoreFocus = true) {
    if (!dialog.open) return;
    const previous = origin;
    origin = null;
    version++;
    dialog.close();
    if (!restoreFocus) return;
    previous?.onClose?.();
    if (previous?.trigger?.isConnected) previous.trigger.focus({ preventScroll: true });
  }

  $('operatorClose').onclick = () => close();
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  window.addEventListener('reader:viewchange', () => close(false));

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

  async function show({ id, kind }, trigger = document.activeElement, onClose) {
    const ticket = ++version;
    if (!dialog.open) {
      origin = { trigger, onClose };
      directoryReturn = null;
    } else if (id && !directory.hidden) {
      directoryReturn = { trigger, scrollTop: scroll.scrollTop };
    }
    if (onClose) origin.onClose = onClose;
    const operator = id && operators?.find((entry) => entry.id === id);
    title.textContent = operator?.name ?? '干员资料';
    back.hidden = !id;
    directory.hidden = !!id;
    detail.hidden = !id;
    const sections = $('operatorSections');
    if (id) {
      sections.replaceChildren();
      body.replaceChildren();
    }
    if (!dialog.open) dialog.showModal();
    scroll.scrollTop = id ? 0 : (directoryReturn?.scrollTop ?? 0);
    (id ? title : (directoryReturn?.trigger ?? title)).focus({ preventScroll: true });
    if (!id) directoryReturn = null;

    if (!operators) {
      const message = id ? status : $('operatorCount');
      query.disabled = true;
      message.textContent = '正在读取干员资料…';
      try {
        await prepareDirectory();
      } catch (error) {
        if (ticket === version) message.textContent = `资料读取失败：${error.message}`;
        return;
      }
    }
    if (ticket !== version) return;
    if (!id) {
      if (!directoryRendered) renderList();
      return;
    }
    const entry = operator ?? operators.find((candidate) => candidate.id === id);
    title.textContent = entry?.name ?? '干员资料';
    const section = kind ?? (entry?.hasArchive ? 'archive' : 'modules');
    const links = operatorLinks(
      entry,
      (hash, link) => {
        if (!link.hasAttribute('aria-current')) show(operatorRoute(hash), link);
      },
      section,
    );
    sections.replaceChildren(...links);
    sections.hidden = !links.length;
    await renderDetail(entry, section, ticket);
  }

  return { show, close };
}
