import { operatorLinks } from './operator-library.js';
import { resolveFigure } from './static-figures.js';

export function operatorPortraitForm(ref, forms) {
  if (typeof ref !== 'string' || ref.trim() !== ref) return null;
  const match = /^(?:char|avg)_(\d+_[a-z0-9]+)(?:_[a-z0-9]+)*(?:#\d+)?(?:\$\d+)?$/i.exec(ref);
  if (!match) return null;
  const id = `char_${match[1].toLowerCase()}`;
  return forms.find((form) => form.id.toLowerCase() === id) ?? null;
}

function archivePreview(detail, form, formLabels) {
  const entries = detail.archive.find((section) => section.title === '客观履历')?.entries;
  if (!entries?.length) return null;
  const entry =
    (form && entries.find((entry) => entry.forms.includes(form.id))) ??
    entries.find((entry) => entry.forms.length === detail.forms.length) ??
    entries.find((entry) => entry.forms.includes(detail.id)) ??
    entries[0];
  const text = Array.from(entry.text.replace(/\s+/g, ' ').trim());
  const forms =
    entry.forms.length === detail.forms.length
      ? []
      : entry.forms.map((id) => formLabels.get(id)).filter(Boolean);
  return {
    forms,
    excerpt: text.length > 144 ? `${text.slice(0, 144).join('')}…` : text.join(''),
  };
}

export function initOperatorCard({ loadProfile, openOperator, openSpeaker }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('operatorCardDialog');
  const close = $('operatorCardClose');
  const title = $('operatorCardTitle');
  const speech = $('operatorCardSpeech');
  const portrait = $('operatorCardPortrait');
  const variants = $('operatorCardForms');
  const archive = $('operatorCardArchive');
  const archiveForms = $('operatorCardArchiveForms');
  const excerpt = $('operatorCardExcerpt');
  const links = $('operatorCardLinks');
  const search = $('operatorCardSearch');
  const chapterNumber = new Intl.NumberFormat('zh-CN');
  let active;

  function dismiss(restoreFocus) {
    if (!active || !dialog.open) return;
    active.restoreFocus = restoreFocus;
    dialog.close();
  }

  function clearPreview() {
    portrait.hidden = variants.hidden = archive.hidden = archiveForms.hidden = true;
    portrait.querySelector('img')?.remove();
  }

  close.onclick = () => dismiss(true);
  search.onclick = () => {
    if (!active || !dialog.open) return;
    const speaker = active.speaker;
    dismiss(false);
    openSpeaker(speaker);
  };
  dialog.addEventListener('close', () => {
    if (dialog.open || !active) return;
    const { trigger, restoreFocus } = active;
    active = null;
    clearPreview();
    if (restoreFocus) trigger?.focus({ preventScroll: true });
  });
  window.addEventListener('reader:viewchange', () => dismiss(false));

  async function showPortrait(state, ref) {
    const figure = await resolveFigure(ref);
    if (active !== state || !dialog.open || figure.status !== 'ready') return;
    const image = new Image();
    image.alt = `${state.operator.name}的剧情立绘`;
    image.decoding = 'async';
    image.addEventListener(
      'load',
      () => {
        if (active !== state || !dialog.open) return;
        portrait.prepend(image);
        portrait.hidden = false;
      },
      { once: true },
    );
    image.src = figure.url;
  }

  async function showProfile(state, ref) {
    const detail = await loadProfile(state.operator.id);
    if (active !== state || !dialog.open) return;
    const formLabels = new Map(
      detail.forms.map(({ id, name }) => [
        id,
        detail.forms.some((form) => form.id !== id && form.name === name)
          ? `${name}（${id}）`
          : name,
      ]),
    );
    const names = [...formLabels.values()];
    variants.textContent = `形态 ${names.join('、')}`;
    variants.hidden = names.length < 2;
    const form = operatorPortraitForm(ref, detail.forms);
    const preview = archivePreview(detail, form, formLabels);
    if (preview?.excerpt) {
      archiveForms.textContent = `适用形态 ${preview.forms.join('、')}`;
      archiveForms.hidden = !preview.forms.length;
      excerpt.textContent = preview.excerpt;
      archive.hidden = false;
    }
    if (form) await showPortrait(state, ref);
  }

  return function open({ operator, speaker, line, chapterCount, trigger }) {
    const state = { operator, speaker, trigger, restoreFocus: true };
    active = state;
    clearPreview();
    title.textContent = operator.name;
    speech.textContent = Number.isInteger(chapterCount)
      ? `发言标签「${speaker}」见于 ${chapterNumber.format(chapterCount)} 篇剧情`
      : `发言标签「${speaker}」`;
    const destinations = operatorLinks(operator, (hash) => {
      dismiss(false);
      openOperator(hash);
    });
    links.replaceChildren(...destinations);
    links.hidden = !destinations.length;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
    void showProfile(state, line?.raw?.figure_art).catch(() => {
      // The speech lookup and profile links remain available if the preview fails.
    });
  };
}
