const $ = (id) => document.getElementById(id);

// Reading and search share the same page.
export function showView(view) {
  window.dispatchEvent(new Event('reader:viewchange'));
  document.documentElement.dataset.view = view;
  $('readerView').hidden = view !== 'reader';
  $('searchView').hidden = view !== 'search';
  $('readerNav').ariaCurrent = view === 'reader' ? 'page' : null;
  $('openGlobalSearch').ariaCurrent = view === 'search' ? 'page' : null;
}

function followsLink(event) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

export function initReaderNavigation({ read, search, leave }) {
  $('readerNav').addEventListener('click', (event) => {
    if (!followsLink(event)) return;
    event.preventDefault();
    read();
  });
  $('readerSiteNav').addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || !followsLink(event)) return;
    if (link.id === 'readerSiteSearch') {
      event.preventDefault();
      search();
    } else leave();
  });
  $('openGlobalSearch').addEventListener('click', (event) => {
    if (!followsLink(event)) return;
    event.preventDefault();
    if (document.documentElement.dataset.view === 'search') $('globalQuery').focus();
    else search();
  });
}
