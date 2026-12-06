(function () {
  const params = new URLSearchParams(window.location.search);
  const pinId = params.get('id');

  const pinImage = document.getElementById('pinImage');
  const pinTitle = document.getElementById('pinTitle');
  const pinDescription = document.getElementById('pinDescription');
  const pinTags = document.getElementById('pinTags');
  const likesCountEl = document.getElementById('likesCount');
  const likeBtn = document.getElementById('likeBtn');
  const editPinBtn = document.getElementById('editPinBtn');
  const deletePinBtn = document.getElementById('deletePinBtn');
  const editPinForm = document.getElementById('editPinForm');
  const editTitleInput = document.getElementById('editTitle');
  const editDescInput = document.getElementById('editDescription');
  const editTagsInput = document.getElementById('editTags');
  const editImageInput = document.getElementById('editImage');
  const cancelEditBtn = document.getElementById('cancelEditBtn');
  const saveEditBtn = document.getElementById('saveEditBtn');
  const creatorAvatar = document.getElementById('creatorAvatar');
  const creatorLink = document.getElementById('creatorLink');
  const pinStatsMeta = document.getElementById('pinStatsMeta');
  const boardSelect = document.getElementById('boardSelect');
  const saveToBoardBtn = document.getElementById('saveToBoardBtn');
  const newBoardNameInput = document.getElementById('newBoardName');
  const createBoardBtn = document.getElementById('createBoardBtn');
  const saveFeedback = document.getElementById('saveFeedback');

  if (!pinId) {
    pinTitle.textContent = 'Pin not specified';
    return;
  }

  async function loadPin() {
    const res = await fetch(`/api/pins/${encodeURIComponent(pinId)}`, { credentials: 'same-origin' });
    if (!res.ok) {
      pinTitle.textContent = 'Pin not found';
      return;
    }

    const { pin } = await res.json();
    pinImage.src = pin.image_path;
    pinImage.alt = pin.title;
    pinTitle.textContent = pin.title;
    pinDescription.textContent = pin.description || 'No description provided.';
    likesCountEl.textContent = pin.likes_count;

    likeBtn.className = pin.is_liked ? 'btn-pill btn-pill--red' : 'btn-pill btn-pill--glass';

    creatorAvatar.textContent = pin.username.charAt(0).toUpperCase();
    creatorLink.textContent = `@${pin.username}`;
    creatorLink.href = `/profile.html?id=${pin.user_id}`;
    pinStatsMeta.textContent = `${pin.saves_count} saves • ${pin.likes_count} likes`;

    pinTags.innerHTML = '';
    if (pin.tags) {
      pin.tags.split(',').map((t) => t.trim()).filter(Boolean).forEach((tag) => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = `#${tag}`;
        pinTags.appendChild(chip);
      });
    }

    if (pin.is_owner) {
      editPinBtn.style.display = 'inline-block';
      deletePinBtn.style.display = 'inline-block';
      editTitleInput.value = pin.title || '';
      editDescInput.value = pin.description || '';
      editTagsInput.value = pin.tags || '';
    }
  }

  editPinBtn.addEventListener('click', () => {
    const isHidden = editPinForm.style.display === 'none';
    editPinForm.style.display = isHidden ? 'block' : 'none';
  });

  cancelEditBtn.addEventListener('click', () => {
    editPinForm.style.display = 'none';
  });

  editPinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('title', editTitleInput.value.trim());
    formData.append('description', editDescInput.value.trim());
    formData.append('tags', editTagsInput.value.trim());
    if (editImageInput.files[0]) {
      formData.append('image', editImageInput.files[0]);
    }

    saveEditBtn.disabled = true;
    saveEditBtn.textContent = 'Saving...';

    try {
      const res = await fetch(`/api/pins/${encodeURIComponent(pinId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Could not update pin.');
        return;
      }
      editPinForm.style.display = 'none';
      editImageInput.value = '';
      await loadPin();
    } finally {
      saveEditBtn.disabled = false;
      saveEditBtn.textContent = 'Save Changes';
    }
  });

  likeBtn.addEventListener('click', async () => {
    const res = await fetch(`/api/pins/${encodeURIComponent(pinId)}/like`, {
      method: 'POST',
      credentials: 'same-origin'
    });
    if (!res.ok) return;
    const data = await res.json();
    likesCountEl.textContent = data.likes_count;
    likeBtn.className = data.liked ? 'btn-pill btn-pill--red' : 'btn-pill btn-pill--glass';
  });

  deletePinBtn.addEventListener('click', async () => {
    if (!confirm('Delete this pin permanently?')) return;
    const res = await fetch(`/api/pins/${encodeURIComponent(pinId)}`, {
      method: 'DELETE',
      credentials: 'same-origin'
    });
    if (res.ok) {
      window.location.href = '/index.html';
    }
  });

  async function loadBoardsDropdown() {
    const res = await fetch('/api/boards', { credentials: 'same-origin' });
    if (!res.ok) return;
    const { boards } = await res.json();

    boardSelect.innerHTML = '';
    if (!boards || boards.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No boards created yet';
      boardSelect.appendChild(opt);
      saveToBoardBtn.disabled = true;
      return;
    }

    saveToBoardBtn.disabled = false;
    boards.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.name} (${b.pin_count} pins)`;
      boardSelect.appendChild(opt);
    });
  }

  saveToBoardBtn.addEventListener('click', async () => {
    const boardId = boardSelect.value;
    if (!boardId) return;
    saveFeedback.textContent = '';

    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/pins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ pinId: Number(pinId) })
    });
    const data = await res.json();
    if (!res.ok) {
      saveFeedback.textContent = data.error || 'Could not save pin.';
      saveFeedback.style.color = '#E60023';
      return;
    }
    saveFeedback.textContent = 'Saved to board! View it on the Board page.';
    saveFeedback.style.color = '#059669';
    await Promise.all([loadPin(), loadBoardsDropdown()]);
  });

  createBoardBtn.addEventListener('click', async () => {
    const name = newBoardNameInput.value.trim();
    if (!name) return;
    const res = await fetch('/api/boards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ name })
    });
    const data = await res.json();
    if (!res.ok) {
      saveFeedback.textContent = data.error || 'Could not create board.';
      saveFeedback.style.color = '#E60023';
      return;
    }
    newBoardNameInput.value = '';
    await loadBoardsDropdown();
    boardSelect.value = data.board.id;
  });

  loadPin();
  loadBoardsDropdown();
})();
