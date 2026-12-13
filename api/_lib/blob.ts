import { put, del, list, get, head, type BlobAccessType } from '@vercel/blob';
import type { AdminData, Project, Photo } from './types';

const DATA_BLOB_PATH = 'admin/data.json';

const DEFAULT_DATA: AdminData = {
  projects: [],
  photos: [],
  version: 1,
};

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

async function getAccessMode(): Promise<BlobAccessType> {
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

export async function getAdminData(): Promise<AdminData> {
  try {
    const accessMode = await getAccessMode();
    const blobs = await list({ prefix: DATA_BLOB_PATH });
    const dataBlob = blobs.blobs.find(b => b.pathname === DATA_BLOB_PATH);
    
    if (!dataBlob) {
      const seededData = await seedProjects();
      return seededData;
    }

    if (accessMode === 'private') {
      const result = await get(dataBlob.url, { access: 'private' });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await new Response(result.stream).text();
        return JSON.parse(text) as AdminData;
      }
      return DEFAULT_DATA;
    }

    const response = await fetch(dataBlob.url);
    if (!response.ok) {
      return DEFAULT_DATA;
    }

    const data = await response.json();
    return data as AdminData;
  } catch (error) {
    console.error('Error fetching admin data:', error);
    return DEFAULT_DATA;
  }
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
    version: 1,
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
  
  // Delete associated photos from blob storage
  const projectPhotos = data.photos.filter(p => p.projectId === id);
  for (const photo of projectPhotos) {
    try {
      await del(photo.url);
    } catch (e) {
      console.error('Error deleting photo blob:', e);
    }
  }
  
  data.projects.splice(index, 1);
  data.photos = data.photos.filter(p => p.projectId !== id);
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

export async function updatePhoto(id: string, updates: Partial<Omit<Photo, 'id' | 'projectId' | 'createdAt'>>): Promise<Photo | null> {
  const data = await getAdminData();
  const index = data.photos.findIndex(p => p.id === id);
  if (index === -1) return null;
  
  const now = new Date().toISOString();
  data.photos[index] = {
    ...data.photos[index],
    ...updates,
    updatedAt: now,
  };
  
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
