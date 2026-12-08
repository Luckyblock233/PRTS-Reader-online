import { setControlLabel } from './ui-controls.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'terra-scene-window-v1';
const widthStep = 56;
const moveStep = 20;
const directions = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function sceneWindowWidth(available, preferred) {
  const max = clamp(Math.floor(available), 1, 640);
  const min = Math.min(224, max);
  const initial = Math.min(360, Math.round(available * 0.82));
  return { min, max, width: clamp(preferred ?? initial, min, max) };
}

export function sceneWindowPosition(bounds, size, position) {
  const right = Math.max(bounds.left, bounds.right - size.width);
  const bottom = Math.max(bounds.top, bounds.bottom - size.height);
  return {
    x: clamp(position?.x ?? right, bounds.left, right),
    y: clamp(position?.y ?? bottom, bounds.top, bottom),
  };
}

export function initSceneWindow({ panel, workspace, changeReadingLayout, onGeometryChange }) {
  const placement = $('storyScenePlacement');
  const grip = $('storySceneGrip');
  const sizes = $('storySceneWindowTools');
  const smaller = $('storySceneSmaller');
  const larger = $('storySceneLarger');
  const mobileBar = $('mobileReaderBar');
  let floating = false;
  let position;
  let width;
  let drag;

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    floating = saved?.floating === true;
    if (Number.isFinite(saved?.position?.x) && Number.isFinite(saved?.position?.y))
      position = saved.position;
    if (Number.isFinite(saved?.width)) width = saved.width;
  } catch {
    // The window remains usable without saved preferences.
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ floating, position, width }));
    } catch {
      // Keep the current layout for the rest of this reading session.
    }
  }

  function render() {
    if (!floating || panel.hidden || workspace.hidden) return position;
    const rect = workspace.getBoundingClientRect();
    const railWidth = parseFloat(
      getComputedStyle(workspace).getPropertyValue('--reader-rail-width'),
    );
    const bounds = {
      left: rect.left + (railWidth || 0) + 12,
      top: rect.top + 10,
      right: rect.right - 12,
      bottom: rect.bottom - mobileBar.offsetHeight - 8,
    };
    const limits = sceneWindowWidth(bounds.right - bounds.left, width);
    panel.style.setProperty('--scene-window-width', `${limits.width}px`);
    panel.style.setProperty(
      '--scene-window-max-height',
      `${Math.max(1, bounds.bottom - bounds.top)}px`,
    );
    const next = sceneWindowPosition(bounds, panel.getBoundingClientRect(), position);
    panel.style.setProperty('--scene-window-x', `${next.x}px`);
    panel.style.setProperty('--scene-window-y', `${next.y}px`);
    smaller.disabled = limits.width <= limits.min;
    larger.disabled = limits.width >= limits.max;
    onGeometryChange();
    return next;
  }

  function applyPlacement() {
    panel.toggleAttribute('data-floating', floating);
    sizes.hidden = grip.hidden = !floating;
    setControlLabel(placement, floating ? '置顶' : '浮窗');
    placement.title = floating ? '固定到正文上方' : '以浮窗显示场景';
    placement.setAttribute('aria-label', placement.title);
    render();
  }

  function endDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    grip.classList.remove('dragging');
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
    save();
  }

  placement.onclick = () => {
    endDrag();
    changeReadingLayout(() => {
      floating = !floating;
      applyPlacement();
    });
    placement.focus({ preventScroll: true });
    save();
  };

  function resizeBy(delta) {
    width = panel.offsetWidth + delta;
    render();
    width = panel.offsetWidth;
    save();
  }
  smaller.onclick = () => resizeBy(-widthStep);
  larger.onclick = () => resizeBy(widthStep);
  $('storySceneReset').onclick = () => {
    width = undefined;
    position = undefined;
    render();
    save();
  };

  function moveDrag(event) {
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && !dx && !dy) return;
    drag.moved = true;
    position = { x: drag.left + dx, y: drag.top + dy };
    position = render();
  }

  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    grip.focus({ preventScroll: true });
    const { left, top } = panel.getBoundingClientRect();
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, left, top };
    grip.setPointerCapture(event.pointerId);
    grip.classList.add('dragging');
  });
  grip.addEventListener('pointermove', (event) => {
    if (event.pointerId === drag?.id) moveDrag(event);
  });
  grip.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.id) return;
    moveDrag(event);
    endDrag();
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    grip.addEventListener(name, (event) => {
      if (event.pointerId === drag?.id) endDrag();
    });
  }
  grip.addEventListener('keydown', (event) => {
    const direction = directions[event.key];
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const { left, top } = panel.getBoundingClientRect();
    position = { x: left + direction[0] * moveStep, y: top + direction[1] * moveStep };
    position = render();
    save();
  });

  applyPlacement();
  const resizeObserver = new ResizeObserver(render);
  resizeObserver.observe(workspace);
  resizeObserver.observe(workspace.querySelector('main'));
  resizeObserver.observe(mobileBar);
  resizeObserver.observe(panel);
  return {
    refresh() {
      if (panel.hidden) endDrag();
      else render();
    },
  };
}
