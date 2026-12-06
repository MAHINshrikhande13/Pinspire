// ==========================================================================
// PINSPIRE — SHARED APP SHELL, THEME & SESSION HYDRATION (public/js/app.js)
// ==========================================================================

import { apiRequest, clearSession, getStoredUser, getToken, setSession, showToast } from './api.js';
import { initSearchAutocomplete } from './search.js';

const THEME_KEY = 'pinspire_theme';

/**
 * Initialize light/dark theme from localStorage (defaults to dark for rich glass contrast).
 */
export function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'dark';
  applyTheme(saved);

  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem(THEME_KEY, next);
    });
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const toggleBtn = document.getElementById('theme-toggle');
  if (!toggleBtn) return;

  toggleBtn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  toggleBtn.title = theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
  toggleBtn.innerHTML =
    theme === 'dark'
      ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
      : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
}

/**
 * Hydrates topbar profile avatar and dropdown from real PostgreSQL session (/api/auth/me).
 */
export async function initShell() {
  initTheme();
  initSearchAutocomplete();

  const avatarEl = document.getElementById('topbar-avatar');
  const triggerBtn = document.getElementById('profile-trigger');
  const dropdown = document.getElementById('profile-dropdown');

  let user = getStoredUser();
  if (getToken()) {
    try {
      const data = await apiRequest('/api/auth/me');
      user = data.user;
      setSession(getToken(), user);
    } catch {
      user = null;
    }
  } else {
    user = null;
  }

  renderProfileUI(user, avatarEl, dropdown);

  if (triggerBtn && dropdown) {
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target) && !triggerBtn.contains(e.target)) {
        dropdown.classList.remove('open');
      }
    });
  }

  // Wire interactive Notifications Drawer & Settings Modal across all pages
  initNotificationsDrawer();
  initSettingsModal();

  // Fallback for any remaining placeholder buttons
  document.querySelectorAll('[data-phase-notice]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showToast(btn.getAttribute('data-phase-notice'), 'info');
    });
  });
}

function initNotificationsDrawer() {
  const notifBtn = document.querySelector('[data-tooltip="Notifications"]');
  if (!notifBtn) return;

  const drawer = document.createElement('aside');
  drawer.className = 'notification-drawer glass-dropdown';
  drawer.id = 'notification-drawer';
  drawer.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <strong style="font-size:1rem;">Notifications</strong>
      <button type="button" id="close-notif-drawer" class="icon-circle-btn" style="width:32px;height:32px;" aria-label="Close">&times;</button>
    </div>
    <div id="notif-drawer-body">
      <div class="inline-empty">Loading real activity...</div>
    </div>
  `;
  document.body.appendChild(drawer);

  drawer.querySelector('#close-notif-drawer').addEventListener('click', () => {
    drawer.classList.remove('open');
  });

  notifBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const willOpen = !drawer.classList.contains('open');
    drawer.classList.toggle('open', willOpen);
    if (!willOpen) return;

    const body = drawer.querySelector('#notif-drawer-body');
    if (!getToken()) {
      body.innerHTML =
        '<div class="inline-empty">Log in to see real followers and pin activity.</div>';
      return;
    }

    try {
      const data = await apiRequest('/api/follow/activity');
      const items = [];
      for (const f of data.followers || []) {
        items.push(
          `<a href="/profile.html?id=${f.id}" class="notif-item"><strong>@${escapeHtml(f.username)}</strong> started following you</a>`
        );
      }
      for (const p of data.pinActivity || []) {
        items.push(
          `<a href="/pin.html?id=${p.id}" class="notif-item"><strong>${escapeHtml(p.title)}</strong> has ${p.likes_count} like${p.likes_count === 1 ? '' : 's'} &amp; ${p.saves_count} save${p.saves_count === 1 ? '' : 's'}</a>`
        );
      }
      body.innerHTML =
        items.length > 0
          ? items.join('')
          : '<div class="inline-empty">No activity yet. Follow users or create pins!</div>';
    } catch (err) {
      body.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
    }
  });

  document.addEventListener('click', (e) => {
    if (!drawer.contains(e.target) && !notifBtn.contains(e.target)) {
      drawer.classList.remove('open');
    }
  });
}

function initSettingsModal() {
  const settingsBtn = document.querySelector('[data-tooltip="Settings"]');
  if (!settingsBtn) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'settings-modal';
  backdrop.innerHTML = `
    <div class="save-modal-box glass-modal" role="dialog" aria-modal="true">
      <div class="modal-top">
        <h2 style="font-family:'Poppins',sans-serif;font-size:1.2rem;">Settings</h2>
        <button type="button" id="close-settings-modal" class="icon-circle-btn" aria-label="Close">&times;</button>
      </div>
      <div class="settings-row">
        <div>
          <strong>Appearance Theme</strong>
          <div style="font-size:0.78rem;color:var(--text-muted);">Switch between Dark &amp; Light glassmorphism</div>
        </div>
        <button type="button" id="settings-theme-btn" class="glass-btn mini-btn">Toggle Theme</button>
      </div>
      <div class="settings-row">
        <div>
          <strong>Data Structures Lab</strong>
          <div style="font-size:0.78rem;color:var(--text-muted);">Inspect live Graph, Heap, Linked List &amp; Trie</div>
        </div>
        <a href="/dslab.html" class="glass-btn-red mini-btn">Open DS Lab</a>
      </div>
      <div class="settings-row">
        <div>
          <strong>Profile &amp; Bio</strong>
          <div style="font-size:0.78rem;color:var(--text-muted);">Manage your real PostgreSQL profile</div>
        </div>
        <a href="/profile.html" class="glass-btn mini-btn">Profile</a>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.remove('open');
  });
  backdrop.querySelector('#close-settings-modal').addEventListener('click', () => {
    backdrop.classList.remove('open');
  });
  backdrop.querySelector('#settings-theme-btn').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  });

  settingsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    backdrop.classList.add('open');
  });
}

