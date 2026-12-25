import { put, del, list, get, head, BlobPreconditionFailedError, type BlobAccessType } from '@vercel/blob';
import type { AdminData, Project, ProjectListItem, Photo, Update, Video, VideoFile } from './types';
import { PORTFOLIO } from './portfolio';

const DATA_BLOB_PATH = 'admin/data.json';
const CURRENT_VERSION = 3;

const DEFAULT_DATA: AdminData = {
  projects: [],
  photos: [],
  updates: [],
  videos: [],
  version: CURRENT_VERSION,
};

function findPortfolio(project: Project) {
  return PORTFOLIO[project.name.trim().toLowerCase()];
}

// Runs on every read until the next save stores the result, so ids must be the same each time
function addPortfolioImages(data: AdminData): void {
  data.photos.forEach((photo, index) => {
    photo.sortOrder ??= index;
  });
  
  for (const project of data.projects) {
    const portfolio = findPortfolio(project);
    if (!portfolio) continue;
    
    if (!project.heroImageUrl || project.heroImageUrl === '/utd-cover.jpg') {
      project.heroImageUrl = portfolio.heroImageUrl;
    }
    
    const firstSortOrder = data.photos
      .filter(p => p.projectId === project.id)
      .reduce((max, p) => Math.max(max, p.sortOrder), -1) + 1;
    portfolio.photos.forEach((photo, index) => {
      data.photos.push({
        ...photo,
        id: `web-${project.id}-${index}`,
        projectId: project.id,
        mediaType: 'photo',
        useOnWebsite: true,
        useForContent: true,
        sortOrder: firstSortOrder + index,
        createdAt: project.createdAt,
        updatedAt: project.createdAt,
      });
    });
  }
}

function migrateData(data: AdminData): AdminData {
  if (!data.updates) {
    data.updates = [];
  }
  
  if (!data.videos) {
    data.videos = [];
  }
  
  // Only when missing, so a summary cleared in the admin stays cleared
  for (const project of data.projects) {
    if (project.summary === undefined) {
      project.summary = findPortfolio(project)?.summary ?? '';
    }
  }
  
  for (const photo of data.photos) {
    if (!photo.mediaType) {
      photo.mediaType = 'photo';
    }
  }
  
  for (const update of data.updates) {
    if (!update.notes && ('whatHappened' in update || 'challengeOrDecision' in update)) {
      const u = update as Update & { whatHappened?: string; challengeOrDecision?: string; title?: string };
      const parts = [u.title, u.whatHappened, u.challengeOrDecision].filter(Boolean);
      update.notes = parts.join('\n\n');
      delete u.whatHappened;
      delete u.challengeOrDecision;
      delete u.title;
    }
  }
  
  for (const video of data.videos) {
    if (video.posted && !video.postedAt) {
      Object.assign(video, postedDates(video.updatedAt));
    }
  }
  
  if (data.version < 3) {
    addPortfolioImages(data);
  }
  
  if (data.version < CURRENT_VERSION) {
    data.version = CURRENT_VERSION;
  }
  return data;
}

let detectedAccessMode: BlobAccessType | null = null;

export function isPrivateStore(): boolean {
  return detectedAccessMode === 'private';
}

