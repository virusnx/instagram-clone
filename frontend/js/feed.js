let feedCursor = null;
let feedLoading = false;
let feedHasNext = true;

function isVideoFile(file) {
  return /\.(mp4|mov|avi|mkv|webm)$/i.test(file);
}

function renderPost(post) {
  const avatarSrc = post.user.profile_picture
    || `https://ui-avatars.com/api/?name=${post.user.username}&background=ddd&color=666&size=36`;

  const mediaHtml = post.media.map((m, idx) => {
    const src = window.mediaUrl(m.file);
    const isVid = isVideoFile(m.file);
    const tag = isVid ? 'video' : 'img';
    const attrs = isVid ? 'controls muted loop' : '';
    return `<${tag} src="${src}" ${attrs} loading="${tag === 'img' ? 'lazy' : ''}" class="${idx === 0 ? 'loaded' : 'hidden'}" data-index="${idx}">`;
  }).join('');

  const dotsHtml = post.media.length > 1
    ? `<div class="post-card__carousel-dots">${post.media.map((_, i) => `<div class="post-card__carousel-dot ${i === 0 ? 'post-card__carousel-dot--active' : ''}" data-index="${i}"></div>`).join('')}</div>`
    : '';

  return `
    <div class="post-card" data-post-id="${post.id}">
      <div class="post-card__header">
        <div class="post-card__avatar" onclick="window.location.href='/profile.html?u=${post.user.username}'">
          <img src="${avatarSrc}" alt="${window.escapeHtml(post.user.username)}">
        </div>
        <div class="post-card__username" onclick="window.location.href='/profile.html?u=${post.user.username}'">${window.escapeHtml(post.user.username)}</div>
        <button class="post-card__options" onclick="event.stopPropagation(); openPostOptions(${post.id},'${window.escapeHtml(post.user.username)}')"><i class="fas fa-ellipsis-h"></i></button>
      </div>
      <div class="post-card__media" ondblclick="handleDoubleLike(event,${post.id})">
        ${mediaHtml}
        ${dotsHtml}
        <div class="post-card__heart-burst" id="heart-${post.id}"><i class="fas fa-heart"></i></div>
      </div>
      <div class="post-card__actions">
        <button class="post-card__action-btn post-card__action-btn--like ${post.is_liked ? 'liked' : ''}" onclick="toggleLike(${post.id},this)">
          <i class="${post.is_liked ? 'fas' : 'far'} fa-heart"></i>
        </button>
        <button class="post-card__action-btn" onclick="openComments(${post.id})"><i class="far fa-comment"></i></button>
        <button class="post-card__action-btn" onclick="openShareSheet(${post.id})"><i class="far fa-paper-plane"></i></button>
        <div class="post-card__action-spacer"></div>
        <button class="post-card__action-btn post-card__action-btn--save ${post.is_saved ? 'saved' : ''}" onclick="toggleSave(${post.id},this)">
          <i class="${post.is_saved ? 'fas' : 'far'} fa-bookmark"></i>
        </button>
      </div>
      <div class="post-card__likes" id="likes-${post.id}">${window.formatCount(post.likes_count)} likes</div>
      <div class="post-card__caption">
        <strong onclick="window.location.href='/profile.html?u=${post.user.username}'">${window.escapeHtml(post.user.username)}</strong> ${window.linkify(post.caption)}
      </div>
      ${post.comments_count > 0 ? `<div class="post-card__comments-link" onclick="openComments(${post.id})">View all ${post.comments_count} comments</div>` : ''}
      <div class="post-card__time">${window.formatTimeAgo(post.created_at)}</div>
      <div class="post-card__comment-form">
        <input class="post-card__comment-input" placeholder="Add a comment..." autocomplete="off"
          onkeydown="if(event.key==='Enter'&&this.value.trim())submitComment(${post.id},this)"
          oninput="this.nextElementSibling.classList.toggle('post-card__comment-submit--active', this.value.trim().length > 0)">
        <span class="post-card__comment-submit" onclick="submitComment(${post.id})">Post</span>
      </div>
    </div>
  `;
}

function showSkeleton(count) {
  const container = document.getElementById('feed-posts');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 0; i < count; i++) {
    container.innerHTML += `
      <div class="skeleton-card">
        <div class="skeleton-header">
          <div class="skeleton-avatar"></div>
          <div class="skeleton-line skeleton-line--short"></div>
        </div>
        <div class="skeleton-media"></div>
        <div style="padding:16px;display:flex;gap:16px;">
          <div class="skeleton-line" style="width:30px;height:30px;border-radius:50%;"></div>
          <div class="skeleton-line" style="width:30px;height:30px;border-radius:50%;"></div>
          <div style="flex:1;"></div>
          <div class="skeleton-line" style="width:30px;height:30px;border-radius:50%;"></div>
        </div>
        <div style="padding:0 16px 16px;">
          <div class="skeleton-line skeleton-line--short"></div>
          <div class="skeleton-line skeleton-line--medium" style="margin-top:8px;"></div>
        </div>
      </div>
    `;
  }
}

