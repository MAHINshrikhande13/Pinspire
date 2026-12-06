// ==========================================================================
// PINSPIRE — PROFILE, FOLLOW GRAPH, SUGGESTIONS & SHORTEST PATH (profile.js)
// ==========================================================================

import { apiRequest, getStoredUser, getToken, showToast } from './api.js';
import { escapeHtml } from './app.js';
import { createPinCardElement } from './pinCard.js';

let currentProfileData = null;
let activeTab = 'followers';

function getQueryTarget() {
  const params = new URLSearchParams(window.location.search);
  return params.get('id') || params.get('username') || '';
}

function userAvatarHtml(user) {
  if (user.avatar) {
    return `<img src="${escapeHtml(user.avatar)}" alt="${escapeHtml(user.username)}">`;
  }
  return escapeHtml((user.username || '?').charAt(0).toUpperCase());
}

/**
 * Loads the active profile (either ?id= / ?username= or the logged-in user's profile).
 */
async function loadProfile() {
  const headerSlot = document.getElementById('profile-header-slot');
  const target = getQueryTarget();
  const loggedInUser = getStoredUser();

  if (!target && (!getToken() || !loggedInUser)) {
    headerSlot.innerHTML = `
      <div class="inline-empty" style="width:100%">
        <strong>Sign in to view your own profile</strong>, or click any registered user on the right to inspect their Follow Graph.<br><br>
        <a href="/login.html" class="glass-btn-red" style="margin-right:8px;">Log In</a>
        <a href="/signup.html" class="glass-btn">Sign Up</a>
      </div>
    `;
    document.getElementById('profile-tab-content').innerHTML =
      '<div class="inline-empty">No profile selected yet.</div>';
    return;
  }

  try {
    const endpoint = target
      ? `/api/follow/profile/${encodeURIComponent(target)}`
      : '/api/follow/profile';
    const data = await apiRequest(endpoint);
    currentProfileData = data;
    renderProfileHeader(data);
    renderActiveTab();
  } catch (err) {
    headerSlot.innerHTML = `<div class="inline-empty" style="width:100%">${escapeHtml(err.message)}</div>`;
  }
}