async function detectAccessMode(): Promise<BlobAccessType> {
  if (detectedAccessMode) return detectedAccessMode;
  
  const isOidc = !!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN;
  if (!isOidc) {
    detectedAccessMode = 'public';
    return 'public';
  }
  
  try {
    await put('admin/.access-test', 'test', {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    await del('admin/.access-test');
    detectedAccessMode = 'public';
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes('private')) {
      detectedAccessMode = 'private';
    } else {
      detectedAccessMode = 'private';
    }
  }
  
  return detectedAccessMode;
}

export async function getAccessMode(): Promise<BlobAccessType> {
  return await detectAccessMode();
}

const SEED_PROJECTS: Array<{
  name: string;
  location: string;
  type: Project['type'];
  status: Project['status'];
  heroImageUrl?: string;
}> = [
  { name: 'Beth Cafe', location: 'Upper Thomson, Singapore', type: 'commercial', status: 'completed', heroImageUrl: '/hero.jpg' },
  { name: 'Ang Mo Kio', location: 'Singapore', type: 'hdb', status: 'completed', heroImageUrl: '/cindy-hero.jpg' },
  { name: 'Rumah Nyata', location: 'Jakarta, Indonesia', type: 'landed', status: 'in_progress', heroImageUrl: '/rumah-hero.jpg' },
  { name: 'UTD Integrated Complex', location: 'Vientiane, Laos', type: 'commercial', status: 'in_progress', heroImageUrl: '/bloom-day.jpg' },
  { name: 'Keat Hong Grange', location: 'Singapore', type: 'hdb', status: 'in_progress', heroImageUrl: '/held-living-hero.jpg' },
  { name: 'Ghim Moh', location: 'Singapore', type: 'hdb', status: 'in_progress', heroImageUrl: '/ghim-moh-hero.jpg' },
  { name: 'Circuit Road', location: 'Singapore', type: 'hdb', status: 'in_progress', heroImageUrl: '/room-hero.jpg' },
  { name: 'Amber Road', location: 'Singapore', type: 'condo', status: 'in_progress', heroImageUrl: '/checkered-living.jpg' },
  { name: 'Veridian @ Bishan', location: 'Singapore', type: 'hdb', status: 'in_progress', heroImageUrl: '/lamplight-cover.jpg' },
];

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

export class BlobReadError extends Error {
  constructor(message: string, public statusCode: number = 503) {
    super(message);
    this.name = 'BlobReadError';
  }
}

export async function getAdminData(): Promise<AdminData> {
  return (await readAdminData()).data;
}

// The ETag comes from list(), before the content is read, so the content is never older than its
// ETag. If someone saves in between, the conditional write fails instead of undoing their change.
async function readAdminData(): Promise<{ data: AdminData; etag: string }> {
  const accessMode = await getAccessMode();
  
  let blobs;
  try {
    blobs = await list({ prefix: DATA_BLOB_PATH });
  } catch (error) {
    console.error('Error listing blobs:', error);
    throw new BlobReadError('Failed to access blob storage');
  }
  
  const dataBlob = blobs.blobs.find(b => b.pathname === DATA_BLOB_PATH);
  
  if (!dataBlob) {
    return await seedProjects();
  }

  let data: AdminData;
  
  try {
    if (accessMode === 'private') {
      const result = await get(dataBlob.url, { access: 'private', useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        data = JSON.parse(text) as AdminData;
      } else {
        throw new BlobReadError('Failed to read private blob data');
      }
    } else {
      // Public blobs can't skip the CDN cache, so give each version its own URL
      const response = await fetch(`${dataBlob.url}?v=${encodeURIComponent(dataBlob.etag)}`);
      if (!response.ok) {
        throw new BlobReadError(`Failed to fetch blob: ${response.status}`);
      }
      data = await response.json();
    }
  } catch (error) {
    if (error instanceof BlobReadError) throw error;
    console.error('Error reading admin data:', error);
    throw new BlobReadError('Failed to read admin data');
  }

  return { data: migrateData(data), etag: dataBlob.etag };
}

async function saveAdminData(data: AdminData, ifMatch?: string): Promise<string> {
  const accessMode = await getAccessMode();
  const json = JSON.stringify(data, null, 2);
  const { etag } = await put(DATA_BLOB_PATH, json, {
    access: accessMode,
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    ifMatch,
  });
  return etag;
}

const MAX_SAVE_ATTEMPTS = 6;

// Applies a change to the latest data and saves it only if nobody else saved meanwhile, otherwise
// re-reads and tries again. `change` can run more than once, so it must only touch `data`.
// Returning null means there is nothing to save.
async function changeAdminData<T>(change: (data: AdminData) => T | null): Promise<T | null> {
  for (let attempt = 1; attempt <= MAX_SAVE_ATTEMPTS; attempt++) {
    const { data, etag } = await readAdminData();
    const result = change(data);
    if (result === null) return null;

    try {
      await saveAdminData(data, etag);
      return result;
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError)) throw error;
      await new Promise(resolve => setTimeout(resolve, Math.random() * 200 * attempt));
    }
  }
  throw new BlobReadError('Someone else is saving changes. Please try again.', 409);
}

