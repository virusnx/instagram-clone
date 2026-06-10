let profileUsername = null;
let isOwnProfile = false;
let profileData = null;
let activeProfileTab = 'posts';
let hlData = null, hlTitle = '', hlIdx = 0;

if (!window.closeSV) {
  window.closeSV = function() {
    document.body.style.overflow = '';
    const v = document.getElementById('story-viewer');
    if (v) {
      v.classList.remove('story-viewer--active');
      if (v._clickHandler) v.removeEventListener('click', v._clickHandler);
    }
  };
}

document.addEventListener('DOMContentLoaded', function() {
  window.initNavbar();
  window.initTheme();

  const checkAuth = setInterval(() => {
    if (window.authReady) {
      clearInterval(checkAuth);
      const params = new URLSearchParams(window.location.search);
      const postId = params.get('post');
      profileUsername = params.get('u') || (window.currentUser ? window.currentUser.username : null);

      if (postId) {
        openPostDetail(parseInt(postId));
        return;
      }

      if (!profileUsername) {
        document.getElementById('profile-content').innerHTML = '<div class="empty-state"><div class="empty-state__text">No user specified</div></div>';
        return;
      }

      isOwnProfile = window.currentUser && window.currentUser.username === profileUsername;
      loadProfile();
    }
  }, 50);
});

async function loadProfile() {
  const container = document.getElementById('profile-content');
  container.innerHTML = '<div class="page-spinner"><div class="page-spinner__icon"></div><div class="page-spinner__text">Loading profile...</div></div>';

  try {
    profileData = await window.api.getUserProfile(profileUsername);
    renderProfile();
    loadProfilePosts();
    loadHighlights();
  } catch (err) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state__icon"><i class="fas fa-exclamation-triangle"></i></div><div class="empty-state__title">User not found</div><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  }
}

function renderProfile() {
  const p = profileData;
  const container = document.getElementById('profile-content');
  const avatarSrc = window.mediaUrl(p.profile_picture) || `https://ui-avatars.com/api/?name=${p.username}&background=ddd&color=666&size=150`;

  let actionsHtml = '';
  if (isOwnProfile) {
    actionsHtml = `
      <button class="btn btn--secondary btn--small" onclick="openEditProfileModal()">Edit profile</button>
      <button class="btn btn--outline btn--small btn--icon" onclick="openOwnProfileOptions()"><i class="fas fa-cog"></i></button>
    `;
  } else if (p.is_following) {
    actionsHtml = `
      <button class="btn btn--secondary btn--small following-btn" onclick="toggleFollow()">
        Following <i class="fas fa-chevron-down" style="font-size:10px;margin-left:4px;"></i>
      </button>
      <button class="btn btn--outline btn--small" onclick="openCreateConversation('${p.username}')">Message</button>
      <button class="btn btn--outline btn--small btn--icon" onclick="openProfileOptions('${p.username}')"><i class="fas fa-ellipsis-h"></i></button>
    `;
  } else if (p.is_private && p.posts_count === null) {
    actionsHtml = `
      <button class="btn btn--primary btn--small" onclick="toggleFollow()">Follow</button>
      <button class="btn btn--outline btn--small btn--icon" onclick="openProfileOptions('${p.username}')"><i class="fas fa-ellipsis-h"></i></button>
    `;
  } else {
    actionsHtml = `
      <button class="btn btn--primary btn--small" onclick="toggleFollow()">Follow</button>
      <button class="btn btn--outline btn--small" onclick="openCreateConversation('${p.username}')">Message</button>
      <button class="btn btn--outline btn--small btn--icon" onclick="openProfileOptions('${p.username}')"><i class="fas fa-ellipsis-h"></i></button>
    `;
  }

  container.innerHTML = `
    <div class="profile-header">
      <div class="profile-header__avatar">
        <img src="${avatarSrc}" alt="">
      </div>
      <div class="profile-header__info">
        <div class="profile-header__top">
          <span class="profile-header__username">${window.escapeHtml(p.username)}</span>
          <div class="profile-header__actions">${actionsHtml}</div>
        </div>
        <div class="profile-header__stats">
          <div class="profile-header__stat" onclick="openFollowList('followers')"><strong>${p.posts_count !== null ? window.formatCount(p.posts_count) : '—'}</strong> <span>posts</span></div>
          <div class="profile-header__stat" onclick="openFollowList('followers')"><strong>${p.followers_count !== null ? window.formatCount(p.followers_count) : '—'}</strong> <span>followers</span></div>
          <div class="profile-header__stat" onclick="openFollowList('following')"><strong>${p.following_count !== null ? window.formatCount(p.following_count) : '—'}</strong> <span>following</span></div>
        </div>
        ${p.display_name ? `<div class="profile-header__display-name">${window.escapeHtml(p.display_name)}</div>` : ''}
        ${p.bio ? `<div class="profile-header__bio">${window.linkify(p.bio)}</div>` : ''}
        ${p.website ? `<a href="${window.escapeHtml(p.website)}" target="_blank" rel="noopener" class="profile-header__website">${window.escapeHtml(p.website)}</a>` : ''}
      </div>
    </div>
    <div style="overflow:hidden;max-width:614px;margin:0 auto;">
      <div class="highlights-bar" id="highlights-bar">
        ${isOwnProfile ? `<div class="highlight-item" onclick="openCreateHighlightModal()">
          <div class="highlight-item__circle" style="display:flex;align-items:center;justify-content:center;border:2px dashed var(--border);">
            <i class="fas fa-plus" style="font-size:24px;color:var(--text-muted);"></i>
          </div>
          <span class="highlight-item__name">New</span>
        </div>` : ''}
      </div>
    </div>
    <div class="profile-tabs">
      <div class="profile-tab ${activeProfileTab === 'posts' ? 'profile-tab--active' : ''}" onclick="switchProfileTab('posts')">
        <i class="fas fa-th"></i> Posts
      </div>
      ${isOwnProfile ? `<div class="profile-tab ${activeProfileTab === 'saved' ? 'profile-tab--active' : ''}" onclick="switchProfileTab('saved')"><i class="fas fa-bookmark"></i> Saved</div>` : ''}
      <div class="profile-tab ${activeProfileTab === 'tagged' ? 'profile-tab--active' : ''}" onclick="switchProfileTab('tagged')">
        <i class="fas fa-tag"></i> Tagged
      </div>
    </div>
    <div class="profile-content__grid">
      <div id="profile-grid"></div>
    </div>
  `;
}

