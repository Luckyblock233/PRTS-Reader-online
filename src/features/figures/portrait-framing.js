const alphaThreshold = 32;
const sampleSize = 144;

export function frameFromAlpha(pixels, width, height) {
  const columns = new Uint16Array(width);
  let occupied = 0;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < alphaThreshold) continue;
      columns[x]++;
      occupied++;
      top = Math.min(top, y);
      bottom = y;
    }
  }
  const figureHeight = bottom - top + 1;
  if (figureHeight < 4 || occupied === width * height) return null;

  // Ignore the outermost alpha mass when centering the body and estimating its width.
  const trim = occupied * 0.12;
  let left = 0;
  let right = width - 1;
  for (let remaining = trim; remaining > columns[left]; left++) remaining -= columns[left];
  for (let remaining = trim; remaining > columns[right]; right--) remaining -= columns[right];
  const bodyWidth = right - left + 1;

  // Wider, already cropped portraits need space for the shoulders as well as the head.
  const cropHeight = Math.min(figureHeight, Math.max(figureHeight * 0.44, bodyWidth * 0.94));
  return {
    top: top / height,
    center: (left + right + 1) / (2 * width),
    scale: Math.min(4, (height * 0.94) / cropHeight),
  };
}

let canvas;
let context;

export function measurePortraitFraming(image) {
  const { naturalWidth, naturalHeight } = image;
  if (!naturalWidth || !naturalHeight) return null;
  const ratio = Math.min(1, sampleSize / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * ratio));
  const height = Math.max(1, Math.round(naturalHeight * ratio));
  try {
    canvas ??= document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    context ??= canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    return frameFromAlpha(context.getImageData(0, 0, width, height).data, width, height);
  } catch {
    return null;
  }
}
