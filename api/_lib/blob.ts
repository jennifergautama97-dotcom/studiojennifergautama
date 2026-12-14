import { put, del, list, get, head, type BlobAccessType } from '@vercel/blob';
import type { AdminData, Project, Photo, Update } from './types';

const DATA_BLOB_PATH = 'admin/data.json';
const CURRENT_VERSION = 2;

const DEFAULT_DATA: AdminData = {
  projects: [],
  photos: [],
  updates: [],
  version: CURRENT_VERSION,
};

function migrateData(data: AdminData): AdminData {
  if (!data.updates) {
    data.updates = [];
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
  { name: 'UTD Integrated Complex', location: 'Vientiane, Laos', type: 'commercial', status: 'in_progress', heroImageUrl: '/utd-cover.jpg' },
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
    const seededData = await seedProjects();
    return seededData;
  }

  let data: AdminData;
  
  try {
    if (accessMode === 'private') {
      const result = await get(dataBlob.url, { access: 'private' });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        data = JSON.parse(text) as AdminData;
      } else {
        throw new BlobReadError('Failed to read private blob data');
      }
    } else {
      const response = await fetch(dataBlob.url);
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

  return migrateData(data);
}

export async function saveAdminData(data: AdminData): Promise<void> {
  const accessMode = await getAccessMode();
  const json = JSON.stringify(data, null, 2);
  await put(DATA_BLOB_PATH, json, {
    access: accessMode,
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function seedProjects(): Promise<AdminData> {
  const now = new Date().toISOString();
  
  const projects: Project[] = SEED_PROJECTS.map((p) => ({
    id: generateId(),
    name: p.name,
    location: p.location,
    type: p.type,
    status: p.status,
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
    version: CURRENT_VERSION,
  };
  
  await saveAdminData(data);
  return data;
}

export async function getProjects(): Promise<Project[]> {
  const data = await getAdminData();
  return data.projects.sort((a, b) => 
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getProject(id: string): Promise<Project | null> {
  const data = await getAdminData();
  return data.projects.find(p => p.id === id) || null;
}

export async function createProject(project: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Promise<Project> {
  const data = await getAdminData();
  const now = new Date().toISOString();
  const newProject: Project = {
    ...project,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  data.projects.push(newProject);
  await saveAdminData(data);
  return newProject;
}

export async function updateProject(id: string, updates: Partial<Omit<Project, 'id' | 'createdAt'>>): Promise<Project | null> {
  const data = await getAdminData();
  const index = data.projects.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  data.projects[index] = {
    ...data.projects[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await saveAdminData(data);
  return data.projects[index];
}

export async function deleteProject(id: string): Promise<boolean> {
  const data = await getAdminData();
  const index = data.projects.findIndex(p => p.id === id);
  if (index === -1) return false;
  
  const projectPhotos = data.photos.filter(p => p.projectId === id);
  for (const photo of projectPhotos) {
    try {
      if (photo.pathname) {
        await del(photo.pathname);
      } else {
        await del(photo.url);
      }
    } catch (e) {
      console.error('Error deleting photo blob:', e);
    }
  }
  
  data.projects.splice(index, 1);
  data.photos = data.photos.filter(p => p.projectId !== id);
  data.updates = data.updates.filter(u => u.projectId !== id);
  await saveAdminData(data);
  return true;
}

export async function getProjectPhotos(projectId: string): Promise<Photo[]> {
  const data = await getAdminData();
  return data.photos
    .filter(p => p.projectId === projectId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createPhoto(photo: Omit<Photo, 'id' | 'createdAt' | 'updatedAt'>): Promise<Photo> {
  const data = await getAdminData();
  const now = new Date().toISOString();
  const newPhoto: Photo = {
    ...photo,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
  };
  data.photos.push(newPhoto);
  
  // Update project's updatedAt
  const project = data.projects.find(p => p.id === photo.projectId);
  if (project) {
    project.updatedAt = now;
  }
  
  await saveAdminData(data);
  return newPhoto;
}

export async function updatePhoto(id: string, updates: Partial<Omit<Photo, 'id' | 'projectId' | 'createdAt'>> & { updateId?: string | null }): Promise<Photo | null> {
  const data = await getAdminData();
  const index = data.photos.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  const now = new Date().toISOString();
  const { updateId, ...otherUpdates } = updates;
  
  data.photos[index] = {
    ...data.photos[index],
    ...otherUpdates,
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
  
  await saveAdminData(data);
  return data.photos[index];
}

export async function deletePhoto(id: string): Promise<boolean> {
  const data = await getAdminData();
  const index = data.photos.findIndex(p => p.id === id);
  if (index === -1) return false;
  
  const photo = data.photos[index];
  
  try {
    await del(photo.url);
  } catch (e) {
    console.error('Error deleting photo blob:', e);
  }
  
  const now = new Date().toISOString();
  const project = data.projects.find(p => p.id === photo.projectId);
  if (project) {
    project.updatedAt = now;
  }
  
  data.photos.splice(index, 1);
  await saveAdminData(data);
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

export async function getPhotoStream(pathname: string): Promise<ReadableStream<Uint8Array> | null> {
  try {
    const accessMode = await getAccessMode();
    const result = await get(pathname, { access: accessMode });
    if (result && result.statusCode === 200 && result.stream) {
      return result.stream;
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
  const data = await getAdminData();
  const now = new Date().toISOString();
  const newUpdate: Update = {
    id: generateId(),
    projectId: update.projectId,
    date: update.date,
    notes: update.notes,
    createdAt: now,
    updatedAt: now,
  };
  data.updates.push(newUpdate);
  
  const project = data.projects.find(p => p.id === update.projectId);
  if (project) {
    project.updatedAt = now;
  }
  
  await saveAdminData(data);
  return newUpdate;
}

export async function updateUpdate(id: string, updates: { date?: string; notes?: string }): Promise<Update | null> {
  const data = await getAdminData();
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
  
  await saveAdminData(data);
  return data.updates[index];
}

export async function deleteUpdate(id: string): Promise<boolean> {
  const data = await getAdminData();
  const index = data.updates.findIndex(u => u.id === id);
  if (index === -1) return false;
  
  const update = data.updates[index];
  
  const updatePhotos = data.photos.filter(p => p.updateId === id);
  for (const photo of updatePhotos) {
    try {
      if (photo.pathname) {
        await del(photo.pathname);
      } else {
        await del(photo.url);
      }
    } catch (e) {
      console.error('Error deleting photo blob:', e);
    }
  }
  
  data.photos = data.photos.filter(p => p.updateId !== id);
  
  const now = new Date().toISOString();
  const project = data.projects.find(p => p.id === update.projectId);
  if (project) {
    project.updatedAt = now;
  }
  
  data.updates.splice(index, 1);
  await saveAdminData(data);
  return true;
}

export async function getUpdatePhotos(updateId: string): Promise<Photo[]> {
  const data = await getAdminData();
  return data.photos
    .filter(p => p.updateId === updateId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function movePhotoToUpdate(photoId: string, updateId: string | null): Promise<Photo | null> {
  const data = await getAdminData();
  const index = data.photos.findIndex(p => p.id === photoId);
  if (index === -1) return null;
  
  const now = new Date().toISOString();
  data.photos[index] = {
    ...data.photos[index],
    updateId: updateId || undefined,
    updatedAt: now,
  };
  
  const project = data.projects.find(p => p.id === data.photos[index].projectId);
  if (project) {
    project.updatedAt = now;
  }
  
  await saveAdminData(data);
  return data.photos[index];
}