async function loadProfilePosts() {
  const grid = document.getElementById('profile-grid');
  if (!grid) return;

  if (activeProfileTab === 'saved' && isOwnProfile) {
    try {
      const data = await window.api.getSavedPosts();
      renderProfileGrid(data.results);
    } catch (err) {
      grid.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
    }
    return;
  }

  if (activeProfileTab !== 'posts') {
    grid.innerHTML = `<div class="empty-state"><div class="empty-state__icon"><i class="fas fa-tag"></i></div><div class="empty-state__title">No tagged posts</div></div>`;
    return;
  }

  grid.innerHTML = '<div class="page-spinner"><div class="page-spinner__icon"></div></div>';

  try {
    const data = await window.api.getUserPosts(profileUsername);
    renderProfileGrid(data.results);
  } catch (err) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  }
}

function renderProfileGrid(posts) {
  const grid = document.getElementById('profile-grid');
  if (!grid) return;

  if (!posts || posts.length === 0) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;">
        <div class="empty-state">
          <div class="empty-state__icon"><i class="fas fa-camera"></i></div>
          <div class="empty-state__title">No Posts Yet</div>
          ${isOwnProfile ? '<div class="empty-state__text">When you share photos, they will appear on your profile.</div>' : ''}
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = posts.map(post => {
    const media = post.media && post.media[0];
    if (!media) return '';
    const src = window.mediaUrl(media.file);
    const isVideo = /\.(mp4|mov|avi|mkv)$/i.test(media.file);
    return `
      <div class="profile-grid__item" onclick="openPostDetail(${post.id})">
        ${isVideo ? `<video src="${src}"></video>` : `<img src="${src}" alt="" loading="lazy">`}
        <div class="profile-grid__item-overlay">
          <div class="profile-grid__item-stat"><i class="fas fa-heart"></i> ${window.formatCount(post.likes_count)}</div>
          <div class="profile-grid__item-stat"><i class="fas fa-comment"></i> ${window.formatCount(post.comments_count)}</div>
        </div>
      </div>
    `;
  }).join('');
}

