// ==========================================================================
// PINSPIRE — EXPLORE & SEARCH RESULTS PAGE (public/js/explore.js)
// ==========================================================================

import { apiRequest } from './api.js';
import { escapeHtml } from './app.js';
import { createPinCardElement } from './pinCard.js';

async function loadExploreResults() {
  const q = new URLSearchParams(window.location.search).get('q') || '';
  const heading = document.getElementById('explore-heading');
  const subheading = document.getElementById('explore-subheading');
  const tagsRow = document.getElementById('explore-tags-row');
  const root = document.getElementById('explore-results-root');

  try {
    const data = await apiRequest(`/api/search?q=${encodeURIComponent(q)}`);

    if (q) {
      heading.textContent = `Search results for "${q}"`;
      subheading.textContent = `Found ${data.pins.length} pins, ${data.users.length} users, and ${data.boards.length} boards in PostgreSQL.`;
    } else {
      heading.textContent = 'Explore Pinspire';
      subheading.textContent = 'Real pins, tags, boards, and creators currently stored in PostgreSQL.';
    }

    if (data.tags && data.tags.length > 0) {
      tagsRow.innerHTML = data.tags
        .map(
          (t) =>
            `<a href="/explore.html?q=${encodeURIComponent(t)}" class="glass-pill">#${escapeHtml(t)}</a>`
        )
        .join('');
    } else {
      tagsRow.innerHTML = '';
    }

    const nothingFound =
      data.pins.length === 0 && data.users.length === 0 && data.boards.length === 0;

    if (nothingFound) {
      root.innerHTML = `
        <section class="empty-state-card glass-card">
          <h2>${q ? `No matches found for "${escapeHtml(q)}"` : 'Nothing to explore yet'}</h2>
          <p>${
            q
              ? 'Try another keyword or clear the search filter to browse all pins.'
              : 'Create a pin or sign up an account to populate Pinspire!'
          }</p>
          <div class="empty-actions">
            ${q ? '<a href="/explore.html" class="glass-btn">Clear Search</a>' : ''}
            <a href="/create.html" class="glass-btn-red">Create Pin</a>
          </div>
        </section>
      `;
      return;
    }

    root.innerHTML = '';

    // 1. Matching Users
    if (data.users.length > 0) {
      const userSection = document.createElement('section');
      userSection.className = 'explore-section glass-panel panel-section';
      userSection.innerHTML = `
        <div class="explore-section-title">
          <h2>Users (${data.users.length})</h2>
          <span class="glass-pill">Trie + PostgreSQL</span>
        </div>
        <div class="user-list">
          ${data.users
            .map(
              (u) => `
              <div class="user-row">
                <div class="user-row-left">
                  <span class="avatar-circle">${escapeHtml(u.username.charAt(0).toUpperCase())}</span>
                  <div class="user-row-info">
                    <a href="/profile.html?id=${u.id}" class="user-row-name">@${escapeHtml(u.username)}</a>
                    <span class="user-row-sub">${u.followersCount} follower${u.followersCount === 1 ? '' : 's'} · ${escapeHtml(u.bio || 'Pinspire member')}</span>
                  </div>
                </div>
                <a href="/profile.html?id=${u.id}" class="glass-btn mini-btn">View Profile</a>
              </div>
            `
            )
            .join('')}
        </div>
      `;
      root.appendChild(userSection);
    }

    // 2. Matching Boards
    if (data.boards.length > 0) {
      const boardSection = document.createElement('section');
      boardSection.className = 'explore-section glass-panel panel-section';
      boardSection.innerHTML = `
        <div class="explore-section-title">
          <h2>Boards (${data.boards.length})</h2>
          <span class="glass-pill">Linked List</span>
        </div>
        <div class="boards-grid">
          ${data.boards
            .map(
              (b) => `
              <a href="/board.html?id=${b.id}" class="board-card glass-card glass-card-interactive">
                <div class="board-cover">
                  ${
                    b.coverImage
                      ? `<img class="pin-image" src="${escapeHtml(b.coverImage)}" alt="${escapeHtml(b.name)}">`
                      : '<span>Empty Board</span>'
                  }
                </div>
                <div class="board-card-title">${escapeHtml(b.name)}</div>
                <div class="board-card-sub">by @${escapeHtml(b.username)} · ${b.pinsCount} pins</div>
              </a>
            `
            )
            .join('')}
        </div>
      `;
      root.appendChild(boardSection);
    }

    // 3. Matching Pins
    if (data.pins.length > 0) {
      const pinSection = document.createElement('section');
      pinSection.className = 'explore-section';
      pinSection.innerHTML = `
        <div class="explore-section-title">
          <h2>Pins (${data.pins.length})</h2>
        </div>
        <div class="masonry-grid" id="explore-pins-grid"></div>
      `;
      root.appendChild(pinSection);
      const grid = pinSection.querySelector('#explore-pins-grid');
      for (const pin of data.pins) {
        grid.appendChild(createPinCardElement(pin));
      }
    }
  } catch (err) {
    root.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', loadExploreResults);
