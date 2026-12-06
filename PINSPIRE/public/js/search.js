// ==========================================================================
// PINSPIRE — GLOBAL TRIE SEARCH AUTOCOMPLETE (public/js/search.js)
// ==========================================================================

import { apiRequest } from './api.js';
import { escapeHtml } from './app.js';

function highlightPrefix(term, prefix) {
  const safeTerm = escapeHtml(term);
  const cleanPrefix = prefix.trim();
  if (!cleanPrefix) return safeTerm;

  if (term.toLowerCase().startsWith(cleanPrefix.toLowerCase())) {
    const matched = escapeHtml(term.slice(0, cleanPrefix.length));
    const rest = escapeHtml(term.slice(cleanPrefix.length));
    return `<mark class="trie-match">${matched}</mark>${rest}`;
  }
  return safeTerm;
}

function getSuggestionHref(item) {
  if (item.type === 'user' && item.id) {
    return `/profile.html?id=${item.id}`;
  }
  if (item.type === 'pin' && item.id) {
    return `/pin.html?id=${item.id}`;
  }
  if (item.type === 'board' && item.id) {
    return `/board.html?id=${item.id}`;
  }
  return `/explore.html?q=${encodeURIComponent(item.term)}`;
}

export function initSearchAutocomplete() {
  const input = document.getElementById('global-search');
  if (!input) return;

  const searchBox = input.closest('.search-box');
  if (!searchBox) return;

  // Populate search input if on explore.html?q=...
  const urlQ = new URLSearchParams(window.location.search).get('q');
  if (urlQ && !input.value) {
    input.value = urlQ;
  }

  const dropdown = document.createElement('div');
  dropdown.className = 'search-suggest-dropdown glass-dropdown';
  dropdown.id = 'search-suggest-dropdown';
  dropdown.setAttribute('role', 'listbox');
  searchBox.appendChild(dropdown);

  let debounceTimer = null;
  let activeIndex = -1;
  let currentSuggestions = [];

  function closeDropdown() {
    dropdown.classList.remove('open');
    activeIndex = -1;
  }

  function renderSuggestions(query, data) {
    currentSuggestions = data.suggestions || [];
    activeIndex = -1;

    if (!query) {
      closeDropdown();
      return;
    }

    if (currentSuggestions.length === 0) {
      dropdown.innerHTML = `
        <div class="suggest-meta-bar">
          <span>Trie Prefix Lookup · ${data.wordCount} indexed terms</span>
          <span>${data.elapsedMs} ms</span>
        </div>
        <a href="/explore.html?q=${encodeURIComponent(query)}" class="suggest-item">
          <span class="suggest-term">Search all DB records for "<strong>${escapeHtml(query)}</strong>"</span>
          <span class="suggest-type-badge">Enter</span>
        </a>
      `;
      dropdown.classList.add('open');
      return;
    }

    dropdown.innerHTML = `
      <div class="suggest-meta-bar">
        <span>Trie Autocomplete · O(P + K)</span>
        <span>${data.elapsedMs} ms</span>
      </div>
      ${currentSuggestions
        .map(
          (item, idx) => `
          <a href="${getSuggestionHref(item)}" class="suggest-item" data-index="${idx}" role="option">
            <span class="suggest-term">${highlightPrefix(item.term, query)}</span>
            <span class="suggest-type-badge">${escapeHtml(item.type)}</span>
          </a>
        `
        )
        .join('')}
    `;
    dropdown.classList.add('open');
  }

  input.addEventListener('input', () => {
    const query = input.value.trim();
    clearTimeout(debounceTimer);

    if (!query) {
      closeDropdown();
      return;
    }

    debounceTimer = setTimeout(async () => {
      try {
        const data = await apiRequest(`/api/search/suggest?q=${encodeURIComponent(query)}&limit=8`);
        renderSuggestions(query, data);
      } catch {
        closeDropdown();
      }
    }, 180);
  });

  input.addEventListener('keydown', (e) => {
    const items = dropdown.querySelectorAll('.suggest-item');

    if (e.key === 'ArrowDown' && items.length > 0) {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % items.length;
      items.forEach((el, i) => el.classList.toggle('active', i === activeIndex));
    } else if (e.key === 'ArrowUp' && items.length > 0) {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('active', i === activeIndex));
    } else if (e.key === 'Escape') {
      closeDropdown();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && items[activeIndex]) {
        window.location.href = items[activeIndex].getAttribute('href');
        return;
      }
      const q = input.value.trim();
      window.location.href = q ? `/explore.html?q=${encodeURIComponent(q)}` : '/explore.html';
    }
  });

  document.addEventListener('click', (e) => {
    if (!searchBox.contains(e.target)) {
      closeDropdown();
    }
  });
}
