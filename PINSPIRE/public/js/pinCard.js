// ==========================================================================
// PINSPIRE — REUSABLE GLASS MASONRY PIN CARD RENDERER (public/js/pinCard.js)
// ==========================================================================

import { apiRequest, getToken, showToast } from './api.js';
import { escapeHtml } from './app.js';

/**
 * Renders a single glassmorphism masonry pin card DOM element.
 * Keeps the pin image sharp/unblurred while applying frosted glass around it.
 */
export function createPinCardElement(pin, { dsMode = false, onDeleted = null } = {}) {
  const card = document.createElement('article');
  card.className = 'pin-card glass-card glass-card-interactive';
  card.dataset.pinId = String(pin.id);

  const tags = (pin.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4);

  const scoreTitle = pin.scoreBreakdown
    ? `Saves: ${pin.scoreBreakdown.savesScore} | Likes: ${pin.scoreBreakdown.likesScore} | Freshness: ${pin.scoreBreakdown.freshnessScore} | Follow Boost: ${pin.scoreBreakdown.followBoost}`
    : '';

  const dsBadgeHtml =
    dsMode && pin.score !== undefined
      ? `<div class="pin-ds-badge" title="${escapeHtml(scoreTitle)}">Score: ${Number(pin.score).toFixed(1)}</div>`
      : '';

  const ownerInitial = escapeHtml((pin.username || '?').charAt(0).toUpperCase());

  card.innerHTML = `
    <div class="pin-media-wrap">
      ${dsBadgeHtml}
      <div class="pin-hover-top">
        <div class="pin-dots-wrap">
          <button type="button" class="pin-dots-btn" aria-label="Pin options" title="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="19" cy="12" r="2"></circle>
            </svg>
          </button>
          <div class="pin-dots-menu glass-dropdown">
            <a class="dropdown-item" href="/pin.html?id=${pin.id}">View Pin Detail</a>
            <a class="dropdown-item" href="/profile.html?id=${pin.user_id}">View @${escapeHtml(pin.username)}</a>
            ${pin.isOwner ? `<button type="button" class="dropdown-item danger js-delete-pin">Delete Pin</button>` : ''}
          </div>
        </div>
        <button type="button" class="glass-btn-red pin-save-btn js-save-pin">Save</button>
      </div>

      <a href="/pin.html?id=${pin.id}" aria-label="${escapeHtml(pin.title)}">
        <img class="pin-image" src="${escapeHtml(pin.image_path)}" alt="${escapeHtml(pin.title)}" loading="lazy">
      </a>
    </div>

    <div class="pin-info-overlay">
      <a href="/pin.html?id=${pin.id}" class="pin-title-link">${escapeHtml(pin.title)}</a>
      <div class="pin-card-meta">
        <a href="/profile.html?id=${pin.user_id}" class="pin-owner-link">
          <span class="pin-owner-avatar">${ownerInitial}</span>
          <span>@${escapeHtml(pin.username)}</span>
        </a>
        <button type="button" class="pin-like-pill js-like-pin ${pin.likedByViewer ? 'liked' : ''}" aria-label="Like pin">
          <span>&#9829;</span>
          <span class="js-like-count">${Number(pin.likes_count || 0)}</span>
        </button>
      </div>
      ${
        tags.length > 0
          ? `<div class="pin-tags-row">${tags
              .map((t) => `<span class="pin-tag-mini">#${escapeHtml(t)}</span>`)
              .join('')}</div>`
          : ''
      }
    </div>
  `;

  // Three-dot menu toggle
  const dotsBtn = card.querySelector('.pin-dots-btn');
  const dotsMenu = card.querySelector('.pin-dots-menu');
  const hoverTop = card.querySelector('.pin-hover-top');

  dotsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const willOpen = !dotsMenu.classList.contains('open');
    document.querySelectorAll('.pin-dots-menu.open').forEach((m) => {
      m.classList.remove('open');
      m.closest('.pin-hover-top')?.classList.remove('menu-open');
    });
    if (willOpen) {
      dotsMenu.classList.add('open');
      hoverTop.classList.add('menu-open');
    }
  });

  // Like toggle
  const likeBtn = card.querySelector('.js-like-pin');
  const likeCountEl = card.querySelector('.js-like-count');
  likeBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!getToken()) {
      showToast('Please log in to like pins.', 'info');
      return;
    }
    try {
      const res = await apiRequest(`/api/pins/${pin.id}/like`, { method: 'POST' });
      likeBtn.classList.toggle('liked', res.liked);
      likeCountEl.textContent = String(res.likes_count);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Save to board button (Phase 5 wires modal; custom event allows clean upgrade)
  const saveBtn = card.querySelector('.js-save-pin');
  saveBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!getToken()) {
      showToast('Please log in to save pins to a board.', 'info');
      return;
    }
    const ev = new CustomEvent('pinspire:save-pin', { detail: { pin }, cancelable: true });
    const handled = !document.dispatchEvent(ev);
    if (!handled) {
      showToast('Save to Board (Linked List) unlocks in Phase 5!', 'info');
    }
  });

  // Delete pin (owner only)
  const deleteBtn = card.querySelector('.js-delete-pin');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        await apiRequest(`/api/pins/${pin.id}`, { method: 'DELETE' });
        showToast('Pin deleted.', 'success');
        card.remove();
        if (typeof onDeleted === 'function') onDeleted(pin.id);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  return card;
}

// Close open three-dot menus on outside click
document.addEventListener('click', () => {
  document.querySelectorAll('.pin-dots-menu.open').forEach((m) => {
    m.classList.remove('open');
    m.closest('.pin-hover-top')?.classList.remove('menu-open');
  });
});
