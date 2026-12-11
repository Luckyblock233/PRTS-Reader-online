(() => {
  const root = document.documentElement;
  const key = 'terra-archive-started-v1';
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    // The loading screen also works when session storage is unavailable.
  }

  root.dataset.startup = 'loading';
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const started = performance.now();
  let progress = 0;
  let ready = false;
  let transitionTimer;
  let alignment;

  function advance(value, label) {
    if (value <= progress) return;
    progress = value;
    const bar = document.getElementById('startupProgress');
    bar?.style.setProperty('--startup-progress', String(value / 100));
    bar?.setAttribute('aria-valuenow', String(value));
    const status = document.getElementById('startupStatus');
    if (status) status.textContent = `${label} · ${value}%`;
  }

  function remember() {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // Navigation remains usable without remembering this visit.
    }
  }

  function release() {
    clearTimeout(cutoff);
    clearTimeout(transitionTimer);
    delete root.dataset.startup;
    alignment?.cancel();
  }

  function reveal(landed) {
    if (root.dataset.startup !== 'loading' && root.dataset.startup !== 'aligning') return;
    clearTimeout(transitionTimer);
    if (motion.matches) {
      root.dataset.startup = landed ? 'opening' : 'fading';
      transitionTimer = setTimeout(release, landed ? 1000 : 440);
    } else {
      release();
    }
    window.dispatchEvent(new Event('archive:opening'));
  }

  function alignCrystal() {
    if (!motion.matches) return reveal(false);
    const crystal = document.getElementById('startupCrystal');
    const target = document.querySelector('[data-startup-target]');
    const destination = target?.getBoundingClientRect();
    if (
      !crystal?.animate ||
      !destination?.width ||
      destination.top < 0 ||
      destination.bottom > root.clientHeight ||
      destination.left < 0 ||
      destination.right > root.clientWidth
    ) {
      return reveal(false);
    }

    const origin = crystal.getBoundingClientRect();
    if (!origin.width) return reveal(false);

    const x = destination.left + destination.width / 2 - (origin.left + origin.width / 2);
    const y = destination.top + destination.height / 2 - (origin.top + origin.height / 2);
    const scale = destination.width / origin.width;
    const duration = 560;
    root.dataset.startup = 'aligning';
    alignment = crystal.animate(
      [
        { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(1)' },
        { transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})` },
      ],
      { duration, easing: 'cubic-bezier(0.22, 0.72, 0.23, 1)', fill: 'forwards' },
    );
    function arrive() {
      const current = target.getBoundingClientRect();
      const stayedInPlace = ['left', 'top', 'width'].every(
        (edge) => Math.abs(destination[edge] - current[edge]) < 2,
      );
      reveal(stayedInPlace);
    }
    alignment.onfinish = arrive;
    transitionTimer = setTimeout(arrive, duration + 80);
  }

  const cutoff = setTimeout(complete, 4500);
  function complete() {
    if (ready || root.dataset.startup !== 'loading') return;
    ready = true;
    clearTimeout(cutoff);
    advance(100, '载入完成');
    remember();
    if (!motion.matches) return reveal(false);
    transitionTimer = setTimeout(alignCrystal, Math.max(180, 420 - (performance.now() - started)));
  }

  document.addEventListener('DOMContentLoaded', () => advance(35, '载入界面'), { once: true });
  window.addEventListener('archive:catalog', () => advance(72, '读取剧情档案'), { once: true });
  window.addEventListener('archive:ready', complete, { once: true });
  motion.addEventListener('change', () => {
    if (!motion.matches && ready && root.dataset.startup) {
      if (root.dataset.startup === 'opening' || root.dataset.startup === 'fading') release();
      else reveal(false);
    }
  });
  window.addEventListener('pagehide', () => {
    remember();
    release();
  });
})();
