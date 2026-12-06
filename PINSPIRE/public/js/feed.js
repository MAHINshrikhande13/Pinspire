// ==========================================================================
// PINSPIRE — HOME FEED POWERED BY MAX-HEAP (public/js/feed.js)
// ==========================================================================

import { apiRequest } from './api.js';
import { createPinCardElement } from './pinCard.js';

const DS_MODE_KEY = 'pinspire_ds_mode';

let currentPage = 1;
const PAGE_LIMIT = 18;
let loadedPins = [];
let hasMore = false;
let dsMode = localStorage.getItem(DS_MODE_KEY) === 'true';

function syncDsToggleUI() {
  const btn = document.getElementById('ds-mode-toggle');
  if (!btn) return;
  btn.classList.toggle('active', dsMode);
  btn.setAttribute('aria-pressed', String(dsMode));
  const label = btn.querySelector('.js-ds-label');
  if (label) {
    label.textContent = dsMode ? 'DS Mode: ON (Scores Visible)' : 'DS Mode: OFF';
  }
}

function renderFeedPins() {
  const emptyEl = document.getElementById('feed-empty-state');
  const gridEl = document.getElementById('masonry-grid');
  const loadMoreWrap = document.getElementById('feed-load-more');
  const countBadge = document.getElementById('feed-count-badge');

  if (!gridEl || !emptyEl) return;

  if (loadedPins.length === 0) {
    emptyEl.style.display = 'block';
    gridEl.innerHTML = '';
    if (loadMoreWrap) loadMoreWrap.style.display = 'none';
    if (countBadge) countBadge.textContent = '0 pins in MaxHeap';
    return;
  }

  emptyEl.style.display = 'none';
  gridEl.innerHTML = '';

  for (const pin of loadedPins) {
    const card = createPinCardElement(pin, {
      dsMode,
      onDeleted: (deletedId) => {
        loadedPins = loadedPins.filter((p) => p.id !== deletedId);
        renderFeedPins();
      },
    });
    gridEl.appendChild(card);
  }

  if (loadMoreWrap) {
    loadMoreWrap.style.display = hasMore ? 'block' : 'none';
  }
}

async function fetchFeedPage(page, append = false) {
  const countBadge = document.getElementById('feed-count-badge');
  try {
    const data = await apiRequest(`/api/feed?page=${page}&limit=${PAGE_LIMIT}`);
    hasMore = data.hasMore;
    currentPage = data.page;

    if (append) {
      loadedPins = loadedPins.concat(data.pins);
    } else {
      loadedPins = data.pins;
    }

    if (countBadge) {
      countBadge.textContent = `${data.totalPins} pin${data.totalPins === 1 ? '' : 's'} ranked by MaxHeap`;
    }

    renderFeedPins();
  } catch (err) {
    if (countBadge) {
      countBadge.textContent = 'Feed unavailable (check PostgreSQL)';
    }
    console.error('[Feed]', err);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  syncDsToggleUI();

  const dsBtn = document.getElementById('ds-mode-toggle');
  if (dsBtn) {
    dsBtn.addEventListener('click', () => {
      dsMode = !dsMode;
      localStorage.setItem(DS_MODE_KEY, String(dsMode));
      syncDsToggleUI();
      renderFeedPins();
    });
  }

  const loadMoreBtn = document.getElementById('load-more-btn');
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', async () => {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Extracting next K...';
      await fetchFeedPage(currentPage + 1, true);
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Load More (Extract Next K)';
    });
  }

  await fetchFeedPage(1, false);
});
