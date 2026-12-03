(function () {
  const params = new URLSearchParams(window.location.search);
  const viewedUserId = params.get('id');

  let currentTab = 'followers';
  let profileData = null;

  const profileAvatarEl = document.getElementById('profileAvatar');
  const profileUsernameEl = document.getElementById('profileUsername');
  const profileBioEl = document.getElementById('profileBio');
  const followersCountEl = document.getElementById('followersCount');
  const followingCountEl = document.getElementById('followingCount');
  const mutualStatEl = document.getElementById('mutualStat');
  const mutualCountEl = document.getElementById('mutualCount');
  const mutualTabBtn = document.getElementById('mutualTabBtn');
  const profileActionsEl = document.getElementById('profileActions');
  const tabListContainer = document.getElementById('tabListContainer');
  const suggestionsContainer = document.getElementById('suggestionsContainer');
  const allUsersContainer = document.getElementById('allUsersContainer');
  const pathFromSelect = document.getElementById('pathFromSelect');
  const pathToSelect = document.getElementById('pathToSelect');
  const findPathBtn = document.getElementById('findPathBtn');
  const pathResultBox = document.getElementById('pathResultBox');
  const createBoardForm = document.getElementById('createBoardForm');
  const boardNameInput = document.getElementById('boardNameInput');
  const boardsContainer = document.getElementById('boardsContainer');

  function createUserRow(user, extraSubtext, actionButton) {
    const row = document.createElement('div');
    row.className = 'user-row';

    const left = document.createElement('div');
    left.className = 'user-row-left';

    const avatar = document.createElement('div');
    avatar.className = 'avatar-circle';
    avatar.textContent = user.username ? user.username.charAt(0).toUpperCase() : 'U';

    const info = document.createElement('div');
    const link = document.createElement('a');
    link.className = 'user-row-link';
    link.href = `/profile.html?id=${user.id}`;
    link.textContent = `@${user.username}`;

    const sub = document.createElement('div');
    sub.className = 'user-row-sub';
    sub.textContent = extraSubtext || user.bio || 'PINSPIRE Member';

    info.appendChild(link);
    info.appendChild(sub);
    left.appendChild(avatar);
    left.appendChild(info);
    row.appendChild(left);

    if (actionButton) {
      row.appendChild(actionButton);
    }

    return row;
  }

  async function toggleFollow(targetId, currentlyFollowing) {
    const method = currentlyFollowing ? 'DELETE' : 'POST';
    const res = await fetch(`/api/follow/${targetId}`, {
      method,
      credentials: 'same-origin'
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert(err.error || 'Action failed.');
      return;
    }

    await Promise.all([loadProfile(), loadSuggestions(), loadAllUsers()]);
  }

  function renderTabList() {
    if (!profileData) return;
    tabListContainer.innerHTML = '';

    let list = [];
    let emptyMsg = 'No users found.';

    if (currentTab === 'followers') {
      list = profileData.followers;
      emptyMsg = 'No followers yet.';
    } else if (currentTab === 'following') {
      list = profileData.following;
      emptyMsg = 'Not following anyone yet.';
    } else if (currentTab === 'mutual') {
      list = profileData.mutualFollowers;
      emptyMsg = 'No mutual followers yet.';
    }

    if (!list || list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-inline';
      empty.textContent = emptyMsg;
      tabListContainer.appendChild(empty);
      return;
    }

    list.forEach((user) => {
      tabListContainer.appendChild(createUserRow(user));
    });
  }

  async function loadProfile() {
    const endpoint = viewedUserId
      ? `/api/follow/profile/${encodeURIComponent(viewedUserId)}`
      : '/api/follow/profile';

    const res = await fetch(endpoint, { credentials: 'same-origin' });
    if (!res.ok) {
      profileUsernameEl.textContent = 'User not found';
      return;
    }

    profileData = await res.json();
    const { user, isSelf, isFollowing, followers, following, mutualFollowers } = profileData;

    profileAvatarEl.textContent = user.username.charAt(0).toUpperCase();
    profileUsernameEl.textContent = `@${user.username}`;
    profileBioEl.textContent = user.bio || (isSelf ? user.email : 'PINSPIRE Member');

    followersCountEl.textContent = followers.length;
    followingCountEl.textContent = following.length;

    if (isSelf) {
      mutualStatEl.style.display = 'none';
      mutualTabBtn.style.display = 'none';
      profileActionsEl.innerHTML = '';
      if (createBoardForm) createBoardForm.style.display = 'flex';
    } else {
      mutualStatEl.style.display = 'inline';
      mutualCountEl.textContent = mutualFollowers.length;
      mutualTabBtn.style.display = 'inline-block';
      if (createBoardForm) createBoardForm.style.display = 'none';

      profileActionsEl.innerHTML = '';
      const followBtn = document.createElement('button');
      followBtn.className = isFollowing ? 'btn-pill btn-pill--glass' : 'btn-pill btn-pill--red';
      followBtn.textContent = isFollowing ? 'Following' : 'Follow';
      followBtn.addEventListener('click', () => toggleFollow(user.id, isFollowing));
      profileActionsEl.appendChild(followBtn);
    }

    renderTabList();
    await loadBoards(user.id);
  }

  async function loadBoards(userId) {
    if (!boardsContainer) return;
    const res = await fetch(`/api/boards?userId=${encodeURIComponent(userId)}`, {
      credentials: 'same-origin'
    });
    if (!res.ok) return;

    const { boards } = await res.json();
    boardsContainer.innerHTML = '';

    if (!boards || boards.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-inline';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = 'No boards created yet.';
      boardsContainer.appendChild(empty);
      return;
    }

    boards.forEach((b) => {
      const card = document.createElement('a');
      card.className = 'board-card';
      card.href = `/board.html?id=${b.id}`;
      card.innerHTML = `
        <div class="board-card-title">${b.name}</div>
        <div class="user-row-sub">${b.pin_count} saved pin${b.pin_count === 1 ? '' : 's'}</div>
      `;
      boardsContainer.appendChild(card);
    });
  }

  if (createBoardForm) {
    createBoardForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = boardNameInput.value.trim();
      if (!name) return;
      const res = await fetch('/api/boards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Could not create board.');
        return;
      }
      boardNameInput.value = '';
      if (profileData) {
        await loadBoards(profileData.user.id);
      }
    });
  }

  async function loadSuggestions() {
    const res = await fetch('/api/follow/suggestions', { credentials: 'same-origin' });
    if (!res.ok) return;

    const { suggestions } = await res.json();
    suggestionsContainer.innerHTML = '';

    if (!suggestions || suggestions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-inline';
      empty.textContent = 'No users to suggest yet.';
      suggestionsContainer.appendChild(empty);
      return;
    }

    suggestions.forEach((user) => {
      const btn = document.createElement('button');
      btn.className = 'btn-pill btn-pill--red';
      btn.textContent = 'Follow';
      btn.addEventListener('click', () => toggleFollow(user.id, false));

      const sub = `${user.mutualCount} mutual connection${user.mutualCount === 1 ? '' : 's'}`;
      suggestionsContainer.appendChild(createUserRow(user, sub, btn));
    });
  }

  async function loadAllUsers() {
    const res = await fetch('/api/follow/users', { credentials: 'same-origin' });
    if (!res.ok) return;

    const { users } = await res.json();
    allUsersContainer.innerHTML = '';
    pathFromSelect.innerHTML = '';
    pathToSelect.innerHTML = '';

    if (!users || users.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-inline';
      empty.textContent = 'No registered users yet.';
      allUsersContainer.appendChild(empty);
      return;
    }

    users.forEach((user) => {
      // Populate Shortest Path selects
      const optFrom = document.createElement('option');
      optFrom.value = user.id;
      optFrom.textContent = user.isSelf ? `You (@${user.username})` : `@${user.username}`;
      if (user.isSelf) optFrom.selected = true;
      pathFromSelect.appendChild(optFrom);

      const optTo = document.createElement('option');
      optTo.value = user.id;
      optTo.textContent = user.isSelf ? `You (@${user.username})` : `@${user.username}`;
      pathToSelect.appendChild(optTo);

      // Populate Registered Users list
      let btn = null;
      if (!user.isSelf) {
        btn = document.createElement('button');
        btn.className = user.isFollowing ? 'btn-pill btn-pill--glass' : 'btn-pill btn-pill--red';
        btn.textContent = user.isFollowing ? 'Following' : 'Follow';
        btn.addEventListener('click', () => toggleFollow(user.id, user.isFollowing));
      }

      const sub = `${user.followersCount} followers • ${user.followingCount} following`;
      allUsersContainer.appendChild(createUserRow(user, sub, btn));
    });
  }

  async function findShortestPath() {
    const fromId = pathFromSelect.value;
    const toId = pathToSelect.value;
    if (!fromId || !toId) return;

    const res = await fetch(
      `/api/follow/shortest-path?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`,
      { credentials: 'same-origin' }
    );
    const data = await res.json();

    pathResultBox.innerHTML = '';
    if (!res.ok) {
      pathResultBox.textContent = data.error || 'Unable to compute path.';
      return;
    }

    if (!data.reachable || data.path.length === 0) {
      const msg = document.createElement('span');
      msg.className = 'user-row-sub';
      msg.textContent = 'No connection path found between these users.';
      pathResultBox.appendChild(msg);
      return;
    }

    data.path.forEach((step, index) => {
      const node = document.createElement('span');
      node.className = 'path-node';
      node.textContent = step.isSelf ? `You (@${step.username})` : `@${step.username}`;
      pathResultBox.appendChild(node);

      if (index < data.path.length - 1) {
        const arrow = document.createElement('span');
        arrow.className = 'path-arrow';
        arrow.textContent = '→';
        pathResultBox.appendChild(arrow);
      }
    });
  }

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentTab = btn.dataset.tab;
      renderTabList();
    });
  });

  if (findPathBtn) {
    findPathBtn.addEventListener('click', findShortestPath);
  }

  // Initial load
  Promise.all([loadProfile(), loadSuggestions(), loadAllUsers()]);
})();
