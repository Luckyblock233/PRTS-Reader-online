import {
  chapterArtworks,
  loadStoryArtworkResolver,
  storyArtworkDetails,
  storyArtworkLabels,
} from './story-art.js';

const $ = (id) => document.getElementById(id);

export function initChapterGallery({ getChapter, openImage, locate }) {
  const trigger = $('chapterGalleryOpen');
  const dialog = $('chapterGallery');
  const list = $('chapterGalleryList');
  const status = $('chapterGalleryStatus');
  const close = $('chapterGalleryClose');
  const scroll = dialog.querySelector('.galleryScroll');
  let request = 0;
  let restoreFocus = true;

  function artworkCard(cue, chapter, resolve) {
    const card = document.createElement('li');
    card.className = 'galleryCard';
    const thumb = document.createElement('button');
    thumb.className = 'galleryThumb';
    thumb.type = 'button';
    thumb.disabled = true;
    const label = `${storyArtworkLabels[cue.kind]} · ${cue.ref}`;
    thumb.setAttribute('aria-label', `查看${label}的大图`);
    thumb.setAttribute('aria-haspopup', 'dialog');
    thumb.setAttribute('aria-controls', 'figureViewer');
    const message = document.createElement('span');
    thumb.append(message);
    const url = resolve?.(cue);
    message.textContent = url ? '正在加载图片…' : resolve ? '固定资源版本暂无此图' : '目录读取失败';
    if (url) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.onload = () => {
        message.hidden = true;
        thumb.dataset.loaded = '';
        thumb.disabled = false;
      };
      img.onerror = () => {
        img.remove();
        message.textContent = '图片加载失败';
      };
      thumb.append(img);
      img.src = url;
      thumb.onclick = () => openImage(storyArtworkDetails(cue, chapter, url), thumb);
    }

    const caption = document.createElement('div');
    caption.className = 'galleryCaption';
    const name = document.createElement('p');
    name.textContent = label;
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = `定位 #${cue.index}`;
    go.setAttribute('aria-label', `定位${label}首次引用的脚本记录 #${cue.index}`);
    go.onclick = () => {
      restoreFocus = false;
      dialog.close();
      locate(cue.index);
    };
    caption.append(name, go);
    card.append(thumb, caption);
    return card;
  }

  trigger.onclick = async () => {
    const chapter = getChapter();
    if (!chapter) return;
    const ticket = ++request;
    const artworks = chapterArtworks(chapter.lines);
    $('chapterGalleryContext').textContent = `${chapter.meta.title} · ${artworks.length} 幅`;
    list.replaceChildren();
    status.textContent = artworks.length ? '正在读取图片目录…' : '本篇脚本没有引用插图或背景。';
    restoreFocus = true;
    dialog.showModal();
    scroll.scrollTop = 0;
    close.focus({ preventScroll: true });
    if (!artworks.length) return;
    let resolve;
    try {
      resolve = await loadStoryArtworkResolver();
      if (ticket !== request || !dialog.open) return;
      status.textContent = '';
    } catch {
      if (ticket !== request || !dialog.open) return;
      status.textContent = '图片目录加载失败，关闭后可重试。';
    }
    list.replaceChildren(...artworks.map((cue) => artworkCard(cue, chapter.meta, resolve)));
  };

  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    request++;
    list.replaceChildren();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  });
  window.addEventListener('reader:viewchange', () => {
    if (!dialog.open) return;
    restoreFocus = false;
    dialog.close();
  });
}
