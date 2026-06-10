let activeConversation = null;
let conversations = [];
let pollingInterval = null;
let chatFile = null;

document.addEventListener('DOMContentLoaded', () => {
  window.initNavbar();
  window.initTheme();

  document.getElementById('chat-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  document.getElementById('chat-file-input')?.addEventListener('change', (e) => {
    if (e.target.files[0]) {
      chatFile = e.target.files[0];
      sendMessage();
    }
  });

  document.querySelector('.chat-area__input-btn .fa-smile')?.parentElement?.addEventListener('click', function() {
    toggleEmojiPicker(this);
  });

  const checkAuth = setInterval(() => {
    if (window.authReady) {
      clearInterval(checkAuth);
      if (window.currentUser) {
        window.updateNavbarAvatar();
        loadConversations();

        const params = new URLSearchParams(window.location.search);
        const convId = params.get('conv');
        if (convId) {
          setTimeout(() => openConversation(parseInt(convId)), 500);
        }
      }
    }
  }, 50);
});

async function loadConversations() {
  try {
    conversations = await window.api.getConversations();
    renderConversations();
  } catch (err) {
    document.getElementById('conversation-list').innerHTML = `
      <div class="empty-state" style="padding:40px 20px;">
        <div class="empty-state__text">${window.escapeHtml(err.message)}</div>
      </div>
    `;
  }
}

function renderConversations() {
  const list = document.getElementById('conversation-list');
  if (!conversations.length) {
    list.innerHTML = `
      <div class="empty-state" style="padding:60px 20px;">
        <div class="empty-state__icon"><i class="far fa-comment-dots"></i></div>
        <div class="empty-state__title">No messages yet</div>
        <div class="empty-state__text">Send a message to start a conversation</div>
        <button class="btn btn--primary mt-16" onclick="openNewConversation()">Send Message</button>
      </div>
    `;
    return;
  }

  // Render immediately, then fetch online statuses asynchronously
  renderConvList({});

  const uniqueUsernames = [...new Set(conversations.map(c => c.other_user?.username).filter(Boolean))];
  const onlineStatusMap = {};
  Promise.all(uniqueUsernames.map(u =>
    window.api.getOnlineStatus(u).then(d => { onlineStatusMap[u] = d.is_online; }).catch(() => {})
  )).finally(() => {
    renderConvList(onlineStatusMap);
  });
}

function renderConvList(onlineStatusMap = {}) {
  const list = document.getElementById('conversation-list');
  onlineStatusMap = onlineStatusMap || {};
  list.innerHTML = conversations.map(c => {
    const other = c.other_user || {};
    const avatarSrc = window.mediaUrl(other.profile_picture) || `https://ui-avatars.com/api/?name=${other.username || 'U'}&background=ddd&color=666&size=52`;
    const isActive = activeConversation && activeConversation.id === c.id;
    const isOnline = onlineStatusMap[other.username] || false;

    return `
      <div class="conversation-item ${isActive ? 'conversation-item--active' : ''}" onclick="openConversation(${c.id})" data-conv-id="${c.id}">
        <div class="conversation-item__avatar">
          <img src="${avatarSrc}" alt="">
          ${other.username && !c.is_group ? `<span class="online-dot ${isOnline ? 'online-dot--active' : ''}"></span>` : ''}
        </div>
        <div class="conversation-item__info">
          <div class="conversation-item__top">
            <span class="conversation-item__name">${window.escapeHtml(other.username || c.group_name || 'Unknown')}</span>
            <span class="conversation-item__time">${c.last_message ? window.formatTimeAgo(c.last_message.created_at) : ''}</span>
          </div>
          <div class="conversation-item__preview">${c.last_message ? (c.last_message.sender_id === window.currentUser?.id ? 'You: ' : '') + window.escapeHtml(c.last_message.text) : 'Start a conversation'}</div>
        </div>
      </div>
    `;
  }).join('');
}