async function loadHighlights() {
  const bar = document.getElementById('highlights-bar');
  if (!bar || !profileUsername) return;
  try {
    const data = await window.api.getUserHighlights(profileUsername);
    data.results.forEach(h => {
      const coverSrc = window.mediaUrl(h.cover) || `https://ui-avatars.com/api/?name=${h.title || 'H'}&background=ddd&color=666&size=72`;
      bar.insertAdjacentHTML('beforeend', `
        <div class="highlight-item" onclick="viewHighlight(${h.id})" title="${window.escapeHtml(h.title)}">
          <div class="highlight-item__circle">
            <img src="${coverSrc}" alt="">
          </div>
          <span class="highlight-item__name">${window.escapeHtml(h.title)}</span>
        </div>
      `);
    });
  } catch (err) { console.warn('Highlights:', err.message); }
}

window.viewHighlight = function(highlightId) {
  window.api.getUserHighlights(profileUsername).then(data => {
    const h = data.results.find(item => item.id === highlightId);
    if (!h || !h.stories.length) { Toast.info('No stories in this highlight'); return; }
    hlData = h.stories;
    hlTitle = h.title || 'Highlight';
    hlIdx = 0;
    document.body.style.overflow = 'hidden';
    renderHL();
  }).catch(() => Toast.error('Failed to load highlight'));
};

