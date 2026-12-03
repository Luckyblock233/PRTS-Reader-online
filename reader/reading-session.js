// Source indices stay independent of upstream sourceId and of the filtered DOM order.
export function stepReadingIndex(indices, current, direction) {
  if (!indices.length) return null;
  if (!Number.isInteger(current)) return indices[0];
  const ordered = direction > 0 ? indices : indices.slice().reverse();
  return ordered.find((index) => (direction > 0 ? index > current : index < current)) ?? null;
}

export function resolveReadingPosition(chapters, hash, saved, legacyId) {
  const lookup = new Map(chapters.map((ch) => [ch.id, ch]));
  const savedChapter = saved && lookup.get(saved.chapterId);
  const validSaved =
    savedChapter &&
    saved.sourceHash === savedChapter.sha256 &&
    (saved.index === null ||
      (Number.isInteger(saved.index) && saved.index >= 0 && saved.index < savedChapter.lineCount));
  const savedAnchor =
    validSaved &&
    (saved.anchorIndex === null ||
      (Number.isInteger(saved.anchorIndex) &&
        saved.anchorIndex >= 0 &&
        saved.anchorIndex < savedChapter.lineCount))
      ? { anchorIndex: saved.anchorIndex }
      : {};
  const [hashId, hashLine] = hash.replace(/^#/, '').split('/');
  if (lookup.has(hashId)) {
    const meta = lookup.get(hashId);
    const explicit = /^\d+$/.test(hashLine ?? '') ? Number(hashLine) : null;
    if (explicit !== null && Number.isSafeInteger(explicit) && explicit < meta.lineCount) {
      return { chapterId: hashId, index: explicit };
    }
    return {
      chapterId: hashId,
      index: validSaved && saved.chapterId === hashId ? saved.index : null,
      ...(savedChapter?.id === hashId ? savedAnchor : {}),
    };
  }
  if (validSaved) return { chapterId: saved.chapterId, index: saved.index, ...savedAnchor };
  const initial = lookup.has(legacyId)
    ? legacyId
    : (chapters.find((ch) => ch.type === 'MAINLINE')?.id ?? chapters[0]?.id);
  return { chapterId: initial, index: null };
}

export function saveReadingPosition(snapshotId, meta, index, anchorIndex) {
  try {
    localStorage.setItem(
      'terra-reading-position-' + snapshotId,
      JSON.stringify({
        chapterId: meta.id,
        index,
        anchorIndex,
        sourceHash: meta.sha256,
        updatedAt: new Date().toISOString(),
      }),
    );
  } catch {
    /* Reading remains available when site storage is disabled. */
  }
}

export function initReadingProgress({ isProse, isTracking, saveAnchor }) {
  const main = document.querySelector('#readerView main');
  const progress = document.getElementById('readingProgress');
  const bar = document.getElementById('readingProgressBar');
  const label = document.getElementById('readingProgressLabel');
  let rows = [];
  let timer;
  let frame;

  function visibleEdge() {
    return main.getBoundingClientRect().top;
  }

  function updateProgress() {
    const max = main.scrollHeight - main.clientHeight;
    const percent =
      max > 1 ? Math.min(100, Math.max(0, Math.round((100 * main.scrollTop) / max))) : 100;
    bar.value = percent;
    label.textContent = `本篇 ${percent}%`;
  }

  function visibleIndex() {
    if (!rows.length) return null;
    const edge = visibleEdge();
    let low = 0;
    let high = rows.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[middle].getBoundingClientRect().bottom <= edge) low = middle + 1;
      else high = middle;
    }
    return Number(rows[low].dataset.readingIndex);
  }

  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    if (!rows.length || !isTracking()) return;
    saveAnchor(main.scrollTop < 1 ? null : visibleIndex());
  }

  function refresh() {
    clearTimeout(timer);
    timer = undefined;
    rows = [...main.querySelectorAll('#content [data-reading-index]')];
    progress.hidden = !rows.length || !isProse();
    if (!progress.hidden) updateProgress();
  }

  function restore(anchorIndex) {
    if (anchorIndex === null) main.scrollTop = 0;
    else if (Number.isInteger(anchorIndex)) {
      const row = document.getElementById(`line-${anchorIndex}`);
      if (row?.matches('[data-reading-index]'))
        main.scrollTop += row.getBoundingClientRect().top - visibleEdge();
    }
    if (!progress.hidden) updateProgress();
  }

  main.addEventListener(
    'scroll',
    () => {
      if (!rows.length || !isTracking()) return;
      if (frame === undefined)
        frame = requestAnimationFrame(() => {
          frame = undefined;
          if (!progress.hidden && isTracking()) updateProgress();
        });
      clearTimeout(timer);
      timer = setTimeout(flush, 140);
    },
    { passive: true },
  );
  for (const event of ['resize', 'reader:appearance', 'reader:layoutchange'])
    window.addEventListener(event, () => {
      if (rows.length && isTracking()) requestAnimationFrame(updateProgress);
    });
  window.addEventListener('pagehide', flush);
  return { refresh, restore, flush, visibleIndex };
}

