let notificationsOpen = false;

document.addEventListener('DOMContentLoaded', () => {
  const checkAuth = setInterval(() => {
    if (window.authReady) {
      clearInterval(checkAuth);
      if (window.currentUser) {
        updateNotificationBadge();
      }
    }
  }, 50);
});

async function loadNotifications() {
  try {
    const data = await window.api.getNotifications();
    return data;
  } catch (err) {
    return { results: [], unread_count: 0 };
  }
}

async function updateNotificationBadge() {
  try {
    const data = await window.api.getUnreadNotificationCount();
    const badge = document.getElementById('notif-badge');
    if (!badge) return;
    if (data.unread_count > 0) {
      badge.textContent = data.unread_count > 9 ? '9+' : data.unread_count;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  } catch (err) {
    // Silent fail
  }
}

window.toggleNotifications = async function(event) {
  if (event) event.stopPropagation();
  const dropdown = document.getElementById('notif-dropdown');
  if (!dropdown) return;

  if (notificationsOpen) {
    closeNotifications();
    return;
  }

  dropdown.classList.remove('hidden');
  dropdown.innerHTML = '<div class="notif-dropdown__loader"><div class="page-spinner__icon"></div></div>';
  notificationsOpen = true;

  const data = await loadNotifications();
  const notifs = data.results || [];

  if (notifs.length === 0) {
    dropdown.innerHTML = `
      <div class="notif-dropdown__header">
        <h3>Notifications</h3>
      </div>
      <div class="notif-dropdown__empty">
        <div class="notif-dropdown__empty-icon"><i class="far fa-bell"></i></div>
        <div class="notif-dropdown__empty-text">No notifications yet</div>
      </div>
    `;
    return;
  }

  dropdown.innerHTML = `
    <div class="notif-dropdown__header">
      <h3>Notifications</h3>
      <button class="notif-dropdown__mark-read" onclick="markAllRead()">Mark all as read</button>
    </div>
    <div class="notif-dropdown__list">
      ${notifs.map(n => {
        const actorSrc = n.actor && n.actor.profile_picture
          ? window.mediaUrl(n.actor.profile_picture)
          : `https://ui-avatars.com/api/?name=${n.actor ? n.actor.username : 'U'}&background=ddd&color=666&size=40`;
        let text = '';
        let link = '';
        if (n.verb === 'liked') {
          text = 'liked your post';
          if (n.post) link = `/profile.html?post=${n.post}`;
        } else if (n.verb === 'commented') {
          text = 'commented on your post';
          if (n.post) link = `/profile.html?post=${n.post}`;
        } else if (n.verb === 'followed') {
          text = 'started following you';
          link = `/profile.html?u=${n.actor ? n.actor.username : ''}`;
        } else if (n.verb === 'replied') {
          text = 'sent you a message';
          link = '/messages.html';
        } else if (n.verb === 'story_reply') {
          text = 'replied to your story';
          link = '/';
        } else {
          text = n.verb;
        }
        return `
          <a class="notif-dropdown__item ${n.read ? '' : 'notif-dropdown__item--unread'}" href="${link}" onclick="closeNotifications()">
            <div class="notif-dropdown__item-avatar">
              <img src="${actorSrc}" alt="">
            </div>
            <div class="notif-dropdown__item-content">
              <strong>${window.escapeHtml(n.actor ? n.actor.username : 'Someone')}</strong> ${text}
              <div class="notif-dropdown__item-time">${window.formatTimeAgo(n.created_at)}</div>
            </div>
            ${!n.read ? '<div class="notif-dropdown__item-dot"></div>' : ''}
          </a>
        `;
      }).join('')}
    </div>
  `;

  updateNotificationBadge();
};

window.closeNotifications = function() {
  const dropdown = document.getElementById('notif-dropdown');
  if (dropdown) dropdown.classList.add('hidden');
  notificationsOpen = false;
}

window.markAllRead = async function() {
  try {
    await window.api.readAllNotifications();
    const badge = document.getElementById('notif-badge');
    if (badge) badge.classList.add('hidden');
    document.querySelectorAll('.notif-dropdown__item--unread').forEach(el => {
      el.classList.remove('notif-dropdown__item--unread');
      const dot = el.querySelector('.notif-dropdown__item-dot');
      if (dot) dot.remove();
    });
    Toast.success('All notifications marked as read');
  } catch (err) {
    Toast.error(err.message);
  }
}

// Close dropdown on outside click
document.addEventListener('click', (e) => {
  if (notificationsOpen && !e.target.closest('.navbar__notif-wrapper')) {
    closeNotifications();
  }
});

// Periodic badge update
setInterval(updateNotificationBadge, 30000);
