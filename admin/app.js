// Admin Application
(function() {
  'use strict';

  // State
  let projects = [];
  let currentProject = null;
  let currentPhotos = [];
  let currentUpdates = [];
  let editingPhotoId = null;
  let viewer = null;
  let editingUpdateId = null;
  let currentUpdateMedia = [];
  let creatingUpdate = false;
  // What changed while the update window was open, sent as one Telegram alert when it closes.
  // Its photos and videos have their own alert once they are all in.
  let updateAlert = null;
  let recognition = null;
  let activeRecordingBtn = null;

  // Type labels
  const typeLabels = {
    hdb: 'HDB',
    condo: 'Condo',
    landed: 'Landed',
    commercial: 'Commercial',
    other: 'Other'
  };

  // DOM Elements
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Check authentication
  async function checkAuth() {
    try {
      const res = await fetch('/api/auth/check');
      const data = await res.json();
      if (!data.authenticated) {
        window.location.href = '/admin/login.html?redirect=' + encodeURIComponent(window.location.pathname + window.location.hash);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Auth check failed:', e);
      window.location.href = '/admin/login.html';
      return false;
    }
  }

  // Toast notifications
  // `stay` is for news she must not miss, like a file that was not added. It stays until she taps it.
  function showToast(message, type = 'info', stay = false) {
    const container = $('#toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = stay ? `${message} Tap to close.` : message;
    container.appendChild(toast);
    if (stay) toast.addEventListener('click', () => toast.remove());
    else setTimeout(() => toast.remove(), 3000);
  }

  // Load projects
  async function loadProjects() {
    try {
      const res = await fetch('/api/projects/list');
      if (!res.ok) throw new Error('Failed to load projects');
      projects = await res.json();
      renderProjectsList();
    } catch (e) {
      console.error('Error loading projects:', e);
      showToast('Failed to load projects', 'error');
    }
  }

  // Render projects list
  function renderProjectsList() {
    const container = $('#projectsList');
    const countEl = $('#projectCount');
    
    countEl.textContent = `${projects.length} project${projects.length !== 1 ? 's' : ''}`;

    if (projects.length === 0) {
      container.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <div class="empty-icon">📁</div>
            <div class="empty-title">No projects yet</div>
            <p class="empty-text">Projects will be auto-seeded when data storage is first accessed.</p>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = projects.map(p => `
      <div class="project-card" data-id="${p.id}">
        <div class="project-thumb">
          ${p.heroImageUrl ? `<img src="${p.heroImageUrl}" alt="">` : ''}
        </div>
        <div class="project-info">
          <div class="project-name">${escapeHtml(p.name)}</div>
          <div class="project-meta">${escapeHtml(p.location)} · ${typeLabels[p.type] || p.type}</div>
          <div class="project-badges">
            <span class="badge badge-status">${p.status === 'in_progress' ? 'In Progress' : 'Completed'}</span>
            ${p.okToShare ? '<span class="badge badge-share">OK to share</span>' : ''}
          </div>
          <div class="count-bubbles">
            ${countBubble(p.updateCount, 'update')}
            ${countBubble(p.photoCount, 'photo')}
            ${p.videoCount ? countBubble(p.videoCount, 'video') : ''}
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm quick-update" data-id="${p.id}">+ Update</button>
      </div>
    `).join('');

    // Add click handlers
    $$('.project-card').forEach(card => {
      card.addEventListener('click', () => { location.hash = `project-${card.dataset.id}`; });
    });

    $$('.quick-update').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        addUpdateNext = true;
        location.hash = `project-${btn.dataset.id}`;
      });
    });
  }

  function countBubble(count, label) {
    return `<span class="count-bubble ${count ? '' : 'empty'}"><strong>${count}</strong> ${label}${count === 1 ? '' : 's'}</span>`;
  }

  function updateTabCounts() {
    $('#photosTab').textContent = `General photos (${currentPhotos.filter(p => !p.updateId).length})`;
    $('#updatesTab').textContent = `Updates (${currentUpdates.length})`;
  }

  // Open project editor
  async function openProjectEditor(projectId) {
    if (projectId) {
      try {
        const res = await fetch(`/api/projects/${projectId}`);
        if (!res.ok) throw new Error('Failed to load project');
        const data = await res.json();
        currentProject = data;
        currentPhotos = data.photos || [];
        currentUpdates = data.updates || [];
      } catch (e) {
        console.error('Error loading project:', e);
        showToast('Failed to load project', 'error');
        return false;
      }
    } else {
      currentProject = {
        name: '',
        location: '',
        type: 'hdb',
        status: 'in_progress',
        summary: '',
        storyDifficultRequest: '',
        storyConstraints: '',
        storySolution: '',
        storyProudDetail: '',
        storyNotes: '',
        okToShare: true
      };
      currentPhotos = [];
      currentUpdates = [];
    }

    // Populate form
    $('#projectName').value = currentProject.name || '';
    $('#projectLocation').value = currentProject.location || '';
    $('#projectType').value = currentProject.type || 'hdb';
    $('#projectStatus').value = currentProject.status || 'in_progress';
    $('#projectSummary').value = currentProject.summary || '';
    
    // Older projects have their brief split across several fields
    $('#projectBrief').value = [
      currentProject.storyDifficultRequest,
      currentProject.storyConstraints,
      currentProject.storySolution,
      currentProject.storyProudDetail,
      currentProject.storyNotes
    ].filter(Boolean).join('\n\n');
    $('#okToShare').checked = currentProject.okToShare !== false;

    // Update UI
    $('#editorTitle').textContent = projectId ? currentProject.name : 'New Project';
    $('#deleteProjectBtn').hidden = !projectId;
    // Updates and photos are linked by project ID, so they need a created project
    $('#editorTabs').hidden = !projectId;
    $('#saveProjectBtn').textContent = projectId ? 'Save Changes' : 'Create Project';
    
    updateTabCounts();
    renderPhotoGrid();
    renderUpdatesList();
    showView('editor');
    switchTab(projectId ? 'updates' : 'details');
    savedForm = projectForm();
    return true;
  }

  // Save project
  async function saveProject() {
    const data = {
      name: $('#projectName').value,
      location: $('#projectLocation').value,
      type: $('#projectType').value,
      status: $('#projectStatus').value,
      summary: $('#projectSummary').value,
      storyDifficultRequest: '',
      storyConstraints: '',
      storySolution: '',
      storyProudDetail: '',
      storyNotes: $('#projectBrief').value,
      okToShare: $('#okToShare').checked
    };

    if (!data.name || !data.location) {
      showToast('Name and location are required', 'error');
      return;
    }

    try {
      const isNew = !currentProject.id;
      const url = isNew ? '/api/projects' : `/api/projects/${currentProject.id}`;
      const method = isNew ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      if (!res.ok) throw new Error('Failed to save project');
      
      const saved = await res.json();
      currentProject = saved;
      
      showToast(isNew ? 'Project created!' : 'Changes saved', 'success');
      $('#editorTitle').textContent = saved.name;
      $('#deleteProjectBtn').hidden = false;
      $('#editorTabs').hidden = false;
      $('#saveProjectBtn').textContent = 'Save Changes';
      savedForm = projectForm();
      if (isNew) {
        openHash = `project-${saved.id}`;
        history.replaceState(null, '', `#${openHash}`);
        switchTab('updates');
      }

      // Reload projects list
      await loadProjects();
    } catch (e) {
      console.error('Error saving project:', e);
      showToast('Failed to save project', 'error');
    }
  }

  // Delete project
  async function deleteProject() {
    if (!currentProject.id) return;

    try {
      const res = await fetch(`/api/projects/${currentProject.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete project');
      
      const deletedId = currentProject.id;
      uploads.removeWhere(i => i.projectId === deletedId);
      showToast('Project deleted', 'success');
      hideModal('deleteModal');
      savedForm = null;
      location.hash = '';
    } catch (e) {
      console.error('Error deleting project:', e);
      showToast('Failed to delete project', 'error');
    }
  }

  // Lists never load a video itself: raw clips are large, and downloads are limited
  function thumb(media, className = '') {
    const src = media.mediaType === 'video' ? media.posterUrl : media.url;
    return src
      ? `<img class="${className}" src="${src}" alt="" loading="lazy">`
      : `<div class="video-blank ${className}"></div>`;
  }

  // Photo handling
  function renderPhotoGrid() {
    const container = $('#photoGrid');
    const generalPhotos = currentPhotos.filter(p => !p.updateId);
    
    if (generalPhotos.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">🖼️</div>
          <div class="empty-title">No general photos</div>
          <p class="empty-text">Upload photos not tied to a specific update.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = generalPhotos.map(p => `
      <div class="photo-item" data-id="${p.id}">
        ${thumb(p)}
        ${p.mediaType === 'video' ? '<div class="video-indicator">▶</div>' : ''}
        <div class="photo-overlay">
          <div class="photo-tags">
            ${p.useOnWebsite ? '<span class="photo-tag">Web</span>' : ''}
            ${p.useForContent ? '<span class="photo-tag">Content</span>' : ''}
            <span class="photo-tag">${p.stage}</span>
          </div>
        </div>
        <div class="photo-actions">
          <button type="button" class="photo-action-btn edit-photo" data-id="${p.id}" title="Edit">✎</button>
          <button type="button" class="photo-action-btn delete delete-photo" data-id="${p.id}" title="Delete">×</button>
        </div>
      </div>
    `).join('');

    // Add event listeners
    container.querySelectorAll('.photo-item').forEach((item, i) => {
      item.addEventListener('click', () => openViewer(generalPhotos, i));
    });

    $$('.edit-photo').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPhotoModal(btn.dataset.id);
      });
    });

    $$('.delete-photo').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await deletePhoto(btn.dataset.id);
      });
    });
  }

  // Updates handling
  function renderUpdatesList() {
    const container = $('#updatesList');
    
    if (currentUpdates.length === 0) {
      container.innerHTML = `
        <div class="updates-empty">
          <div class="updates-empty-icon">📝</div>
          <div>No updates yet</div>
          <p class="text-muted">Add site visit updates with photos and notes.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = currentUpdates.map(u => {
      const updateMedia = currentPhotos.filter(p => p.updateId === u.id);
      const dateObj = new Date(u.date + 'T00:00:00');
      const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      
      return `
        <div class="update-card" data-id="${u.id}">
          <div class="update-header">
            <span class="update-date">${dateStr}</span>
            <span class="update-media-count">${updateMedia.length} media</span>
          </div>
          ${u.notes ? `<div class="update-body"><div class="update-notes">${escapeHtml(u.notes)}</div></div>` : ''}
          ${updateMedia.length > 0 ? `
            <div class="update-media-preview">
              ${updateMedia.slice(0, 5).map(m => thumb(m, 'update-media-thumb')).join('')}
              ${updateMedia.length > 5 ? `<span class="update-media-thumb" style="display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--ink-soft);font-size:12px;">+${updateMedia.length - 5}</span>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    $$('.update-card').forEach(card => {
      card.addEventListener('click', () => openUpdateModal(card.dataset.id));
      card.querySelectorAll('.update-media-thumb').forEach((el, i) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          openViewer(currentPhotos.filter(p => p.updateId === card.dataset.id), i);
        });
      });
    });
  }

  function openUpdateModal(updateId = null) {
    editingUpdateId = updateId;
    updateAlert = { updateId, newUpdate: !updateId, notes: currentUpdates.find(u => u.id === updateId)?.notes || '' };
    
    if (updateId) {
      const update = currentUpdates.find(u => u.id === updateId);
      if (!update) return;
      
      $('#updateModalTitle').textContent = 'Edit Update';
      $('#updateDate').value = update.date;
      $('#updateNotes').value = update.notes || '';
      $('#deleteUpdateBtn').hidden = false;
      currentUpdateMedia = currentPhotos.filter(p => p.updateId === updateId);
    } else {
      $('#updateModalTitle').textContent = 'Add Update';
      $('#updateDate').value = new Date().toISOString().split('T')[0];
      $('#updateNotes').value = '';
      $('#deleteUpdateBtn').hidden = true;
      currentUpdateMedia = [];
    }
    
    renderUpdateMediaGrid();
    renderPendingMedia();
    showModal('updateModal');
  }

  function renderUpdateMediaGrid() {
    const container = $('#updateMediaGrid');
    
    if (currentUpdateMedia.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = currentUpdateMedia.map(m => `
      <div class="media-item" data-id="${m.id}">
        ${thumb(m)}
        ${m.mediaType === 'video' ? '<div class="video-indicator">▶</div>' : ''}
        <div class="media-item-actions">
          <button type="button" class="media-action-btn delete" data-id="${m.id}" title="Delete">×</button>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('.media-item').forEach((item, i) => {
      item.addEventListener('click', () => openViewer(currentUpdateMedia, i));
    });

    container.querySelectorAll('.media-action-btn.delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await deleteUpdateMedia(btn.dataset.id);
      });
    });
  }

  async function deleteUpdateMedia(mediaId) {
    if (!confirm('Delete this for good?')) return;
    try {
      const res = await fetch(`/api/photos/${mediaId}`, { method: 'DELETE' });
      if (res.ok) {
        currentUpdateMedia = currentUpdateMedia.filter(m => m.id !== mediaId);
        currentPhotos = currentPhotos.filter(p => p.id !== mediaId);
        renderUpdateMediaGrid();
        showToast('Media deleted', 'success');
      }
    } catch (e) {
      console.error('Error deleting media:', e);
      showToast('Failed to delete media', 'error');
    }
  }

  async function createUpdateFromForm() {
    const res = await fetch('/api/updates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: currentProject.id,
        date: $('#updateDate').value,
        notes: $('#updateNotes').value
      })
    });
    if (!res.ok) throw new Error('Failed to create');
    const update = await res.json();
    currentUpdates.unshift(update);
    updateTabCounts();
    return update;
  }

  async function saveUpdate() {
    const date = $('#updateDate').value;
    const notes = $('#updateNotes').value;

    if (!currentProject.id) {
      showToast('Save the project first', 'error');
      return;
    }

    try {
      if (editingUpdateId) {
        const res = await fetch(`/api/updates/${editingUpdateId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, notes })
        });
        if (!res.ok) throw new Error('Failed to update');
        const update = await res.json();
        
        const idx = currentUpdates.findIndex(u => u.id === editingUpdateId);
        if (idx !== -1) currentUpdates[idx] = update;
      } else {
        updateAlert.updateId = (await createUpdateFromForm()).id;
      }

      hideModal('updateModal');
      renderUpdatesList();
      updateTabCounts();
      showToast(editingUpdateId ? 'Update saved' : 'Update added', 'success');
    } catch (e) {
      console.error('Error saving update:', e);
      showToast('Failed to save update', 'error');
    }
  }

  async function deleteUpdate() {
    if (!editingUpdateId) return;

    try {
      const res = await fetch(`/api/updates/${editingUpdateId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      
      currentPhotos = currentPhotos.filter(p => p.updateId !== editingUpdateId);
      currentUpdates = currentUpdates.filter(u => u.id !== editingUpdateId);
      const deletedId = editingUpdateId;
      uploads.removeWhere(i => i.updateId === deletedId);
      updateAlert = null;
      
      hideModal('deleteUpdateModal');
      hideModal('updateModal');
      renderUpdatesList();
      updateTabCounts();
      showToast('Update deleted', 'success');
    } catch (e) {
      console.error('Error deleting update:', e);
      showToast('Failed to delete update', 'error');
    }
  }

  // The same limit as api/_lib/presign.ts
  function acceptedFiles(files) {
    const refused = [];
    const accepted = [...files].filter(file => {
      const error = !file.type.startsWith('video/') && !file.type.startsWith('image/') ? 'not a photo or video'
        : file.size > 500 * 1024 * 1024 ? `${Math.round(file.size / 1024 / 1024)} MB, over the 500 MB limit`
        : null;
      if (error) refused.push({ name: file.name, type: file.type, size: file.size, error });
      return !error;
    });
    if (refused.length) {
      const tooBig = refused.some(f => f.error.includes('limit'));
      showToast(`Not added: ${refused.map(f => `${f.name} (${f.error})`).join(', ')}.${tooBig ? ' Trim the video, or record in 1080p instead of 4K.' : ''}`, 'error', true);
      sendFailureAlert(refused);
    }
    return accepted;
  }

  async function uploadUpdateMedia(files) {
    if (!currentProject.id) {
      showToast('Save the project first', 'error');
      return;
    }

    const accepted = acceptedFiles(files), projectId = currentProject.id, alert = updateAlert;
    if (!accepted.length) return;
    const count = accepted.length > 1 ? `${accepted.length} files were` : '1 file was';
    if (creatingUpdate) {
      showToast(`Still saving the update, so ${count} not added. Add again now.`, 'error', true);
      return;
    }

    let updateId = editingUpdateId;
    if (!updateId) {
      // Media is linked by update ID, so a new update has to be saved before its first file
      creatingUpdate = $('#saveUpdateEdit').disabled = true;
      try {
        updateId = (await createUpdateFromForm()).id;
      } catch (e) {
        console.error('Error saving update:', e);
        showToast(`The update could not be saved, so ${count} not added. Check your connection and add again.`, 'error', true);
        return;
      } finally {
        creatingUpdate = $('#saveUpdateEdit').disabled = false;
      }
      // She may have closed the window while it was saving
      if (updateAlert === alert) {
        editingUpdateId = alert.updateId = updateId;
        $('#updateModalTitle').textContent = 'Edit Update';
        $('#deleteUpdateBtn').hidden = false;
      }
      renderUpdatesList();
    }
    await uploads.add(accepted, { projectId, updateId });
  }

  async function uploadFiles(files) {
    if (!currentProject.id) {
      showToast('Save the project first before uploading photos', 'error');
      return;
    }
    const accepted = acceptedFiles(files);
    if (accepted.length) await uploads.add(accepted, { projectId: currentProject.id, updateId: null });
  }

  // Uploads carry on while she uses the rest of the admin
  const uploads = createUploadQueue({
    async prepare(file, item) {
      if (item.postId) return { blob: file };
      if (item.type.startsWith('image/')) return { blob: await resizeImage(file, 1920) };
      return { blob: file, poster: await videoStill(file) };
    },
    onChange: renderUploadStatus,
    onUploaded: showUploaded,
    onBatchDone(items) {
      if (items[0].postId) return;
      showToast(`${items.length} file${items.length > 1 ? 's' : ''} uploaded`, 'success');
      sendAlert({ projectId: items[0].projectId, updateId: items[0].updateId, media: items });
    },
    onFailed: sendFailureAlert
  });

  let uploadStatus = { items: [], percent: 0, problem: null, screenLocks: false };

  function renderUploadStatus(change) {
    Object.assign(uploadStatus, change);
    const { items, percent, problem, screenLocks } = uploadStatus;
    const waiting = items.filter(i => i.state === 'waiting').length;
    const failedItems = items.filter(i => i.state === 'failed'), failed = failedItems.length;
    const unsaved = items.filter(i => i.state === 'waiting' && i.unsaved).length;
    const files = (n) => `${n} file${n === 1 ? '' : 's'}`;

    $('#uploadBar').hidden = !waiting && !failed;
    $('#uploadBarSending').hidden = !waiting;
    $('#uploadBarFill').style.width = `${percent}%`;
    $('#uploadBarSignIn').hidden = problem !== 'signin';
    $('#uploadBarTitle').textContent =
      problem === 'signin' ? `${files(waiting)} waiting. Log in again to finish.` :
      problem === 'offline' ? `No connection. ${files(waiting)} will upload when you are back online.` :
      `Uploading, ${files(waiting)} left (${percent}%)`;
    $('#uploadBarHint').textContent =
      unsaved ? `Your phone is too full to keep ${files(unsaved)}, so stay on this page until they finish.` :
      screenLocks ? 'Keep the screen on until this finishes. It pauses when the phone locks, and Low Power Mode locks it sooner.' :
      'Keep using the admin. If you leave Safari it pauses, then carries on when you open this page again.';
    $('#uploadBarFailed').hidden = !failed;
    $('#uploadBarFailedText').textContent = `${files(failed)} did not upload: ` +
      failedItems.slice(0, 5).map(i => `${i.name} (${i.error || 'it failed'})`).join(', ') +
      (failed > 5 ? ` and ${failed - 5} more.` : '.');

    if (change.items) renderPendingMedia();
  }

  function renderPendingMedia() {
    const count = uploadStatus.items.filter(i => i.state === 'waiting' && i.updateId && i.updateId === editingUpdateId).length;
    $('#updateMediaPending').hidden = !count;
    $('#updateMediaPending').textContent = `${count} still uploading. You can tap Save now, but keep this page open in Safari until they finish.`;
  }

  function showUploaded(item, result) {
    if (item.postId) {
      showToast(item.clip ? 'Clip uploaded' : 'Got it! We will edit you in.', 'success');
      // Drawing the post again would clear a comment she is writing
      if (!$('#postView').hidden && currentPost?.id === item.postId && !$('#commentText')?.value) renderPost(result);
      return;
    }
    if (currentProject?.id !== item.projectId || currentPhotos.some(p => p.id === result.id)) return;
    currentPhotos.push(result);
    if (item.updateId && item.updateId === editingUpdateId) {
      currentUpdateMedia.push(result);
      renderUpdateMediaGrid();
    }
    updateTabCounts();
    renderPhotoGrid();
    renderUpdatesList();
  }

  // One Telegram alert per batch of uploads, not one per file. It is sent in the background and
  // never shows an error, because the alert is for us, not for her.
  function sendAlert({ projectId, updateId = null, newUpdate = false, noteChanged = false, media = [] }) {
    fetch('/api/photos/upload?step=notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // keepalive lets it finish even if she closes the tab straight after
      keepalive: true,
      body: JSON.stringify({
        projectId,
        updateId,
        newUpdate,
        noteChanged,
        photos: media.filter(m => m.mediaType !== 'video').length,
        videos: media.filter(m => m.mediaType === 'video').length,
      }),
    }).catch(() => {});
  }

  // Tells us when a file did not make it, with its kind, size and the reason. Never its name.
  function sendFailureAlert(items) {
    fetch('/api/photos/upload?step=notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        failed: items.map(i => ({ kind: i.type.startsWith('video/') ? 'video' : 'photo', size: i.size, error: i.error || 'failed' })),
      }),
    }).catch(() => {});
  }

  function sendUpdateAlert() {
    const a = updateAlert, saved = a && currentUpdates.find(u => u.id === a.updateId);
    updateAlert = null;
    if (!saved || !currentProject?.id) return;
    const noteChanged = !a.newUpdate && (saved.notes || '') !== a.notes;
    if (a.newUpdate || noteChanged) {
      sendAlert({ projectId: currentProject.id, updateId: a.updateId, newUpdate: a.newUpdate, noteChanged });
    }
  }

  async function deletePhoto(photoId) {
    if (!confirm('Delete this for good?')) return;
    try {
      const res = await fetch(`/api/photos/${photoId}`, { method: 'DELETE' });
      if (res.ok) {
        currentPhotos = currentPhotos.filter(p => p.id !== photoId);
        updateTabCounts();
        renderPhotoGrid();
        showToast('Photo deleted', 'success');
      }
    } catch (e) {
      console.error('Error deleting photo:', e);
      showToast('Failed to delete photo', 'error');
    }
  }

  // Full-screen viewer: the list it was opened from, and where in it we are
  function openViewer(items, index) {
    viewer = { items, index };
    showViewerItem();
    showModal('viewerModal');
  }

  function showViewerItem() {
    const { items, index } = viewer, media = items[index], isVideo = media.mediaType === 'video';
    const img = $('#viewerImg'), video = $('#viewerVideo');
    video.pause();
    img.hidden = isVideo;
    video.hidden = !isVideo;
    // Emptied first, so the last photo doesn't linger while the next one loads
    img.removeAttribute('src');
    video.removeAttribute('src');
    video.poster = media.posterUrl || '';
    (isVideo ? video : img).src = media.url;
    if (!isVideo) video.load();
    $('#viewerCount').textContent = `${index + 1} / ${items.length}`;
    $('#viewerPrev').hidden = index === 0;
    $('#viewerNext').hidden = index === items.length - 1;
  }

  function stepViewer(step) {
    if (!viewer.items[viewer.index + step]) return;
    viewer.index += step;
    showViewerItem();
  }

  function openPhotoModal(photoId) {
    const photo = currentPhotos.find(p => p.id === photoId);
    if (!photo) return;

    editingPhotoId = photoId;
    const isVideo = photo.mediaType === 'video';
    $('#photoModalImg').hidden = isVideo;
    $('#photoModalVideo').hidden = !isVideo;
    $('#photoModalVideo').poster = photo.posterUrl || '';
    $(isVideo ? '#photoModalVideo' : '#photoModalImg').src = photo.url;
    $('#photoStage').value = photo.stage;
    $('#photoShot').value = photo.shot;
    $('#photoNote').value = photo.note || '';
    $('#photoUseOnWebsite').checked = photo.useOnWebsite;
    $('#photoUseForContent').checked = photo.useForContent;
    
    showModal('photoModal');
  }

  async function savePhotoEdit() {
    if (!editingPhotoId) return;

    try {
      const res = await fetch(`/api/photos/${editingPhotoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: $('#photoStage').value,
          shot: $('#photoShot').value,
          note: $('#photoNote').value,
          useOnWebsite: $('#photoUseOnWebsite').checked,
          useForContent: $('#photoUseForContent').checked
        })
      });

      if (res.ok) {
        const updated = await res.json();
        const idx = currentPhotos.findIndex(p => p.id === editingPhotoId);
        if (idx !== -1) currentPhotos[idx] = updated;
        
        currentUpdateMedia = currentUpdateMedia.map(m => m.id === updated.id ? updated : m);
        
        renderPhotoGrid();
        hideModal('photoModal');
        showToast('Photo updated', 'success');
      }
    } catch (e) {
      console.error('Error updating photo:', e);
      showToast('Failed to update photo', 'error');
    }
  }

  // Posts
  let currentPost = null;
  let choosingClips = false;

  const stageSteps = { record: 2, editing: 3, ready: 4, posted: 5 };

  function postStage(v) {
    if (v.posted) return 'posted';
    // A new recording after the final video means it has to be edited again
    const sent = [v.talk, ...(v.clips || [])].filter(Boolean);
    if (v.final && sent.every(file => v.final.addedAt > file.addedAt)) return 'ready';
    // With clips to film, it stays her turn until there is one for every angle
    return v.talk || (v.clips?.length && v.clips.length >= (v.shots?.length || 0)) ? 'editing' : 'record';
  }

  // The bubble that says what a post is waiting for, in the list and on its page
  function statusBubble(v) {
    const stage = postStage(v);
    const bubble = (look, label) => `<span class="post-status stage-${look}">${label}</span>`;
    if (stage === 'posted') return bubble(stage, 'Posted');
    if (stage === 'editing') return bubble(stage, 'Waiting for our final edit');
    if (v.onHold) return bubble('hold', 'On hold');
    if (stage === 'ready') return bubble(stage, 'Ready for you to post');
    if (!v.example || v.script?.length) return bubble(stage, 'Waiting for your recording');
    const sent = v.clips?.length || 0;
    const left = (v.shots?.length || 1) - sent;
    return bubble(stage, sent ? `Waiting for ${left} more clip${left === 1 ? '' : 's'}` : `Waiting for your clip${left === 1 ? '' : 's'}`);
  }

  async function fetchPosts() {
    const res = await fetch('/api/videos');
    if (!res.ok) throw new Error('Failed to load posts');
    return res.json();
  }

  async function openPosts() {
    showView('videos');
    try {
      renderPosts(await fetchPosts());
    } catch (e) {
      console.error('Error loading posts:', e);
      showToast('Failed to load posts', 'error');
    }
  }

  function renderPosts(posts) {
    const waiting = posts.filter(v => ['ready', 'record'].includes(postStage(v)));
    const groups = [
      ['Your turn', waiting.filter(v => !v.onHold).sort((a, b) => (postStage(b) === 'ready') - (postStage(a) === 'ready'))],
      ['We are editing these', posts.filter(v => postStage(v) === 'editing')],
      ['On hold', waiting.filter(v => v.onHold)],
      ['Posted', posts.filter(v => postStage(v) === 'posted')]
    ].filter(([, list]) => list.length);

    $('#postsList').innerHTML = groups.map(([title, list]) => `
      <h2 class="group-title">${title} <span>${list.length}</span></h2>
      ${list.map(v => `
        <a class="post-row" href="#post-${v.id}">
          ${v.posterUrl ? `<img class="post-thumb" src="${v.posterUrl}" alt="" loading="lazy">` : '<div class="post-thumb"></div>'}
          <div class="post-row-text">
            <div class="project-name">${escapeHtml(v.title)}</div>
            ${statusBubble(v)}
          </div>
          <span class="post-arrow" aria-hidden="true">›</span>
        </a>
      `).join('')}
    `).join('') || `
      <div class="empty-state">
        <div class="empty-icon">🎬</div>
        <div class="empty-title">No posts yet</div>
        <p class="empty-text">Add a project update. We turn it into a video, and it appears here for you to add yourself.</p>
      </div>
    `;
  }

  async function openPost(id) {
    showView('post');
    $('#postTitle').textContent = '';
    $('#postStatus').innerHTML = '';
    $('#postSteps').innerHTML = '';
    $('#postBody').innerHTML = '';
    try {
      const post = (await fetchPosts()).find(v => v.id === id);
      if (!post) {
        showToast('That post is no longer here', 'error');
        location.hash = 'posts';
        return;
      }
      renderPost(post);
    } catch (e) {
      console.error('Error loading post:', e);
      showToast('Failed to load post', 'error');
    }
  }

  function videoTag(url, poster) {
    return `<video class="post-video" src="${url}" ${poster ? `poster="${poster}"` : ''} controls playsinline preload="none"></video>`;
  }

  function renderPost(post) {
    currentPost = post;
    const stage = postStage(post);
    const step = stageSteps[stage];
    $('#postTitle').textContent = post.title;
    $('#postStatus').innerHTML = statusBubble(post);
    $('#postSteps').innerHTML = ['Watch', 'Record', 'We edit', 'Post'].map((name, i) => `
      <li class="${i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}" ${i + 1 === step ? 'aria-current="step"' : ''}>${name}</li>
    `).join('');

    const script = post.script?.length ? `
      <div class="card mt-4">
        <h2 class="card-title">What to say</h2>
        <div class="script">${post.script.map(l => `<p>${escapeHtml(l.say)}</p>`).join('')}</div>
        <p class="form-hint">Your own words are fine. We follow what you say.</p>
      </div>` : '';
    const recordButtons = (first, primary) => `
      <button type="button" class="btn ${primary ? 'btn-primary' : 'btn-secondary'} btn-block" data-do="record">${first}</button>
      <button type="button" class="btn btn-secondary btn-block" data-do="upload">Upload a video from your phone</button>`;
    const saveAndPost = (label) => `
      <button type="button" class="btn btn-primary btn-block" data-do="save">${label}</button>
      ${post.final && post.posterUrl ? '<button type="button" class="btn btn-secondary btn-block" data-do="cover">Save cover</button>' : ''}
      <button type="button" class="btn btn-secondary btn-block" data-do="caption">Copy caption</button>
      <div class="video-caption">${escapeHtml(post.caption)}</div>
      <label class="video-posted"><input type="checkbox" ${post.posted ? 'checked' : ''}> I have posted this</label>
      <p class="form-hint">${removalNote(post)}</p>`;
    const { example } = post;
    // Until we have made something for her, the post's first video is the example itself
    const ownVideo = !example || !!example.url;
    const exampleCard = example ? `
      <div class="card">
        <h2 class="card-title">${post.onHold ? '' : '1. '}The example that works</h2>
        ${videoTag(example.url || post.url, example.posterUrl || post.posterUrl)}
        <p class="example-by">${escapeHtml(example.by)}</p>
        <dl class="stats">${example.stats.map(s => `<div><dd>${escapeHtml(s.value)}</dd><dt>${escapeHtml(s.label)}</dt></div>`).join('')}</dl>
        <h3>Why it works</h3>
        <ol class="tips">${example.why.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ol>
        <a class="btn btn-secondary btn-block mt-4" href="${escapeHtml(example.link)}" target="_blank" rel="noopener">Open in Instagram</a>
      </div>` : '';
    const storyVideo = ownVideo ? `
      <details class="card mt-4">
        <summary class="card-title">The first video, without you</summary>
        ${videoTag(post.url, post.posterUrl)}
      </details>` : '';

    const clipCount = post.clips?.length || 0;
    const clipsIn = `We have ${clipCount} clip${clipCount === 1 ? '' : 's'} from you.`;
    const uploadClips = `<button type="button" class="btn btn-primary btn-block" data-do="upload-clips">${clipCount ? 'Add more clips' : 'Upload your clips'}</button>
      <p class="form-hint">You can choose them all at once.</p>`;

    let body;
    if (!post.url) {
      body = `
        <div class="card">
          <p>Posted on ${shortDate(post.postedAt)}. The video files were removed to save space.</p>
          <div class="video-caption mt-4">${escapeHtml(post.caption)}</div>
        </div>${script}`;
    } else if (stage === 'ready' || stage === 'posted') {
      body = `
        <div class="card">
          ${videoTag(post.final?.url || post.url, post.posterUrl)}
          ${saveAndPost('Save video')}
        </div>
        ${post.final ? storyVideo : ''}
        ${post.talk && stage === 'ready' ? `
          <details class="card mt-4">
            <summary class="card-title">Record yourself again</summary>
            <p class="form-hint mb-4">We will edit it again with the new recording.</p>
            ${recordButtons('Record now', false)}
          </details>` : ''}`;
    } else if (stage === 'editing' && !post.talk) {
      body = `
        <div class="card">
          <h2 class="card-title">${clipsIn}</h2>
          <p class="mb-4">We are finishing the video now. It will show up here when it is ready.</p>
          ${uploadClips}
        </div>
        <div class="mt-4">${exampleCard}</div>`;
    } else if (stage === 'editing') {
      body = `
        <div class="card">
          <h2 class="card-title">We have your recording</h2>
          <p class="mb-4">We are finishing the video now. It will show up here when it is ready.</p>
          ${videoTag(post.talk.url)}
          <details>
            <summary class="form-hint">Not happy with it?</summary>
            <div class="mt-4">${recordButtons('Record again', false)}</div>
          </details>
        </div>${script}${storyVideo}`;
    } else if (example && post.onHold) {
      body = exampleCard;
    } else if (example) {
      body = `
        ${exampleCard}
        <div class="card mt-4">
          <h2 class="card-title">2. Your video so far</h2>
          <p>${escapeHtml(post.soFar || '')}</p>
          ${ownVideo ? `<div class="mt-4">${videoTag(post.url, post.posterUrl)}</div>` : ''}
        </div>
        <div class="card mt-4">
          <h2 class="card-title">3. Your part</h2>
          <h3>${post.shots ? 'Before you start' : 'Film'}</h3>
          <ol class="tips">${(post.film || []).map(f => `<li>${escapeHtml(f)}</li>`).join('')}</ol>
          ${(post.shots || []).map(shot => `
            <h3>${escapeHtml(shot.title)}</h3>
            ${shot.posterUrl ? `<img class="shot" src="${shot.posterUrl}" alt="What you should see on your screen" loading="lazy">` : ''}
            <ol class="tips">${shot.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`).join('')}
          ${post.check?.length ? `<h3>Watch it back before you leave</h3><ul class="tips">${post.check.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
          <h3>Say</h3>
          ${post.script?.length
            ? `<div class="script">${post.script.map(l => `<p>${escapeHtml(l.say)}</p>`).join('')}</div><p class="form-hint mb-4">Your own words are fine. Change anything that is not true.</p>${recordButtons('Record now', true)}`
            : `<p class="mb-4">Nothing. There is no talking in this one.</p>${post.shots ? `${clipCount ? `<p class="mb-4">${clipsIn}</p>` : ''}${uploadClips}` : '<button type="button" class="btn btn-primary btn-block" data-do="upload">Upload your clip</button>'}`}
          <p class="form-hint mt-4">Then you are done. We finish the video, and it shows up here for you to post.</p>
        </div>
        ${post.backup?.length ? `
          <details class="card mt-4">
            <summary class="card-title">Can't film this? Just talk</summary>
            <p class="mb-4">Talk to the camera instead. We cover it with the clips and photos we already have.</p>
            <div class="script">${post.backup.map(say => `<p>${escapeHtml(say)}</p>`).join('')}</div>
            <p class="form-hint mb-4">Your own words are fine. Change anything that is not true.</p>
            <button type="button" class="btn btn-primary btn-block" data-do="record-backup">Record now</button>
            <button type="button" class="btn btn-secondary btn-block" data-do="upload">Upload a video from your phone</button>
          </details>` : ''}`;
    } else {
      body = `
        <div class="card">
          <h2 class="card-title">1. Watch the video</h2>
          ${videoTag(post.url, post.posterUrl)}
        </div>
        ${script}
        <div class="card mt-4">
          <h2 class="card-title">2. Record yourself saying it</h2>
          <ul class="tips">
            <li>Hold the phone upright, at eye level</li>
            <li>Face a window, somewhere quiet</li>
            <li>Head and shoulders in the picture</li>
            <li>Made a mistake? Pause, say that line again and carry on. We cut the rest out.</li>
          </ul>
          ${recordButtons('Record now', true)}
        </div>
        <details class="card mt-4">
          <summary class="card-title">Post it without you</summary>
          ${saveAndPost('Save this video')}
        </details>`;
    }
    if (post.onHold) body = `<div class="card mb-4"><h2 class="card-title">On hold</h2><p>${escapeHtml(post.soFar || '')}</p></div>${body}`;
    $('#postBody').innerHTML = body + commentsCard(post);

    const on = (name, run) => $$(`#postBody [data-do="${name}"]`).forEach(btn => btn.addEventListener('click', () => run(btn)));
    on('record', () => openRecorder(post.script?.map(l => l.say)));
    on('record-backup', () => openRecorder(post.backup));
    const choose = clips => {
      choosingClips = $('#talkInput').multiple = clips;
      $('#talkInput').click();
    };
    on('upload', () => choose(false));
    on('upload-clips', () => choose(true));
    on('caption', () => copyCaption(post.caption));
    on('save', btn => saveFile(post, btn));
    on('cover', btn => saveFile(post, btn, true));
    $('#postBody .video-posted input')?.addEventListener('change', e => setPosted(post, e.target));
    $('#commentForm').addEventListener('submit', e => sendComment(post, e));
    const mic = $('#postBody .mic-btn');
    if (window.SpeechRecognition || window.webkitSpeechRecognition) mic.addEventListener('click', () => toggleRecording(mic));
    else mic.classList.add('hidden');
  }

  // Her notes on a post, so changes reach us without a message on the side
  function commentsCard(post) {
    const comments = post.comments || [];
    return `
      <div class="card mt-4">
        <h2 class="card-title">Changes or ideas?</h2>
        ${comments.map(c => `
          <div class="comment">
            <p>${escapeHtml(c.text).replace(/https:\/\/[^\s<>"']+/g, '<a href="$&" target="_blank" rel="noopener">$&</a>')}</p>
            <span class="form-hint">${shortDate(c.createdAt)}</span>
          </div>`).join('')}
        <form id="commentForm">
          <label class="sr-only" for="commentText">Comment</label>
          <div class="textarea-with-mic">
            <textarea id="commentText" class="form-textarea" rows="3" maxlength="2000" placeholder="e.g. Use the kitchen photo at the start, or say 'cabinet' not 'carpentry'"></textarea>
            <button type="button" class="mic-btn" data-field="commentText" title="Start voice input">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" x2="12" y1="19" y2="22"/>
              </svg>
            </button>
          </div>
          <button type="submit" class="btn btn-secondary btn-block">Send comment</button>
        </form>
        <p class="form-hint mt-2">We read these before making the next version.</p>
      </div>`;
  }

  async function sendComment(post, event) {
    event.preventDefault();
    stopRecording();
    const field = $('#commentText'), button = event.target.querySelector('[type="submit"]');
    const text = field.value.trim();
    if (!text) return field.focus();
    button.disabled = true;
    try {
      const res = await fetch(`/api/videos?id=${post.id}&step=comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const saved = await res.json();
      if (!res.ok) {
        showToast(saved.error || 'Failed to send', 'error');
        return;
      }
      renderPost(saved);
      showToast('Comment sent. Thank you!', 'success');
    } catch (e) {
      console.error('Error sending comment:', e);
      showToast('The comment did not send. Please try again.', 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function uploadTalk(files, clip = false) {
    const tooBig = files.filter(file => file.size > 500 * 1024 * 1024), accepted = files.filter(file => !tooBig.includes(file));
    if (tooBig.length) showToast(`Not added, over 500MB: ${tooBig.map(file => file.name).join(', ')}. Record in 1080p instead of 4K and try again.`, 'error', true);
    if (!accepted.length) return;
    await uploads.add(accepted.map(file => {
      const type = file.type.split(';')[0] || (/\.mov$/i.test(file.name) ? 'video/quicktime' : 'video/mp4');
      return new File([file], file.name, { type });
    }), { postId: currentPost.id, ...(clip && { clip }) });
    showToast(`Sending your ${clip ? 'clips' : 'recording'}. You can keep using the admin.`, 'success');
  }

  // Talking head recorder
  let camera = null;
  let mediaRecorder = null;
  let recording = null;
  let lineTimer = null;

  async function openRecorder(lines = []) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      showToast('This browser cannot record. Use your camera app, then tap Upload.', 'error');
      return;
    }
    try {
      camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
        audio: true
      });
    } catch (e) {
      console.error('Camera error:', e);
      showToast('Camera or microphone is blocked. Allow both for this site, or use Upload.', 'error');
      return;
    }
    $('#recorderPreview').srcObject = camera;
    $('#recorderScript').innerHTML = lines.map(say => `<p>${escapeHtml(say)}</p>`).join('');
    $('#recorder').hidden = false;
    document.body.style.overflow = 'hidden';
    readyToRecord();
  }

  function readyToRecord() {
    recording = null;
    $('#recorderReview').hidden = true;
    $('#recorderReview').removeAttribute('src');
    $('#recorderPreview').hidden = false;
    $('#recorderScript').hidden = false;
    $('#recorderDone').hidden = true;
    $('#recorderToggle').hidden = false;
    $('#recorderToggle').classList.remove('on');
    $('#recorderToggle').setAttribute('aria-label', 'Start recording');
    $('#recorderHint').textContent = 'Tap the red button when you are ready';
    showLine(0);
  }

  // Keeps the line to read near the camera, moving on at a relaxed talking speed
  function showLine(index, moving = false) {
    clearTimeout(lineTimer);
    const lines = $$('#recorderScript p');
    if (!lines[index]) return;
    lines.forEach((p, i) => {
      p.classList.toggle('now', i === index);
      p.classList.toggle('said', i < index);
    });
    $('#recorderScript').scrollTo({ top: lines[index].offsetTop - 8, behavior: 'smooth' });
    if (moving) lineTimer = setTimeout(() => showLine(index + 1, true), 900 + lines[index].textContent.split(' ').length * 400);
  }

  async function startTake() {
    $('#recorderToggle').hidden = true;
    $('#recorderHint').textContent = '';
    for (const n of [3, 2, 1]) {
      $('#recorderCount').textContent = n;
      $('#recorderCount').hidden = false;
      await new Promise(resolve => setTimeout(resolve, 700));
      if (!camera) return;
    }
    $('#recorderCount').hidden = true;

    const mimeType = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const chunks = [];
    mediaRecorder = new MediaRecorder(camera, { mimeType, videoBitsPerSecond: 8000000 });
    mediaRecorder.ondataavailable = e => chunks.push(e.data);
    mediaRecorder.onstop = () => {
      if (camera) reviewTake(new Blob(chunks, { type: mimeType.split(';')[0] }));
    };
    mediaRecorder.start(1000);
    $('#recorderToggle').hidden = false;
    $('#recorderToggle').classList.add('on');
    $('#recorderToggle').setAttribute('aria-label', 'Stop recording');
    $('#recorderHint').textContent = $$('#recorderScript p').length ? 'Tap the words to skip ahead' : 'Recording';
    showLine(0, true);
  }

  function reviewTake(blob) {
    clearTimeout(lineTimer);
    recording = blob;
    $('#recorderPreview').hidden = true;
    $('#recorderScript').hidden = true;
    $('#recorderReview').src = URL.createObjectURL(blob);
    $('#recorderReview').hidden = false;
    $('#recorderToggle').hidden = true;
    $('#recorderDone').hidden = false;
    $('#recorderHint').textContent = '';
  }

  function closeRecorder() {
    clearTimeout(lineTimer);
    const stream = camera;
    camera = null;
    if (mediaRecorder?.state === 'recording') mediaRecorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    $('#recorderPreview').srcObject = null;
    $('#recorderReview').pause();
    $('#recorderCount').hidden = true;
    $('#recorder').hidden = true;
    document.body.style.overflow = '';
  }

  function shortDate(iso) {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  function removalNote(video) {
    return video.removeFileAt
      ? `The video files will be removed on ${shortDate(video.removeFileAt)}. Save the video first if you want to keep it.`
      : '';
  }

  // On phones the share sheet is the only way to get a video into Photos or straight to Instagram
  // The cover is the video's opening frame with the title on it. She saves it to her photos and
  // picks it as the thumbnail when posting (Instagram: Edit cover, then Add from camera roll).
  async function saveFile(video, btn, isCover = false) {
    const label = btn.textContent, key = isCover ? 'coverFile' : 'file';
    try {
      if (!video[key]) {
        btn.disabled = true;
        btn.textContent = isCover ? 'Getting cover...' : 'Getting video...';
        const res = await fetch(isCover ? video.posterUrl : video.final?.url || video.url);
        if (!res.ok) throw new Error('Failed to download');
        const name = video.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
        video[key] = isCover
          ? new File([await res.blob()], `${name}-cover.jpg`, { type: 'image/jpeg' })
          : new File([await res.blob()], `${name}.mp4`, { type: 'video/mp4' });
      }

      const isPhone = window.matchMedia('(hover: none)').matches;
      if (isPhone && navigator.canShare?.({ files: [video[key]] })) {
        await navigator.share({ files: [video[key]] });
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(video[key]);
        link.download = video[key].name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
    } catch (e) {
      if (e.name === 'NotAllowedError') {
        // A share has to follow a tap closely, and a slow download uses that time up
        showToast(`${isCover ? 'Cover' : 'Video'} is ready. Tap "${label}" again.`);
      } else if (e.name !== 'AbortError') {
        console.error('Error saving file:', e);
        showToast(isCover ? 'Failed to save cover' : 'Failed to save video', 'error');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  async function copyCaption(caption) {
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Caption copied', 'success');
    } catch (e) {
      showToast('Failed to copy caption', 'error');
    }
  }

  async function setPosted(video, checkbox) {
    try {
      const res = await fetch(`/api/videos?id=${video.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ posted: checkbox.checked })
      });
      if (!res.ok) throw new Error('Failed to update video');
      renderPost(await res.json());
    } catch (e) {
      console.error('Error updating video:', e);
      checkbox.checked = !checkbox.checked;
      showToast('Failed to save', 'error');
    }
  }

  // Voice dictation
  const dictationErrors = {
    'not-allowed': 'Microphone is blocked. Allow it for this site in your browser settings.',
    'service-not-allowed': 'Voice input is turned off. On iPhone, turn on Dictation in Settings > General > Keyboard.',
    'audio-capture': 'No microphone found.',
    'no-speech': 'No speech heard. Please try again.',
    'network': 'Voice input could not connect. Try Chrome or Safari, or check your internet.'
  };

  function initDictation() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      $$('.mic-btn').forEach(btn => btn.classList.add('hidden'));
      return;
    }

    $$('.mic-btn').forEach(btn => {
      btn.addEventListener('click', () => toggleRecording(btn));
    });
  }

  function toggleRecording(btn) {
    const wasRecording = activeRecordingBtn === btn;
    stopRecording();
    if (!wasRecording) startRecording(btn);
  }

  function startRecording(btn) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const textarea = $(`#${btn.dataset.field}`);
    const before = textarea.value;

    // One recognizer per recording: the last words arrive after stop(), and must still reach this field
    const session = new SpeechRecognition();
    session.continuous = true;
    session.interimResults = true;
    session.lang = 'en-US';

    session.onresult = (event) => {
      const spoken = Array.from(event.results, r => r[0].transcript.trim()).filter(Boolean).join(' ');
      textarea.value = before + (before && spoken ? ' ' : '') + spoken;
    };

    session.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      if (event.error !== 'aborted') {
        showToast(dictationErrors[event.error] || 'Voice input failed. Please try again.', 'error');
      }
    };

    session.onend = () => {
      if (recognition === session) clearRecording();
    };

    recognition = session;
    activeRecordingBtn = btn;
    btn.classList.add('recording');
    session.start();
  }

  function clearRecording() {
    if (activeRecordingBtn) activeRecordingBtn.classList.remove('recording');
    activeRecordingBtn = null;
    recognition = null;
  }

  function stopRecording() {
    if (recognition) recognition.stop();
    clearRecording();
  }

  // Leaving a form drops late words, so they can't land in the next thing opened
  function cancelRecording() {
    if (recognition) recognition.abort();
    clearRecording();
  }

  // View management
  function showView(view) {
    cancelRecording();
    $('#loadingState').hidden = true;
    $('#projectsView').hidden = view !== 'projects';
    $('#editorView').hidden = view !== 'editor';
    $('#videosView').hidden = view !== 'videos';
    $('#postView').hidden = view !== 'post';
    const inPosts = view === 'videos' || view === 'post';
    $('#navProjects').classList.toggle('active', !inPosts);
    $('#navVideos').classList.toggle('active', inPosts);
    window.scrollTo(0, 0);
  }

  // The address says what is open, so the phone's Back button and shared links work
  let openHash = '';
  let savedForm = null;
  let addUpdateNext = false;

  function projectForm() {
    return JSON.stringify([...$$('#detailsPanel input, #detailsPanel select, #detailsPanel textarea')].map(f => f.type === 'checkbox' ? f.checked : f.value));
  }

  async function route() {
    const hash = location.hash.slice(1);
    const unsaved = !$('#editorView').hidden && savedForm !== null && projectForm() !== savedForm;
    if (hash !== openHash && unsaved && !confirm('Leave without saving your changes?')) {
      history.pushState(null, '', `#${openHash}`);
      return;
    }
    openHash = hash;
    savedForm = null;
    $$('.modal-overlay').forEach(modal => { if (!modal.hidden) hideModal(modal.id); });
    if (!$('#recorder').hidden) closeRecorder();

    if (hash === 'new') {
      await openProjectEditor(null);
    } else if (hash.startsWith('project-')) {
      const opened = await openProjectEditor(hash.slice(8));
      if (!opened) location.hash = '';
      else if (addUpdateNext) openUpdateModal(null);
      addUpdateNext = false;
    } else if (hash.startsWith('post-')) {
      await openPost(hash.slice(5));
    } else if (hash === 'posts' || hash === 'videos') {
      await openPosts();
    } else {
      showView('projects');
      await loadProjects();
    }
  }

  function switchTab(tab) {
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    $('#detailsPanel').hidden = tab !== 'details';
    $('#updatesPanel').hidden = tab !== 'updates';
    $('#photosPanel').hidden = tab !== 'photos';
  }

  function showModal(id) {
    $(`#${id}`).hidden = false;
  }

  function hideModal(id) {
    cancelRecording();
    if (id === 'updateModal') sendUpdateAlert();
    const modal = $(`#${id}`);
    modal.hidden = true;
    // Hiding a video doesn't stop its sound or its download
    modal.querySelectorAll('video').forEach(v => {
      v.pause();
      v.removeAttribute('src');
      v.load();
    });
  }

  // Utility functions
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  async function resizeImage(file, maxSize) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = (height / width) * maxSize;
            width = maxSize;
          } else {
            width = (width / height) * maxSize;
            height = maxSize;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);

        URL.revokeObjectURL(img.src);
        canvas.toBlob(blob => resolve(blob || file), 'image/jpeg', 0.85);
      };
      // One photo the browser can't draw must not hold up the rest, so it goes up as it is
      img.onerror = () => resolve(file);
      img.src = URL.createObjectURL(file);
    });
  }

  // Some phones record formats the browser can't draw, so this gives up quietly
  async function videoStill(file) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const ready = (event) => new Promise((resolve, reject) => {
      video.addEventListener(event, resolve, { once: true });
      video.addEventListener('error', reject, { once: true });
      setTimeout(reject, 5000);
    });

    try {
      const loaded = ready('loadeddata');
      video.src = URL.createObjectURL(file);
      video.load();
      await loaded;
      const seeked = ready('seeked');
      video.currentTime = Math.min(1, video.duration / 2);
      await seeked;

      const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth * scale;
      canvas.height = video.videoHeight * scale;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
    } catch (e) {
      return undefined;
    } finally {
      URL.revokeObjectURL(video.src);
    }
  }

  function initEventListeners() {
    // Logout
    $('#logoutBtn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/admin/login.html';
    });

    // New project
    $('#newProjectBtn').addEventListener('click', () => { location.hash = 'new'; });

    window.addEventListener('hashchange', route);

    // Uploads
    $('#uploadBarSignIn').addEventListener('click', checkAuth);
    $('#uploadBarRetry').addEventListener('click', () => uploads.retryFailed());
    $('#uploadBarRemove').addEventListener('click', () => {
      if (confirm('Remove the files that did not upload from this list?')) uploads.removeWhere(i => i.state === 'failed');
    });

    // Posts
    $('#talkInput').addEventListener('change', () => {
      const files = [...$('#talkInput').files];
      if (files.length) uploadTalk(files, choosingClips);
      $('#talkInput').value = '';
    });
    $('#recorderToggle').addEventListener('click', () => {
      if (mediaRecorder?.state === 'recording') mediaRecorder.stop();
      else startTake();
    });
    $('#recorderScript').addEventListener('click', () => {
      if (mediaRecorder?.state !== 'recording') return;
      const lines = [...$$('#recorderScript p')];
      showLine(lines.findIndex(p => p.classList.contains('now')) + 1, true);
    });
    $('#recorderRetake').addEventListener('click', readyToRecord);
    $('#recorderUse').addEventListener('click', async () => {
      const take = recording;
      await uploadTalk([new File([take], 'talk', { type: take.type })]);
      closeRecorder();
    });
    $('#recorderClose').addEventListener('click', () => {
      const unsent = recording || mediaRecorder?.state === 'recording';
      if (!unsent || confirm('Throw away this recording?')) closeRecorder();
    });

    // Save project
    $('#saveProjectBtn').addEventListener('click', saveProject);

    // Delete project
    $('#deleteProjectBtn').addEventListener('click', () => {
      $('#deleteProjectName').textContent = currentProject.name;
      showModal('deleteModal');
    });

    $('#confirmDelete').addEventListener('click', deleteProject);
    $('#cancelDelete').addEventListener('click', () => hideModal('deleteModal'));
    $('#closeDeleteModal').addEventListener('click', () => hideModal('deleteModal'));

    // Tabs
    $$('.tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // File upload
    const uploadArea = $('#uploadArea');
    const fileInput = $('#fileInput');

    uploadArea.addEventListener('click', () => fileInput.click());
    uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadArea.classList.add('dragover');
    });
    uploadArea.addEventListener('dragleave', () => {
      uploadArea.classList.remove('dragover');
    });
    uploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadArea.classList.remove('dragover');
      uploadFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files.length) uploadFiles(Array.from(fileInput.files));
      // Clear so the same file can be picked again after a failure
      fileInput.value = '';
    });

    // Photo viewer
    $('#closeViewer').addEventListener('click', () => hideModal('viewerModal'));
    $('#viewerPrev').addEventListener('click', () => stepViewer(-1));
    $('#viewerNext').addEventListener('click', () => stepViewer(1));
    $('#viewerEdit').addEventListener('click', () => {
      hideModal('viewerModal');
      openPhotoModal(viewer.items[viewer.index].id);
    });
    document.addEventListener('keydown', (e) => {
      if ($('#viewerModal').hidden) return;
      if (e.key === 'Escape') hideModal('viewerModal');
      if (e.key === 'ArrowLeft') stepViewer(-1);
      if (e.key === 'ArrowRight') stepViewer(1);
    });
    let swipeFrom = null;
    $('#viewerModal').addEventListener('touchstart', (e) => {
      // One finger on an unzoomed photo swipes. Two fingers pinch, one finger moves a zoomed photo, and a video has its own slider
      const swipes = e.touches.length === 1 && e.target.id !== 'viewerVideo' && (window.visualViewport?.scale || 1) < 1.05;
      swipeFrom = swipes ? e.touches[0].clientX : null;
    }, { passive: true });
    $('#viewerModal').addEventListener('touchend', (e) => {
      if (swipeFrom === null) return;
      const moved = e.changedTouches[0].clientX - swipeFrom;
      swipeFrom = null;
      if (Math.abs(moved) > 50) stepViewer(moved < 0 ? 1 : -1);
    });

    // Photo modal
    $('#savePhotoEdit').addEventListener('click', savePhotoEdit);
    $('#cancelPhotoEdit').addEventListener('click', () => hideModal('photoModal'));
    $('#closePhotoModal').addEventListener('click', () => hideModal('photoModal'));

    // Add update button
    $('#addUpdateBtn').addEventListener('click', () => openUpdateModal(null));

    // Update modal
    $('#saveUpdateEdit').addEventListener('click', saveUpdate);
    $('#cancelUpdateEdit').addEventListener('click', () => hideModal('updateModal'));
    $('#closeUpdateModal').addEventListener('click', () => hideModal('updateModal'));
    // Closing the tab with the update window open still sends its alert
    window.addEventListener('pagehide', sendUpdateAlert);
    $('#deleteUpdateBtn').addEventListener('click', () => showModal('deleteUpdateModal'));

    // Delete update modal
    $('#confirmDeleteUpdate').addEventListener('click', deleteUpdate);
    $('#cancelDeleteUpdate').addEventListener('click', () => hideModal('deleteUpdateModal'));
    $('#closeDeleteUpdateModal').addEventListener('click', () => hideModal('deleteUpdateModal'));

    // Update media upload
    const updateUploadArea = $('#updateUploadArea');
    const updateFileInput = $('#updateFileInput');
    
    updateUploadArea.addEventListener('click', () => updateFileInput.click());
    updateUploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      updateUploadArea.classList.add('dragover');
    });
    updateUploadArea.addEventListener('dragleave', () => {
      updateUploadArea.classList.remove('dragover');
    });
    updateUploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      updateUploadArea.classList.remove('dragover');
      uploadUpdateMedia(e.dataTransfer.files);
    });
    updateFileInput.addEventListener('change', () => {
      if (updateFileInput.files.length) uploadUpdateMedia(Array.from(updateFileInput.files));
      // Clearing the input empties its live FileList, hence the copy above
      updateFileInput.value = '';
    });

    // Close modals on overlay click
    $$('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        // A stray tap outside must not throw away an update being written
        if (e.target === overlay && overlay.id !== 'updateModal') hideModal(overlay.id);
      });
    });
  }

  // Initialize
  async function init() {
    const authenticated = await checkAuth();
    if (!authenticated) return;

    initEventListeners();
    initDictation();
    uploads.start();
    await route();
  }

  init();
})();