async function openConversation(convId) {
  const conv = conversations.find(c => c.id === convId);
  if (!conv) return;

  activeConversation = conv;
  document.getElementById('chat-empty').classList.add('hidden');
  document.getElementById('chat-active').classList.remove('hidden');
  document.getElementById('chat-area').classList.add('chat-area--active');

  const other = conv.other_user || {};
  const avatarSrc = window.mediaUrl(other.profile_picture) || `https://ui-avatars.com/api/?name=${other.username || 'U'}&background=ddd&color=666&size=36`;

  document.getElementById('chat-avatar').querySelector('img').src = avatarSrc;
  document.getElementById('chat-name').textContent = other.username || conv.group_name || 'Unknown';
  document.getElementById('chat-name').onclick = () => {
    if (other.username) window.location.href = `/profile.html?u=${other.username}`;
  };

  // Show online status
  const onlineEl = document.getElementById('chat-online');
  if (other.username && !conv.is_group) {
    window.api.getOnlineStatus(other.username).then(d => {
      onlineEl.textContent = d.is_online ? 'Active now' : '';
    }).catch(() => { onlineEl.textContent = ''; });
  } else {
    onlineEl.textContent = '';
  }

  // Update active state in sidebar
  document.querySelectorAll('.conversation-item').forEach(el => el.classList.remove('conversation-item--active'));
  document.querySelector(`.conversation-item[data-conv-id="${convId}"]`)?.classList.add('conversation-item--active');

  // Load messages
  await loadMessages(convId);
  startPolling(convId);

  // Mark as seen
  window.api.markSeen(convId).catch(() => {});
}

async function loadMessages(convId) {
  const container = document.getElementById('chat-messages');
  container.innerHTML = '<div class="page-spinner"><div class="page-spinner__icon"></div></div>';

  try {
    const messages = await window.api.getMessages(convId);
    if (!messages.length) {
      container.innerHTML = '<div class="chat-area__empty" style="height:100%;"><div class="chat-area__empty-icon"><i class="far fa-comment-dots"></i></div><h3 style="font-size:18px;font-weight:300;">No messages yet</h3><p style="font-size:13px;">Say hello!</p></div>';
      return;
    }
    container.innerHTML = messages.map(m => {
      const isSent = m.sender && m.sender.id === window.currentUser?.id;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const seenUsers = (m.seen_by_users || []).filter(u => u.id !== window.currentUser?.id);
      const isRead = seenUsers.length > 0;
      let mediaHtml = '';
      if (m.media) {
        const src = window.mediaUrl(m.media);
        mediaHtml = `<div class="chat-message__media"><img src="${src}" alt="" onclick="window.open('${src}')"></div>`;
      }
      return `
        <div class="chat-message chat-message--${isSent ? 'sent' : 'received'}">
          ${mediaHtml}
          ${m.text ? window.escapeHtml(m.text) : ''}
          <div class="chat-message__meta">
            <span class="chat-message__time">${time}</span>
            ${isSent ? `<span class="chat-message__status ${isRead ? 'chat-message__status--read' : ''}"><i class="fas fa-check-double"></i></span>` : ''}
          </div>
        </div>
      `;
    }).join('');
    container.scrollTop = container.scrollHeight;
  } catch (err) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state__text">${window.escapeHtml(err.message)}</div></div>`;
  }
}

function startPolling(convId) {
  if (pollingInterval) clearInterval(pollingInterval);
  pollingInterval = setInterval(async () => {
    if (activeConversation && activeConversation.id === convId) {
      try {
        const messages = await window.api.getMessages(convId);
        const container = document.getElementById('chat-messages');
        const currentCount = container.querySelectorAll('.chat-message').length;

        if (messages.length > currentCount) {
          const newMessages = messages.slice(currentCount);
          newMessages.forEach(m => {
            const isSent = m.sender && m.sender.id === window.currentUser?.id;
            const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const seenUsers = (m.seen_by_users || []).filter(u => u.id !== window.currentUser?.id);
            const isRead = seenUsers.length > 0;
            let mediaHtml = '';
            if (m.media) {
              const src = window.mediaUrl(m.media);
              mediaHtml = `<div class="chat-message__media"><img src="${src}" alt="" onclick="window.open('${src}')"></div>`;
            }
            container.insertAdjacentHTML('beforeend', `
              <div class="chat-message chat-message--${isSent ? 'sent' : 'received'}">
                ${mediaHtml}
                ${m.text ? window.escapeHtml(m.text) : ''}
                <div class="chat-message__meta">
                  <span class="chat-message__time">${time}</span>
                  ${isSent ? `<span class="chat-message__status ${isRead ? 'chat-message__status--read' : ''}"><i class="fas fa-check-double"></i></span>` : ''}
                </div>
              </div>
            `);
          });
          container.scrollTop = container.scrollHeight;
          // Reload conversations for last message update
          loadConversations();
        }
      } catch (err) {
        // Silently fail
      }
    }
  }, 3000);
}

function stopPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
}

// Emoji picker
const EMOJIS = ['😀','😃','😄','😁','😅','😂','🤣','😊','😇','🙂','😉','😌','😍','🥰','😘','😗','😋','😛','😝','🤑','🤗','🤩','🤔','🤨','😐','😑','😶','😏','😒','🙄','😬','🤥','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤧','🥵','🥶','🥴','😵','🤯','🤠','🥳','😎','🤓','🧐','😕','😟','🙁','😮','😯','😲','😳','🥺','😢','😭','😤','😠','😡','🤬','😈','👿','💀','☠️','💩','🤡','👹','👺','👻','👽','👾','🤖','🎃','😺','😸','😹','😻','😼','😽','🙀','😿','😾','👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','🦵','🦶','👂','🦻','👃','🧠','🦷','🦴','👀','👁','👅','👄','💋','❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','👍','👎','👊','✊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','🔥','⭐','🌟','✨','⚡','💫','💥','💢','💦','💧','💤','💨','👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','👍','❤️','🔥','🎉','💯','✅','❌','❓','❗','💬','🗨','🗯','💭','🕐','🕑','🕒','🕓','🕔','🕕','🕖','🕗','🕘','🕙','🕚','🕛','🎂','🎄','🎁','🎈','🎉','🎊','🎃','🎄','🎆','🎇','🎨','🎭','🎪','🎤','🎧','🎼','🎹','🥁','🎷','🎸','🎺','🎻','🎬','🏠','🏡','🏢','🏣','🏤','🏥','🏦','🏨','🏩','🏪','🏫','🏬','🏭','🏮','🏯','🏰','💒','🗼','🗽','⛪','🕌','🕍','⛩','🕋','⛲','🌋','🏔','🏕','🏖','🏜','🏝','🏞','🌅','🌄','🌇','🌆','🏙','🌃','🌌','🌉','🌁','⌚','📱','💻','⌨️','🖥','🖨','🖱','🖲','🕹','🗄','📀','💿','📷','📸','📹','🎥','📽','🎞','📞','☎️','📟','📠','📺','📻','🎙','🎚','🎛','⏰','⏱','⏲','🕰','📡','🔋','🔌','💡','🔦','🕯','🗑','🛢','💸','💵','💴','💶','💷','💰','💳','💎','⚖️','🔧','🔨','⚒','🛠','⛏','🔩','⚙','🗜','🔫','💣','🔪','🗡','⚔','🛡','🚬','⚰','⚱','🏺','🔮','📿','💈','⚗','🔭','🔬','🕳','💊','💉','🩸','🩹','🩺','🌡','🏷','🔖','🚰','🚿','🛁','🛀','🪥','🪒','🪞','🪟','🛋','🪑','🚪','🛏','🛌','🧸','🖼','🪞','🪟','🛋','🪑','🚪','🛏','🛌','🧸','🖼','🎈','🎉','🎊','🎀','🎁','🎗','🎞','🎟','🎫','🎖','🏆','🏅','🥇','🥈','🥉','⚽','⚾','🥎','🏀','🏐','🏈','🏉','🎾','🥏','🎳','🏏','🏑','🏒','🏓','🏸','🏹','🎣','🥊','🥋','🎽','🛹','🛼','🛷','⛸','🥌','🎿','⛷','🏂','🏋','🏌','🏄','🏊','🤽','🤾','🤺','⛹','🏇','🧘','🏃','🚶','🧍','🧎','🏌','🏄','🏊','🤽','🤾','🤺','⛹','🏇','🧘','🏃','🚶','🧍','🧎','🚣','🏋','🤸','🤼','🤼','🤼','🤼','🤽','🤾','🤺','⛹','🏇','🧘','🏃','🚶','🧍','🧎','🚣','🏋','🤸','🤼','🤼','🤼','🚴','🚵','🤹','🎪','🎭','🎨','🎬','🎤','🎧','🎼','🎹','🥁','🎷','🎸','🎺','🎻','🎲','♟','🎯','🎱','🎮','🎰','🎴','🀄','🃏','🀄','🎴','🃏','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','🦵','🦶','👂','🦻','👃','🧠','🦷','🦴','👀','👁','👅','👄','💋'];