async function deletePhotoFiles(photos: Photo[]): Promise<void> {
  for (const photo of photos) {
    // Website images are part of the site itself, not the blob store
    if (!photo.pathname && photo.url.startsWith('/')) continue;
    try {
      await del(photo.pathname || photo.url);
      if (photo.posterPathname) await del(photo.posterPathname);
    } catch (e) {
      console.error('Error deleting photo blob:', e);
    }
  }
}

async function seedProjects(): Promise<{ data: AdminData; etag: string }> {
  const now = new Date().toISOString();
  
  const projects: Project[] = SEED_PROJECTS.map((p) => ({
    id: generateId(),
    name: p.name,
    location: p.location,
    type: p.type,
    status: p.status,
    summary: PORTFOLIO[p.name.toLowerCase()]?.summary ?? '',
    storyDifficultRequest: '',
    storyConstraints: '',
    storySolution: '',
    storyProudDetail: '',
    storyNotes: '',
    okToShare: true,
    heroImageUrl: p.heroImageUrl,
    createdAt: now,
    updatedAt: now,
  }));

  const data: AdminData = {
    projects,
    photos: [],
    updates: [],
    videos: [],
    version: CURRENT_VERSION,
  };
  addPortfolioImages(data);
  
  const etag = await saveAdminData(data);
  return { data, etag };
}

// Requests only send the fields they change. Spreading the missing ones as undefined would erase them.
function withoutUndefined<T extends object>(changes: T): T {
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as T;
}

export async function getProjects(): Promise<ProjectListItem[]> {
  const data = await getAdminData();
  return data.projects
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(project => {
      const media = data.photos.filter(p => p.projectId === project.id);
      const videoCount = media.filter(p => p.mediaType === 'video').length;
      return {
        ...project,
        updateCount: data.updates.filter(u => u.projectId === project.id).length,
        photoCount: media.length - videoCount,
        videoCount,
      };
    });
}

export async function getProject(id: string): Promise<Project | null> {
  const data = await getAdminData();
  return data.projects.find(p => p.id === id) || null;
}

