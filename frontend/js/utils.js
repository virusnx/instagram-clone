window.Toast = {
  container: null,

  init() {
    this.container = document.createElement('div');
    this.container.className = 'toast-container';
    document.body.appendChild(this.container);
  },

  show(message, type = 'info', duration = 3000) {
    if (!this.container) this.init();
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', info: 'fa-info-circle' };
    el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> ${window.escapeHtml(message)}`;
    this.container.appendChild(el);
    setTimeout(() => {
      el.classList.add('toast--out');
      setTimeout(() => el.remove(), 300);
    }, duration);
  },

  success(msg) { this.show(msg, 'success'); },
  error(msg) { this.show(msg, 'error'); },
  info(msg) { this.show(msg, 'info'); }
};

window.formatTimeAgo = (dateString) => {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now - date) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

window.formatCount = (n) => {
  if (n === null || n === undefined) return '0';
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
};

window.escapeHtml = (str) => {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
};

window.debounce = (fn, ms = 300) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

window.linkify = (text) => {
  if (!text) return '';
  let escaped = window.escapeHtml(text);
  escaped = escaped.replace(/#(\w+)/g, '<a href="/search.html?q=%23$1" class="hashtag" onclick="event.stopPropagation()">#$1</a>');
  escaped = escaped.replace(/@(\w+)/g, '<a href="/profile.html?u=$1" class="hashtag" onclick="event.stopPropagation()">@$1</a>');
  escaped = escaped.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return escaped;
};

window.initNavbar = () => {
  const navPlaceholder = document.getElementById('navbar-placeholder');
  if (!navPlaceholder) return;
  navPlaceholder.innerHTML = `
    <nav class="navbar">
      <div class="navbar__inner">
        <a href="/" class="navbar__logo">Instagram</a>
        <div class="navbar__search">
          <input type="text" placeholder="Search" id="nav-search" autocomplete="off">
        </div>
        <div class="navbar__actions">
          <button class="navbar__action-btn" onclick="window.location.href='/'" title="Home">
            <i class="fas fa-home"></i>
          </button>
          <button class="navbar__action-btn navbar__notif-wrapper" onclick="toggleNotifications(event)" title="Notifications">
            <i class="fas fa-heart"></i>
            <span class="navbar__badge hidden" id="notif-badge">0</span>
          </button>
          <button class="navbar__action-btn" onclick="window.location.href='/messages.html'" title="Messages">
            <i class="fas fa-paper-plane"></i>
          </button>
          <button class="navbar__action-btn" onclick="openCreatePostModal()" title="Create">
            <i class="fas fa-plus-square"></i>
          </button>
          <button class="navbar__action-btn" onclick="window.location.href='/search.html'" title="Explore">
            <i class="fas fa-compass"></i>
          </button>
          <button class="theme-toggle" id="theme-toggle-btn" title="Toggle theme">
            <i class="fas fa-moon"></i>
          </button>
          <div class="navbar__avatar-wrapper" id="navbar-avatar" onclick="toggleAvatarMenu(event)">
            <div class="navbar__avatar">
              <img src="https://ui-avatars.com/api/?name=U&background=ddd&color=666&size=56" alt="avatar">
            </div>
            <div class="navbar__avatar-dropdown hidden" id="avatar-dropdown">
              <a class="navbar__avatar-dropdown-item" href="/profile.html"><i class="fas fa-user"></i> Profile</a>
              <a class="navbar__avatar-dropdown-item" href="/profile.html"><i class="fas fa-bookmark"></i> Saved</a>
              <div class="navbar__avatar-dropdown-divider"></div>
              <a class="navbar__avatar-dropdown-item" href="#" onclick="event.preventDefault(); logoutUser()"><i class="fas fa-sign-out-alt"></i> Log out</a>
            </div>
          </div>
        </div>
      </div>
      <div class="navbar__notif-dropdown hidden" id="notif-dropdown"></div>
    </nav>
    <div class="mobile-nav">
      <i class="fas fa-home mobile-nav__item" onclick="window.location.href='/'"></i>
      <i class="fas fa-search mobile-nav__item" onclick="window.location.href='/search.html'"></i>
      <i class="fas fa-plus-square mobile-nav__item" onclick="openCreatePostModal()"></i>
      <i class="fas fa-paper-plane mobile-nav__item" onclick="window.location.href='/messages.html'"></i>
      <i class="fas fa-user mobile-nav__item" onclick="window.location.href='/profile.html'"></i>
    </div>
  `;

  const searchInput = document.getElementById('nav-search');
  if (searchInput) {
    const searchDropdown = document.createElement('div');
    searchDropdown.className = 'nav-search__dropdown hidden';
    searchInput.parentElement.appendChild(searchDropdown);

    searchInput.addEventListener('input', window.debounce(() => {
      const q = searchInput.value.trim();
      if (q.length < 2) { searchDropdown.classList.add('hidden'); return; }
      window.api.searchUsers(q).then(data => {
        if (!data.results.length) {
          searchDropdown.innerHTML = '<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:13px;">No results</div>';
        } else {
          searchDropdown.innerHTML = data.results.slice(0, 5).map(u => {
            const src = window.mediaUrl(u.profile_picture) || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=36`;
            return '<a class="nav-search__item" href="/profile.html?u=' + u.username + '">' +
              '<img src="' + src + '" class="nav-search__item-avatar">' +
              '<div><div class="nav-search__item-username">' + window.escapeHtml(u.username) + '</div>' +
              '<div class="nav-search__item-name">' + window.escapeHtml(u.display_name || '') + '</div></div></a>';
          }).join('');
        }
        searchDropdown.classList.remove('hidden');
      }).catch(() => {});
    }, 300));

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && searchInput.value.trim()) {
        window.location.href = `/search.html?q=${encodeURIComponent(searchInput.value.trim())}`;
      }
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.navbar__search')) {
        searchDropdown.classList.add('hidden');
      }
    });
  }
};

window.updateNavbarAvatar = () => {
  if (window.currentUser) {
    const img = document.querySelector('#navbar-avatar img');
    if (img) {
      img.src = window.mediaUrl(window.currentUser.profile_picture) || `https://ui-avatars.com/api/?name=${window.currentUser.username}&background=ddd&color=666&size=56`;
    }
  }
};

window.mediaUrl = (file) => {
  if (!file) return '';
  if (file.startsWith('http')) return file;
  const base = window.api && window.api.base ? window.api.base.replace('/api', '') : '';
  return base + '/media/' + file.replace('/media/', '');
};

window.closeModal = (el) => {
  const overlay = el.closest('.modal-overlay');
  if (overlay) {
    overlay.classList.remove('modal-overlay--active');
    setTimeout(() => overlay.remove(), 250);
  }
};

window.toggleAvatarMenu = (event) => {
  event.stopPropagation();
  const dd = document.getElementById('avatar-dropdown');
  if (dd) dd.classList.toggle('hidden');
};

document.addEventListener('click', () => {
  const dd = document.getElementById('avatar-dropdown');
  if (dd && !dd.classList.contains('hidden')) dd.classList.add('hidden');
});

window.logoutUser = async () => {
  try {
    await window.api.logout();
  } catch (e) { /* ignore */ }
  window.location.href = '/login.html';
};

window.initTheme = () => {
  const saved = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);

  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    const icon = btn.querySelector('i');
    if (icon) icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    btn.onclick = () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      if (icon) icon.className = next === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    };
  }
};