async function loadFeed() {
  if (feedLoading || !feedHasNext) return;
  feedLoading = true;
  const loader = document.getElementById('feed-loader');
  if (loader) loader.classList.remove('hidden');

  try {
    const data = await window.api.getFeed(feedCursor);
    const container = document.getElementById('feed-posts');
    if (!feedCursor && container) container.innerHTML = '';
    if (data.results.length === 0 && !feedCursor) {
      if (container) container.innerHTML = '<div class="empty-state" style="padding:60px 20px;"><div class="empty-state__icon"><i class="fas fa-camera"></i></div><div class="empty-state__title">No posts yet</div><div class="empty-state__text">Follow users to see their posts here.</div></div>';
    } else if (container) {
      data.results.forEach(post => container.insertAdjacentHTML('beforeend', renderPost(post)));
    }
    feedCursor = data.next;
    feedHasNext = data.has_next;
  } catch (err) {
    Toast.error('Failed to load feed: ' + err.message);
  } finally {
    feedLoading = false;
    if (loader) loader.classList.add('hidden');
  }
}

async function loadStories() {
  try {
    const data = await window.api.getStoriesFeed();
    const bar = document.getElementById('stories-bar');
    if (!bar) return;
    let html = '<div class="stories-bar__inner">';
    html += '<div class="story-avatar" onclick="openCreateStoryModal()"><div class="story-avatar__ring--add story-avatar__ring" style="border:2px dashed var(--border);background:transparent;"><div class="story-avatar__add">+</div></div><span class="story-avatar__name">Your Story</span></div>';
    data.forEach(ud => {
      const u = ud.user;
      const unviewed = ud.stories.some(s => !s.viewed);
      const ringClass = unviewed ? 'story-avatar__ring' : 'story-avatar__ring story-avatar__ring--viewed';
      const src = u.profile_picture || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=64`;
      html += `<div class="story-avatar" onclick="openStoryViewer('${u.username}')"><div class="${ringClass}"><img class="story-avatar__img" src="${src}" alt=""></div><span class="story-avatar__name">${window.escapeHtml(u.username)}</span></div>`;
    });
    html += '</div>';
    bar.innerHTML = html;
  } catch (err) { console.warn('Stories:', err.message); }
}

async function loadSidebar() {
  try {
    const data = await window.api.getSuggestedUsers();
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    let html = '';
    if (window.currentUser) {
      const src = window.currentUser.profile_picture
        || `https://ui-avatars.com/api/?name=${window.currentUser.username}&background=ddd&color=666&size=56`;
      html += `<div class="sidebar__profile"><div class="sidebar__avatar" onclick="window.location.href='/profile.html'"><img src="${src}"></div><div class="sidebar__info"><div class="sidebar__username" onclick="window.location.href='/profile.html'">${window.escapeHtml(window.currentUser.username)}</div><div class="sidebar__name">${window.escapeHtml(window.currentUser.display_name || '')}</div></div><div class="sidebar__switch" onclick="window.api.logout().then(()=>window.location.href='/login.html')">Switch</div></div>`;
    }
    html += '<div class="sidebar__suggestions-title">Suggestions For You</div>';
    data.results.slice(0, 5).forEach(u => {
      const src = u.profile_picture || `https://ui-avatars.com/api/?name=${u.username}&background=ddd&color=666&size=36`;
      html += `<div class="sidebar__suggestion"><div class="sidebar__suggestion-avatar" onclick="window.location.href='/profile.html?u=${u.username}'"><img src="${src}"></div><div class="sidebar__suggestion-info"><div class="sidebar__suggestion-username" onclick="window.location.href='/profile.html?u=${u.username}'">${window.escapeHtml(u.username)}</div><div class="sidebar__suggestion-name">${window.escapeHtml(u.display_name || '')}</div></div><div class="sidebar__suggestion-follow" onclick="followSugg('${u.username}',this)">Follow</div></div>`;
    });
    html += '<div class="sidebar__footer">About · Help · Press · API · Jobs · Privacy · Terms · Locations · Language<br>© 2026 INSTAGRAM FROM META</div>';
    sidebar.innerHTML = html;
  } catch (err) { console.warn('Sidebar:', err.message); }
}

window.followSugg = async function(username, el) {
  try { await window.api.followUser(username); el.textContent = 'Following'; el.style.color = 'var(--text-muted)'; el.style.cursor = 'default'; el.onclick = null; Toast.success(`Following ${username}`); }
  catch (err) { Toast.error(err.message); }
};

async function toggleLike(postId, btn) {
  const isLiked = btn.classList.contains('liked');
  btn.classList.toggle('liked');
  btn.querySelector('i').className = isLiked ? 'far fa-heart' : 'fas fa-heart';
  if (!isLiked) { btn.classList.add('animating'); setTimeout(() => btn.classList.remove('animating'), 400); }
  const el = document.getElementById(`likes-${postId}`);
  if (el) { const n = parseInt(el.textContent) || 0; el.textContent = window.formatCount(Math.max(0, n + (isLiked ? -1 : 1))) + ' likes'; }
  try { isLiked ? await window.api.unlikePost(postId) : await window.api.likePost(postId); }
  catch (err) { btn.classList.toggle('liked'); btn.querySelector('i').className = isLiked ? 'fas fa-heart' : 'far fa-heart'; Toast.error('Like failed'); }
}

window.toggleLike = toggleLike;

function handleDoubleLike(event, postId) {
  const burst = document.getElementById(`heart-${postId}`);
  if (burst) { burst.classList.remove('post-card__heart-burst--active'); void burst.offsetWidth; burst.classList.add('post-card__heart-burst--active'); }
  const btn = document.querySelector(`.post-card[data-post-id="${postId}"] .post-card__action-btn--like`);
  if (btn && !btn.classList.contains('liked')) toggleLike(postId, btn);
}

async function toggleSave(postId, btn) {
  const s = btn.classList.contains('saved');
  btn.classList.toggle('saved');
  btn.querySelector('i').className = s ? 'far fa-bookmark' : 'fas fa-bookmark';
  try { s ? await window.api.unsavePost(postId) : await window.api.savePost(postId); }
  catch (err) { btn.classList.toggle('saved'); btn.querySelector('i').className = s ? 'fas fa-bookmark' : 'far fa-bookmark'; Toast.error('Save failed'); }
}

window.toggleSave = toggleSave;

async function submitComment(postId, inputEl) {
  const input = inputEl || document.querySelector(`.post-card[data-post-id="${postId}"] .post-card__comment-input`);
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  try {
    await window.api.createComment(postId, text);
    Toast.success('Comment posted');
    const link = document.querySelector(`.post-card[data-post-id="${postId}"] .post-card__comments-link`);
    if (link) {
      const m = link.textContent.match(/\d+/);
      if (m) link.textContent = `View all ${parseInt(m[0]) + 1} comments`;
    }
  } catch (err) { Toast.error('Comment failed'); input.value = text; }
}

window.submitComment = submitComment;

// Story viewer
let svData = null, svUserIdx = 0, svStoryIdx = 0, svTimer = null, svPaused = false;
let svElapsed = 0;

window.openStoryViewer = async function(username) {
  try {
    document.body.style.overflow = 'hidden';
    const data = await window.api.getStoriesFeed();
    const ud = data.find(d => d.user.username === username);
    if (!ud || !ud.stories.length) { document.body.style.overflow = ''; return; }
    svData = data; svUserIdx = data.indexOf(ud); svStoryIdx = 0;
    renderSV();
  } catch (err) { document.body.style.overflow = ''; Toast.error('Failed to load stories'); }
};

function renderSV() {
  if (!svData || svUserIdx < 0 || svUserIdx >= svData.length) { window.closeSV(); return; }
  const ud = svData[svUserIdx];
  if (svStoryIdx >= ud.stories.length) {
    svStoryIdx = 0; svUserIdx++;
    if (svUserIdx >= svData.length) { window.closeSV(); return; }
    renderSV(); return;
  }
  const story = ud.stories[svStoryIdx];
  const viewer = document.getElementById('story-viewer');
  if (!viewer) return;

  const src = window.mediaUrl(story.media);
  const isVid = isVideoFile(story.media);
  const avatarSrc = ud.user.profile_picture || `https://ui-avatars.com/api/?name=${ud.user.username}&background=ddd&color=666&size=32`;

  const progressHtml = ud.stories.map((_, i) =>
    `<div class="story-viewer__progress-bar"><div class="story-viewer__progress-fill ${i < svStoryIdx ? 'story-viewer__progress-fill--done' : ''} ${i === svStoryIdx ? 'story-viewer__progress-fill--active' : ''}" id="pf-${i}"></div></div>`
  ).join('');

  const isOwnStory = ud.user.username === (window.currentUser && window.currentUser.username);

  viewer.innerHTML = `
    <div class="story-viewer__content" id="sv-content">
      <div class="story-viewer__overlay-top"></div>
      <div class="story-viewer__overlay-bottom"></div>
      <div class="story-viewer__progress">${progressHtml}</div>
      <div class="story-viewer__header">
        <div class="story-viewer__user">
          <div class="story-viewer__user-avatar"><img src="${avatarSrc}"></div>
          <div>
            <div class="story-viewer__user-name">${window.escapeHtml(ud.user.username)}</div>
            <div class="story-viewer__user-time">${window.formatTimeAgo(story.created_at)}</div>
          </div>
        </div>
        <div class="story-viewer__header-right">
          ${isOwnStory ? '<button class="story-viewer__header-btn" data-sv-action="highlight" title="Add to Highlight"><i class="fas fa-highlighter"></i></button>' : ''}
          <button class="story-viewer__header-btn" data-sv-action="close" title="Close"><i class="fas fa-times"></i></button>
        </div>
      </div>
          ${(svUserIdx > 0 || svStoryIdx > 0) ? '<button class="story-viewer__nav story-viewer__nav--prev" data-sv-action="prev"><i class="fas fa-chevron-left"></i></button>' : ''}
          ${(svUserIdx < svData.length - 1 || svStoryIdx < ud.stories.length - 1) ? '<button class="story-viewer__nav story-viewer__nav--next" data-sv-action="next"><i class="fas fa-chevron-right"></i></button>' : ''}
          <div class="story-viewer__media" id="sv-media">${isVid ? `<video src="${src}" playsinline autoplay muted id="sv-video"></video>` : `<img src="${src}" id="sv-img">`}</div>
          <div class="story-viewer__actions">
            <div class="story-viewer__reply">
              <input class="story-viewer__reply-input" placeholder="Send message..." id="sv-reply" onfocus="svPaused=true" onblur="svPaused=false" onkeydown="if(event.key==='Enter'){event.preventDefault();window.sendSVReply()}">
              <button class="story-viewer__reply-send" data-sv-action="send-reply"><i class="fas fa-paper-plane"></i></button>
            </div>
            <button class="story-viewer__like ${story.is_liked ? 'story-viewer__like--active' : ''}" data-sv-action="like" title="${story.is_liked ? 'Unlike' : 'Like'}">
              <i class="${story.is_liked ? 'fas' : 'far'} fa-heart"></i>
              <span class="story-viewer__like-count" id="sv-like-count">${story.likes_count || 0}</span>
            </button>
          </div>
        </div>`;

  viewer.classList.add('story-viewer--active');
  window.api.viewStory(story.id).catch(() => {});

  // Click on backdrop closes viewer
  viewer._clickHandler = (e) => { if (e.target === viewer) window.closeSV(); };
  viewer.addEventListener('click', viewer._clickHandler);

  // Event delegation for all story viewer buttons
  const svContent = document.getElementById('sv-content');
  if (svContent) {
    svContent._actionHandler = (e) => {
      const btn = e.target.closest('[data-sv-action]');
      if (!btn) return;
      e.stopPropagation();
      const action = btn.getAttribute('data-sv-action');
      if (action === 'highlight') window.addCurrentStoryToHighlight();
      else if (action === 'close') window.closeSV();
      else if (action === 'prev') window.prevSV(e);
      else if (action === 'next') window.nextSV(e);
      else if (action === 'send-reply') window.sendSVReply();
      else if (action === 'like') window.sendSVLike();
    };
    svContent.addEventListener('click', svContent._actionHandler);

    svContent._pauseHandler = () => { svPaused = true; };
    svContent._resumeHandler = () => {
      const input = document.getElementById('sv-reply');
      if (input && document.activeElement === input) return;
      svPaused = false;
    };
    svContent.addEventListener('pointerdown', svContent._pauseHandler);
    svContent.addEventListener('pointerup', svContent._resumeHandler);
  }

  startSVProgress();

  if (isVid) {
    const video = document.getElementById('sv-video');
    if (video) {
      video.addEventListener('timeupdate', () => {
        const fill = document.getElementById(`pf-${svStoryIdx}`);
        if (fill && video.duration) fill.style.width = `${(video.currentTime / video.duration) * 100}%`;
      });
      video.addEventListener('ended', () => window.nextSV(null));
      video.play().catch(() => {});
    }
  }
}

function startSVProgress() {
  clearInterval(svTimer);
  svElapsed = 0;
  svTimer = setInterval(() => {
    if (svPaused) return;
    svElapsed += 50;
    const fill = document.getElementById(`pf-${svStoryIdx}`);
    if (fill) fill.style.width = `${Math.min((svElapsed / 5000) * 100, 100)}%`;
    if (svElapsed >= 5000) window.nextSV(null);
  }, 50);
}

window.nextSV = function(e) { if (e) { e.stopPropagation(); e.preventDefault(); } svPaused = false; clearInterval(svTimer); const ud = svData[svUserIdx]; if (svStoryIdx < ud.stories.length - 1) { svStoryIdx++; renderSV(); } else if (svUserIdx < svData.length - 1) { svStoryIdx = 0; svUserIdx++; renderSV(); } else { window.closeSV(); } };
window.prevSV = function(e) { if (e) { e.stopPropagation(); e.preventDefault(); } svPaused = false; clearInterval(svTimer); if (svStoryIdx > 0) { svStoryIdx--; renderSV(); } else if (svUserIdx > 0) { svUserIdx--; svStoryIdx = svData[svUserIdx].stories.length - 1; renderSV(); } };

window.closeSV = function() {
  document.body.style.overflow = '';
  clearInterval(svTimer);
  const v = document.getElementById('story-viewer');
  if (v) {
    v.classList.remove('story-viewer--active');
    if (v._clickHandler) v.removeEventListener('click', v._clickHandler);
    const content = document.getElementById('sv-content');
    if (content) {
      if (content._actionHandler) content.removeEventListener('click', content._actionHandler);
      if (content._pauseHandler) content.removeEventListener('pointerdown', content._pauseHandler);
      if (content._resumeHandler) content.removeEventListener('pointerup', content._resumeHandler);
    }
  }
  svData = null;
};

window.closeStoryViewer = window.closeSV;

window.sendSVReply = async function() {
  if (!svData || !svData[svUserIdx]) return;
  const input = document.getElementById('sv-reply');
  const text = input.value.trim();
  if (!text) return;
  svPaused = true;
  input.disabled = true;
  try {
    await window.api.replyToStory(svData[svUserIdx].stories[svStoryIdx].id, text);
    input.value = '';
    Toast.success('Reply sent');
  } catch (err) {
    Toast.error(err.message);
  } finally {
    input.disabled = false;
    input.focus();
  }
};

window.sendSVLike = async function() {
  if (!svData || !svData[svUserIdx]) return;
  const story = svData[svUserIdx].stories[svStoryIdx];
  svPaused = true;
  try {
    let res;
    if (story.is_liked) {
      res = await window.api.unlikeStory(story.id);
    } else {
      res = await window.api.likeStory(story.id);
    }
    story.is_liked = res.liked;
    story.likes_count = res.likes_count;
    const btn = document.querySelector('.story-viewer__like');
    if (btn) {
      btn.classList.toggle('story-viewer__like--active', res.liked);
      btn.title = res.liked ? 'Unlike' : 'Like';
      btn.querySelector('i').className = (res.liked ? 'fas' : 'far') + ' fa-heart';
    }
    const cnt = document.getElementById('sv-like-count');
    if (cnt) cnt.textContent = res.likes_count;
    if (res.liked) {
      const media = document.getElementById('sv-media');
      if (media) {
        const heart = document.createElement('div');
        heart.className = 'story-viewer__like-burst';
        heart.innerHTML = '<i class="fas fa-heart"></i>';
        media.appendChild(heart);
        setTimeout(() => heart.remove(), 600);
      }
    }
  } catch (err) {
    Toast.error(err.message);
  } finally {
    svPaused = false;
  }
};

window.addCurrentStoryToHighlight = async function() {
  if (!svData || !svData[svUserIdx]) return;
  const story = svData[svUserIdx].stories[svStoryIdx];
  if (!story) return;

  svPaused = true;

  try {
    const data = await window.api.getUserHighlights(window.currentUser.username);
    const highlights = data.results || [];

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-content" style="max-width:400px;">
        <div class="modal-header">
          <h3>Add to Highlight</h3>
          <button class="modal-close" data-hl-close="1"><i class="fas fa-times"></i></button>
        </div>
        <div class="modal-body">
          ${highlights.length ? highlights.map(h => `
            <div class="search-user-item" style="cursor:pointer;" data-hl-id="${h.id}" data-hl-title="${window.escapeHtml(h.title || 'Untitled')}" data-hl-story="${story.id}">
              <div class="highlight-item__circle" style="width:44px;height:44px;flex-shrink:0;">
                <img src="${window.mediaUrl(h.cover) || `https://ui-avatars.com/api/?name=${encodeURIComponent(h.title || 'H')}&background=ddd&color=666&size=44`}" alt="">
              </div>
              <div class="search-user-item__info" style="flex:1;">
                <div class="search-user-item__username">${window.escapeHtml(h.title || 'Untitled')}</div>
                <div class="search-user-item__name">${h.stories_count || 0} stories</div>
              </div>
            </div>
          `).join('') : '<div class="empty-state" style="padding:20px;"><div class="empty-state__text">No highlights yet. Create one below.</div></div>'}
          <div style="${highlights.length ? 'border-top:1px solid var(--border-light);margin-top:8px;padding-top:8px;' : 'margin-top:8px;'}">
            <div class="search-user-item" data-hl-new="${story.id}" style="cursor:pointer;">
              <div class="search-user-item__info" style="flex:1;">
                <div class="search-user-item__username" style="color:var(--accent);"><i class="fas fa-plus-circle"></i> New Highlight</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
    overlay.addEventListener('click', (e) => {
      const item = e.target.closest('[data-hl-id]');
      if (item) {
        window.pickHighlight(+item.getAttribute('data-hl-id'), item.getAttribute('data-hl-title'), +item.getAttribute('data-hl-story'));
        return;
      }
      const newItem = e.target.closest('[data-hl-new]');
      if (newItem) {
        window.createNewHighlightAndAdd(+newItem.getAttribute('data-hl-new'));
        return;
      }
      if (e.target.closest('[data-hl-close]')) {
        overlay.remove(); svPaused = false;
        return;
      }
      if (e.target === overlay) { overlay.remove(); svPaused = false; }
    });
  } catch (err) {
    Toast.error(err.message);
    svPaused = false;
  }
};

window.pickHighlight = async function(highlightId, title, storyId) {
  try {
    await window.api.addStoryToHighlight(highlightId, storyId);
    Toast.success(`Added to "${title}"`);
    closeModal(document.querySelector('.modal-overlay--active'));
  } catch (err) {
    Toast.error(err.message);
  }
};

window.createNewHighlightAndAdd = async function(storyId) {
  const title = prompt('Enter a name for the new highlight:');
  if (!title) return;
  try {
    const formData = new FormData();
    formData.append('title', title);
    const hl = await window.api.createHighlight(formData);
    await window.api.addStoryToHighlight(hl.id, storyId);
    Toast.success(`Added to "${title}"`);
    closeModal(document.querySelector('.modal-overlay--active'));
  } catch (err) {
    Toast.error(err.message);
  }
};

// Comments modal with reply support
window.openComments = function(postId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:500px;">
      <div class="modal-header">
        <h3>Comments</h3>
        <button class="modal-close" onclick="this.closest('.modal-overlay').classList.remove('modal-overlay--active');setTimeout(()=>this.closest('.modal-overlay').remove(),250)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body" style="max-height:400px;overflow-y:auto;" id="cl-${postId}">
        <div class="page-spinner"><div class="page-spinner__icon"></div></div>
      </div>
      <div style="border-top:1px solid var(--border-light);padding:12px 16px;display:flex;gap:8px;flex-direction:column;">
        <div id="reply-indicator-${postId}" class="reply-indicator hidden">
          <span>Replying to <strong id="reply-target-${postId}"></strong></span>
          <button onclick="cancelReply(${postId})" style="background:none;border:none;color:var(--danger);cursor:pointer;font-size:13px;">Cancel</button>
        </div>
        <div style="display:flex;gap:8px;">
          <input type="text" id="ci-${postId}" placeholder="Add a comment..." style="flex:1;border:none;outline:none;font-size:14px;background:transparent;">
          <button style="font-weight:600;color:var(--accent);font-size:14px;border:none;background:none;cursor:pointer;" onclick="submitCommentModal(${postId})">Post</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  window.api.getComments(postId).then(comments => {
    const list = document.getElementById(`cl-${postId}`);
    if (!comments.length) {
      list.innerHTML = '<div class="empty-state" style="padding:40px"><div class="empty-state__icon"><i class="far fa-comment-dots"></i></div><div class="empty-state__title">No comments yet</div></div>';
      return;
    }
    list.innerHTML = comments.map(c => {
      const src = c.user.profile_picture || `https://ui-avatars.com/api/?name=${c.user.username}&background=ddd&color=666&size=32`;
      let repliesHtml = '';
      if (c.replies && c.replies.length > 0) {
        repliesHtml = '<div style="margin-left:40px;margin-top:8px;">' + c.replies.map(r => {
          const rSrc = r.user.profile_picture || `https://ui-avatars.com/api/?name=${r.user.username}&background=ddd&color=666&size=28`;
          return `<div class="post-detail__comment" style="margin-bottom:6px;">
            <div class="post-detail__comment-avatar" style="width:28px;height:28px;min-width:28px;"><img src="${rSrc}" style="width:28px;height:28px;"></div>
            <div>
              <span class="post-detail__comment-user" onclick="window.location.href='/profile.html?u=${r.user.username}'">${window.escapeHtml(r.user.username)}</span>
              <span class="post-detail__comment-text">${window.linkify(r.text)}</span>
              <div class="post-detail__comment-time">${window.formatTimeAgo(r.created_at)}</div>
            </div>
          </div>`;
        }).join('') + '</div>';
      }
      return `<div class="post-detail__comment" style="margin-bottom:10px;">
        <div class="post-detail__comment-avatar"><img src="${src}"></div>
        <div style="flex:1;">
          <div>
            <span class="post-detail__comment-user" onclick="window.location.href='/profile.html?u=${c.user.username}'">${window.escapeHtml(c.user.username)}</span>
            <span class="post-detail__comment-text">${window.linkify(c.text)}</span>
            <div class="post-detail__comment-time">
              ${window.formatTimeAgo(c.created_at)}
              <span style="cursor:pointer;font-weight:600;font-size:12px;margin-left:12px;" onclick="setReply(${postId},'${window.escapeHtml(c.user.username)}',${c.id})">Reply</span>
            </div>
          </div>
          ${repliesHtml}
        </div>
      </div>`;
    }).join('');
  }).catch(err => { const l = document.getElementById(`cl-${postId}`); if (l) l.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`; });
};

let replyToCommentId = null;

window.setReply = function(postId, username, commentId) {
  replyToCommentId = commentId;
  const indicator = document.getElementById(`reply-indicator-${postId}`);
  const target = document.getElementById(`reply-target-${postId}`);
  if (indicator) indicator.classList.remove('hidden');
  if (target) target.textContent = username;
  const input = document.getElementById(`ci-${postId}`);
  if (input) input.focus();
};

window.cancelReply = function(postId) {
  replyToCommentId = null;
  const indicator = document.getElementById(`reply-indicator-${postId}`);
  if (indicator) indicator.classList.add('hidden');
};

async function submitCommentModal(postId) {
  const input = document.getElementById(`ci-${postId}`);
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  try {
    const c = await window.api.createComment(postId, text, replyToCommentId);
    replyToCommentId = null;
    const indicator = document.getElementById(`reply-indicator-${postId}`);
    if (indicator) indicator.classList.add('hidden');
    const list = document.getElementById(`cl-${postId}`);
    if (list) {
      const e = list.querySelector('.empty-state'); if (e) list.innerHTML = '';
      const src = c.user.profile_picture || `https://ui-avatars.com/api/?name=${c.user.username}&background=ddd&color=666&size=32`;
      list.insertAdjacentHTML('afterbegin', `<div class="post-detail__comment" style="margin-bottom:10px;">
        <div class="post-detail__comment-avatar"><img src="${src}"></div>
        <div>
          <span class="post-detail__comment-user">${window.escapeHtml(c.user.username)}</span>
          <span class="post-detail__comment-text">${window.linkify(c.text)}</span>
          <div class="post-detail__comment-time">just now</div>
        </div>
      </div>`);
    }
    Toast.success('Comment posted');
  } catch (err) { Toast.error(err.message); input.value = text; replyToCommentId = null; const indicator = document.getElementById(`reply-indicator-${postId}`); if (indicator) indicator.classList.add('hidden'); }
}

