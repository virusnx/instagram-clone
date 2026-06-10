let selectedFiles = [];

function openCreatePostModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:600px;">
      <div class="modal-header">
        <h3>Create new post</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div class="create-post__dropzone" id="dropzone" onclick="document.getElementById('file-input').click()">
          <div class="create-post__dropzone-icon"><i class="fas fa-cloud-upload-alt"></i></div>
          <div class="create-post__dropzone-text">Drag photos and videos here</div>
          <div class="create-post__dropzone-sub">Select from computer</div>
          <button class="btn btn--primary" onclick="event.stopPropagation(); document.getElementById('file-input').click()">Select from computer</button>
        </div>
        <input type="file" id="file-input" multiple accept="image/*,video/*" style="display:none" onchange="handleFileSelect(event)">
        <div class="create-post__preview" id="post-preview"></div>
        <textarea class="create-post__caption" id="post-caption" placeholder="Write a caption..." style="${selectedFiles.length ? '' : 'display:none'}"></textarea>
        <input class="create-post__location" id="post-location" placeholder="Add location" style="${selectedFiles.length ? '' : 'display:none'}">
        <button class="btn btn--primary w-full mt-16" id="share-btn" onclick="sharePost()" style="${selectedFiles.length ? '' : 'display:none'}">
          Share
        </button>
        <div id="post-error" style="color:var(--danger);font-size:13px;margin-top:8px;text-align:center;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));
  selectedFiles = [];

  // Drag and drop
  const dropzone = document.getElementById('dropzone');
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = 'var(--accent)';
    dropzone.style.background = 'var(--bg-hover)';
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.style.borderColor = '';
    dropzone.style.background = '';
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = '';
    dropzone.style.background = '';
    if (e.dataTransfer.files.length) {
      handleFiles(e.dataTransfer.files);
    }
  });
}

function handleFileSelect(event) {
  if (event.target.files.length) {
    handleFiles(event.target.files);
  }
}

function handleFiles(files) {
  const maxFiles = 10;
  const remaining = maxFiles - selectedFiles.length;
  if (remaining <= 0) {
    Toast.error(`Maximum ${maxFiles} files allowed`);
    return;
  }
  const toAdd = Array.from(files).slice(0, remaining);
  selectedFiles = selectedFiles.concat(toAdd);
  updatePreview();
}

function updatePreview() {
  const preview = document.getElementById('post-preview');
  const caption = document.getElementById('post-caption');
  const location = document.getElementById('post-location');
  const shareBtn = document.getElementById('share-btn');

  if (!preview) return;

  if (selectedFiles.length === 0) {
    preview.innerHTML = '';
    caption.style.display = 'none';
    location.style.display = 'none';
    shareBtn.style.display = 'none';
    return;
  }

  caption.style.display = '';
  location.style.display = '';
  shareBtn.style.display = '';

  preview.innerHTML = selectedFiles.map((file, idx) => {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    return `
      <div class="create-post__preview-item">
        ${isVideo ? `<video src="${url}"></video>` : `<img src="${url}" alt="">`}
        <div class="create-post__preview-remove" onclick="removeFile(${idx})"><i class="fas fa-times"></i></div>
      </div>
    `;
  }).join('');
}

function removeFile(idx) {
  selectedFiles.splice(idx, 1);
  updatePreview();
}