let emojiPickerOpen = false;

function toggleEmojiPicker(btn) {
  const existing = document.getElementById('emoji-picker');
  if (existing) { existing.remove(); emojiPickerOpen = false; return; }
  
  const picker = document.createElement('div');
  picker.id = 'emoji-picker';
  picker.className = 'emoji-picker';
  
  const rows = [];
  for (let i = 0; i < EMOJIS.length; i += 8) {
    rows.push(EMOJIS.slice(i, i + 8));
  }
  
  picker.innerHTML = '<div class="emoji-picker__header">Emoji</div><div class="emoji-picker__grid">' + 
    rows.map(row => row.map(e => `<span class="emoji-picker__item" onclick="insertEmoji('${e}')">${e}</span>`).join('')).join('') +
    '</div>';
  
  btn.parentElement.appendChild(picker);
  emojiPickerOpen = true;
}

window.insertEmoji = function(emoji) {
  const input = document.getElementById('chat-input');
  if (input) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = input.value.substring(0, start) + emoji + input.value.substring(end);
    input.selectionStart = input.selectionEnd = start + emoji.length;
    input.focus();
  }
  const picker = document.getElementById('emoji-picker');
  if (picker) { picker.remove(); emojiPickerOpen = false; }
};

document.addEventListener('click', function(e) {
  if (!e.target.closest('.chat-area__input') && !e.target.closest('.emoji-picker')) {
    const picker = document.getElementById('emoji-picker');
    if (picker) { picker.remove(); emojiPickerOpen = false; }
  }
});

async function sendMessage() {
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  const btn = document.getElementById('chat-send-btn');

  if (!text && !chatFile) return;

  if (!activeConversation) return;

  btn.disabled = true;

  try {
    const formData = new FormData();
    if (text) formData.append('text', text);
    if (chatFile) formData.append('media', chatFile);

    await window.api.sendMessage(activeConversation.id, formData);
    input.value = '';
    chatFile = null;
    await loadMessages(activeConversation.id);
    loadConversations();
  } catch (err) {
    Toast.error('Failed to send message');
  } finally {
    btn.disabled = false;
  }
}

function closeChat() {
  activeConversation = null;
  stopPolling();
  document.getElementById('chat-active').classList.add('hidden');
  document.getElementById('chat-empty').classList.remove('hidden');
  document.getElementById('chat-area').classList.remove('chat-area--active');
}

function openNewConversation() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:400px;">
      <div class="modal-header">
        <h3>New Message</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <p style="font-size:13px;color:var(--text-muted);margin-bottom:8px;">Enter username to start a conversation</p>
        <input class="auth-card__input" id="new-conv-username" placeholder="Username" autocomplete="off">
        <div id="new-conv-error" style="color:var(--danger);font-size:13px;margin-top:4px;"></div>
        <button class="btn btn--primary w-full mt-16" onclick="createNewConversation()">Send Message</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  document.getElementById('new-conv-username').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') createNewConversation();
  });
}

async function createNewConversation() {
  const input = document.getElementById('new-conv-username');
  const username = input.value.trim();
  const error = document.getElementById('new-conv-error');

  if (!username) {
    error.textContent = 'Please enter a username';
    return;
  }

  error.textContent = '';
  try {
    const conv = await window.api.createConversation(username);
    closeModal(input);
    await loadConversations();
    openConversation(conv.id);
  } catch (err) {
    error.textContent = err.message;
  }
}
