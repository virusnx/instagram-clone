let searchActiveTab = 'users';

document.addEventListener('DOMContentLoaded', () => {
  window.initNavbar();
  window.initTheme();

  const searchInput = document.getElementById('search-input');
  if (!searchInput) return;

  searchInput.addEventListener('input', window.debounce((e) => {
    const val = e.target.value.trim();
    document.getElementById('search-clear').classList.toggle('search-page__bar-clear--visible', val.length > 0);
    if (val.length >= 2) {
      performSearch(val);
    } else if (val.length === 0) {
      showDefault();
    }
  }, 300));

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      performSearch(e.target.value.trim());
    }
  });

  const checkAuth = setInterval(() => {
    if (window.authReady) {
      clearInterval(checkAuth);
      const params = new URLSearchParams(window.location.search);
      const query = params.get('q');
      if (query) {
        searchInput.value = query;
        performSearch(query);
      }
      loadExploreFeed();
      loadSuggestedAccounts();
    }
  }, 50);
});

function clearSearch() {
  document.getElementById('search-input').value = '';
  document.getElementById('search-clear').classList.remove('search-page__bar-clear--visible');
  showDefault();
}

function showDefault() {
  document.getElementById('search-default').classList.remove('hidden');
  document.getElementById('search-results').classList.add('hidden');
}

function showResults() {
  document.getElementById('search-default').classList.add('hidden');
  document.getElementById('search-results').classList.remove('hidden');
}

async function performSearch(query) {
  showResults();
  const resultsContainer = document.getElementById('search-results');
  resultsContainer.innerHTML = `
    <div class="search-tabs">
      <div class="search-tab search-tab--active" onclick="switchSearchTab('users')">Users</div>
      <div class="search-tab" onclick="switchSearchTab('posts')">Posts</div>
      <div class="search-tab" onclick="switchSearchTab('hashtags')">Hashtags</div>
    </div>
    <div id="search-tab-content">
      <div class="page-spinner"><div class="page-spinner__icon"></div></div>
    </div>
  `;
  searchActiveTab = 'users';
  loadSearchTab(query);
}

function switchSearchTab(tab) {
  searchActiveTab = tab;
  document.querySelectorAll('.search-tab').forEach(el => el.classList.remove('search-tab--active'));
  document.querySelectorAll('.search-tab')[tab === 'users' ? 0 : tab === 'posts' ? 1 : 2].classList.add('search-tab--active');
  const query = document.getElementById('search-input').value.trim();
  loadSearchTab(query);
}