function renderHL() {
  if (!hlData || !hlData.length) { window.closeSV(); return; }
  if (hlIdx >= hlData.length) hlIdx = 0;
  if (hlIdx < 0) hlIdx = hlData.length - 1;

  const story = hlData[hlIdx];
  const viewer = document.getElementById('story-viewer');
  if (!viewer) return;

  const src = window.mediaUrl(story.media);
  const isVid = /\.(mp4|mov|avi|mkv|webm)$/i.test(story.media);

  viewer.innerHTML = `
    <div class="story-viewer__content">
      <div class="story-viewer__overlay-top"></div>
      <div class="story-viewer__overlay-bottom"></div>
      ${hlData.length > 1 ? `
      <div class="story-viewer__progress">
        ${hlData.map((_, i) => `<div class="story-viewer__progress-bar"><div class="story-viewer__progress-fill ${i < hlIdx ? 'story-viewer__progress-fill--done' : ''} ${i === hlIdx ? 'story-viewer__progress-fill--done' : ''}" style="${i === hlIdx ? 'width:100%' : ''}"></div></div>`).join('')}
      </div>` : ''}
      <div class="story-viewer__header">
        <div class="story-viewer__user">
          <div class="story-viewer__user-avatar"><img src="${window.mediaUrl(story.user?.profile_picture) || `https://ui-avatars.com/api/?name=U&background=ddd&color=666&size=32`}"></div>
          <div><div class="story-viewer__user-name">${window.escapeHtml(hlTitle)}</div></div>
        </div>
        <div class="story-viewer__header-right">
          <button class="story-viewer__header-btn" data-hl-close="1" title="Close"><i class="fas fa-times"></i></button>
        </div>
      </div>
      ${hlIdx > 0 ? '<button class="story-viewer__nav story-viewer__nav--prev" data-hl-prev="1"><i class="fas fa-chevron-left"></i></button>' : ''}
      ${hlIdx < hlData.length - 1 ? '<button class="story-viewer__nav story-viewer__nav--next" data-hl-next="1"><i class="fas fa-chevron-right"></i></button>' : ''}
      <div class="story-viewer__media" id="sv-media">${isVid ? `<video src="${src}" autoplay muted controls id="sv-video"></video>` : `<img src="${src}" id="sv-img">`}</div>
    </div>`;
  viewer.classList.add('story-viewer--active');
  if (viewer._clickHandler) viewer.removeEventListener('click', viewer._clickHandler);
  viewer._clickHandler = (e) => {
    if (e.target.closest('[data-hl-close]')) { window.closeSV(); return; }
    if (e.target.closest('[data-hl-prev]')) { e.stopPropagation(); hlIdx--; renderHL(); return; }
    if (e.target.closest('[data-hl-next]')) { e.stopPropagation(); hlIdx++; renderHL(); return; }
    if (e.target === viewer) window.closeSV();
  };
  viewer.addEventListener('click', viewer._clickHandler);
}

function openCreateHighlightModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;">
      <div class="modal-header">
        <h3>New Highlight</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Title</label>
          <input class="auth-card__input" id="hl-title" placeholder="Highlight name" maxlength="30">
        </div>
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Cover image (optional)</label>
          <input type="file" accept="image/*" id="hl-cover" style="font-size:13px;">
        </div>
        <button class="btn btn--primary w-full" onclick="createHighlight()">Create</button>
        <div id="hl-error" style="color:var(--danger);font-size:13px;margin-top:8px;text-align:center;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
}

async function createHighlight() {
  const title = document.getElementById('hl-title').value.trim() || 'Highlight';
  const cover = document.getElementById('hl-cover').files[0];
  const error = document.getElementById('hl-error');
  try {
    const formData = new FormData();
    formData.append('title', title);
    if (cover) formData.append('cover', cover);
    await window.api.createHighlight(formData);
    Toast.success('Highlight created');
    closeModal(document.querySelector('.modal-overlay--active'));
    loadHighlights();
  } catch (err) { error.textContent = err.message; }
}

function switchProfileTab(tab) {
  activeProfileTab = tab;
  document.querySelectorAll('.profile-tab').forEach(el => el.classList.remove('profile-tab--active'));
  document.querySelectorAll('.profile-tab').forEach(el => {
    const text = el.textContent.trim().toLowerCase();
    if ((tab === 'saved' && text.includes('saved')) ||
        (tab === 'tagged' && text.includes('tagged')) ||
        (tab === 'posts' && text.includes('posts'))) {
      el.classList.add('profile-tab--active');
    }
  });
  loadProfilePosts();
}

async function toggleFollow() {
  const btn = document.querySelector('.following-btn, .btn--primary');
  if (!btn) return;

  const wasFollowing = profileData && profileData.is_following;

  if (wasFollowing) {
    btn.textContent = 'Follow';
    btn.className = 'btn btn--primary btn--small';
    profileData.is_following = false;
    try {
      await window.api.unfollowUser(profileUsername);
      Toast.success(`Unfollowed ${profileUsername}`);
    } catch (err) {
      btn.textContent = 'Following';
      btn.className = 'btn btn--secondary btn--small following-btn';
      profileData.is_following = true;
      Toast.error(err.message);
    }
  } else {
    btn.textContent = 'Following';
    btn.className = 'btn btn--secondary btn--small following-btn';
    profileData.is_following = true;
    try {
      await window.api.followUser(profileUsername);
      Toast.success(`Following ${profileUsername}`);
    } catch (err) {
      btn.textContent = 'Follow';
      btn.className = 'btn btn--primary btn--small';
      profileData.is_following = false;
      Toast.error(err.message);
    }
  }
}

function openFollowList(type) {
  if (!profileData) return;
  const title = type === 'followers' ? 'Followers' : 'Following';
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content follow-list">
      <div class="follow-list__header">
        <h3>${title}</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div style="max-height:400px;overflow-y:auto;padding:8px 0;" id="follow-list-items">
        <div class="page-spinner"><div class="page-spinner__icon"></div></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  const fetchFn = type === 'followers' ? window.api.getFollowers(profileUsername) : window.api.getFollowing(profileUsername);
  fetchFn.then(data => {
    const list = document.getElementById('follow-list-items');
    if (!data.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state__text">No ${title.toLowerCase()}</div></div>`;
      return;
    }
    list.innerHTML = data.map(u => {
      const avatarSrc = window.mediaUrl(u.profile_picture) || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=44`;
      return `
        <div class="follow-list__item">
          <div class="follow-list__item-avatar" onclick="window.location.href='/profile.html?u=${u.username}'">
            <img src="${avatarSrc}" alt="">
          </div>
          <div class="follow-list__item-info">
            <div class="follow-list__item-username" onclick="window.location.href='/profile.html?u=${u.username}'">${window.escapeHtml(u.username)}</div>
            <div class="follow-list__item-name">${window.escapeHtml(u.display_name || '')}</div>
          </div>
          ${!isOwnProfile && u.is_following !== undefined ? `<button class="btn btn--small ${u.is_following ? 'btn--secondary' : 'btn--primary'}" style="flex-shrink:0;">${u.is_following ? 'Following' : 'Follow'}</button>` : ''}
        </div>
      `;
    }).join('');
  }).catch(err => {
    const list = document.getElementById('follow-list-items');
    if (list) list.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  });
}

window.openPostDetail = function(postId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content post-detail">
      <div class="modal-header">
        <h3>Post</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="post-detail__media" id="detail-media-${postId}">
        <div class="page-spinner"><div class="page-spinner__icon"></div></div>
      </div>
      <div class="post-detail__info">
        <div class="post-detail__header" id="detail-header-${postId}"></div>
        <div class="post-detail__comments" id="detail-comments-${postId}"></div>
        <div class="post-detail__actions" id="detail-actions-${postId}"></div>
        <div class="post-detail__likes" id="detail-likes-${postId}"></div>
        <div class="post-detail__time" id="detail-time-${postId}"></div>
        <div class="post-detail__form">
          <input type="text" placeholder="Add a comment..." id="detail-comment-input-${postId}">
          <span class="post-detail__form-submit" onclick="submitDetailComment(${postId})">Post</span>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  loadPostDetail(postId);
}

async function loadPostDetail(postId) {
  try {
    const post = await window.api.getPost(postId);

    const mediaEl = document.getElementById(`detail-media-${postId}`);
    const headerEl = document.getElementById(`detail-header-${postId}`);
    const actionsEl = document.getElementById(`detail-actions-${postId}`);
    const likesEl = document.getElementById(`detail-likes-${postId}`);
    const timeEl = document.getElementById(`detail-time-${postId}`);
    const commentsEl = document.getElementById(`detail-comments-${postId}`);

    const media = post.media && post.media[0];
    if (media && mediaEl) {
      const src = window.mediaUrl(media.file);
      const isVideo = /\.(mp4|mov|avi|mkv)$/i.test(media.file);
      mediaEl.innerHTML = isVideo ? `<video src="${src}" controls></video>` : `<img src="${src}" alt="">`;
    }

    const avatarSrc = window.mediaUrl(post.user.profile_picture) || `https://ui-avatars.com/api/?name=${post.user.username}&background=ddd&color=666&size=36`;

    if (headerEl) {
      headerEl.innerHTML = `
        <div class="post-detail__avatar" onclick="window.location.href='/profile.html?u=${post.user.username}'">
          <img src="${avatarSrc}" alt="">
        </div>
        <div class="post-detail__username" onclick="window.location.href='/profile.html?u=${post.user.username}'">${window.escapeHtml(post.user.username)}</div>
        <button class="post-card__options"><i class="fas fa-ellipsis-h"></i></button>
      `;
    }

    if (actionsEl) {
      actionsEl.innerHTML = `
        <span class="post-detail__action-btn ${post.is_liked ? 'liked' : ''}" onclick="toggleDetailLike(${postId}, this)"><i class="${post.is_liked ? 'fas' : 'far'} fa-heart"></i></span>
        <span class="post-detail__action-btn"><i class="far fa-comment"></i></span>
        <span style="flex:1;"></span>
        <span class="post-detail__action-btn ${post.is_saved ? 'saved' : ''}" onclick="toggleDetailSave(${postId}, this)"><i class="${post.is_saved ? 'fas' : 'far'} fa-bookmark"></i></span>
      `;
    }

    if (likesEl) likesEl.textContent = `${window.formatCount(post.likes_count)} likes`;
    if (timeEl) timeEl.textContent = window.formatTimeAgo(post.created_at);

    // Load comments
    const comments = await window.api.getComments(postId);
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
    }
  } catch (err) {
    const mediaEl = document.getElementById(`detail-media-${postId}`);
    if (mediaEl) mediaEl.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  }
}

