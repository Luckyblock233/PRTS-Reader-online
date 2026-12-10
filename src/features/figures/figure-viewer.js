const $ = (id) => document.getElementById(id);
const maxZoom = 8;

export function initFigureViewer() {
  const dialog = $('figureViewer');
  const viewport = $('figureViewerViewport');
  const canvas = $('figureViewerCanvas');
  const closeButton = $('figureViewerClose');
  const zoomIn = $('figureZoomIn');
  const zoomOut = $('figureZoomOut');
  const zoomFit = $('figureZoomFit');
  const zoomOriginal = $('figureZoomOriginal');
  const zoomLabel = $('figureZoomLabel');
  const trace = $('figureViewerTrace');
  const status = $('figureViewerStatus');
  let image;
  let zoom;
  let fitZoom;
  let fitting;
  let drag;
  let returnFocus;

  function renderZoom(next, point) {
    if (!image?.naturalWidth || !dialog.open || fitZoom === undefined) return;
    const x = point?.x ?? viewport.clientWidth / 2;
    const y = point?.y ?? viewport.clientHeight / 2;
    const imageX =
      (viewport.scrollLeft + x - Math.max(0, (viewport.clientWidth - image.width) / 2)) /
      image.width;
    const imageY =
      (viewport.scrollTop + y - Math.max(0, (viewport.clientHeight - image.height) / 2)) /
      image.height;
    const minimum = Math.min(0.05, fitZoom);
    zoom = Math.max(minimum, Math.min(maxZoom, next));
    image.style.width = `${image.naturalWidth * zoom}px`;
    image.style.height = `${image.naturalHeight * zoom}px`;
    viewport.scrollLeft =
      imageX * image.width - x + Math.max(0, (viewport.clientWidth - image.width) / 2);
    viewport.scrollTop =
      imageY * image.height - y + Math.max(0, (viewport.clientHeight - image.height) / 2);
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    zoomOut.disabled = zoom <= minimum;
    zoomIn.disabled = zoom >= maxZoom;
    viewport.classList.toggle(
      'canPan',
      viewport.scrollWidth > viewport.clientWidth || viewport.scrollHeight > viewport.clientHeight,
    );
  }

  function fit() {
    if (!image?.naturalWidth || !dialog.open) return;
    fitting = true;
    fitZoom = Math.min(
      Math.max(1, viewport.clientWidth - 32) / image.naturalWidth,
      Math.max(1, viewport.clientHeight - 32) / image.naturalHeight,
      1,
    );
    renderZoom(fitZoom);
    viewport.scrollLeft = viewport.scrollTop = 0;
  }

  function changeZoom(factor, point) {
    if (fitZoom === undefined) return;
    fitting = false;
    renderZoom(zoom * factor, point);
  }

  function openImage(figure, trigger = document.activeElement) {
    if (!figure?.url || dialog.open) return;
    returnFocus = trigger;
    fitZoom = undefined;
    zoomIn.disabled = zoomOut.disabled = zoomFit.disabled = zoomOriginal.disabled = true;
    zoomLabel.textContent = '—';
    $('figureViewerTitle').textContent = figure.name;
    const source = [
      figure.ref && `${figure.field ?? 'figure_art'} · ${figure.ref}`,
      figure.member,
      [figure.pointer, figure.sourceId != null ? `sourceId=${figure.sourceId}` : null]
        .filter(Boolean)
        .join(' · '),
    ]
      .filter(Boolean)
      .join('\n');
    $('figureViewerSource').textContent = source;
    trace.hidden = !source;
    trace.open = false;
    $('figureViewerOriginal').href = figure.url;
    status.textContent = '正在加载图片…';
    status.hidden = false;

    const photo = new Image();
    photo.alt = figure.name;
    photo.className = 'figureViewerImage';
    photo.draggable = false;
    photo.decoding = 'async';
    image = photo;
    canvas.replaceChildren(photo);
    photo.onload = () => {
      if (image !== photo || !dialog.open) return;
      status.hidden = true;
      zoomFit.disabled = zoomOriginal.disabled = false;
      fit();
    };
    photo.onerror = () => {
      if (image !== photo || !dialog.open) return;
      status.textContent = '图片暂时无法加载';
      photo.hidden = true;
    };
    dialog.showModal();
    photo.src = figure.url;
    closeButton.focus({ preventScroll: true });
  }

  closeButton.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    drag = null;
    image = null;
    canvas.replaceChildren();
    viewport.classList.remove('dragging', 'canPan');
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  });
  for (const event of ['reader:viewchange', 'hashchange']) {
    window.addEventListener(event, () => {
      if (!dialog.open) return;
      returnFocus = null;
      dialog.close();
    });
  }
  zoomIn.onclick = () => changeZoom(1.25);
  zoomOut.onclick = () => changeZoom(1 / 1.25);
  zoomFit.onclick = fit;
  zoomOriginal.onclick = () => {
    fitting = false;
    renderZoom(1);
  };
  dialog.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (!['+', '=', '-'].includes(event.key)) return;
    event.preventDefault();
    changeZoom(event.key === '-' ? 1 / 1.25 : 1.25);
  });
  viewport.addEventListener(
    'wheel',
    (event) => {
      if (fitZoom === undefined || event.deltaY === 0) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      changeZoom(event.deltaY < 0 ? 1.1 : 1 / 1.1, {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    },
    { passive: false },
  );
  viewport.addEventListener('pointerdown', (event) => {
    if (
      event.button !== 0 ||
      event.pointerType === 'touch' ||
      !viewport.classList.contains('canPan')
    )
      return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    viewport.scrollTop = drag.top - (event.clientY - drag.y);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    viewport.classList.remove('dragging');
    if (viewport.hasPointerCapture(event.pointerId))
      viewport.releasePointerCapture(event.pointerId);
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    viewport.addEventListener(event, endDrag);
  new ResizeObserver(() => {
    if (fitting && fitZoom !== undefined) fit();
  }).observe(viewport);
  return openImage;
}
