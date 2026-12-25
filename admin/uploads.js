// Upload queue for the admin. Files are saved on the phone (IndexedDB) before they are sent, and big
// ones go up in parts, so leaving Safari only pauses an upload. It carries on from the last finished
// part when the admin is open again. iPhones do not let a closed web page keep uploading.
window.createUploadQueue = function({ prepare, onChange, onUploaded, onBatchDone, onFailed }) {
  const PART_SIZE = 5 * 1024 * 1024; // The smallest part Vercel Blob accepts, so little is lost on a pause
  const MAX_TRIES = 5;
  const STALLED_AFTER = 60 * 1000;
  const PREPARE_TIME = 20 * 1000;

  // Files that could not be saved on the phone (it is full, or private browsing). They still upload,
  // but only while this page stays open.
  const unsaved = new Map();
  let running = null;
  let screenLock = null;

  class UploadError extends Error {
    constructor(message, status = 0) {
      super(message);
      this.status = status; // 0 means there was no answer: no connection, or the phone paused the page
    }
  }

  // Opened for each use, because iPhones close a connection that is kept open in the background
  async function storage(mode, work) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('admin-uploads', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('items', { keyPath: 'id' });
        request.result.createObjectStore('files');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(['items', 'files'], mode);
        const request = work(tx.objectStore('items'), tx.objectStore('files'));
        tx.oncomplete = () => resolve(request?.result);
        tx.onabort = tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function allItems() {
    let saved = [];
    try {
      saved = await storage('readonly', items => items.getAll());
    } catch (e) {
      console.error('Error reading saved uploads:', e);
    }
    // A file that did not fit on the phone also has a saved note, which only counts once the page has lost the file
    return [...saved.filter(i => !unsaved.has(i.id)), ...[...unsaved.values()].map(u => u.item)].sort((a, b) => a.addedAt - b.addedAt);
  }

  // Small files first, so photos never wait behind a long video
  async function nextItem() {
    return (await allItems()).filter(i => i.state === 'waiting').sort((a, b) => a.size - b.size)[0];
  }

  // `file` is only passed when it changed: a new file to keep, or null once it is uploaded
  async function save(item, file) {
    const kept = unsaved.get(item.id);
    if (kept) {
      kept.item = item;
      if (file !== undefined) kept.file = file;
      return;
    }
    await storage('readwrite', (items, files) => {
      const existing = items.getKey(item.id);
      existing.onsuccess = () => {
        // It was removed while it was uploading
        if (existing.result === undefined) return;
        items.put(item);
        if (file) files.put(file, item.id);
        else if (file === null) files.delete(item.id);
      };
    });
  }

  async function savedFile(item) {
    const kept = unsaved.get(item.id);
    return kept ? kept.file : storage('readonly', (items, files) => files.get(item.id));
  }

  async function remove(ids) {
    ids.forEach(id => unsaved.delete(id));
    try {
      await storage('readwrite', (items, files) => {
        ids.forEach(id => {
          items.delete(id);
          files.delete(id);
        });
      });
    } catch (e) {
      console.error('Error removing saved uploads:', e);
    }
  }

  async function report(details = {}) {
    onChange({ items: await allItems(), ...details });
  }

  function connected() {
    return fetch('/api/auth/check', { cache: 'no-store', signal: AbortSignal.timeout?.(10 * 1000) }).then(() => true, () => false);
  }

  async function api(url, body, method = 'POST') {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout?.(STALLED_AFTER)
      });
    } catch (e) {
      throw new UploadError('No connection');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new UploadError(data.error || 'Upload failed', res.status);
    return data;
  }

  // Sends to file storage. XMLHttpRequest, because fetch cannot report upload progress.
  function send(me, method, url, headers, body, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = me.xhr = new XMLHttpRequest();
      let stalled;
      // Progress is reported in bursts that run ahead of a slow connection, so it gets longer than an API call
      const stillGoing = () => {
        clearTimeout(stalled);
        stalled = setTimeout(() => xhr.abort(), 3 * STALLED_AFTER);
      };
      xhr.upload.addEventListener('progress', (e) => {
        stillGoing();
        onProgress?.(e.loaded);
      });
      xhr.addEventListener('loadend', () => {
        clearTimeout(stalled);
        me.xhr = null;
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new UploadError(`Upload failed: ${xhr.status || 'no connection'}`, xhr.status));
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText || '{}'));
        } catch (e) {
          resolve({});
        }
      });
      xhr.open(method, url);
      for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
      stillGoing();
      xhr.send(body);
    });
  }

  function presign(item) {
    const file = { contentType: item.type, size: item.size, pathname: item.pathname };
    return item.postId
      ? api('/api/videos?step=presign-talk', file)
      : api('/api/photos/upload?step=presign', { ...file, projectId: item.projectId, updateId: item.updateId || undefined, filename: item.name });
  }

  // Safe to repeat: the server keeps one entry per file
  function register(item) {
    return item.postId
      ? api(`/api/videos?id=${item.postId}`, { [item.clip ? 'clipPathname' : 'talkPathname']: item.pathname }, 'PUT')
      : api('/api/photos/upload?step=register', {
        pathname: item.pathname,
        contentType: item.type,
        projectId: item.projectId,
        updateId: item.updateId || undefined,
        poster: item.poster
      });
  }

  async function sendInParts(me, item, file, { uploadUrl, access }, onProgress) {
    // The same requests the @vercel/blob browser client makes for a multipart upload
    const url = new URL(uploadUrl);
    url.pathname = url.pathname.replace(/\/?$/, '/mpu');
    const headers = { 'x-api-version': '13', 'x-vercel-blob-access': access, 'x-content-type': item.type };

    if (!item.multipart) {
      try {
        const { uploadId, key } = await send(me, 'POST', url, { ...headers, 'x-mpu-action': 'create' });
        item.multipart = { uploadId, key, parts: [] };
      } catch (e) {
        // Storage refused to take it in parts, so the next try sends it whole
        if (e.status !== 0) item.whole = true;
        throw e;
      }
      await save(item);
    }

    const { uploadId, key, parts } = item.multipart;
    const partHeaders = { ...headers, 'x-mpu-upload-id': uploadId, 'x-mpu-key': encodeURIComponent(key) };
    try {
      for (let start = parts.length * PART_SIZE; start < file.size; start = parts.length * PART_SIZE) {
        if (me.stopped) throw new UploadError('Stopped');
        const partNumber = parts.length + 1;
        const { etag } = await send(me, 'POST', url,
          { ...partHeaders, 'x-mpu-action': 'upload', 'x-mpu-part-number': String(partNumber) },
          file.slice(start, start + PART_SIZE),
          loaded => onProgress(start + loaded));
        parts.push({ etag, partNumber });
        item.tries = 0;
        await save(item);
        // Smaller files added meanwhile go first. This one carries on from here afterwards.
        if (start + PART_SIZE < file.size && (await nextItem())?.id !== item.id) return false;
      }
      item.sent = true;
      await save(item);
      await send(me, 'POST', url, { ...partHeaders, 'x-mpu-action': 'complete', 'content-type': 'application/json' }, JSON.stringify(parts));
      return true;
    } catch (e) {
      // Storage no longer knows this upload, so the next try starts it again
      if (e.status === 400 || e.status === 404) item.multipart = null;
      throw e;
    }
  }

  async function upload(me, item) {
    let file = await savedFile(item);
    // A saved file the phone has lost still gives its size, but it reads as nothing and would upload as an empty file
    const end = await file?.slice(-1).arrayBuffer().catch(() => null);
    if (!end?.byteLength) throw new UploadError('This file is no longer on the phone', 410);

    if (!item.prepared) {
      // Resizing can hang, or reload the page on a huge photo, and one file must not hold up the rest.
      // So it gets one go and a time limit, and after that the file is sent as it is.
      const tried = item.preparing;
      item.preparing = true;
      await save(item);
      const { blob = file, poster } = tried ? {} : await Promise.race([
        prepare(file, item),
        new Promise(resolve => setTimeout(resolve, PREPARE_TIME, {}))
      ]);
      Object.assign(item, { prepared: true, poster, size: blob.size, type: blob.type || item.type });
      // Only a resized photo is saved again. Saving a file over itself loses it once Safari has been
      // closed in between, and it then fails to send for good (WebKitBlobResource error).
      await save(item, blob === file ? undefined : blob);
      file = blob;
    }

    const onProgress = loaded => {
      onChange({ percent: Math.min(100, Math.round(loaded / file.size * 100)) });
    };

    let result;
    if (item.sent) {
      // The last try may have finished after all, only without us hearing back
      try {
        result = await register(item);
      } catch (e) {
        if (e.status !== 404) throw e;
        item.sent = false;
      }
    }
    if (!result) {
      const presigned = await presign(item);
      item.pathname = presigned.pathname;
      await save(item);

      if (file.size > PART_SIZE && !item.whole) {
        if (!(await sendInParts(me, item, file, presigned, onProgress))) return;
      } else {
        item.sent = true;
        await save(item);
        await send(me, 'PUT', presigned.uploadUrl, { 'Content-Type': item.type }, file, onProgress);
      }
      result = await register(item);
    }

    item.state = 'done';
    item.mediaType = result.mediaType;
    await save(item, null);
    onUploaded(item, result);
  }

  // Finished files stay listed until the rest of their batch is in, so there is one alert for all of them
  async function finishBatches() {
    const batches = new Map();
    for (const item of await allItems()) {
      const key = [item.projectId, item.updateId, item.postId].join();
      batches.set(key, [...(batches.get(key) || []), item]);
    }
    for (const batch of batches.values()) {
      const done = batch.filter(i => i.state === 'done');
      if (!done.length || batch.some(i => i.state === 'waiting')) continue;
      await remove(done.map(i => i.id));
      onBatchDone(done);
    }
  }

  async function work(me) {
    let failures = 0;
    while (!me.stopped) {
      me.again = false;
      await finishBatches();
      const item = await nextItem();
      if (!item) {
        const failed = (await allItems()).filter(i => i.state === 'failed' && !i.reported);
        if (failed.length) onFailed(failed);
        for (const i of failed) await save({ ...i, reported: true }).catch(() => {});
        return;
      }

      me.itemId = item.id;
      me.left = false;
      await report({ percent: 0, problem: null });
      try {
        await upload(me, item);
        failures = 0;
      } catch (e) {
        if (me.stopped) return;
        // Removed while it was uploading
        if (!(await allItems()).some(i => i.id === item.id)) continue;
        console.error('Upload error:', e);
        if (e.status === 401) {
          await report({ problem: 'signin' });
          return;
        }
        // Losing the connection or leaving Safari is not the file's fault, so that is retried for as long
        // as it takes. A file that gets no answer while the connection works is the one at fault.
        const offline = e.status === 0 && (me.left || !(await connected()));
        if (!offline) item.tries = (item.tries || 0) + 1;
        if (item.tries >= MAX_TRIES || e.status === 410) {
          item.state = 'failed';
          item.tries = 0;
          item.reported = false;
          item.error = e.status === 0 ? 'The connection kept dropping' : e.message;
        }
        await save(item).catch(() => {});
        if (item.state === 'failed') continue;

        failures++;
        await report({ problem: offline ? 'offline' : null });
        await new Promise(resolve => {
          me.wake = resolve;
          setTimeout(resolve, Math.min(30, 2 ** failures) * 1000);
        });
        me.wake = null;
      }
    }
  }

  // A phone that locks itself pauses the page, so the screen stays on while files go up
  async function keepScreenOn() {
    if (screenLock && !screenLock.released) return;
    try {
      screenLock = await navigator.wakeLock?.request('screen');
      if (!running) screenLock?.release();
      onChange({ screenLocks: false });
    } catch (e) {
      // Not allowed in low power mode. The phone will lock itself, which pauses the page.
      onChange({ screenLocks: document.visibilityState === 'visible' });
    }
  }

  function start() {
    if (running) {
      running.again = true;
      running.wake?.();
      keepScreenOn();
      return;
    }
    const me = running = { stopped: false, again: false };
    // The tab in use takes over, because a paused tab in the background would hold the lock forever
    const alone = navigator.locks ? task => navigator.locks.request('admin-uploads', { steal: true }, task) : task => task();
    alone(async () => {
      if ((await allItems()).some(i => i.state === 'waiting')) keepScreenOn();
      await work(me);
    }).catch(e => {
      me.stopped = true;
      me.xhr?.abort();
      me.wake?.();
      if (e?.name !== 'AbortError') console.error('Upload queue stopped:', e);
    }).finally(async () => {
      running = null;
      screenLock?.release().catch(() => {});
      if (me.again && !me.stopped) start();
      else if (me.stopped) onChange({ items: [] });
      else await report();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') start();
    else if (running) running.left = true;
  });
  window.addEventListener('online', () => {
    if (document.visibilityState === 'visible') start();
  });

  return {
    start,

    // `target` is { projectId, updateId } for photos and videos, { postId } for a talking head,
    // or { postId, clip: true } for a clip filmed for the post
    async add(files, target) {
      for (const file of files) {
        const item = {
          ...target,
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          addedAt: performance.timeOrigin + performance.now(),
          name: file.name,
          type: file.type,
          size: file.size,
          state: 'waiting'
        };
        try {
          await storage('readwrite', (items, saved) => {
            items.put(item);
            saved.put(file, item.id);
          });
        } catch (e) {
          console.error('Error saving upload on this device:', e);
          item.unsaved = true;
          unsaved.set(item.id, { item, file });
          // The note is what tells her, if the page is closed before the file is sent
          await storage('readwrite', items => items.put({
            ...item,
            state: 'failed',
            error: 'The phone was too full to keep it and the page was closed before it was sent. Add it again.'
          })).catch(() => {});
        }
      }
      await report();
      start();
    },

    async removeWhere(matches) {
      const ids = (await allItems()).filter(matches).map(i => i.id);
      await remove(ids);
      if (running && ids.includes(running.itemId)) running.xhr?.abort();
      await report();
    },

    async retryFailed() {
      for (const item of (await allItems()).filter(i => i.state === 'failed')) {
        await save({ ...item, state: 'waiting', error: null });
      }
      start();
    }
  };
};