function toggleDetailLike(postId, el) {
  const isLiked = el.classList.contains('liked');
  el.classList.toggle('liked');
  el.querySelector('i').className = isLiked ? 'far fa-heart' : 'fas fa-heart';
  (isLiked ? window.api.unlikePost(postId) : window.api.likePost(postId)).catch(() => {
    el.classList.toggle('liked');
    el.querySelector('i').className = isLiked ? 'fas fa-heart' : 'far fa-heart';
  });
}

function toggleDetailSave(postId, el) {
  const isSaved = el.classList.contains('saved');
  el.classList.toggle('saved');
  el.querySelector('i').className = isSaved ? 'far fa-bookmark' : 'fas fa-bookmark';
  (isSaved ? window.api.unsavePost(postId) : window.api.savePost(postId)).catch(() => {
    el.classList.toggle('saved');
    el.querySelector('i').className = isSaved ? 'fas fa-bookmark' : 'far fa-bookmark';
  });
}

async function submitDetailComment(postId) {
  const input = document.getElementById(`detail-comment-input-${postId}`);
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  try {
    await window.api.createComment(postId, text);
    Toast.success('Comment posted');
    loadPostDetail(postId);
  } catch (err) {
    Toast.error(err.message);
  }
}

function openEditProfileModal() {
  if (!profileData) return;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;">
      <div class="modal-header">
        <h3>Edit Profile</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px;">
          <div style="width:80px;height:80px;border-radius:50%;overflow:hidden;flex-shrink:0;">
            <img src="${window.mediaUrl(profileData.profile_picture) || `https://ui-avatars.com/api/?name=${profileData.username}&background=ddd&color=666&size=80`}" style="width:100%;height:100%;object-fit:cover;" id="edit-avatar-preview">
          </div>
          <div>
            <div style="font-weight:600;">${window.escapeHtml(profileData.username)}</div>
            <label style="color:var(--accent);font-weight:600;font-size:13px;cursor:pointer;">Change photo
              <input type="file" accept="image/*" style="display:none" id="edit-avatar-input">
            </label>
          </div>
        </div>
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Name</label>
          <input class="auth-card__input" id="edit-name" value="${window.escapeHtml(profileData.display_name || '')}">
        </div>
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Bio</label>
          <textarea class="create-post__caption" id="edit-bio" style="min-height:80px;">${window.escapeHtml(profileData.bio || '')}</textarea>
        </div>
        <div style="margin-bottom:20px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Website</label>
          <input class="auth-card__input" id="edit-website" value="${window.escapeHtml(profileData.website || '')}">
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn--secondary flex-1" onclick="closeModal(this)">Cancel</button>
          <button class="btn btn--primary flex-1" onclick="saveProfile()">Save</button>
        </div>
        <div id="edit-error" style="color:var(--danger);font-size:13px;margin-top:8px;text-align:center;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  document.getElementById('edit-avatar-input').addEventListener('change', (e) => {
    if (e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        document.getElementById('edit-avatar-preview').src = ev.target.result;
      };
      reader.readAsDataURL(e.target.files[0]);
    }
  });
}

