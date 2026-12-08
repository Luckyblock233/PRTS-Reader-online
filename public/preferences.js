/* Apply before first paint; this key contains appearance only, never notes or API keys. */
(() => {
  const key = 'terra-reading-preferences-v1';
  const defaults = {
    theme: 'dark',
    font: 'serif',
    density: 'comfortable',
    size: 'standard',
    spacing: 'comfortable',
  };
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    saved = {};
  }
  const options = {
    theme: ['light', 'dark'],
    font: ['wenkai', 'serif', 'sans'],
    density: ['comfortable', 'compact'],
    size: ['small', 'standard', 'large'],
    spacing: ['comfortable', 'close', 'loose'],
  };
  const prefs = { ...defaults };
  for (const name of Object.keys(options)) {
    if (options[name].includes(saved?.[name])) prefs[name] = saved[name];
  }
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
      const controls = (...ids) => ids.map($).filter(Boolean);
      const themeButtons = controls('themeToggle', 'readerThemeToggle', 'recordThemeToggle');
      const compactButtons = controls('compactToggle', 'recordCompactToggle');
      const fields = {
        font: controls('readingFont', 'recordReadingFont'),
        spacing: controls('lineSpacing', 'recordLineSpacing'),
        size: controls('size', 'recordReadingSize'),
      };
      function render() {
        const light = prefs.theme === 'light';
        const themeAction = light ? '切换到夜间模式' : '切换到白天模式';
        for (const button of themeButtons) {
          const label = button.querySelector('[data-theme-label]');
          if (label && !button.hasAttribute('data-theme-static')) label.textContent = themeAction;
          button.setAttribute('aria-label', themeAction);
          button.title = themeAction;
        }
        for (const [name, inputs] of Object.entries(fields)) {
          for (const input of inputs) input.value = prefs[name];
        }
        for (const button of compactButtons) {
          button.setAttribute('aria-checked', String(prefs.density === 'compact'));
        }
      }
      function update(name, value) {
        window.dispatchEvent(new Event('reader:beforeappearance'));
        prefs[name] = value;
        apply();
        render();
        window.dispatchEvent(new Event('reader:appearance'));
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
      for (const [name, inputs] of Object.entries(fields)) {
        for (const input of inputs)
          input.addEventListener('change', (event) => update(name, event.target.value));
      }
      for (const button of compactButtons) {
        button.addEventListener('click', () =>
          update('density', prefs.density === 'compact' ? 'comfortable' : 'compact'),
        );
      }
      // Some browsers show focus-visible on selects opened with a pointer.
      const clearSizePointerFocus = (event) => {
        delete event.currentTarget.dataset.pointerFocus;
      };
      for (const input of fields.size) {
        input.addEventListener('pointerdown', (event) => {
          if (event.button === 0) event.currentTarget.dataset.pointerFocus = '';
        });
        input.addEventListener('keydown', clearSizePointerFocus);
        input.addEventListener('blur', clearSizePointerFocus);
      }
      render();
    },
    { once: true },
  );
})();
