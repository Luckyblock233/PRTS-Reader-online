(() => {
  const root = document.documentElement;
  const key = 'terra-archive-started-v1';
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    // The loading screen also works when session storage is unavailable.
  }

  root.dataset.startup = 'loading';
  let progress = 0;
  function advance(value, label) {
    if (value <= progress) return;
    progress = value;
    const bar = document.getElementById('startupProgress');
    bar?.style.setProperty('--startup-progress', String(value / 100));
    bar?.setAttribute('aria-valuenow', String(value));
    const status = document.getElementById('startupStatus');
    if (status) status.textContent = `${label} · ${value}%`;
  }
  const cutoff = setTimeout(finish, 4500);
  function finish() {
    if (root.dataset.startup !== 'loading') return;
    clearTimeout(cutoff);
    advance(100, '载入完成');
    root.dataset.startup = 'ready';
    setTimeout(() => delete root.dataset.startup, 280);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Navigation remains usable without remembering this visit.
    }
  }
  document.addEventListener('DOMContentLoaded', () => advance(35, '载入界面'), { once: true });
  window.addEventListener('archive:catalog', () => advance(72, '读取剧情档案'), { once: true });
  window.addEventListener('archive:ready', finish, { once: true });
  window.addEventListener('pagehide', finish, { once: true });
})();