// Post options
window.openPostOptions = function(postId, username) {
  const isOwner = window.currentUser && window.currentUser.username === username;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const safeUsername = username.replace(/'/g, "\\'");
  let html = '<div class="modal-content post-options" style="max-width:400px;">';
  if (isOwner) {
    html += '<div class="post-options__item post-options__item--danger" onclick="deletePost(' + postId + ')">Delete post</div>';
    html += '<div class="post-options__item" onclick="editCaption(' + postId + ')">Edit caption</div>';
  } else {
    html += '<div class="post-options__item post-options__item--danger" onclick="reportPost(\'' + safeUsername + '\')">Report</div>';
    html += '<div class="post-options__item" onclick="unfollowUser(\'' + safeUsername + '\')">Unfollow</div>';
  }
  html += '<div class="post-options__item" onclick="openShareSheet(' + postId + ')">Share to...</div>';
  html += '<div class="post-options__item" onclick="copyPostLink(' + postId + ')">Copy link</div>';
  html += '<div class="post-options__item" style="color:var(--text-muted);" onclick="closeModal(this)">Cancel</div>';
  html += '</div>';
  overlay.innerHTML = html;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
};

async function deletePost(postId) {
  if (!confirm('Delete this post?')) return;
  try { await window.api.deletePost(postId); const c = document.querySelector(`.post-card[data-post-id="${postId}"]`); if (c) c.remove(); Toast.success('Post deleted'); }
  catch (err) { Toast.error(err.message); }
}

window.unfollowUser = async function(username) {
  try { await window.api.unfollowUser(username); Toast.success(`Unfollowed ${username}`); }
  catch (err) { Toast.error(err.message); }
};

window.reportPost = function(username) {
  Toast.success(`Report submitted for @${username}`);
  closeModal(document.querySelector('.modal-overlay--active'));
};

function copyPostLink(postId) {
  const url = window.location.origin + '/profile.html?post=' + postId;
  navigator.clipboard.writeText(url).then(() => Toast.success('Link copied')).catch(() => {});
}

async function editCaption(postId) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;">
      <div class="modal-header">
        <h3>Edit caption</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <textarea class="create-post__caption" id="edit-caption-${postId}" placeholder="Write a caption..." minlength="1"></textarea>
        <div id="edit-caption-error-${postId}" style="color:var(--danger);font-size:13px;margin-top:8px;text-align:center;"></div>
        <button class="btn btn--primary w-full mt-16" id="save-caption-btn-${postId}" onclick="saveCaption(${postId})">Save</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  try {
    const post = await window.api.getPost(postId);
    document.getElementById(`edit-caption-${postId}`).value = post.caption;
  } catch (err) {
    document.getElementById(`edit-caption-error-${postId}`).textContent = 'Failed to load post';
  }
}

