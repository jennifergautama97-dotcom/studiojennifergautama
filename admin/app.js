// Admin Application
(function() {
  'use strict';

  // State
  let projects = [];
  let currentProject = null;
  let currentPhotos = [];
  let editingPhotoId = null;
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
        window.location.href = '/admin/login.html?redirect=' + encodeURIComponent(window.location.pathname);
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
  function showToast(message, type = 'info') {
    const container = $('#toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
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
        </div>
      </div>
    `).join('');

    // Add click handlers
    $$('.project-card').forEach(card => {
      card.addEventListener('click', () => openProjectEditor(card.dataset.id));
    });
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
      } catch (e) {
        console.error('Error loading project:', e);
        showToast('Failed to load project', 'error');
        return;
      }
    } else {
      currentProject = {
        name: '',
        location: '',
        type: 'hdb',
        status: 'in_progress',
        storyDifficultRequest: '',
        storyConstraints: '',
        storySolution: '',
        storyProudDetail: '',
        storyNotes: '',
        okToShare: true
      };
      currentPhotos = [];
    }

    // Populate form
    $('#projectName').value = currentProject.name || '';
    $('#projectLocation').value = currentProject.location || '';
    $('#projectType').value = currentProject.type || 'hdb';
    $('#projectStatus').value = currentProject.status || 'in_progress';
    $('#storyDifficultRequest').value = currentProject.storyDifficultRequest || '';
    $('#storyConstraints').value = currentProject.storyConstraints || '';
    $('#storySolution').value = currentProject.storySolution || '';
    $('#storyProudDetail').value = currentProject.storyProudDetail || '';
    $('#storyNotes').value = currentProject.storyNotes || '';
    $('#okToShare').checked = currentProject.okToShare !== false;

    // Update UI
    $('#editorTitle').textContent = projectId ? currentProject.name : 'New Project';
    $('#deleteProjectBtn').hidden = !projectId;
    $('#photosTab').textContent = `Photos (${currentPhotos.length})`;
    
    renderPhotoGrid();
    showView('editor');
    switchTab('details');
  }

  // Save project
  async function saveProject() {
    const data = {
      name: $('#projectName').value,
      location: $('#projectLocation').value,
      type: $('#projectType').value,
      status: $('#projectStatus').value,
      storyDifficultRequest: $('#storyDifficultRequest').value,
      storyConstraints: $('#storyConstraints').value,
      storySolution: $('#storySolution').value,
      storyProudDetail: $('#storyProudDetail').value,
      storyNotes: $('#storyNotes').value,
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
      
      showToast('Project deleted', 'success');
      hideModal('deleteModal');
      showView('projects');
      await loadProjects();
    } catch (e) {
      console.error('Error deleting project:', e);
      showToast('Failed to delete project', 'error');
    }
  }

  // Photo handling
  function renderPhotoGrid() {
    const container = $('#photoGrid');
    
    if (currentPhotos.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">🖼️</div>
          <div class="empty-title">No photos yet</div>
          <p class="empty-text">Upload photos to showcase this project.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = currentPhotos.map(p => `
      <div class="photo-item" data-id="${p.id}">
        <img src="${p.url}" alt="">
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

  async function uploadFiles(files) {
    if (!currentProject.id) {
      showToast('Save the project first before uploading photos', 'error');
      return;
    }

    $('#uploadText').textContent = 'Uploading...';

    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;

      try {
        const resized = await resizeImage(file, 1920);
        const base64 = await blobToBase64(resized);

        const res = await fetch('/api/photos/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file: base64,
            filename: file.name,
            contentType: file.type,
            projectId: currentProject.id
          })
        });

        if (res.ok) {
          const photo = await res.json();
          currentPhotos.push(photo);
        }
      } catch (e) {
        console.error('Upload error:', e);
      }
    }

    $('#uploadText').textContent = 'Drop photos here or tap to select';
    $('#photosTab').textContent = `Photos (${currentPhotos.length})`;
    renderPhotoGrid();
    showToast(`${files.length} photo${files.length > 1 ? 's' : ''} uploaded`, 'success');
  }

  async function deletePhoto(photoId) {
    try {
      const res = await fetch(`/api/photos/${photoId}`, { method: 'DELETE' });
      if (res.ok) {
        currentPhotos = currentPhotos.filter(p => p.id !== photoId);
        $('#photosTab').textContent = `Photos (${currentPhotos.length})`;
        renderPhotoGrid();
        showToast('Photo deleted', 'success');
      }
    } catch (e) {
      console.error('Error deleting photo:', e);
      showToast('Failed to delete photo', 'error');
    }
  }

  function openPhotoModal(photoId) {
    const photo = currentPhotos.find(p => p.id === photoId);
    if (!photo) return;

    editingPhotoId = photoId;
    $('#photoModalImg').src = photo.url;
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
        
        renderPhotoGrid();
        hideModal('photoModal');
        showToast('Photo updated', 'success');
      }
    } catch (e) {
      console.error('Error updating photo:', e);
      showToast('Failed to update photo', 'error');
    }
  }

  // Voice dictation
  function initDictation() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      $$('.mic-btn').forEach(btn => btn.classList.add('hidden'));
      return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const lastResult = event.results[event.results.length - 1];
      if (lastResult.isFinal && activeRecordingBtn) {
        const fieldId = activeRecordingBtn.dataset.field;
        const textarea = $(`#${fieldId}`);
        const transcript = lastResult[0].transcript;
        textarea.value = textarea.value + (textarea.value ? ' ' : '') + transcript;
      }
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      stopRecording();
    };

    recognition.onend = () => {
      stopRecording();
    };

    $$('.mic-btn').forEach(btn => {
      btn.addEventListener('click', () => toggleRecording(btn));
    });
  }

  function toggleRecording(btn) {
    if (activeRecordingBtn === btn) {
      stopRecording();
    } else {
      if (activeRecordingBtn) stopRecording();
      startRecording(btn);
    }
  }

  function startRecording(btn) {
    if (!recognition) return;
    activeRecordingBtn = btn;
    btn.classList.add('recording');
    recognition.start();
  }

  function stopRecording() {
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    if (activeRecordingBtn) {
      activeRecordingBtn.classList.remove('recording');
      activeRecordingBtn = null;
    }
  }

  // View management
  function showView(view) {
    $('#loadingState').hidden = true;
    $('#projectsView').hidden = view !== 'projects';
    $('#editorView').hidden = view !== 'editor';
  }

  function switchTab(tab) {
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    $('#detailsPanel').hidden = tab !== 'details';
    $('#photosPanel').hidden = tab !== 'photos';
  }

  function showModal(id) {
    $(`#${id}`).hidden = false;
  }

  function hideModal(id) {
    $(`#${id}`).hidden = true;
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

        canvas.toBlob(resolve, 'image/jpeg', 0.85);
      };
      img.src = URL.createObjectURL(file);
    });
  }

  function blobToBase64(blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.readAsDataURL(blob);
    });
  }

  // Event listeners
  function initEventListeners() {
    // Logout
    $('#logoutBtn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/admin/login.html';
    });

    // New project
    $('#newProjectBtn').addEventListener('click', () => openProjectEditor(null));

    // Back to projects
    $('#backToProjects').addEventListener('click', (e) => {
      e.preventDefault();
      showView('projects');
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
      if (fileInput.files.length) uploadFiles(fileInput.files);
    });

    // Photo modal
    $('#savePhotoEdit').addEventListener('click', savePhotoEdit);
    $('#cancelPhotoEdit').addEventListener('click', () => hideModal('photoModal'));
    $('#closePhotoModal').addEventListener('click', () => hideModal('photoModal'));

    // Close modals on overlay click
    $$('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.hidden = true;
      });
    });
  }

  // Initialize
  async function init() {
    const authenticated = await checkAuth();
    if (!authenticated) return;

    initEventListeners();
    initDictation();
    await loadProjects();
    showView('projects');
  }

  init();
})();
