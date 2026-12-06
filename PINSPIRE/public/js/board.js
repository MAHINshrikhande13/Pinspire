// ==========================================================================
// PINSPIRE — BOARD PAGE POWERED BY SINGLY LINKED LIST (public/js/board.js)
// ==========================================================================

import { apiRequest, showToast } from './api.js';
import { escapeHtml } from './app.js';

function getBoardId() {
  return new URLSearchParams(window.location.search).get('id');
}

async function loadBoard() {
  const boardId = getBoardId();
  const headerSlot = document.getElementById('board-header-slot');
  const trailSlot = document.getElementById('linked-list-trail');
  const pinsSlot = document.getElementById('board-pins-slot');

  if (!boardId) {
    headerSlot.innerHTML = '<div class="inline-empty" style="width:100%;">No board ID provided.</div>';
    return;
  }

  try {
    const data = await apiRequest(`/api/boards/${encodeURIComponent(boardId)}`);
    renderBoard(data);
  } catch (err) {
    headerSlot.innerHTML = `<div class="inline-empty" style="width:100%;">${escapeHtml(err.message)}</div>`;
    trailSlot.style.display = 'none';
    pinsSlot.innerHTML = '';
  }
}

function renderBoard({ board, pins, linkedListNodes }) {
  const headerSlot = document.getElementById('board-header-slot');
  const trailSlot = document.getElementById('linked-list-trail');
  const pinsSlot = document.getElementById('board-pins-slot');

  headerSlot.innerHTML = `
    <div class="hero-text">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;flex-wrap:wrap;">
        <span class="glass-pill">Singly Linked List Board</span>
        <span class="glass-pill">${board.pinsCount} Node${board.pinsCount === 1 ? '' : 's'}</span>
      </div>
      <h1>${escapeHtml(board.name)}</h1>
      <p>Curated by <a href="/profile.html?id=${board.user_id}" style="text-decoration:underline;">@${escapeHtml(board.username)}</a></p>
    </div>
    <div class="empty-actions">
      ${
        board.isOwner && pins.length > 1
          ? `<button type="button" id="reverse-board-btn" class="glass-btn">Reverse Order (O(n))</button>`
          : ''
      }
      ${
        board.isOwner
          ? `<button type="button" id="delete-board-btn" class="glass-btn" style="color:#ff6b81;">Delete Board</button>`
          : ''
      }
    </div>
  `;

  if (linkedListNodes.length > 0) {
    trailSlot.style.display = 'flex';
    const nodesHtml = linkedListNodes
      .map(
        (n) =>
          `<a href="/pin.html?id=${n.pinId}" class="glass-pill">Node[${n.position}]: Pin #${n.pinId}</a>`
      )
      .join('<span class="path-arrow">&rarr;</span>');
    trailSlot.innerHTML = `
      <span class="glass-pill"><strong>HEAD</strong></span>
      <span class="path-arrow">&rarr;</span>
      ${nodesHtml}
      <span class="path-arrow">&rarr;</span>
      <span class="glass-pill">NULL</span>
    `;
  } else {
    trailSlot.style.display = 'none';
  }

  if (pins.length === 0) {
    pinsSlot.innerHTML = `
      <div class="empty-state-card glass-card">
        <h2>This board's Linked List is empty</h2>
        <p>Browse the Home Feed and click <strong>Save</strong> on any pin to append a node here.</p>
        <a href="/index.html" class="glass-btn-red">Browse Pins</a>
      </div>
    `;
  } else {
    pinsSlot.innerHTML = `
      <div class="board-pins-grid">
        ${pins
          .map(
            (pin, idx) => `
            <article class="board-pin-item glass-card">
              <div class="board-pin-thumb">
                <span class="board-pos-badge">Pos #${idx}</span>
                <a href="/pin.html?id=${pin.id}">
                  <img class="pin-image" src="${escapeHtml(pin.image_path)}" alt="${escapeHtml(pin.title)}">
                </a>
              </div>
              <a href="/pin.html?id=${pin.id}" class="pin-title-link" style="margin:0 4px;">${escapeHtml(pin.title)}</a>
              ${
                board.isOwner
                  ? `<div class="board-reorder-bar">
                       <div style="display:flex;gap:6px;">
                         <button type="button" class="glass-btn mini-btn js-move-up" data-pin-id="${pin.id}" ${idx === 0 ? 'disabled' : ''}>&uarr; Up</button>
                         <button type="button" class="glass-btn mini-btn js-move-down" data-pin-id="${pin.id}" ${idx === pins.length - 1 ? 'disabled' : ''}>&darr; Down</button>
                       </div>
                       <button type="button" class="glass-btn mini-btn js-remove-pin" data-pin-id="${pin.id}" style="color:#ff6b81;">Remove</button>
                     </div>`
                  : ''
              }
            </article>
          `
          )
          .join('')}
      </div>
    `;

    pinsSlot.querySelectorAll('.js-move-up').forEach((btn) => {
      btn.addEventListener('click', () => reorderPin(board.id, Number(btn.dataset.pinId), 'up'));
    });
    pinsSlot.querySelectorAll('.js-move-down').forEach((btn) => {
      btn.addEventListener('click', () => reorderPin(board.id, Number(btn.dataset.pinId), 'down'));
    });
    pinsSlot.querySelectorAll('.js-remove-pin').forEach((btn) => {
      btn.addEventListener('click', () => removePin(board.id, Number(btn.dataset.pinId)));
    });
  }

  const reverseBtn = document.getElementById('reverse-board-btn');
  if (reverseBtn) {
    reverseBtn.addEventListener('click', () => reorderPin(board.id, null, 'reverse'));
  }

  const deleteBoardBtn = document.getElementById('delete-board-btn');
  if (deleteBoardBtn) {
    deleteBoardBtn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/boards/${board.id}`, { method: 'DELETE' });
        showToast('Board deleted.', 'success');
        window.location.href = '/profile.html';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

async function reorderPin(boardId, pinId, direction) {
  try {
    const res = await apiRequest(`/api/boards/${boardId}/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ pinId, direction }),
    });
    showToast(res.message, 'success');
    await loadBoard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removePin(boardId, pinId) {
  try {
    await apiRequest(`/api/boards/${boardId}/pins/${pinId}`, { method: 'DELETE' });
    showToast('Unlinked pin from board.', 'info');
    await loadBoard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

document.addEventListener('DOMContentLoaded', loadBoard);
