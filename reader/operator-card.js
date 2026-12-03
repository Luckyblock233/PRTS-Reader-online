import { resolveFigure } from './static-figures.js';

export function operatorPortraitForm(ref, forms) {
  if (typeof ref !== 'string' || ref.trim() !== ref) return null;
  const match = /^(?:char|avg)_(\d+_[a-z0-9]+)(?:_[a-z0-9]+)*(?:#\d+)?(?:\$\d+)?$/i.exec(ref);
  if (!match) return null;
  const id = `char_${match[1].toLowerCase()}`;
  return forms.find((form) => form.id.toLowerCase() === id) ?? null;
}

export function initOperatorPreview() {
  const preview = document.getElementById('operatorPreview');
  const portrait = document.getElementById('operatorPreviewPortrait');
  const variants = document.getElementById('operatorPreviewForms');
  let revision = 0;

  function clear() {
    revision++;
    preview.hidden = portrait.hidden = variants.hidden = true;
    portrait.querySelector('img')?.remove();
    variants.textContent = '';
  }

  async function showPortrait(name, ref, ticket) {
    const figure = await resolveFigure(ref);
    if (ticket !== revision || figure.status !== 'ready') return;
    const image = new Image();
    image.alt = `${name}的剧情立绘`;
    image.decoding = 'async';
    image.addEventListener(
      'load',
      () => {
        if (ticket !== revision) return;
        portrait.prepend(image);
        preview.hidden = portrait.hidden = false;
      },
      { once: true },
    );
    image.src = figure.url;
  }

  function show(detail, line) {
    clear();
    if (detail.forms.length > 1) {
      const labels = detail.forms.map(({ id, name }) =>
        detail.forms.some((form) => form.id !== id && form.name === name)
          ? `${name}（${id}）`
          : name,
      );
      variants.textContent = `形态 ${labels.join('、')}`;
      preview.hidden = variants.hidden = false;
    }
    const ref = line?.raw?.figure_art;
    if (operatorPortraitForm(ref, detail.forms)) {
      void showPortrait(detail.name, ref, revision).catch(() => {
        // The operator record stays visible if the portrait cannot be fetched.
      });
    }
  }

  return { show, clear };
}