async function saveCaption(postId) {
  const input = document.getElementById(`edit-caption-${postId}`);
  const error = document.getElementById(`edit-caption-error-${postId}`);
  const btn = document.getElementById(`save-caption-btn-${postId}`);
  const caption = input.value.trim();

  btn.disabled = true;
  btn.textContent = 'Saving...';
  error.textContent = '';

  try {
    await window.api.updatePost(postId, caption);
    Toast.success('Caption updated');
    closeModal(btn);
  } catch (err) {
    error.textContent = err.message;
    btn.disabled = false;
    btn.textContent = 'Save';
  }
}

window.openShareSheet = function(postId) {
  const url = window.location.origin + '/profile.html?post=' + postId;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = '<div class="modal-content share-sheet" style="max-width:400px;">' +
    '<div class="modal-header"><h3>Share</h3><button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button></div>' +
    '<div class="modal-body">' +
    '<div class="share-sheet__options">' +
    '<div class="share-sheet__option" onclick="copyPostLink(' + postId + ')"><div class="share-sheet__option-icon"><i class="fas fa-link"></i></div><span class="share-sheet__option-label">Copy Link</span></div>' +
    '<div class="share-sheet__option" onclick="window.open(\'https://wa.me/?text=' + encodeURIComponent(url) + '\')"><div class="share-sheet__option-icon"><i class="fab fa-whatsapp" style="color:#25D366;"></i></div><span class="share-sheet__option-label">WhatsApp</span></div>' +
    '<div class="share-sheet__option" onclick="window.open(\'https://t.me/share/url?url=' + encodeURIComponent(url) + '\')"><div class="share-sheet__option-icon"><i class="fab fa-telegram-plane" style="color:#0088cc;"></i></div><span class="share-sheet__option-label">Telegram</span></div>' +
    '</div>' +
    '<div class="share-sheet__link"><input type="text" value="' + url + '" readonly onclick="this.select()"><span class="share-sheet__link-btn" onclick="copyPostLink(' + postId + ')">Copy</span></div>' +
    '</div></div>';
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
};

// Init
document.addEventListener('DOMContentLoaded', function() {
  window.initNavbar();
  window.initTheme();

  const checkAuth = setInterval(() => {
    if (window.authReady) {
      clearInterval(checkAuth);
      if (window.currentUser) {
        window.updateNavbarAvatar();
        showSkeleton(3);
        loadFeed();
        loadStories();
        loadSidebar();
        setupInfiniteScroll();
      }
    }
  }, 50);
});

function setupInfiniteScroll() {
  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) loadFeed();
  }, { threshold: 0.1 });
  const loader = document.getElementById('feed-loader');
  if (loader) observer.observe(loader);
}
