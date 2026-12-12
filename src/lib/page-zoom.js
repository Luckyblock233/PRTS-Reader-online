// A browser can reopen a page already zoomed. Estimate the initial state from
// the window bounds, allowing for borders and rounding at fractional scales.
function appearsZoomed({ innerWidth, innerHeight, outerWidth, outerHeight, devicePixelRatio }) {
  if (devicePixelRatio < 1) return true;
  if (outerWidth > 0 && innerWidth > outerWidth + 1) return true;
  if (outerHeight > 0 && innerHeight > outerHeight + 1) return true;

  // A sidebar can narrow the viewport more than uniform zoom would allow.
  const minZoom = (outerWidth - 24) / innerWidth;
  return devicePixelRatio > 1 && minZoom > 1 && minZoom <= outerHeight / innerHeight;
}

export function createPageZoomDetector() {
  let displayWidth;
  let unzoomedPixelRatio;
  return (view) => {
    if (view.screen.width !== displayWidth) {
      displayWidth = view.screen.width;
      unzoomedPixelRatio = undefined;
    }
    // Once calibrated, resizing the window or opening a sidebar is harmless.
    if (!unzoomedPixelRatio && !appearsZoomed(view)) unzoomedPixelRatio = view.devicePixelRatio;
    return view.devicePixelRatio !== unzoomedPixelRatio;
  };
}