export function initReadingSession({ getSelected, selectLine, isLoading, notify }) {
  const panelStorageKey = 'terra-reader-panels-v1';
  const panelPrefs = {};
  try {
    const saved = JSON.parse(localStorage.getItem(panelStorageKey) || '{}');
    for (const key of ['toolsHidden', 'portraitHidden', 'railCollapsed']) {
      if (typeof saved?.[key] === 'boolean') panelPrefs[key] = saved[key];
    }
  } catch {
    // Use the normal defaults when browser storage is unavailable or invalid.
  }
  function savePanelPreference(key, hidden) {
    panelPrefs[key] = hidden;
    try {
      localStorage.setItem(panelStorageKey, JSON.stringify(panelPrefs));
    } catch {
      // Hiding and restoring panels still works without persistent storage.
    }
  }
  const root = document.documentElement;
  const main = document.querySelector('main');
  const tools = document.getElementById('readerTools');
  const toolsToggle = document.getElementById('readerToolsToggle');
  const toolsShow = document.getElementById('readerToolsShow');
  const find = document.getElementById('find');
  const findPanel = document.getElementById('readerFindPanel');
  const findToggle = document.getElementById('readerFindToggle');
  function setFindOpen(open) {
    findPanel.hidden = !open;
    findToggle.setAttribute('aria-expanded', String(open));
  }
  function closeFind(restoreFocus = true) {
    if (findPanel.hidden) return;
    changeReaderLayout(() => setFindOpen(false));
    if (restoreFocus) findToggle.focus({ preventScroll: true });
  }
  findToggle.onclick = () => {
    if (!findPanel.hidden) return closeFind();
    changeReaderLayout(() => setFindOpen(true));
    find.focus({ preventScroll: true });
  };
  document.getElementById('readerFindClose').onclick = () => closeFind();

  function setToolsHidden(hidden) {
    tools.hidden = hidden;
    toolsToggle.hidden = hidden;
    toolsShow.hidden = !hidden;
    if (hidden) setFindOpen(false);
  }
  setToolsHidden(panelPrefs.toolsHidden ?? false);
  toolsToggle.onclick = toolsShow.onclick = () => {
    changeReaderLayout(() => setToolsHidden(!tools.hidden));
    savePanelPreference('toolsHidden', tools.hidden);
    (tools.hidden ? toolsShow : toolsToggle).focus({ preventScroll: true });
  };
  let anchor;
  function capturePosition() {
    if (main.scrollTop === 0) return { scrollTop: 0 };
    const edge = main.getBoundingClientRect().top;
    const row = [...main.querySelectorAll('.line')].find(
      (el) => el.getBoundingClientRect().bottom > edge,
    );
    return row
      ? { row, offset: row.getBoundingClientRect().top - edge }
      : { scrollTop: main.scrollTop };
  }
  function restorePosition(position) {
    if (!position) return;
    if (position.row?.isConnected) {
      const edge = main.getBoundingClientRect().top;
      main.scrollTop += position.row.getBoundingClientRect().top - edge - position.offset;
    } else if ('scrollTop' in position) main.scrollTop = position.scrollTop;
  }
  function changeReaderLayout(change) {
    const position = capturePosition();
    window.dispatchEvent(new Event('reader:layoutchange'));
    change();
    restorePosition(position);
  }
  window.addEventListener('reader:beforeappearance', () => {
    anchor = capturePosition();
  });
  const view = document.getElementById('readerView');
  const rail = document.getElementById('readerRail');
  const railTools = document.getElementById('readerRailTools');
  const railToggle = document.getElementById('readerRailToggle');
  const inspectorToggle = document.getElementById('inspectorToggle');
  const catalog = document.getElementById('catalogToggle');
  const mobileBar = document.getElementById('mobileReaderBar');
  const movableControls = [
    catalog,
    document.getElementById('readerPaging'),
    findToggle,
    railToggle,
  ].map((control) => ({ control, home: control.parentElement }));
  const railMenus = [...rail.querySelectorAll('details')];
  const narrow = matchMedia('(max-width: 850px)');
  function closeRailMenus() {
    railMenus.forEach((menu) => (menu.open = false));
  }
  function setRailCollapsed(collapsed) {
    const restoreFocus = collapsed && railTools.contains(document.activeElement);
    if (collapsed) closeRailMenus();
    view.dataset.rail = collapsed ? 'collapsed' : 'expanded';
    railTools.hidden = collapsed;
    const label = `${collapsed ? '展开' : '收起'}${narrow.matches ? '阅读工具' : '侧栏'}`;
    railToggle.setAttribute('aria-label', label);
    railToggle.setAttribute('aria-expanded', String(!collapsed));
    railToggle.title = label;
    if (restoreFocus) railToggle.focus({ preventScroll: true });
  }
  function syncToolLocations() {
    const focused = document.activeElement;
    const wasMovable = movableControls.some(({ control }) => control.contains(focused));
    for (const { control, home } of movableControls) {
      const destination = narrow.matches ? mobileBar : home;
      if (control.parentElement !== destination) destination.append(control);
    }
    mobileBar.hidden = !narrow.matches;
    setRailCollapsed(narrow.matches || (panelPrefs.railCollapsed ?? false));
    if (wasMovable && focused.getClientRects().length) focused.focus({ preventScroll: true });
  }
  syncToolLocations();
  narrow.addEventListener('change', syncToolLocations);
  railToggle.onclick = () => {
    const collapsed = !railTools.hidden;
    if (narrow.matches) {
      if (!collapsed) closeFind(false);
      setRailCollapsed(collapsed);
      if (!collapsed) inspectorToggle.focus({ preventScroll: true });
      return;
    }
    changeReaderLayout(() => setRailCollapsed(collapsed));
    savePanelPreference('railCollapsed', collapsed);
  };
  window.addEventListener('reader:viewchange', () => {
    closeFind(false);
    if (narrow.matches) setRailCollapsed(true);
    else closeRailMenus();
  });
  catalog.addEventListener('click', closeRailMenus);
  railTools.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button && !button.closest('.railMenu')) closeRailMenus();
    if (narrow.matches && button?.matches('#storySceneToggle, #figureShow')) setRailCollapsed(true);
  });

  const wide = matchMedia('(min-width: 1151px)');
  const portrait = document.querySelector('.figureCard');
  const showPortrait = document.getElementById('figureShow');
  function setPortraitHidden(hidden) {
    portrait.hidden = hidden;
    showPortrait.hidden = !hidden;
  }
  setPortraitHidden(panelPrefs.portraitHidden ?? narrow.matches);
  document.getElementById('figureHide').onclick = (event) => {
    event.preventDefault();
    setPortraitHidden(true);
    savePanelPreference('portraitHidden', true);
    (railTools.hidden ? railToggle : showPortrait).focus({ preventScroll: true });
  };
  showPortrait.onclick = () => {
    setPortraitHidden(false);
    savePanelPreference('portraitHidden', false);
    portrait.open = true;
    document.getElementById('figureHide').focus({ preventScroll: true });
  };
  const portraitHome = document.createComment('portrait home');
  portrait.before(portraitHome);
  let floatingPortrait = false;
  let sidebarPortraitOpen = portrait.open;
  let thumbnailOpen = panelPrefs.portraitHidden === false ? true : null;
  const pinnedVisible = () => root.dataset.notes === 'pinned' && root.dataset.focus !== 'on';
  function syncPortrait() {
    const floating = view.dataset.panel !== 'notes' && !pinnedVisible();
    if (floating === floatingPortrait) return;
    if (floating) {
      sidebarPortraitOpen = portrait.open;
      document.getElementById('focusFigureSlot').append(portrait);
      portrait.open = thumbnailOpen ?? matchMedia('(min-width: 1200px)').matches;
    } else {
      thumbnailOpen = portrait.open;
      portraitHome.after(portrait);
      portrait.open = sidebarPortraitOpen;
    }
    floatingPortrait = floating;
  }
  const notesClose = document.querySelector('#notesPanel [data-close-panel]');
  function syncPanels() {
    syncPortrait();
    inspectorToggle.setAttribute(
      'aria-expanded',
      String(view.dataset.panel === 'notes' || pinnedVisible()),
    );
  }
  let lastFocus = root.dataset.focus;
  window.addEventListener('reader:appearance', () => {
    if (root.dataset.focus === 'on' && lastFocus !== 'on') {
      closePanel(false);
      if (narrow.matches) setRailCollapsed(true);
    }
    lastFocus = root.dataset.focus;
    syncPanels();
    restorePosition(anchor);
    anchor = null;
  });
  wide.addEventListener('change', syncPanels);
  syncPanels();
  function closePanel(restoreFocus = true) {
    const position = capturePosition();
    const wasOpen = view.dataset.panel === 'notes' || notesClose === document.activeElement;
    delete view.dataset.panel;
    syncPanels();
    if (wasOpen && restoreFocus)
      (railTools.hidden ? railToggle : inspectorToggle).focus({ preventScroll: true });
    restorePosition(position);
  }
  notesClose.onclick = () => {
    if (pinnedVisible()) {
      const setting = document.getElementById('notesBehavior');
      setting.value = 'auto';
      setting.dispatchEvent(new Event('change'));
    }
    closePanel();
  };
  inspectorToggle.onclick = () => {
    if (view.dataset.panel === 'notes' || pinnedVisible()) return notesClose.click();
    const position = capturePosition();
    view.dataset.panel = 'notes';
    syncPanels();
    if (narrow.matches) setRailCollapsed(true);
    notesClose.focus({ preventScroll: true });
    restorePosition(position);
  };
  document.addEventListener('pointerdown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (!(event.target instanceof Element)) return;
    if (
      view.dataset.panel === 'notes' &&
      !event.target.closest('#notesPanel, #readerRail, #mobileReaderBar') &&
      root.dataset.notes !== 'pinned'
    )
      closePanel(false);
    if (!rail.contains(event.target) && !railToggle.contains(event.target)) {
      if (narrow.matches && !railTools.hidden) setRailCollapsed(true);
      else closeRailMenus();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (
      event.key !== 'Escape' ||
      event.isComposing ||
      event.defaultPrevented ||
      document.querySelector('dialog[open]')
    )
      return;
    const menu = railMenus.find((item) => item.open);
    if (!findPanel.hidden) closeFind();
    else if (menu) {
      menu.open = false;
      menu.querySelector('summary').focus({ preventScroll: true });
    } else if (narrow.matches && !railTools.hidden) {
      setRailCollapsed(true);
      railToggle.focus({ preventScroll: true });
    } else if (view.dataset.panel === 'notes') closePanel();
    else return;
    event.preventDefault();
  });
  document.getElementById('exitFocus').onclick = () =>
    document.getElementById('focusToggle').click();
  document.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    if (document.querySelector('dialog[open]')) return;
    const target = event.target;
    const editing =
      target instanceof Element &&
      target.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]',
      );
    if (editing) return;
    if (event.key === 'Escape' && root.dataset.focus === 'on') {
      event.preventDefault();
      document.getElementById('focusToggle').click();
      return;
    }
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || isLoading()) return;
    if (target instanceof Element && target.closest('button,a,summary,[role="button"]')) return;
    const rows = [...document.querySelectorAll('#content .line[data-reading-index]')];
    if (!rows.length) return; // Source JSON and an empty filter keep normal browser keys.
    const indices = rows.map((row) => Number(row.dataset.readingIndex));
    const index = stepReadingIndex(
      indices,
      getSelected()?.index,
      event.key === 'ArrowDown' ? 1 : -1,
    );
    event.preventDefault();
    if (index === null) {
      notify(event.key === 'ArrowDown' ? '已到当前可见文本的最后一段' : '已到当前可见文本的第一段');
      return;
    }
    selectLine(index);
    const row = document.getElementById('line-' + index);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}
