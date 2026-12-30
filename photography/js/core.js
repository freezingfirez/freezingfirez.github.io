/* ============================================================
   NF PHOTOGRAPHY — Core JS
   Shared across every page: nav, data loading, photo grids, lightbox.
   ============================================================ */

document.documentElement.classList.add('js');

const NP = {
  data: null,
  lightbox: { photos: [], index: 0, returnFocus: null },
};

// ============================================================
// DATA
// ============================================================
async function loadData() {
  if (NP.data) return NP.data;
  try {
    const res = await fetch(`${getBasePath()}data/galleries.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    NP.data = await res.json();
    return NP.data;
  } catch (e) {
    console.warn('Could not load galleries.json', e);
    return null;
  }
}

function getBasePath() {
  // Works on both localhost and a GitHub Pages subdirectory.
  for (const s of document.querySelectorAll('script[src]')) {
    const m = s.src.match(/(.+\/)js\/core\.js/);
    if (m) return m[1];
  }
  return '/';
}

function imageUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:)/i.test(path)) return path;
  return getBasePath() + path.replace(/^\//, '');
}

const photoThumbPath = photo => photo.thumb || photo.file || '';
const photoFilePath = photo => photo.file || photo.thumb || '';

// Photos without a caption in meta.json get a title made from the camera
// filename ("Dsc03169"). That's noise to a visitor, so treat it as untitled.
function photoTitle(photo) {
  const t = (photo.title || '').trim();
  return /^(dsc|img|dscn|dscf|p)?[\s_-]?\d{3,}$/i.test(t) ? '' : t;
}

function photoAlt(photo) {
  return photoTitle(photo) || `${photo._catLabel ? photo._catLabel + ' photo' : 'Photo'} by Nathan Fischer`;
}

// Known sports get a sensible default display order; anything new (a folder
// you create yourself, e.g. "basketball") just falls in after them, sorted
// alphabetically — no code change required for it to appear correctly.
const SPORT_PRIORITY = ['football', 'basketball', 'cross-country', 'track', 'baseball', 'soccer', 'wrestling', 'volleyball', 'lacrosse', 'tennis', 'golf', 'dirt-track'];

function sortedSportCategories(data) {
  return Object.entries(data.sports || {}).sort((a, b) => {
    const ai = SPORT_PRIORITY.indexOf(a[0]);
    const bi = SPORT_PRIORITY.indexOf(b[0]);
    const av = ai === -1 ? 999 : ai;
    const bv = bi === -1 ? 999 : bi;
    if (av !== bv) return av - bv;
    return a[1].label.localeCompare(b[1].label);
  });
}

// Flatten every sports category into one array, tagged with its category slug.
function allSportsPhotos(data) {
  const out = [];
  sortedSportCategories(data).forEach(([slug, cat]) => {
    (cat.photos || []).forEach(p => out.push({ ...p, _cat: slug, _catLabel: cat.label }));
  });
  return out;
}

function wildlifePhotos(data) {
  return (data.wildlife?.photos || []).map(p => ({ ...p, _cat: 'wildlife', _catLabel: 'Wildlife' }));
}

// Everything marked "featured" in a meta.json, with categories interleaved
// (football, cross country, wildlife, football, …) so the mix looks varied.
function featuredPhotos(data, limit) {
  const groups = [
    ...sortedSportCategories(data).map(([slug, cat]) =>
      (cat.photos || []).filter(p => p.featured).map(p => ({ ...p, _cat: slug, _catLabel: cat.label }))),
    wildlifePhotos(data).filter(p => p.featured),
  ];
  const out = [];
  for (let i = 0; groups.some(g => g[i]); i++) groups.forEach(g => g[i] && out.push(g[i]));
  return limit ? out.slice(0, limit) : out;
}

// ============================================================
// NAVIGATION
// ============================================================
function initNav() {
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.querySelector('.menu');

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a, .menu a.menu-link').forEach(a => {
    const hrefFile = (a.getAttribute('href') || '').split('?')[0].split('/').pop() || 'index.html';
    if (hrefFile === currentPage) {
      a.classList.add('active');
      a.setAttribute('aria-current', 'page');
    }
  });

  const onScroll = () => nav?.classList.toggle('scrolled', window.scrollY > 24);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const setMenu = open => {
    toggle?.classList.toggle('open', open);
    toggle?.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu?.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  toggle?.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu?.classList.contains('open')) { setMenu(false); toggle.focus(); }
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', e => e.matches && setMenu(false));
}

// ============================================================
// SCROLL REVEAL — elements with class="reveal" fade up as they enter view
// ============================================================
function initReveal() {
  const els = document.querySelectorAll('.reveal:not(.in)');
  if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('in')); return; }
  const obs = new IntersectionObserver((entries, o) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      o.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach(el => obs.observe(el));
}

// ============================================================
// LIGHTBOX
// ============================================================
function buildLightbox() {
  if (document.getElementById('lightbox')) return;
  const lb = document.createElement('div');
  lb.id = 'lightbox';
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Photo viewer');
  lb.innerHTML = `
    <div class="lightbox-inner">
      <div class="lightbox-bar">
        <div class="lightbox-title" id="lb-title"></div>
        <div class="lightbox-counter" id="lb-counter"></div>
        <button class="lightbox-close" id="lb-close" aria-label="Close">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="lightbox-img-wrap">
        <img class="lightbox-img" id="lb-img" src="" alt="">
      </div>
      <button class="lb-nav lb-prev" id="lb-prev" aria-label="Previous photo">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
      </button>
      <button class="lb-nav lb-next" id="lb-next" aria-label="Next photo">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
      </button>
    </div>`;
  document.body.appendChild(lb);

  document.getElementById('lb-close').addEventListener('click', closeLightbox);
  document.getElementById('lb-prev').addEventListener('click', () => shiftLightbox(-1));
  document.getElementById('lb-next').addEventListener('click', () => shiftLightbox(1));
  // Clicking the dark area around the photo closes the viewer.
  lb.addEventListener('click', e => {
    if (e.target.classList.contains('lightbox-img-wrap') || e.target.classList.contains('lightbox-inner')) closeLightbox();
  });
  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') shiftLightbox(-1);
    if (e.key === 'ArrowRight') shiftLightbox(1);
    if (e.key === 'Tab') {
      // Keep keyboard focus inside the viewer while it's open.
      const focusable = [...lb.querySelectorAll('button')].filter(b => b.offsetParent !== null);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!lb.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  });

  let startX = 0, startY = 0;
  lb.addEventListener('touchstart', e => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  lb.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) shiftLightbox(dx < 0 ? 1 : -1);
  }, { passive: true });
}

function openLightbox(photos, index) {
  buildLightbox();
  NP.lightbox.photos = photos;
  NP.lightbox.index = index;
  NP.lightbox.returnFocus = document.activeElement;
  renderLightbox();
  document.getElementById('lightbox').classList.add('open');
  document.body.style.overflow = 'hidden';
  document.getElementById('lb-close').focus();
}

function closeLightbox() {
  const lb = document.getElementById('lightbox');
  if (!lb?.classList.contains('open')) return;
  lb.classList.remove('open');
  document.body.style.overflow = '';
  NP.lightbox.returnFocus?.focus?.();
}

function shiftLightbox(dir) {
  const len = NP.lightbox.photos.length;
  if (len < 2) return;
  NP.lightbox.index = (NP.lightbox.index + dir + len) % len;
  renderLightbox();
}

function renderLightbox() {
  const { photos, index } = NP.lightbox;
  const photo = photos[index];

  const img = document.getElementById('lb-img');
  const wrap = img.parentElement;
  img.style.opacity = '0';
  wrap.classList.add('loading');
  img.onload = img.onerror = () => {
    img.style.opacity = '1';
    wrap.classList.remove('loading');
  };
  img.src = imageUrl(photoFilePath(photo));
  img.alt = photoAlt(photo);
  if (img.complete && img.naturalWidth) img.onload();

  // Warm the cache for the neighbours so next/previous feel instant.
  if (photos.length > 1) {
    [1, -1].forEach(d => {
      const n = photos[(index + d + photos.length) % photos.length];
      new Image().src = imageUrl(photoFilePath(n));
    });
  }

  document.getElementById('lb-title').textContent = photoTitle(photo) || photo._catLabel || '';
  document.getElementById('lb-counter').textContent =
    `${String(index + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}`;

  const showNav = photos.length > 1;
  document.getElementById('lb-prev').style.display = showNav ? '' : 'none';
  document.getElementById('lb-next').style.display = showNav ? '' : 'none';
}

// ============================================================
// LAZY LOADING
// ============================================================
function initLazyLoad() {
  const pending = document.querySelectorAll('img.lazy:not(.loaded):not([src])');
  const load = img => {
    img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
    img.addEventListener('error', () => img.classList.add('loaded'), { once: true });
    img.src = img.dataset.src;
  };
  if (!('IntersectionObserver' in window)) { pending.forEach(load); return; }
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      load(entry.target);
      obs.unobserve(entry.target);
    });
  }, { rootMargin: '400px' });
  pending.forEach(img => observer.observe(img));
}

// ============================================================
// PHOTO GRID
// ============================================================
function createPhotoCard(photo, allPhotos, index) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'jitem';
  card.setAttribute('aria-label', `Open photo ${index + 1}: ${photoAlt(photo)}`);
  // --ar (width ÷ height) is what lets the grid lay photos out in tidy rows.
  card.style.setProperty('--ar', photo.w && photo.h ? (photo.w / photo.h).toFixed(4) : '1.5');
  card.classList.add(photo.w && photo.h && photo.h > photo.w ? 'port' : 'land');
  if (photo._cat) card.dataset.filter = photo._cat;

  const img = document.createElement('img');
  img.className = 'lazy';
  img.dataset.src = imageUrl(photoThumbPath(photo));
  img.alt = photoAlt(photo);
  img.decoding = 'async';
  card.appendChild(img);

  if (photo._catLabel) {
    const tag = document.createElement('span');
    tag.className = 'jitem-tag';
    tag.textContent = photo._catLabel;
    card.appendChild(tag);
  }

  // Open the viewer on just the photos currently visible, so next/previous
  // never wanders into a category the visitor has filtered out.
  card.addEventListener('click', () => {
    const filter = card.closest('.jgrid')?.dataset.activeFilter;
    if (filter && filter !== 'all') {
      const visible = allPhotos.filter(p => p._cat === filter);
      const at = visible.indexOf(photo);
      if (at !== -1) return openLightbox(visible, at);
    }
    openLightbox(allPhotos, index);
  });
  return card;
}

/**
 * Renders a justified-row photo grid into `container` (class="jgrid").
 * `photos` is an array of gallery photo objects (as stored in galleries.json,
 * optionally with _cat / _catLabel added for filtering).
 */
function renderGallery(container, photos, emptyMessage) {
  if (!container) return;
  container.innerHTML = '';

  if (!photos.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const h = document.createElement('h3');
    h.textContent = 'More coming soon';
    const p = document.createElement('p');
    p.textContent = emptyMessage || 'New photos are added regularly — check back soon.';
    empty.append(h, p);
    container.appendChild(empty);
    return;
  }

  photos.forEach((photo, i) => container.appendChild(createPhotoCard(photo, photos, i)));
  initLazyLoad();
}

// ============================================================
// FILTER TABS (category pills, e.g. on the Sports page)
// ============================================================
function initFilterTabs(tabsContainer, gridContainer, onChange) {
  if (!tabsContainer) return;
  tabsContainer.addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    tabsContainer.querySelectorAll('.filter-btn').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
    });
    const filter = btn.dataset.category;
    if (gridContainer) gridContainer.dataset.activeFilter = filter;
    gridContainer?.querySelectorAll('.jitem').forEach(item => {
      item.style.display = filter === 'all' || item.dataset.filter === filter ? '' : 'none';
    });
    initLazyLoad();
    onChange?.(filter);
  });
}

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
  initNav();
  initReveal();
  buildLightbox();
  initLazyLoad();
});
