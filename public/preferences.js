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
      const bind = (id, event, handler) => $(id)?.addEventListener(event, handler);
      const themeButtons = [$('themeToggle'), $('readerThemeToggle')].filter(Boolean);
      function render() {
        const light = prefs.theme === 'light';
        const themeAction = light ? '切换到夜间模式' : '切换到白天模式';
        const themeIcon = light ? '☾' : '☀';
        for (const button of themeButtons) {
          if (button.hasAttribute('data-theme-static')) button.title = themeAction;
          else
            button.textContent = button.hasAttribute('data-theme-text') ? themeAction : themeIcon;
          button.setAttribute('aria-label', themeAction);
        }
        // Shared pages have theme controls; reading controls exist only on /reader/.
        if (!$('readingFont')) return;
        $('readingFont').value = prefs.font;
        $('lineSpacing').value = prefs.spacing;
        $('compactToggle').setAttribute('aria-pressed', String(prefs.density === 'compact'));
        $('compactToggle').textContent = prefs.density === 'compact' ? '✓ 紧凑模式' : '紧凑模式';
        $('size').value = prefs.size;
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
      bind('lineSpacing', 'change', (event) => update('spacing', event.target.value));
      bind('readingFont', 'change', (event) => update('font', event.target.value));
      bind('compactToggle', 'click', () =>
        update('density', prefs.density === 'compact' ? 'comfortable' : 'compact'),
      );
      bind('size', 'change', (event) => update('size', event.target.value));
      // Some browsers show focus-visible on selects opened with a pointer.
      bind('size', 'pointerdown', (event) => {
        if (event.button === 0) event.currentTarget.dataset.pointerFocus = '';
      });
      const clearSizePointerFocus = (event) => {
        delete event.currentTarget.dataset.pointerFocus;
      };
      bind('size', 'keydown', clearSizePointerFocus);
      bind('size', 'blur', clearSizePointerFocus);
      render();
    },
    { once: true },
  );
})();
