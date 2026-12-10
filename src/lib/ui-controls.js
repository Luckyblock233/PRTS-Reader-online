// Dynamic controls reuse the same build-time Lucide SVGs as the Astro components.
export function createIcon(name) {
  const template = document.getElementById(`ui-icon-${name}`);
  if (!template?.content.firstElementChild) throw new Error(`Missing UI icon: ${name}`);
  return template.content.firstElementChild.cloneNode(true);
}

export function decorateDisclosure(summary) {
  const label = document.createElement('span');
  label.append(...summary.childNodes);
  summary.classList.add('uiDisclosure');
  summary.replaceChildren(label, createIcon('chevron-down'));
  return summary;
}

export function setControlLabel(control, text) {
  const label = control.querySelector('[data-control-label]');
  (label ?? control).textContent = text;
}

export function decorateControl(control, iconName) {
  const label = document.createElement('span');
  label.dataset.controlLabel = '';
  label.append(...control.childNodes);
  control.classList.add('uiButton');
  control.replaceChildren(createIcon(iconName), label);
  return control;
}
