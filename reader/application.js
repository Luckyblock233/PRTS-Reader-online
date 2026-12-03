const $ = (id) => document.getElementById(id);

// Reader, search, and operator records share the same page.
export function showView(view) {
  window.dispatchEvent(new Event('reader:viewchange'));
  document.documentElement.dataset.view = view;
  $('readerView').hidden = view !== 'reader';
  $('searchView').hidden = view !== 'search';
  $('operatorView').hidden = view !== 'operators';
  if (view === 'operators') {
    $('readerNav').removeAttribute('aria-current');
    $('operatorNav').setAttribute('aria-current', 'page');
  } else {
    $('operatorNav').removeAttribute('aria-current');
    $('readerNav').setAttribute('aria-current', 'page');
  }
  $('openGlobalSearch').classList.toggle('active', view === 'search');
}

export function initReaderNavigation({ read, search, operators }) {
  for (const [id, open] of [
    ['readerNav', read],
    ['operatorNav', operators],
  ]) {
    $(id).addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      open();
    });
  }
  $('topSearchForm').addEventListener('submit', (event) => {
    event.preventDefault();
    search($('topSearchQuery').value.trim());
  });
}
