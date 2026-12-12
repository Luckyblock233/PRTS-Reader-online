/* Shared by every page. Apply appearance before first paint. */
(() => {
  const key = 'terra-reading-preferences-v1';
  const defaults = {
    theme: 'dark',
    font: 'noto',
    density: 'comfortable',
    size: 'standard',
    spacing: 'comfortable',
  };
  const options = {
    theme: ['light', 'dark'],
    font: ['noto', 'smiley', 'huiwen', 'xiangcui', 'sans'],
    density: ['comfortable', 'compact'],
    size: ['small', 'standard', 'large'],
    spacing: ['comfortable', 'close', 'loose'],
  };
  function removeRetiredNotes() {
    try {
      // Only snapshot hashes store notes and bookmarks. The -last keys store reading progress.
      const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
      for (const name of keys) {
        if (/^terra-source-notes-[0-9a-f]{64}$/.test(name)) localStorage.removeItem(name);
      }
    } catch {
      // Storage may be blocked. Retry when the site next loads.
    }
  }
  function readPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '{}');
      const prefs = { ...defaults };
      for (const name of Object.keys(options)) {
        if (options[name].includes(saved?.[name])) prefs[name] = saved[name];
      }
      if (saved && Object.hasOwn(saved, 'notes')) {
        delete saved.notes;
        try {
          localStorage.setItem(key, JSON.stringify(saved));
        } catch {
          // A read-only store can still supply appearance settings.
        }
      }
      return prefs;
    } catch {
      return null;
    }
  }
  removeRetiredNotes();
  let prefs = readPreferences() ?? { ...defaults };
  function apply() {
    Object.assign(document.documentElement.dataset, {
      theme: prefs.theme,
      font: prefs.font,
      density: prefs.density,
      textSize: prefs.size,
      spacing: prefs.spacing,
    });
  }
  apply();
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      const $ = (id) => document.getElementById(id);
      const themeButtons = [$('themeToggle'), $('readerThemeToggle')].filter(Boolean);
      const compact = $('compactToggle');
      const fields = {
        font: $('readingFont'),
        spacing: $('lineSpacing'),
        size: $('size'),
      };
      function render() {
        const light = prefs.theme === 'light';
        const themeAction = light ? '切换到夜间模式' : '切换到白天模式';
        for (const button of themeButtons) {
          button.setAttribute('aria-label', themeAction);
          button.title = themeAction;
        }
        for (const [name, input] of Object.entries(fields)) {
          if (input) input.value = prefs[name];
        }
        compact?.setAttribute('aria-checked', String(prefs.density === 'compact'));
      }
      function applyAppearance(next) {
        window.dispatchEvent(new Event('reader:beforeappearance'));
        prefs = next;
        apply();
        render();
        window.dispatchEvent(new Event('reader:appearance'));
      }
      function update(name, value) {
        applyAppearance({ ...prefs, [name]: value });
        try {
          localStorage.setItem(key, JSON.stringify(prefs));
        } catch {
          /* In-memory controls still work. */
        }
      }
      for (const button of themeButtons) {
        button.addEventListener('click', () =>
          update('theme', prefs.theme === 'light' ? 'dark' : 'light'),
        );
      }
      for (const [name, input] of Object.entries(fields)) {
        input?.addEventListener('change', (event) => update(name, event.target.value));
      }
      compact?.addEventListener('click', () =>
        update('density', prefs.density === 'compact' ? 'comfortable' : 'compact'),
      );
      // Some browsers show focus-visible on selects opened with a pointer.
      const clearSizePointerFocus = (event) => {
        delete event.currentTarget.dataset.pointerFocus;
      };
      fields.size?.addEventListener('pointerdown', (event) => {
        if (event.button === 0) event.currentTarget.dataset.pointerFocus = '';
      });
      fields.size?.addEventListener('keydown', clearSizePointerFocus);
      fields.size?.addEventListener('blur', clearSizePointerFocus);
      function syncStoredAppearance() {
        const saved = readPreferences();
        if (saved && Object.keys(options).some((name) => saved[name] !== prefs[name]))
          applyAppearance(saved);
      }
      window.addEventListener('storage', (event) => {
        // An operator record shares preferences without moving the covered page mid-session.
        if (event.key === key && !$('recordReader')?.open) syncStoredAppearance();
      });
      window.addEventListener('reader:recordclosed', syncStoredAppearance);
      render();
    },
    { once: true },
  );
})();