function renderProfileUI(user, avatarEl, dropdown) {
  if (!avatarEl || !dropdown) return;

  if (user) {
    if (user.avatar) {
      avatarEl.innerHTML = `<img src="${user.avatar}" alt="${escapeHtml(user.username)}">`;
    } else {
      avatarEl.textContent = user.username.charAt(0).toUpperCase();
    }

    dropdown.innerHTML = `
      <div class="dropdown-header">
        <div class="name">@${escapeHtml(user.username)}</div>
        <div class="email">${escapeHtml(user.email)}</div>
      </div>
      <a class="dropdown-item" href="/index.html">Home Feed</a>
      <a class="dropdown-item" href="/create.html">Create Pin</a>
      <a class="dropdown-item" href="/profile.html">My Profile &amp; Graph</a>
      <a class="dropdown-item" href="/dslab.html">DS Lab</a>
      <button class="dropdown-item danger" type="button" id="dd-logout">Log out</button>
    `;

    const logoutBtn = document.getElementById('dd-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        clearSession();
        showToast('Logged out successfully.', 'success');
        window.location.href = '/login.html';
      });
    }
  } else {
    avatarEl.textContent = '?';
    dropdown.innerHTML = `
      <div class="dropdown-header">
        <div class="name">Guest</div>
        <div class="email">Not signed in</div>
      </div>
      <a class="dropdown-item" href="/login.html">Log In</a>
      <a class="dropdown-item" href="/signup.html">Create Account</a>
    `;
  }
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Auto-boot on pages with topbar/shell, or just theme on auth pages
document.addEventListener('DOMContentLoaded', async () => {
  if (document.getElementById('profile-trigger')) {
    await initShell();
    await loadHomeStats();
  } else {
    initTheme();
  }
});

async function loadHomeStats() {
  const statsContainer = document.getElementById('db-stats-row');
  const heroAuthActions = document.getElementById('hero-auth-actions');
  if (!statsContainer) return;

  try {
    const { stats } = await apiRequest('/api/auth/stats');
    statsContainer.innerHTML = `
      <span class="glass-pill">Users: <strong>${stats.users}</strong></span>
      <span class="glass-pill">Pins: <strong>${stats.pins}</strong></span>
      <span class="glass-pill">Boards: <strong>${stats.boards}</strong></span>
      <span class="glass-pill">Follows: <strong>${stats.follows}</strong></span>
    `;
  } catch {
    statsContainer.innerHTML = `<span class="glass-pill">DB status: check PostgreSQL connection</span>`;
  }

  const user = getStoredUser();
  if (heroAuthActions) {
    if (user && getToken()) {
      heroAuthActions.innerHTML = `
        <span class="glass-pill">Signed in as <strong>@${escapeHtml(user.username)}</strong></span>
      `;
    } else {
      heroAuthActions.innerHTML = `
        <a href="/signup.html" class="glass-btn-red">Sign Up</a>
        <a href="/login.html" class="glass-btn">Log In</a>
      `;
    }
  }
}
