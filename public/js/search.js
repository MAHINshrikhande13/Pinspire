(function () {
  const searchInput = document.querySelector('.search-input');
  const searchBox = document.querySelector('.search-box');
  if (!searchInput || !searchBox) return;

  const dropdown = document.createElement('div');
  dropdown.className = 'search-suggestions';
  dropdown.setAttribute('role', 'listbox');
  searchBox.appendChild(dropdown);

  let debounceTimer = null;
  let suggestions = [];
  let activeIndex = -1;
  const RECENT_KEY = 'pinspire_recent_searches';

  function getRecentSearches() {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveRecentSearch(term) {
    if (!term) return;
    const list = getRecentSearches().filter((t) => t.toLowerCase() !== term.toLowerCase());
    list.unshift(term);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
  }

  function renderRecentSearches() {
    const recent = getRecentSearches();
    if (recent.length === 0) {
      closeDropdown();
      return;
    }
    suggestions = recent.map((term) => ({ term, type: 'recent' }));
    activeIndex = -1;
    dropdown.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'recent-header';
    header.innerHTML = '<span>Recent Searches</span>';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'recent-clear-btn';
    clearBtn.textContent = 'Clear all';
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.removeItem(RECENT_KEY);
      closeDropdown();
    });
    header.appendChild(clearBtn);
    dropdown.appendChild(header);

    suggestions.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggest-item';
      btn.innerHTML = `<span>🔍 ${item.term}</span><span class="suggest-type">→</span>`;
      btn.addEventListener('click', () => navigateToResult(item));
      btn.addEventListener('mouseenter', () => {
        activeIndex = index;
        updateActiveHighlight();
      });
      dropdown.appendChild(btn);
    });

    dropdown.classList.add('is-open');
  }

  function closeDropdown() {
    dropdown.classList.remove('is-open');
    activeIndex = -1;
  }

  function navigateToResult(item) {
    if (item && item.type === 'user' && item.refId) {
      saveRecentSearch(item.term);
      window.location.href = `/profile.html?id=${item.refId}`;
      return;
    }
    if (item && item.type === 'board' && item.refId) {
      saveRecentSearch(item.term);
      window.location.href = `/board.html?id=${item.refId}`;
      return;
    }
    const q = item ? item.term : searchInput.value.trim();
    if (q) {
      saveRecentSearch(q);
      window.location.href = `/explore.html?q=${encodeURIComponent(q)}`;
    }
  }

  function renderSuggestions(items) {
    suggestions = items || [];
    activeIndex = -1;
    dropdown.innerHTML = '';

    if (suggestions.length === 0) {
      closeDropdown();
      return;
    }

    suggestions.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggest-item';
      btn.setAttribute('role', 'option');

      const label = document.createElement('span');
      label.textContent = item.term;

      const badge = document.createElement('span');
      badge.className = 'suggest-type';
      badge.textContent = item.type;

      btn.appendChild(label);
      btn.appendChild(badge);

      btn.addEventListener('click', () => navigateToResult(item));
      btn.addEventListener('mouseenter', () => {
        activeIndex = index;
        updateActiveHighlight();
      });

      dropdown.appendChild(btn);
    });

    dropdown.classList.add('is-open');
  }

  function updateActiveHighlight() {
    const items = dropdown.querySelectorAll('.suggest-item');
    items.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === activeIndex);
    });
  }

  async function fetchSuggestions(prefix) {
    if (!prefix) {
      closeDropdown();
      return;
    }
    try {
      const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(prefix)}`, {
        credentials: 'same-origin'
      });
      if (!res.ok) return;
      const data = await res.json();
      renderSuggestions(data.suggestions);
    } catch (err) {
      console.error('Autocomplete error:', err);
    }
  }

  searchInput.addEventListener('focus', () => {
    if (!searchInput.value.trim()) {
      renderRecentSearches();
    }
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const value = searchInput.value.trim();
    if (!value) {
      renderRecentSearches();
      return;
    }
    debounceTimer = setTimeout(() => fetchSuggestions(value), 200);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      if (!dropdown.classList.contains('is-open') || suggestions.length === 0) return;
      e.preventDefault();
      activeIndex = (activeIndex + 1) % suggestions.length;
      updateActiveHighlight();
    } else if (e.key === 'ArrowUp') {
      if (!dropdown.classList.contains('is-open') || suggestions.length === 0) return;
      e.preventDefault();
      activeIndex = (activeIndex - 1 + suggestions.length) % suggestions.length;
      updateActiveHighlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        navigateToResult(suggestions[activeIndex]);
      } else {
        navigateToResult(null);
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  document.addEventListener('click', (e) => {
    if (!searchBox.contains(e.target)) {
      closeDropdown();
    }
  });
})();