async function sharePost() {
  const caption = document.getElementById('post-caption').value.trim();
  const location = document.getElementById('post-location').value.trim();
  const error = document.getElementById('post-error');
  const btn = document.getElementById('share-btn');

  if (!selectedFiles.length) {
    error.textContent = 'Please select at least one file';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Sharing...';
  error.textContent = '';

  try {
    const formData = new FormData();
    formData.append('caption', caption);
    if (location) formData.append('location', location);
    formData.append('is_carousel', selectedFiles.length > 1 ? 'true' : 'false');
    selectedFiles.forEach(f => formData.append('files', f));

    await window.api.createPost(formData);
    Toast.success('Post created!');
    closeModal(btn);
    // Reload feed
    if (typeof loadFeed === 'function') {
      feedCursor = null;
      feedHasNext = true;
      showSkeleton(2);
      loadFeed();
    }
  } catch (err) {
    error.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Share';
  }
}

function closeModal(el) {
  const overlay = el.closest('.modal-overlay');
  if (overlay) {
    overlay.classList.remove('modal-overlay--active');
    setTimeout(() => overlay.remove(), 250);
  }
}

function openCreateStoryModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-width:480px;">
      <div class="modal-header">
        <h3>Create story</h3>
        <button class="modal-close" onclick="closeModal(this)"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div class="create-post__dropzone" id="story-dropzone" onclick="document.getElementById('story-file-input').click()">
          <div class="create-post__dropzone-icon"><i class="fas fa-cloud-upload-alt"></i></div>
          <div class="create-post__dropzone-text">Tap to add to your story</div>
          <button class="btn btn--primary" onclick="event.stopPropagation(); document.getElementById('story-file-input').click()">Select photo or video</button>
        </div>
        <input type="file" id="story-file-input" accept="image/*,video/*" style="display:none" onchange="handleStoryFileSelect(event)">
        <div class="create-post__preview" id="story-preview" style="display:none;"></div>
        <textarea class="create-post__caption" id="story-text" placeholder="Add text..." style="display:none;"></textarea>
        <button class="btn btn--primary w-full mt-16" id="story-share-btn" onclick="shareStory()" style="display:none;">Share</button>
        <div id="story-error" style="color:var(--danger);font-size:13px;margin-top:8px;text-align:center;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('modal-overlay--active'));

  document.getElementById('story-dropzone').addEventListener('dragover', (e) => {
    e.preventDefault();
    e.target.style.borderColor = 'var(--accent)';
    e.target.style.background = 'var(--bg-hover)';
  });
  document.getElementById('story-dropzone').addEventListener('dragleave', (e) => {
    e.target.style.borderColor = '';
    e.target.style.background = '';
  });
  document.getElementById('story-dropzone').addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) {
      handleStoryFile(e.dataTransfer.files[0]);
    }
  });
}

let storyFile = null;

function handleStoryFileSelect(event) {
  if (event.target.files.length) {
    handleStoryFile(event.target.files[0]);
  }
}

function handleStoryFile(file) {
  storyFile = file;
  document.getElementById('story-dropzone').style.display = 'none';
  document.getElementById('story-file-input').style.display = 'none';
  const preview = document.getElementById('story-preview');
  preview.style.display = '';
  const url = URL.createObjectURL(file);
  const isVideo = file.type.startsWith('video/');
  preview.innerHTML = `
    ${isVideo ? `<video src="${url}" muted autoplay loop style="max-height:300px;border-radius:8px;"></video>` : `<img src="${url}" style="max-height:300px;border-radius:8px;">`}
    <div class="create-post__preview-remove" onclick="removeStoryFile()"><i class="fas fa-times"></i></div>
  `;
  document.getElementById('story-text').style.display = '';
  document.getElementById('story-share-btn').style.display = '';
}

function removeStoryFile() {
  storyFile = null;
  document.getElementById('story-preview').innerHTML = '';
  document.getElementById('story-preview').style.display = 'none';
  document.getElementById('story-text').style.display = 'none';
  document.getElementById('story-share-btn').style.display = 'none';
  document.getElementById('story-dropzone').style.display = '';
  document.getElementById('story-file-input').style.display = 'none';
}

async function shareStory() {
  const text = document.getElementById('story-text').value.trim();
  const error = document.getElementById('story-error');
  const btn = document.getElementById('story-share-btn');

  if (!storyFile) {
    error.textContent = 'Please select a photo or video';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Sharing...';
  error.textContent = '';

  try {
    const formData = new FormData();
    formData.append('media', storyFile);
    if (text) formData.append('text', text);
    await window.api.createStory(formData);
    Toast.success('Story created!');
    closeModal(btn);
    storyFile = null;
  } catch (err) {
    error.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Share';
  }
}
