// ==========================================================================
// PINSPIRE — PIN DETAIL PAGE (public/js/pin.js)
// ==========================================================================

import { apiRequest, getToken, showToast } from './api.js';
import { escapeHtml } from './app.js';

function getPinId() {
  return new URLSearchParams(window.location.search).get('id');
}

async function loadPinDetail() {
  const slot = document.getElementById('pin-detail-slot');
  const pinId = getPinId();

  if (!pinId) {
    slot.innerHTML = '<div class="inline-empty" style="grid-column:1/-1;">No pin ID specified.</div>';
    return;
  }

  try {
    const { pin } = await apiRequest(`/api/pins/${encodeURIComponent(pinId)}`);
    const tags = (pin.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const ownerInitial = escapeHtml((pin.username || '?').charAt(0).toUpperCase());

    slot.innerHTML = `
      <div class="pin-detail-media">
        <img class="pin-image" src="${escapeHtml(pin.image_path)}" alt="${escapeHtml(pin.title)}">
      </div>
      <div class="pin-detail-info">
        <div class="pin-detail-actions">
          <button type="button" id="detail-save-btn" class="glass-btn-red">Save to Board</button>
          <button type="button" id="detail-like-btn" class="glass-btn ${pin.likedByViewer ? 'liked' : ''}">
            &#9829; <span id="detail-like-label">${pin.likedByViewer ? 'Liked' : 'Like'}</span> (<span id="detail-like-count">${pin.likes_count}</span>)
          </button>
          <span class="glass-pill">Saves: <strong id="detail-saves-count">${pin.saves_count}</strong></span>
          ${pin.isOwner ? `<button type="button" id="detail-delete-btn" class="glass-btn" style="color:#ff6b81;">Delete</button>` : ''}
        </div>

        <h1>${escapeHtml(pin.title)}</h1>
        <p class="pin-detail-desc">${pin.description ? escapeHtml(pin.description) : 'No description provided.'}</p>

        ${
          tags.length > 0
            ? `<div class="pin-tags-row" style="margin-bottom:16px;">${tags
                .map((t) => `<span class="glass-pill">#${escapeHtml(t)}</span>`)
                .join('')}</div>`
            : ''
        }

        <div class="pin-detail-creator">
          <div class="user-row-left">
            <span class="avatar-circle">${ownerInitial}</span>
            <div class="user-row-info">
              <a href="/profile.html?id=${pin.user_id}" class="user-row-name">@${escapeHtml(pin.username)}</a>
              <span class="user-row-sub">${pin.ownerFollowersCount} follower${pin.ownerFollowersCount === 1 ? '' : 's'}</span>
            </div>
          </div>
          ${
            !pin.isOwner && getToken()
              ? `<button type="button" id="detail-follow-btn" class="${pin.isFollowingOwner ? 'glass-btn' : 'glass-btn-red'}" data-following="${pin.isFollowingOwner}">
                   ${pin.isFollowingOwner ? 'Following' : 'Follow'}
                 </button>`
              : ''
          }
        </div>
      </div>
    `;

    // Like button
    document.getElementById('detail-like-btn').addEventListener('click', async () => {
      if (!getToken()) return showToast('Please log in to like pins.', 'info');
      try {
        const res = await apiRequest(`/api/pins/${pin.id}/like`, { method: 'POST' });
        document.getElementById('detail-like-label').textContent = res.liked ? 'Liked' : 'Like';
        document.getElementById('detail-like-count').textContent = String(res.likes_count);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Save button (Phase 5 wires modal; custom event allows clean upgrade)
    document.getElementById('detail-save-btn').addEventListener('click', () => {
      if (!getToken()) return showToast('Please log in to save pins.', 'info');
      const ev = new CustomEvent('pinspire:save-pin', { detail: { pin }, cancelable: true });
      const handled = !document.dispatchEvent(ev);
      if (!handled) {
        showToast('Save to Board (Linked List) unlocks in Phase 5!', 'info');
      }
    });

    // Follow owner button
    const followBtn = document.getElementById('detail-follow-btn');
    if (followBtn) {
      followBtn.addEventListener('click', async () => {
        const isFollowing = followBtn.dataset.following === 'true';
        try {
          if (isFollowing) {
            await apiRequest(`/api/follow/${pin.user_id}`, { method: 'DELETE' });
          } else {
            await apiRequest(`/api/follow/${pin.user_id}`, { method: 'POST' });
          }
          await loadPinDetail();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    // Delete pin
    const deleteBtn = document.getElementById('detail-delete-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        try {
          await apiRequest(`/api/pins/${pin.id}`, { method: 'DELETE' });
          showToast('Pin deleted.', 'success');
          window.location.href = '/index.html';
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  } catch (err) {
    slot.innerHTML = `<div class="inline-empty" style="grid-column:1/-1;">${escapeHtml(err.message)}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', loadPinDetail);