function renderProfileHeader(data) {
  const slot = document.getElementById('profile-header-slot');
  const { user, isOwnProfile, isFollowing, followers, following, mutualFollowers, shortestPath, pins, boards } = data;

  let actionHtml = '';
  if (isOwnProfile) {
    actionHtml = `
      <button type="button" id="toggle-bio-edit" class="glass-btn">Edit Bio</button>
    `;
  } else if (getToken()) {
    actionHtml = `
      <button type="button" id="profile-follow-btn" class="${isFollowing ? 'glass-btn' : 'glass-btn-red'}" data-user-id="${user.id}" data-following="${isFollowing}">
        ${isFollowing ? 'Following' : 'Follow'}
      </button>
    `;
  } else {
    actionHtml = `<a href="/login.html" class="glass-btn">Log in to Follow</a>`;
  }

  let mutualHtml = '';
  if (!isOwnProfile && getToken()) {
    if (mutualFollowers.length > 0) {
      const pills = mutualFollowers
        .map(
          (m) =>
            `<a href="/profile.html?id=${m.id}" class="glass-pill">@${escapeHtml(m.username)}</a>`
        )
        .join('');
      mutualHtml = `<div class="mutual-strip"><span class="glass-pill">Mutual Followers (${mutualFollowers.length}):</span>${pills}</div>`;
    } else {
      mutualHtml = `<div class="mutual-strip"><span class="glass-pill">Mutual Followers: None yet</span></div>`;
    }
  }

  let pathBadgeHtml = '';
  if (!isOwnProfile && getToken()) {
    if (shortestPath && shortestPath.length > 0) {
      const chain = shortestPath.map((u) => `@${escapeHtml(u.username)}`).join(' &rarr; ');
      pathBadgeHtml = `<span class="glass-pill">Shortest Path: ${chain}</span>`;
    } else {
      pathBadgeHtml = `<span class="glass-pill">No directed follow path to @${escapeHtml(user.username)}</span>`;
    }
  }

  slot.innerHTML = `
    <div class="profile-identity">
      <div class="profile-avatar-lg">${userAvatarHtml(user)}</div>
      <div class="profile-meta">
        <h1>@${escapeHtml(user.username)}</h1>
        <p class="profile-bio" id="profile-bio-text">${
          user.bio ? escapeHtml(user.bio) : 'No bio added yet.'
        }</p>
        ${
          isOwnProfile
            ? `<form id="bio-edit-form" class="bio-edit-form">
                 <input type="text" id="bio-edit-input" class="glass-input" value="${escapeHtml(user.bio || '')}" maxlength="300" placeholder="Write a short bio...">
                 <button type="submit" class="glass-btn-red">Save</button>
               </form>`
            : ''
        }
        <div class="profile-stats-pills">
          <span class="glass-pill"><strong>${followers.length}</strong> Followers</span>
          <span class="glass-pill"><strong>${following.length}</strong> Following</span>
          <span class="glass-pill"><strong>${pins.length}</strong> Pins</span>
          <span class="glass-pill"><strong>${boards.length}</strong> Boards</span>
        </div>
        ${mutualHtml}
      </div>
    </div>
    <div class="profile-actions">
      ${actionHtml}
      ${pathBadgeHtml}
    </div>
  `;

  // Wire Follow/Unfollow button on profile header
  const followBtn = document.getElementById('profile-follow-btn');
  if (followBtn) {
    followBtn.addEventListener('click', async () => {
      await toggleFollow(Number(followBtn.dataset.userId), followBtn.dataset.following === 'true');
    });
  }

  // Wire Edit Bio toggle & submit
  const toggleBioBtn = document.getElementById('toggle-bio-edit');
  const bioForm = document.getElementById('bio-edit-form');
  if (toggleBioBtn && bioForm) {
    toggleBioBtn.addEventListener('click', () => {
      bioForm.classList.toggle('open');
    });
    bioForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newBio = document.getElementById('bio-edit-input').value.trim();
      try {
        await apiRequest('/api/follow/profile/bio', {
          method: 'PUT',
          body: JSON.stringify({ bio: newBio }),
        });
        document.getElementById('profile-bio-text').textContent = newBio || 'No bio added yet.';
        bioForm.classList.remove('open');
        showToast('Bio updated.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

function renderActiveTab() {
  const container = document.getElementById('profile-tab-content');
  if (!currentProfileData) return;

  const { followers, following, pins, boards } = currentProfileData;

  if (activeTab === 'followers') {
    container.innerHTML = renderUserRows(followers, 'No followers yet.');
  } else if (activeTab === 'following') {
    container.innerHTML = renderUserRows(following, 'Not following anyone yet.');
  } else if (activeTab === 'pins') {
    if (pins.length === 0) {
      container.innerHTML =
        '<div class="inline-empty">No pins created yet. <a href="/create.html" style="text-decoration:underline;">Create your first pin</a>!</div>';
    } else {
      const grid = document.createElement('div');
      grid.className = 'masonry-grid';
      grid.style.columnCount = '2';
      const me = getStoredUser();
      for (const p of pins) {
        grid.appendChild(
          createPinCardElement({
            ...p,
            username: currentProfileData.user.username,
            user_id: currentProfileData.user.id,
            isOwner: me && me.id === currentProfileData.user.id,
          })
        );
      }
      container.innerHTML = '';
      container.appendChild(grid);
    }
  } else if (activeTab === 'boards') {
    const createBoardFormHtml = currentProfileData.isOwnProfile
      ? `<form id="profile-create-board-form" style="display:flex;gap:8px;margin-bottom:16px;">
           <input type="text" id="profile-new-board-name" class="glass-input" placeholder="Create new board..." maxlength="100" required>
           <button type="submit" class="glass-btn-red" style="flex-shrink:0;">+ New Board</button>
         </form>`
      : '';

    if (boards.length === 0) {
      container.innerHTML = `${createBoardFormHtml}<div class="inline-empty">No boards created yet.</div>`;
    } else {
      container.innerHTML = `
        ${createBoardFormHtml}
        <div class="boards-grid">
          ${boards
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
                <div class="board-card-sub">${b.pinsCount ?? 0} pin${(b.pinsCount ?? 0) === 1 ? '' : 's'} · Linked List</div>
              </a>
            `
            )
            .join('')}
        </div>
      `;
    }

    const createForm = document.getElementById('profile-create-board-form');
    if (createForm) {
      createForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('profile-new-board-name');
        const name = input.value.trim();
        if (!name) return;
        try {
          await apiRequest('/api/boards', {
            method: 'POST',
            body: JSON.stringify({ name }),
          });
          showToast('Board created!', 'success');
          await loadProfile();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  wireRowFollowButtons(container);
}

function renderUserRows(users, emptyMsg) {
  if (!users || users.length === 0) {
    return `<div class="inline-empty">${emptyMsg}</div>`;
  }

  const me = getStoredUser();
  const hasAuth = Boolean(getToken() && me);

  return `
    <div class="user-list">
      ${users
        .map((u) => {
          const isSelf = me && me.id === u.id;
          let btnHtml = '';
          if (hasAuth && !isSelf) {
            btnHtml = `
              <button
                type="button"
                class="${u.isFollowing ? 'glass-btn' : 'glass-btn-red'} row-follow-btn"
                data-user-id="${u.id}"
                data-following="${Boolean(u.isFollowing)}"
              >
                ${u.isFollowing ? 'Following' : 'Follow'}
              </button>
            `;
          }

          return `
            <div class="user-row">
              <div class="user-row-left">
                <span class="avatar-circle">${userAvatarHtml(u)}</span>
                <div class="user-row-info">
                  <a href="/profile.html?id=${u.id}" class="user-row-name">@${escapeHtml(u.username)}</a>
                  <span class="user-row-sub">${escapeHtml(u.bio || 'Pinspire member')}</span>
                </div>
              </div>
              ${btnHtml}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function wireRowFollowButtons(scope) {
  scope.querySelectorAll('.row-follow-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetId = Number(btn.dataset.userId);
      const currentlyFollowing = btn.dataset.following === 'true';
      await toggleFollow(targetId, currentlyFollowing);
    });
  });
}

async function toggleFollow(targetId, currentlyFollowing) {
  try {
    if (currentlyFollowing) {
      await apiRequest(`/api/follow/${targetId}`, { method: 'DELETE' });
      showToast('Unfollowed user.', 'info');
    } else {
      await apiRequest(`/api/follow/${targetId}`, { method: 'POST' });
      showToast('Followed user!', 'success');
    }
    await Promise.all([loadProfile(), loadSuggestions(), loadAllUsers()]);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/**
 * Loads BFS Depth-2 "People You May Know" suggestions from Graph.suggestConnections().
 */
async function loadSuggestions() {
  const slot = document.getElementById('suggestions-list');
  if (!getToken()) {
    slot.innerHTML =
      '<div class="inline-empty">Log in to view personalized BFS depth-2 connection suggestions.</div>';
    return;
  }

  try {
    const data = await apiRequest('/api/follow/suggestions');
    const { suggestions, discoverUsers } = data;

    if (suggestions.length > 0) {
      slot.innerHTML = `
        <div class="user-list">
          ${suggestions
            .map(
              (s) => `
              <div class="user-row">
                <div class="user-row-left">
                  <span class="avatar-circle">${userAvatarHtml(s)}</span>
                  <div class="user-row-info">
                    <a href="/profile.html?id=${s.id}" class="user-row-name">@${escapeHtml(s.username)}</a>
                    <span class="user-row-sub">${s.mutualCount} mutual via ${s.via
                      .slice(0, 2)
                      .map((v) => '@' + escapeHtml(v))
                      .join(', ')}</span>
                  </div>
                </div>
                <button type="button" class="glass-btn-red row-follow-btn" data-user-id="${s.id}" data-following="false">Follow</button>
              </div>
            `
            )
            .join('')}
        </div>
      `;
      wireRowFollowButtons(slot);
    } else {
      let extra = '';
      if (discoverUsers && discoverUsers.length > 0) {
        extra = `
          <div style="margin-top:12px;text-align:left;">
            <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px;">
              Follow real users below to build 2-hop graph paths:
            </p>
            ${renderUserRows(
              discoverUsers.map((u) => ({ ...u, isFollowing: false })),
              ''
            )}
          </div>
        `;
      }
      slot.innerHTML = `
        <div class="inline-empty">
          No users to suggest yet (BFS depth-2 requires friends-of-friends edges).
          ${extra}
        </div>
      `;
      wireRowFollowButtons(slot);
    }
  } catch (err) {
    slot.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
  }
}

/**
 * Loads all real registered users from PostgreSQL `users` and populates the Shortest Path dropdowns.
 */
async function loadAllUsers() {
  const listEl = document.getElementById('all-users-list');
  const fromSelect = document.getElementById('path-from');
  const toSelect = document.getElementById('path-to');

  try {
    const { users } = await apiRequest('/api/follow/users');
    if (users.length === 0) {
      listEl.innerHTML = '<div class="inline-empty">No users registered in PostgreSQL yet.</div>';
      fromSelect.innerHTML = '<option value="">No users yet</option>';
      toSelect.innerHTML = '<option value="">No users yet</option>';
      return;
    }

    listEl.innerHTML = renderUserRows(users, 'No users registered yet.');
    wireRowFollowButtons(listEl);

    const me = getStoredUser();
    const prevFrom = fromSelect.value;
    const prevTo = toSelect.value;

    const optionsHtml = users
      .map((u) => `<option value="${u.id}">@${escapeHtml(u.username)} (#${u.id})</option>`)
      .join('');

    fromSelect.innerHTML = optionsHtml;
    toSelect.innerHTML = optionsHtml;

    if (prevFrom) {
      fromSelect.value = prevFrom;
    } else if (me) {
      fromSelect.value = String(me.id);
    }

    if (prevTo) {
      toSelect.value = prevTo;
    } else if (users.length > 1) {
      const other = users.find((u) => !me || u.id !== me.id) || users[1];
      toSelect.value = String(other.id);
    }
  } catch (err) {
    listEl.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
  }
}

function initPathFinder() {
  const form = document.getElementById('path-form');
  const resultEl = document.getElementById('path-result');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fromId = document.getElementById('path-from').value;
    const toId = document.getElementById('path-to').value;

    if (!fromId || !toId) {
      resultEl.innerHTML = '<div class="inline-empty" style="margin-top:12px;">Select two registered users first.</div>';
      return;
    }

    try {
      const data = await apiRequest(
        `/api/follow/path?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`
      );
      if (!data.found) {
        resultEl.innerHTML = `<div class="inline-empty" style="margin-top:12px;">${escapeHtml(data.message)}</div>`;
        return;
      }

      const nodesHtml = data.path
        .map(
          (u) =>
            `<a href="/profile.html?id=${u.id}" class="glass-pill">@${escapeHtml(u.username)}</a>`
        )
        .join('<span class="path-arrow">&rarr;</span>');

      resultEl.innerHTML = `
        <div class="path-chain">
          ${nodesHtml}
          <span class="glass-pill" style="margin-left:auto;">${data.hops} hop${data.hops === 1 ? '' : 's'}</span>
        </div>
      `;
    } catch (err) {
      resultEl.innerHTML = `<div class="inline-empty" style="margin-top:12px;">${escapeHtml(err.message)}</div>`;
    }
  });
}

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.dataset.tab;
      renderActiveTab();
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initTabs();
  initPathFinder();
  await Promise.all([loadProfile(), loadSuggestions(), loadAllUsers()]);
});
