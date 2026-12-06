(function () {
  const profileTrigger = document.getElementById('profileTrigger');
  const profileDropdown = document.getElementById('profileDropdown');
  const logoutBtn = document.getElementById('logoutBtn');
  const themeToggle = document.getElementById('themeToggle');

  const feedContainer = document.getElementById('feedContainer');
  const emptyFeedState = document.getElementById('emptyFeedState');
  const dsModeToggle = document.getElementById('dsModeToggle');
  const loadMoreWrap = document.getElementById('loadMoreWrap');
  const loadMoreBtn = document.getElementById('loadMoreBtn');

  let currentPage = 1;
  const PAGE_LIMIT = 20;

  // Apply saved theme
  const savedTheme = localStorage.getItem('pinspire_theme') || 'light';
  const themeLightBtn = document.getElementById('themeLightBtn');
  const themeDarkBtn = document.getElementById('themeDarkBtn');

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pinspire_theme', theme);
    if (themeLightBtn && themeDarkBtn) {
      themeLightBtn.classList.toggle('is-active', theme === 'light');
      themeDarkBtn.classList.toggle('is-active', theme === 'dark');
    }
  }

  applyTheme(savedTheme);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }
  if (themeLightBtn) themeLightBtn.addEventListener('click', () => applyTheme('light'));
  if (themeDarkBtn) themeDarkBtn.addEventListener('click', () => applyTheme('dark'));

  const dsLabPromoCard = document.getElementById('dsLabPromoCard');
  const closeDsPromo = document.getElementById('closeDsPromo');
  if (dsLabPromoCard && localStorage.getItem('pinspire_hide_dslab_promo') === '1') {
    dsLabPromoCard.style.display = 'none';
  }
  if (closeDsPromo && dsLabPromoCard) {
    closeDsPromo.addEventListener('click', () => {
      dsLabPromoCard.style.display = 'none';
      localStorage.setItem('pinspire_hide_dslab_promo', '1');
    });
  }

  // Toggle profile dropdown
  if (profileTrigger && profileDropdown) {
    profileTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = profileDropdown.classList.toggle('is-open');
      profileTrigger.setAttribute('aria-expanded', String(isOpen));
    });

    document.addEventListener('click', () => {
      profileDropdown.classList.remove('is-open');
      profileTrigger.setAttribute('aria-expanded', 'false');
    });
  }

  // DS Mode toggle on Home Feed
  if (dsModeToggle && feedContainer) {
    dsModeToggle.addEventListener('change', () => {
      feedContainer.classList.toggle('ds-mode-on', dsModeToggle.checked);
    });
  }

  function createPinCard(pin) {
    const card = document.createElement('article');
    card.className = 'pin-card';

    const media = document.createElement('div');
    media.className = 'pin-media';
    media.addEventListener('click', () => {
      window.location.href = `/pin.html?id=${pin.id}`;
    });

    const dsBadge = document.createElement('div');
    dsBadge.className = 'pin-ds-badge';
    dsBadge.title = `Saves: ${pin.scoreBreakdown.saves} | Likes: ${pin.scoreBreakdown.likes} | Fresh: ${pin.scoreBreakdown.freshness} | Follow: ${pin.scoreBreakdown.followedOwner}`;
    dsBadge.textContent = `Score: ${pin.score}`;

    const likeBtn = document.createElement('button');
    likeBtn.className = `pin-like-float${pin.is_liked ? ' is-liked' : ''}`;
    likeBtn.innerHTML = `♥ <span>${pin.likes_count}</span>`;
    likeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const res = await fetch(`/api/pins/${pin.id}/like`, {
        method: 'POST',
        credentials: 'same-origin'
      });
      if (!res.ok) return;
      const data = await res.json();
      likeBtn.className = `pin-like-float${data.liked ? ' is-liked' : ''}`;
      likeBtn.querySelector('span').textContent = data.likes_count;
    });

    const hoverActions = document.createElement('div');
    hoverActions.className = 'pin-hover-actions';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn-pill btn-pill--red';
    saveBtn.style.padding = '7px 14px';
    saveBtn.style.fontSize = '0.8rem';
    saveBtn.textContent = 'Save';
    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.location.href = `/pin.html?id=${pin.id}`;
    });

    const dotBtn = document.createElement('button');
    dotBtn.className = 'pin-dot-btn';
    dotBtn.title = 'View Pin Details';
    dotBtn.textContent = '•••';
    dotBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.location.href = `/pin.html?id=${pin.id}`;
    });

    hoverActions.appendChild(saveBtn);
    hoverActions.appendChild(dotBtn);

    const img = document.createElement('img');
    img.src = pin.image_path;
    img.alt = pin.title;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      media.classList.add('is-broken');
      img.style.display = 'none';
    });

    const bottomGrad = document.createElement('div');
    bottomGrad.className = 'pin-bottom-gradient';

    const titleLink = document.createElement('a');
    titleLink.className = 'pin-bottom-title';
    titleLink.href = `/pin.html?id=${pin.id}`;
    titleLink.textContent = pin.title;
    titleLink.addEventListener('click', (e) => e.stopPropagation());

    const creatorLink = document.createElement('a');
    creatorLink.className = 'pin-bottom-creator';
    creatorLink.href = `/profile.html?id=${pin.user_id}`;
    creatorLink.addEventListener('click', (e) => e.stopPropagation());

    const creatorAvatar = document.createElement('div');
    creatorAvatar.className = 'avatar-circle avatar-circle--xs';
    creatorAvatar.textContent = pin.username.charAt(0).toUpperCase();

    const creatorName = document.createElement('span');
    creatorName.textContent = pin.username;

    creatorLink.appendChild(creatorAvatar);
    creatorLink.appendChild(creatorName);

    bottomGrad.appendChild(titleLink);
    bottomGrad.appendChild(creatorLink);

    media.appendChild(dsBadge);
    media.appendChild(likeBtn);
    media.appendChild(hoverActions);
    media.appendChild(img);
    media.appendChild(bottomGrad);

    card.appendChild(media);
    return card;
  }

  async function loadFeed(page = 1) {
    if (!feedContainer) return;
    const res = await fetch(`/api/feed?page=${page}&limit=${PAGE_LIMIT}`, {
      credentials: 'same-origin'
    });
    if (!res.ok) return;

    const data = await res.json();
    if (page === 1) {
      feedContainer.innerHTML = '';
    }

    if (data.total === 0 && page === 1) {
      emptyFeedState.style.display = 'block';
      loadMoreWrap.style.display = 'none';
      return;
    }

    emptyFeedState.style.display = 'none';
    data.pins.forEach((pin) => {
      feedContainer.appendChild(createPinCard(pin));
    });

    loadMoreWrap.style.display = data.hasMore ? 'block' : 'none';
  }

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      currentPage += 1;
      loadFeed(currentPage);
    });
  }

  // Verify authentication on protected pages
  async function checkSession() {
    try {
      const res = await fetch('/api/auth/me', {
        method: 'GET',
        credentials: 'same-origin'
      });

      if (!res.ok) {
        window.location.href = '/login.html';
        return;
      }

      const data = await res.json();
      const user = data.user;

      const initialsEl = document.getElementById('avatarInitials');
      const headerUserEl = document.getElementById('headerUsername');
      const dropUserEl = document.getElementById('dropdownUsername');
      const dropEmailEl = document.getElementById('dropdownEmail');

      if (initialsEl && user.username) {
        initialsEl.textContent = user.username.charAt(0).toUpperCase();
      }
      if (headerUserEl) headerUserEl.textContent = user.username;
      if (dropUserEl) dropUserEl.textContent = user.username;
      if (dropEmailEl) dropEmailEl.textContent = user.email;

      if (feedContainer) {
        loadFeed(1);
      }
    } catch (err) {
      console.error('Session check failed:', err);
      window.location.href = '/login.html';
    }
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin'
        });
      } finally {
        window.location.href = '/login.html';
      }
    });
  }

  checkSession();
})();
