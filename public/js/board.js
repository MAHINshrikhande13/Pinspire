(function () {
  const params = new URLSearchParams(window.location.search);
  const boardId = params.get('id');

  const boardNameEl = document.getElementById('boardName');
  const boardMetaEl = document.getElementById('boardMeta');
  const boardSizeBadge = document.getElementById('boardSizeBadge');
  const linkedListVisual = document.getElementById('linkedListVisual');
  const boardPinsList = document.getElementById('boardPinsList');

  if (!boardId) {
    boardNameEl.textContent = 'Board not specified';
    return;
  }

  function renderLinkedListVisual(order) {
    linkedListVisual.innerHTML = '';

    const headChip = document.createElement('span');
    headChip.className = 'll-head';
    headChip.textContent = 'HEAD';
    linkedListVisual.appendChild(headChip);

    order.forEach((pinId, idx) => {
      const arrow = document.createElement('span');
      arrow.className = 'path-arrow';
      arrow.textContent = '→';
      linkedListVisual.appendChild(arrow);

      const node = document.createElement('span');
      node.className = 'll-node';
      node.textContent = `Pin #${pinId} (pos ${idx})`;
      linkedListVisual.appendChild(node);
    });

    const tailArrow = document.createElement('span');
    tailArrow.className = 'path-arrow';
    tailArrow.textContent = '→';
    linkedListVisual.appendChild(tailArrow);

    const nullChip = document.createElement('span');
    nullChip.className = 'll-null';
    nullChip.textContent = 'NULL';
    linkedListVisual.appendChild(nullChip);
  }

  async function reorderPin(pinId, direction) {
    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/pins/reorder`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ pinId, direction })
    });
    if (res.ok) {
      await loadBoard();
    }
  }

  async function removePin(pinId) {
    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/pins/${pinId}`, {
      method: 'DELETE',
      credentials: 'same-origin'
    });
    if (res.ok) {
      await loadBoard();
    }
  }

  async function loadBoard() {
    const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}`, {
      credentials: 'same-origin'
    });
    if (!res.ok) {
      boardNameEl.textContent = 'Board not found';
      return;
    }

    const data = await res.json();
    const { board, is_owner, pins, linkedListOrder, listSize } = data;

    boardNameEl.textContent = board.name;
    boardMetaEl.textContent = `Created by @${board.username}`;
    boardSizeBadge.textContent = `${listSize} node${listSize === 1 ? '' : 's'}`;

    renderLinkedListVisual(linkedListOrder);

    boardPinsList.innerHTML = '';
    if (!pins || pins.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-inline';
      empty.textContent = 'No pins saved to this board yet.';
      boardPinsList.appendChild(empty);
      return;
    }

    pins.forEach((pin, idx) => {
      const row = document.createElement('div');
      row.className = 'board-pin-row';

      const left = document.createElement('div');
      left.className = 'user-row-left';

      const img = document.createElement('img');
      img.className = 'board-pin-thumb';
      img.src = pin.image_path;
      img.alt = pin.title;

      const info = document.createElement('div');
      const link = document.createElement('a');
      link.className = 'user-row-link';
      link.href = `/pin.html?id=${pin.id}`;
      link.textContent = pin.title;

      const sub = document.createElement('div');
      sub.className = 'user-row-sub';
      sub.textContent = `Pin #${pin.id} • Position ${idx} • by @${pin.username}`;

      info.appendChild(link);
      info.appendChild(sub);
      left.appendChild(img);
      left.appendChild(info);
      row.appendChild(left);

      if (is_owner) {
        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '6px';

        const upBtn = document.createElement('button');
        upBtn.className = 'btn-pill btn-pill--glass';
        upBtn.textContent = '↑ Up';
        upBtn.disabled = idx === 0;
        upBtn.addEventListener('click', () => reorderPin(pin.id, 'up'));

        const downBtn = document.createElement('button');
        downBtn.className = 'btn-pill btn-pill--glass';
        downBtn.textContent = '↓ Down';
        downBtn.disabled = idx === pins.length - 1;
        downBtn.addEventListener('click', () => reorderPin(pin.id, 'down'));

        const removeBtn = document.createElement('button');
        removeBtn.className = 'btn-pill btn-pill--glass';
        removeBtn.style.color = '#E60023';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => removePin(pin.id));

        actions.appendChild(upBtn);
        actions.appendChild(downBtn);
        actions.appendChild(removeBtn);
        row.appendChild(actions);
      }

      boardPinsList.appendChild(row);
    });
  }

  loadBoard();
})();