export async function createProject(project: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Promise<Project> {
  const now = new Date().toISOString();
  const newProject: Project = {
    ...project,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  await changeAdminData(data => data.projects.push(newProject));
  return newProject;
}

export async function updateProject(id: string, updates: Partial<Omit<Project, 'id' | 'createdAt'>>): Promise<Project | null> {
  return changeAdminData(data => {
    const index = data.projects.findIndex(p => p.id === id);
    if (index === -1) return null;
    
    data.projects[index] = {
      ...data.projects[index],
      ...withoutUndefined(updates),
      updatedAt: new Date().toISOString(),
    };
    return data.projects[index];
  });
}

export async function deleteProject(id: string): Promise<boolean> {
  const deletedPhotos = await changeAdminData(data => {
    const index = data.projects.findIndex(p => p.id === id);
    if (index === -1) return null;
    
    const projectPhotos = data.photos.filter(p => p.projectId === id);
    data.projects.splice(index, 1);
    data.photos = data.photos.filter(p => p.projectId !== id);
    data.updates = data.updates.filter(u => u.projectId !== id);
    return projectPhotos;
  });
  if (!deletedPhotos) return false;
  
  await deletePhotoFiles(deletedPhotos);
  return true;
}

export async function getProjectPhotos(projectId: string): Promise<Photo[]> {
  const data = await getAdminData();
  return data.photos
    .filter(p => p.projectId === projectId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createPhoto(photo: Omit<Photo, 'id' | 'createdAt' | 'updatedAt'>): Promise<Photo> {
  const now = new Date().toISOString();
  const newPhoto: Photo = {
    ...photo,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  const saved = await changeAdminData(data => {
    // A phone that lost the answer registers the same file again
    const existing = photo.pathname && data.photos.find(p => p.pathname === photo.pathname);
    if (existing) return existing;
    data.photos.push(newPhoto);
    
    // Update project's updatedAt
    const project = data.projects.find(p => p.id === photo.projectId);
    if (project) {
      project.updatedAt = now;
    }
    return newPhoto;
  });
  return saved || newPhoto;
}

export async function updatePhoto(id: string, updates: Partial<Omit<Photo, 'id' | 'projectId' | 'createdAt' | 'updateId'>> & { updateId?: string | null }): Promise<Photo | null> {
  return changeAdminData(data => {
    const index = data.photos.findIndex(p => p.id === id);
    if (index === -1) return null;
    
    const now = new Date().toISOString();
    const { updateId, ...otherUpdates } = updates;
    
    data.photos[index] = {
      ...data.photos[index],
      ...withoutUndefined(otherUpdates),
      updatedAt: now,
    };
    
    if (updateId === null) {
      delete data.photos[index].updateId;
    } else if (updateId !== undefined) {
      data.photos[index].updateId = updateId;
    }
    
    // Update project's updatedAt
    const project = data.projects.find(p => p.id === data.photos[index].projectId);
    if (project) {
      project.updatedAt = now;
    }
    return data.photos[index];
  });
}

export async function deletePhoto(id: string): Promise<boolean> {
  const photo = await changeAdminData(data => {
    const index = data.photos.findIndex(p => p.id === id);
    if (index === -1) return null;
    
    const [deleted] = data.photos.splice(index, 1);
    const now = new Date().toISOString();
    const project = data.projects.find(p => p.id === deleted.projectId);
    if (project) {
      project.updatedAt = now;
    }
    return deleted;
  });
  if (!photo) return false;
  
  await deletePhotoFiles([photo]);
  return true;
}

export async function uploadPhoto(
  file: Buffer, 
  filename: string, 
  contentType: string, 
  projectId: string
): Promise<{ url: string; pathname: string }> {
  const accessMode = await getAccessMode();
  const pathname = `admin/photos/${projectId}/${Date.now()}-${filename}`;
  const { url } = await put(pathname, file, {
    access: accessMode,
    contentType,
  });
  return { url, pathname };
}

// A missing still only costs a preview, so it never fails the upload it belongs to
export async function uploadPoster(
  poster: string | undefined,
  projectId: string
): Promise<{ posterUrl?: string; posterPathname?: string }> {
  if (!poster) return {};
  try {
    const { url, pathname } = await uploadPhoto(Buffer.from(poster, 'base64'), 'poster.jpg', 'image/jpeg', projectId);
    return { posterUrl: isPrivateStore() ? `/api/photos/file/${pathname}` : url, posterPathname: pathname };
  } catch (error) {
    console.error('Error saving video still:', error);
    return {};
  }
}

export async function getPhotoStream(
  pathname: string,
  range?: string
): Promise<{ stream: ReadableStream<Uint8Array>; contentRange: string | null } | null> {
  try {
    const accessMode = await getAccessMode();
    const result = await get(pathname, { access: accessMode, headers: range ? { range } : undefined });
    if (result && result.statusCode === 200 && result.stream) {
      return { stream: result.stream, contentRange: result.headers.get('content-range') };
    }
    return null;
  } catch (error) {
    console.error('Error getting photo stream:', error);
    return null;
  }
}

export async function getPhotoMetadata(pathname: string): Promise<{ contentType: string; size: number } | null> {
  try {
    const metadata = await head(pathname);
    return {
      contentType: metadata.contentType,
      size: metadata.size,
    };
  } catch (error) {
    console.error('Error getting photo metadata:', error);
    return null;
  }
}

export async function getProjectUpdates(projectId: string): Promise<Update[]> {
  const data = await getAdminData();
  return data.updates
    .filter(u => u.projectId === projectId)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export async function getUpdate(id: string): Promise<Update | null> {
  const data = await getAdminData();
  return data.updates.find(u => u.id === id) || null;
}

export async function createUpdate(update: { projectId: string; date: string; notes: string }): Promise<Update> {
  const now = new Date().toISOString();
  const newUpdate: Update = {
    id: generateId(),
    projectId: update.projectId,
    date: update.date,
    notes: update.notes,
    createdAt: now,
    updatedAt: now,
  };
  await changeAdminData(data => {
    data.updates.push(newUpdate);
    
    const project = data.projects.find(p => p.id === update.projectId);
    if (project) {
      project.updatedAt = now;
    }
    return newUpdate;
  });
  return newUpdate;
}

export async function updateUpdate(id: string, updates: { date?: string; notes?: string }): Promise<Update | null> {
  return changeAdminData(data => {
    const index = data.updates.findIndex(u => u.id === id);
    if (index === -1) return null;
    
    const now = new Date().toISOString();
    if (updates.date !== undefined) data.updates[index].date = updates.date;
    if (updates.notes !== undefined) data.updates[index].notes = updates.notes;
    data.updates[index].updatedAt = now;
    
    const project = data.projects.find(p => p.id === data.updates[index].projectId);
    if (project) {
      project.updatedAt = now;
    }
    return data.updates[index];
  });
}

export async function deleteUpdate(id: string): Promise<boolean> {
  const deletedPhotos = await changeAdminData(data => {
    const index = data.updates.findIndex(u => u.id === id);
    if (index === -1) return null;
    
    const [update] = data.updates.splice(index, 1);
    const updatePhotos = data.photos.filter(p => p.updateId === id);
    data.photos = data.photos.filter(p => p.updateId !== id);
    
    const now = new Date().toISOString();
    const project = data.projects.find(p => p.id === update.projectId);
    if (project) {
      project.updatedAt = now;
    }
    return updatePhotos;
  });
  if (!deletedPhotos) return false;
  
  await deletePhotoFiles(deletedPhotos);
  return true;
}

export async function getUpdatePhotos(updateId: string): Promise<Photo[]> {
  const data = await getAdminData();
  return data.photos
    .filter(p => p.updateId === updateId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function movePhotoToUpdate(photoId: string, updateId: string | null): Promise<Photo | null> {
  return updatePhoto(photoId, { updateId });
}

const KEEP_POSTED_DAYS = 14;

function postedDates(postedAt: string): { postedAt: string; removeFileAt: string } {
  const removeFileAt = new Date(new Date(postedAt).getTime() + KEEP_POSTED_DAYS * 24 * 60 * 60 * 1000);
  return { postedAt, removeFileAt: removeFileAt.toISOString() };
}

function isFileExpired(video: Video): boolean {
  return video.posted && !!video.url && !!video.removeFileAt && new Date(video.removeFileAt) <= new Date();
}

function videoFiles(video: Video): string[] {
  return [video.pathname, video.talk?.pathname, video.final?.pathname, video.example?.pathname, video.example?.posterPathname,
    ...(video.clips || []).map(c => c.pathname), ...(video.shots || []).map(s => s.posterPathname)].filter((p): p is string => !!p);
}

// Runs whenever videos are listed, so it needs no scheduled job
async function removeExpiredFiles(): Promise<void> {
  const expired = await changeAdminData(data => {
    // Checked again on the latest data, in case "Posted" was just unticked
    const videos = data.videos.filter(isFileExpired);
    const pathnames = videos.flatMap(videoFiles);
    for (const video of videos) {
      video.url = '';
      delete video.talk;
      delete video.final;
      delete video.example;
      delete video.clips;
      delete video.shots;
    }
    return videos.length ? pathnames : null;
  });
  if (expired) await del(expired);
}

export async function getVideos(): Promise<Video[]> {
  let data = await getAdminData();
  if (data.videos.some(isFileExpired)) {
    try {
      await removeExpiredFiles();
      data = await getAdminData();
    } catch (error) {
      console.error('Error removing posted videos:', error);
    }
  }
  return data.videos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createVideo(video: Omit<Video, 'id' | 'createdAt' | 'updatedAt'>): Promise<Video> {
  const now = new Date().toISOString();
  const newVideo: Video = {
    ...video,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  await changeAdminData(data => data.videos.push(newVideo));
  return newVideo;
}

export async function updateVideo(id: string, updates: { posted?: boolean }): Promise<Video | null> {
  return changeAdminData(data => {
    const index = data.videos.findIndex(v => v.id === id);
    if (index === -1) return null;
    
    const now = new Date().toISOString();
    const video = data.videos[index];
    if (updates.posted && !video.posted) {
      Object.assign(video, postedDates(now));
    } else if (updates.posted === false) {
      delete video.postedAt;
      delete video.removeFileAt;
    }
    data.videos[index] = {
      ...video,
      ...withoutUndefined(updates),
      updatedAt: now,
    };
    return data.videos[index];
  });
}

// Swaps in a new story video, talking head or final video, and removes the file it replaces
export async function setVideoFile(
  id: string,
  part: 'story' | 'talk' | 'final',
  file: Omit<VideoFile, 'addedAt'> | null,
  details: Partial<Pick<Video, 'title' | 'caption' | 'projectIds' | 'updateIds' | 'script' | 'example' | 'soFar' | 'film' | 'shots' | 'check' | 'backup' | 'onHold' | 'posterUrl' | 'posterPathname'>> = {}
): Promise<Video | null> {
  let replaced: (string | undefined)[] = [];
  const video = await changeAdminData(data => {
    const video = data.videos.find(v => v.id === id);
    if (!video || !video.url) return null;

    const now = new Date().toISOString();
    replaced = [details.posterPathname && video.posterPathname];
    if (part === 'story') {
      if (file) {
        replaced.push(video.pathname);
        Object.assign(video, file);
      }
    } else {
      replaced.push(video[part]?.pathname);
      if (file) video[part] = { ...file, addedAt: now };
      else delete video[part];
    }
    const example = details.example && { ...video.example, ...details.example };
    if (example) {
      if (example.pathname !== video.example?.pathname) replaced.push(video.example?.pathname);
      if (example.posterPathname !== video.example?.posterPathname) replaced.push(video.example?.posterPathname);
    }
    if (details.shots) replaced.push(...(video.shots || []).map(s => s.posterPathname));
    Object.assign(video, withoutUndefined({ ...details, example }), { updatedAt: now });
    return video;
  });
  const unused = replaced.filter((p): p is string => !!p && p !== file?.pathname);
  if (video && unused.length) {
    try {
      await del(unused);
    } catch (error) {
      console.error('Error deleting replaced video file:', error);
    }
  }
  return video;
}

// Safe to repeat for the same file, because an upload that loses its answer is sent again
export async function addClip(id: string, file: Omit<VideoFile, 'addedAt'>): Promise<Video | null> {
  return changeAdminData(data => {
    const video = data.videos.find(v => v.id === id);
    if (!video || !video.url) return null;
    const now = new Date().toISOString();
    const clips = (video.clips ??= []);
    if (!clips.some(c => c.pathname === file.pathname)) clips.push({ ...file, addedAt: now });
    video.updatedAt = now;
    return video;
  });
}

export async function addVideoComment(id: string, text: string): Promise<Video | null> {
  return changeAdminData(data => {
    const video = data.videos.find(v => v.id === id);
    if (!video) return null;
    const now = new Date().toISOString();
    (video.comments ??= []).push({ id: generateId(), text, createdAt: now });
    video.updatedAt = now;
    return video;
  });
}

export async function deleteVideo(id: string): Promise<boolean> {
  const video = await changeAdminData(data => {
    const index = data.videos.findIndex(v => v.id === id);
    if (index === -1) return null;
    return data.videos.splice(index, 1)[0];
  });
  if (!video) return false;
  
  await del([...videoFiles(video), ...(video.posterPathname ? [video.posterPathname] : [])]);
  return true;
}

// The content token opens only what the content feed and posts list, not everything in the store
export async function isInContentFeed(pathname: string): Promise<boolean> {
  const data = await getAdminData();
  if (data.videos.some(v => videoFiles(v).includes(pathname))) return true;
  const photo = data.photos.find(p => p.pathname === pathname);
  return !!photo?.useForContent && data.projects.some(p => p.id === photo.projectId && p.okToShare);
}
