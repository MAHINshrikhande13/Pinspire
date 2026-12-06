// ==========================================================================
// PINSPIRE — SAVE TO BOARD GLASS MODAL (public/js/saveModal.js)
// Triggered by custom event `pinspire:save-pin` from Pin Cards or Pin Detail.
// ==========================================================================

import { apiRequest, getToken, showToast } from './api.js';
import { escapeHtml } from './app.js';

let modalBackdrop = null;
let activePin = null;

function ensureModal() {
  if (modalBackdrop) return modalBackdrop;

  modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.id = 'save-board-modal';
  modalBackdrop.innerHTML = `
    <div class="save-modal-box glass-modal" role="dialog" aria-modal="true" aria-labelledby="save-modal-title">
      <div class="modal-top">
        <div>
          <h2 id="save-modal-title" style="font-family:'Poppins',sans-serif;font-size:1.2rem;">Save to Board</h2>
          <span class="glass-pill" style="margin-top:4px;">Linked List · Insert Node</span>
        </div>
        <button type="button" id="close-save-modal" class="icon-circle-btn" aria-label="Close modal">&times;</button>
      </div>

      <div id="modal-pin-preview" class="modal-pin-preview"></div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;">
        <span style="font-size:0.84rem;color:var(--text-secondary);">Insert position:</span>
        <select id="save-insert-mode" class="glass-select" style="width:auto;padding:6px 12px;font-size:0.82rem;">
          <option value="tail">Tail (End · O(1))</option>
          <option value="head">Head (Start · O(1))</option>
        </select>
      </div>

      <div id="modal-boards-list" class="board-pick-list">
        <div class="inline-empty">Loading your boards...</div>
      </div>

      <form id="modal-create-board-form" style="display:flex;gap:8px;">
        <input type="text" id="modal-new-board-name" class="glass-input" placeholder="New board name..." maxlength="100" required>
        <button type="submit" class="glass-btn-red" style="flex-shrink:0;">Create &amp; Save</button>
      </form>
    </div>
  `;

  document.body.appendChild(modalBackdrop);

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  modalBackdrop.querySelector('#close-save-modal').addEventListener('click', closeModal);

  modalBackdrop.querySelector('#modal-create-board-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = modalBackdrop.querySelector('#modal-new-board-name');
    const name = input.value.trim();
    if (!name || !activePin) return;

    try {
      const { board } = await apiRequest('/api/boards', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      input.value = '';
      await savePinToBoard(board.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  return modalBackdrop;
}

function closeModal() {
  if (modalBackdrop) {
    modalBackdrop.classList.remove('open');
  }
  activePin = null;
}

async function refreshBoardsList() {
  if (!activePin) return;
  const listEl = modalBackdrop.querySelector('#modal-boards-list');
  try {
    const { boards } = await apiRequest(`/api/boards/mine?pinId=${activePin.id}`);
    if (boards.length === 0) {
      listEl.innerHTML =
        '<div class="inline-empty">You have no boards yet. Create one below!</div>';
      return;
    }

    listEl.innerHTML = boards
      .map(
        (b) => `
        <div class="board-pick-row">
          <div>
            <a href="/board.html?id=${b.id}" style="font-weight:600;font-size:0.92rem;">${escapeHtml(b.name)}</a>
            <div style="font-size:0.76rem;color:var(--text-muted);">${b.pinsCount} pin${b.pinsCount === 1 ? '' : 's'}</div>
          </div>
          ${
            b.containsPin
              ? `<button type="button" class="glass-btn mini-btn js-unsave-board" data-board-id="${b.id}">Saved (Remove)</button>`
              : `<button type="button" class="glass-btn-red mini-btn js-save-board" data-board-id="${b.id}">Save</button>`
          }
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.js-save-board').forEach((btn) => {
      btn.addEventListener('click', () => savePinToBoard(Number(btn.dataset.boardId)));
    });

    listEl.querySelectorAll('.js-unsave-board').forEach((btn) => {
      btn.addEventListener('click', () => removePinFromBoard(Number(btn.dataset.boardId)));
    });
  } catch (err) {
    listEl.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
  }
}

async function savePinToBoard(boardId) {
  if (!activePin) return;
  const mode = modalBackdrop.querySelector('#save-insert-mode').value;
  try {
    const res = await apiRequest(`/api/boards/${boardId}/save`, {
      method: 'POST',
      body: JSON.stringify({ pinId: activePin.id, position: mode }),
    });
    showToast(res.message, 'success');
    const detailSaves = document.getElementById('detail-saves-count');
    if (detailSaves && res.saves_count !== undefined) {
      detailSaves.textContent = String(res.saves_count);
    }
    await refreshBoardsList();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removePinFromBoard(boardId) {
  if (!activePin) return;
  try {
    await apiRequest(`/api/boards/${boardId}/pins/${activePin.id}`, { method: 'DELETE' });
    showToast('Removed pin from board.', 'info');
    await refreshBoardsList();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

document.addEventListener('pinspire:save-pin', async (e) => {
  if (!getToken()) return;
  e.preventDefault(); // Signal to pinCard.js / pin.js that modal handled the event
  activePin = e.detail.pin;
  const modal = ensureModal();
  modal.querySelector('#modal-pin-preview').innerHTML = `
    <img class="pin-image" src="${escapeHtml(activePin.image_path)}" alt="${escapeHtml(activePin.title)}">
    <div>
      <div style="font-weight:700;font-size:0.94rem;">${escapeHtml(activePin.title)}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);">Pin #${activePin.id}</div>
    </div>
  `;
  modal.classList.add('open');
  await refreshBoardsList();
});
