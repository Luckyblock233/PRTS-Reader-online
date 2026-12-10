import {
  portraitOperatorId,
  resolveFigure,
  resolveOperatorPortrait,
} from '../figures/static-figures.js';
import { figureFamily } from '../scenes/story-cast.js';

export function operatorPortraitForm(ref, forms) {
  const id = portraitOperatorId(ref);
  return forms.find((form) => form.id.toLowerCase() === id) ?? null;
}

function portraitRef(line) {
  const ref = line?.raw?.figure_art;
  return typeof ref === 'string' && ref.trim() === ref && ref.toLowerCase() !== 'char_empty'
    ? ref
    : '';
}

export function speakerPortraitLine(line, lines = []) {
  if (!line?.speaker) return null;
  if (portraitRef(line)) return line;
  let closest = null;
  let family = null;
  for (const candidate of lines) {
    if (candidate.speaker !== line.speaker) continue;
    const ref = portraitRef(candidate);
    if (!ref) continue;
    const candidateFamily = figureFamily(ref);
    if (family && family !== candidateFamily) return null;
    family = candidateFamily;
    if (!closest || Math.abs(candidate.index - line.index) < Math.abs(closest.index - line.index))
      closest = candidate;
  }
  return closest;
}

export function initOperatorPreview(openImage) {
  const preview = document.getElementById('operatorPreview');
  const portrait = document.getElementById('operatorPreviewPortrait');
  const thumbnail = document.getElementById('operatorPreviewOpen');
  const imageSlot = document.getElementById('operatorPreviewImage');
  const caption = document.getElementById('operatorPreviewCaption');
  const variants = document.getElementById('operatorPreviewForms');
  let imageDetails;
  let revision = 0;
  thumbnail.onclick = () => openImage(imageDetails, thumbnail);

  function clear() {
    revision++;
    preview.hidden = portrait.hidden = variants.hidden = true;
    imageSlot.replaceChildren();
    imageDetails = undefined;
    variants.textContent = '';
  }

  async function showPortrait(detail, line, chapter, ticket) {
    let sourceLine = detail ? line : speakerPortraitLine(line, chapter?.lines);
    if (detail && !operatorPortraitForm(portraitRef(sourceLine), detail.forms)) sourceLine = null;
    let figure = sourceLine && (await resolveFigure(portraitRef(sourceLine)));
    if (ticket !== revision) return;
    if (figure?.status !== 'ready' && detail) {
      sourceLine = null;
      figure = await resolveOperatorPortrait(detail.id, detail.forms);
    }
    if (ticket !== revision || figure?.status !== 'ready') return;
    const name = `${detail?.name ?? line.speaker}的立绘`;
    const image = new Image();
    image.alt = name;
    image.decoding = 'async';
    image.addEventListener(
      'load',
      () => {
        if (ticket !== revision) return;
        imageDetails = {
          ...figure,
          name,
          field: sourceLine ? 'figure_art' : '立绘资源',
          member: sourceLine && chapter?.meta.member,
          pointer: sourceLine?.pointer,
          sourceId: sourceLine?.sourceId,
        };
        thumbnail.setAttribute('aria-label', `放大查看${name}`);
        imageSlot.replaceChildren(image);
        caption.textContent = sourceLine && sourceLine === line ? '本句立绘' : '剧情立绘';
        preview.hidden = portrait.hidden = false;
      },
      { once: true },
    );
    image.src = figure.url;
  }

  function show(detail, line, chapter) {
    clear();
    if (detail?.forms.length > 1) {
      const labels = detail.forms.map(({ id, name }) =>
        detail.forms.some((form) => form.id !== id && form.name === name)
          ? `${name}（${id}）`
          : name,
      );
      variants.textContent = `形态 ${labels.join('、')}`;
      preview.hidden = variants.hidden = false;
    }
    void showPortrait(detail, line, chapter, revision).catch(() => {
      // A failed image request leaves the record and its sections usable.
    });
  }

  return { show, clear };
}