async function loadSearchTab(query) {
  const content = document.getElementById('search-tab-content');
  if (!content) return;

  try {
    if (searchActiveTab === 'users') {
      const data = await window.api.searchUsers(query);
      if (!data.results.length) {
        content.innerHTML = '<div class="empty-state"><div class="empty-state__icon"><i class="fas fa-user-slash"></i></div><div class="empty-state__title">No users found</div></div>';
        return;
      }
      content.innerHTML = data.results.map(u => {
        const avatarSrc = window.mediaUrl(u.profile_picture) || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=44`;
        return `
          <div class="search-user-item">
            <div class="search-user-item__avatar" onclick="window.location.href='/profile.html?u=${u.username}'">
              <img src="${avatarSrc}" alt="">
            </div>
            <div class="search-user-item__info">
              <div class="search-user-item__username" onclick="window.location.href='/profile.html?u=${u.username}'">${window.escapeHtml(u.username)}</div>
              <div class="search-user-item__name">${window.escapeHtml(u.display_name || '')}</div>
            </div>
            <button class="btn btn--small ${u.is_following ? 'btn--secondary' : 'btn--primary'}" onclick="searchFollowUser('${u.username}', this)">${u.is_following ? 'Following' : 'Follow'}</button>
          </div>
        `;
      }).join('');
    } else if (searchActiveTab === 'posts') {
      const data = await window.api.searchPosts(query);
      if (!data.results.length) {
        content.innerHTML = '<div class="empty-state"><div class="empty-state__icon"><i class="fas fa-image"></i></div><div class="empty-state__title">No posts found</div></div>';
        return;
      }
      content.innerHTML = `<div class="explore-grid">${data.results.map(p => {
        const media = p.media && p.media[0];
        if (!media) return '';
        const src = window.mediaUrl(media.file);
        return `
          <div class="explore-grid__item" onclick="openPostDetail(${p.id})">
            <img src="${src}" alt="" loading="lazy">
            <div class="explore-grid__item-overlay">
              <div class="explore-grid__item-stat"><i class="fas fa-heart"></i> ${window.formatCount(p.likes_count)}</div>
              <div class="explore-grid__item-stat"><i class="fas fa-comment"></i> ${window.formatCount(p.comments_count)}</div>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    } else if (searchActiveTab === 'hashtags') {
      const data = await window.api.searchHashtags(query);
      if (!data.results.length) {
        content.innerHTML = '<div class="empty-state"><div class="empty-state__icon"><i class="fas fa-hashtag"></i></div><div class="empty-state__title">No hashtags found</div></div>';
        return;
      }
      content.innerHTML = data.results.map(h => `
        <div class="search-user-item">
          <div class="search-user-item__info">
            <div class="search-user-item__username" style="color:var(--accent);">#${window.escapeHtml(h.name)}</div>
            <div class="search-user-item__name">${window.formatCount(h.posts_count)} posts</div>
          </div>
        </div>
      `).join('');
    }
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  }
}

async function searchFollowUser(username, btn) {
  try {
    if (btn.textContent === 'Following') {
      await window.api.unfollowUser(username);
      btn.textContent = 'Follow';
      btn.className = 'btn btn--small btn--primary';
    } else {
      await window.api.followUser(username);
      btn.textContent = 'Following';
      btn.className = 'btn btn--small btn--secondary';
    }
  } catch (err) {
    Toast.error(err.message);
  }
}

async function loadExploreFeed() {
  const container = document.getElementById('explore-grid-container');
  if (!container) return;

  try {
    const data = await window.api.getExploreFeed();
    if (!data.results.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <div class="search-tabs" style="border:none;">
        <div class="search-tab search-tab--active" style="cursor:default;">Explore</div>
      </div>
      <div class="explore-grid">
        ${data.results.map(p => {
          const media = p.media && p.media[0];
          if (!media) return '';
          const src = window.mediaUrl(media.file);
          return `
            <div class="explore-grid__item" onclick="openPostDetail(${p.id})">
              <img src="${src}" alt="" loading="lazy">
              <div class="explore-grid__item-overlay">
                <div class="explore-grid__item-stat"><i class="fas fa-heart"></i> ${window.formatCount(p.likes_count)}</div>
                <div class="explore-grid__item-stat"><i class="fas fa-comment"></i> ${window.formatCount(p.comments_count)}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } catch (err) {
    console.warn('Failed to load explore feed:', err.message);
  }
}

async function loadSuggestedAccounts() {
  const container = document.getElementById('suggested-accounts');
  if (!container) return;

  try {
    const data = await window.api.getSuggestedUsers();
    if (!data.results.length) return;

    container.innerHTML = `
      <div class="search-tabs" style="border:none;">
        <div class="search-tab search-tab--active" style="cursor:default;">Suggested Accounts</div>
      </div>
      ${data.results.slice(0, 6).map(u => {
        const avatarSrc = window.mediaUrl(u.profile_picture) || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=44`;
        return `
          <div class="search-user-item">
            <div class="search-user-item__avatar" onclick="window.location.href='/profile.html?u=${u.username}'">
              <img src="${avatarSrc}" alt="">
            </div>
            <div class="search-user-item__info">
              <div class="search-user-item__username" onclick="window.location.href='/profile.html?u=${u.username}'">${window.escapeHtml(u.username)}</div>
              <div class="search-user-item__name">${window.escapeHtml(u.display_name || 'Popular')}</div>
            </div>
            <button class="btn btn--small btn--primary" onclick="searchFollowUser('${u.username}', this)">Follow</button>
          </div>
        `;
      }).join('')}
    `;
  } catch (err) {
    console.warn('Failed to load suggestions:', err.message);
  }
}

window.openPostDetail = function(postId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content post-detail">
      <div class="post-detail__media" id="explore-detail-media">
        <div class="page-spinner"><div class="page-spinner__icon"></div></div>
      </div>
      <div class="post-detail__info" style="max-height:90vh;overflow-y:auto;">
        <div class="post-detail__header" id="explore-detail-header"></div>
        <div class="post-detail__comments" id="explore-detail-comments"></div>
        <div class="post-detail__actions" id="explore-detail-actions"></div>
        <div class="post-detail__likes" id="explore-detail-likes"></div>
        <div class="post-detail__time" id="explore-detail-time"></div>
      </div>
      <button class="modal-close" style="position:absolute;top:12px;right:12px;z-index:20;background:rgba(0,0,0,0.5);color:#fff;border-radius:50%;" onclick="closeExploreModal(this)"><i class="fas fa-times"></i></button>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  window.api.getPost(postId).then(async post => {
    const media = post.media && post.media[0];
    const mediaEl = document.getElementById('explore-detail-media');
    if (media && mediaEl) {
      const src = window.mediaUrl(media.file);
      const isVideo = /\.(mp4|mov|avi|mkv)$/i.test(media.file);
      mediaEl.innerHTML = isVideo ? `<video src="${src}" controls></video>` : `<img src="${src}" alt="">`;
    }

    const avatarSrc = window.mediaUrl(post.user.profile_picture) || `https://ui-avatars.com/api/?name=${post.user.username}&background=ddd&color=666&size=36`;
    const headerEl = document.getElementById('explore-detail-header');
    if (headerEl) {
      headerEl.innerHTML = `
        <div class="post-detail__avatar" onclick="window.location.href='/profile.html?u=${post.user.username}'">
          <img src="${avatarSrc}" alt="">
        </div>
        <div class="post-detail__username" onclick="window.location.href='/profile.html?u=${post.user.username}'">${window.escapeHtml(post.user.username)}</div>
        <button class="post-card__options"><i class="fas fa-ellipsis-h"></i></button>
      `;
    }

    const actionsEl = document.getElementById('explore-detail-actions');
    if (actionsEl) {
      actionsEl.innerHTML = `
        <span class="post-detail__action-btn ${post.is_liked ? 'liked' : ''}" onclick="toggleExploreLike(${postId}, this)"><i class="${post.is_liked ? 'fas' : 'far'} fa-heart"></i></span>
        <span class="post-detail__action-btn"><i class="far fa-comment"></i></span>
        <span style="flex:1;"></span>
        <span class="post-detail__action-btn ${post.is_saved ? 'saved' : ''}" onclick="toggleExploreSave(${postId}, this)"><i class="${post.is_saved ? 'fas' : 'far'} fa-bookmark"></i></span>
      `;
    }

    const likesEl = document.getElementById('explore-detail-likes');
    if (likesEl) likesEl.textContent = `${window.formatCount(post.likes_count)} likes`;
    const timeEl = document.getElementById('explore-detail-time');
    if (timeEl) timeEl.textContent = window.formatTimeAgo(post.created_at);

    const commentsEl = document.getElementById('explore-detail-comments');
    if (commentsEl) {
      if (post.caption) {
        commentsEl.innerHTML = `
          <div class="post-detail__comment">
            <div class="post-detail__comment-avatar">
              <img src="${avatarSrc}" alt="">
            </div>
            <div>
              <span class="post-detail__comment-user">${window.escapeHtml(post.user.username)}</span>
              <span class="post-detail__comment-text">${window.linkify(post.caption)}</span>
            </div>
          </div>
        `;
      }
      try {
        const comments = await window.api.getComments(postId);
        comments.forEach(c => {
          const cAvatar = window.mediaUrl(c.user.profile_picture) || `https://ui-avatars.com/api/?name=${c.user.username}&background=ddd&color=666&size=32`;
          commentsEl.innerHTML += `
            <div class="post-detail__comment">
              <div class="post-detail__comment-avatar">
                <img src="${cAvatar}" alt="">
              </div>
              <div>
                <span class="post-detail__comment-user">${window.escapeHtml(c.user.username)}</span>
                <span class="post-detail__comment-text">${window.linkify(c.text)}</span>
                <div class="post-detail__comment-time">${window.formatTimeAgo(c.created_at)}</div>
              </div>
            </div>
          `;
        });
      } catch (e) { /* comments optional */ }
    }
  }).catch(err => {
    const mediaEl = document.getElementById('explore-detail-media');
    if (mediaEl) mediaEl.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  });
};

function closeExploreModal(el) {
  const overlay = el.closest('.modal-overlay');
  overlay.classList.remove('modal-overlay--active');
  setTimeout(() => overlay.remove(), 250);
}

function toggleExploreLike(postId, el) {
  const isLiked = el.classList.contains('liked');
  el.classList.toggle('liked');
  el.querySelector('i').className = isLiked ? 'far fa-heart' : 'fas fa-heart';
  (isLiked ? window.api.unlikePost(postId) : window.api.likePost(postId)).catch(() => {
    el.classList.toggle('liked');
    el.querySelector('i').className = isLiked ? 'fas fa-heart' : 'far fa-heart';
  });
}

function toggleExploreSave(postId, el) {
  const isSaved = el.classList.contains('saved');
  el.classList.toggle('saved');
  el.querySelector('i').className = isSaved ? 'far fa-bookmark' : 'fas fa-bookmark';
  (isSaved ? window.api.unsavePost(postId) : window.api.savePost(postId)).catch(() => {
    el.classList.toggle('saved');
    el.querySelector('i').className = isSaved ? 'fas fa-bookmark' : 'far fa-bookmark';
  });
}
