(function () {
  const params = new URLSearchParams(window.location.search);
  const query = params.get('q') ? params.get('q').trim() : '';

  const searchInput = document.querySelector('.search-input');
  const searchHeading = document.getElementById('searchHeading');
  const searchSummary = document.getElementById('searchSummary');
  const usersResultSection = document.getElementById('usersResultSection');
  const usersResultList = document.getElementById('usersResultList');
  const pinsResultGrid = document.getElementById('pinsResultGrid');
  const emptySearchState = document.getElementById('emptySearchState');

  if (searchInput && query) {
    searchInput.value = query;
  }

  async function runSearch() {
    if (!query) return;

    searchHeading.textContent = `Results for "${query}"`;
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      credentials: 'same-origin'
    });
    if (!res.ok) return;

    const data = await res.json();
    const { pins, users } = data;

    searchSummary.textContent = `Found ${pins.length} pin${pins.length === 1 ? '' : 's'} and ${users.length} user${users.length === 1 ? '' : 's'}.`;

    if (pins.length === 0 && users.length === 0) {
      emptySearchState.style.display = 'block';
      usersResultSection.style.display = 'none';
      pinsResultGrid.innerHTML = '';
      return;
    }

    emptySearchState.style.display = 'none';

    if (users.length > 0) {
      usersResultSection.style.display = 'block';
      usersResultList.innerHTML = '';
      users.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'user-row';
        row.innerHTML = `
          <div class="user-row-left">
            <div class="avatar-circle">${u.username.charAt(0).toUpperCase()}</div>
            <div>
              <a class="user-row-link" href="/profile.html?id=${u.id}">@${u.username}</a>
              <div class="user-row-sub">${u.bio || 'PINSPIRE Member'}</div>
            </div>
          </div>
          <a class="btn-pill btn-pill--glass" href="/profile.html?id=${u.id}" style="text-decoration: none;">View Profile</a>
        `;
        usersResultList.appendChild(row);
      });
    } else {
      usersResultSection.style.display = 'none';
    }

    pinsResultGrid.innerHTML = '';
    pins.forEach((pin) => {
      const card = document.createElement('article');
      card.className = 'pin-card glass-panel';
      card.innerHTML = `
        <div class="pin-media" onclick="window.location.href='/pin.html?id=${pin.id}'">
          <img src="${pin.image_path}" alt="${pin.title}" loading="lazy" />
        </div>
        <div class="pin-body">
          <a class="pin-title" href="/pin.html?id=${pin.id}">${pin.title}</a>
          <a class="pin-creator" href="/profile.html?id=${pin.user_id}">
            <div class="avatar-circle avatar-circle--xs">${pin.username.charAt(0).toUpperCase()}</div>
            <span>@${pin.username}</span>
          </a>
        </div>
      `;
      pinsResultGrid.appendChild(card);
    });
  }

  runSearch();
})();