async function saveProfile() {
  const error = document.getElementById('edit-error');
  const formData = new FormData();
  const name = document.getElementById('edit-name').value.trim();
  const bio = document.getElementById('edit-bio').value.trim();
  const website = document.getElementById('edit-website').value.trim();
  const avatarInput = document.getElementById('edit-avatar-input');

  if (name) formData.append('display_name', name);
  if (bio) formData.append('bio', bio);
  if (website) formData.append('website', website);
  if (avatarInput.files[0]) formData.append('profile_picture', avatarInput.files[0]);

  try {
    await window.api.updateProfile(formData);
    Toast.success('Profile updated');
    closeModal(document.querySelector('.modal-overlay--active .modal-close'));
    loadProfile();
    if (window.updateNavbarAvatar) window.updateNavbarAvatar();
  } catch (err) {
    error.textContent = err.message;
  }
}

async function openCreateConversation(username) {
  try {
    const conv = await window.api.createConversation(username);
    window.location.href = `/messages.html?conv=${conv.id}`;
  } catch (err) {
    Toast.error(err.message);
  }
}

function openOwnProfileOptions() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content post-options" style="max-width:400px;">
      <div class="post-options__item" onclick="closeModal(this); openEditProfileModal()">Edit profile</div>
      <div class="post-options__item" onclick="closeModal(this); openChangePasswordModal()">Change password</div>
      <div class="post-options__item" onclick="closeModal(this); window.location.href='/messages.html'">Messages</div>
      <div class="post-options__item" onclick="closeModal(this); window.api.logout().then(() => window.location.href='/login.html').catch(() => window.location.href='/login.html')">Log out</div>
      <div class="post-options__item" style="color:var(--text-muted);" onclick="closeModal(this)">Cancel</div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
}

function openChangePasswordModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:400px;">
      <div class="modal-header">
        <h3>Change password</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">Current password</label>
          <div class="auth-card__password-wrapper">
            <input type="password" class="auth-card__input" id="cp-old-pass" placeholder="Current password" autocomplete="current-password">
            <button type="button" class="auth-card__toggle-pass" onclick="togglePass('cp-old-pass', this)" tabindex="-1">
              <i class="fas fa-eye"></i>
            </button>
          </div>
        </div>
        <div style="margin-bottom:12px;">
          <label style="font-size:13px;font-weight:600;margin-bottom:4px;display:block;">New password</label>
          <div class="auth-card__password-wrapper">
            <input type="password" class="auth-card__input" id="cp-new-pass" placeholder="New password (min 6 characters)" autocomplete="new-password">
            <button type="button" class="auth-card__toggle-pass" onclick="togglePass('cp-new-pass', this)" tabindex="-1">
              <i class="fas fa-eye"></i>
            </button>
          </div>
        </div>
        <div id="cp-error" class="auth-card__error" style="margin-bottom:8px;"></div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn--secondary flex-1" onclick="closeModal(this)">Cancel</button>
          <button class="btn btn--primary flex-1" id="cp-save-btn" onclick="changePassword()">Change password</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
  document.getElementById('cp-old-pass').focus();
}

function togglePass(inputId, btn) {
  const input = document.getElementById(inputId);
  const icon = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    icon.classList.replace('fa-eye', 'fa-eye-slash');
  } else {
    input.type = 'password';
    icon.classList.replace('fa-eye-slash', 'fa-eye');
  }
}

async function changePassword() {
  const oldPass = document.getElementById('cp-old-pass').value;
  const newPass = document.getElementById('cp-new-pass').value;
  const error = document.getElementById('cp-error');
  const btn = document.getElementById('cp-save-btn');

  if (!oldPass || !newPass) {
    error.textContent = 'Both fields are required';
    return;
  }
  if (newPass.length < 6) {
    error.textContent = 'New password must be at least 6 characters';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Saving...';
  error.textContent = '';

  try {
    await window.api.changePassword(oldPass, newPass);
    Toast.success('Password changed successfully');
    closeModal(document.querySelector('.modal-overlay--active'));
  } catch (err) {
    error.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Change password';
  }
}

function openProfileOptions(username) {
  if (isOwnProfile) return;
  const isBlocked = profileData && profileData.is_blocked;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content post-options" style="max-width:400px;">
      ${isBlocked
        ? '<div class="post-options__item post-options__item--danger" onclick="unblockUser(\'' + username + '\')">Unblock @' + window.escapeHtml(username) + '</div>'
        : '<div class="post-options__item post-options__item--danger" onclick="blockUser(\'' + username + '\')">Block @' + window.escapeHtml(username) + '</div>'
      }
      <div class="post-options__item post-options__item--danger" onclick="reportUser(' + JSON.stringify(username) + ')">Report</div>
      <div class="post-options__item" style="color:var(--text-muted);" onclick="closeModal(this)">Cancel</div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
}

async function blockUser(username) {
  try {
    await window.api.blockUser(username);
    if (profileData) profileData.is_blocked = true;
    Toast.success('Blocked @' + username);
    closeModal(document.querySelector('.modal-overlay--active'));
  } catch (err) {
    Toast.error(err.message);
  }
}

async function unblockUser(username) {
  try {
    await window.api.unblockUser(username);
    if (profileData) profileData.is_blocked = false;
    Toast.success('Unblocked @' + username);
    closeModal(document.querySelector('.modal-overlay--active'));
  } catch (err) {
    Toast.error(err.message);
  }
}

function reportUser(username) {
  Toast.success('Report sent for @' + username);
  closeModal(document.querySelector('.modal-overlay--active'));
}
