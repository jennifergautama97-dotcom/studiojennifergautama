export type ProjectType = 'hdb' | 'condo' | 'landed' | 'commercial' | 'other';
export type ProjectStatus = 'in_progress' | 'completed';
export type PhotoStage = 'before' | 'during' | 'after' | 'render';
export type PhotoShot = 'wide' | 'detail';

export interface Photo {
  id: string;
  projectId: string;
  url: string;
  pathname?: string;
  useOnWebsite: boolean;
  useForContent: boolean;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  location: string;
  type: ProjectType;
  status: ProjectStatus;
  storyDifficultRequest: string;
  storyConstraints: string;
  storySolution: string;
  storyProudDetail: string;
  storyNotes: string;
  okToShare: boolean;
  heroImageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminData {
  projects: Project[];
  photos: Photo[];
  version: number;
}

export interface ContentFeedProject {
  id: string;
  name: string;
  location: string;
  type: ProjectType;
  status: ProjectStatus;
  storyDifficultRequest: string;
  storyConstraints: string;
  storySolution: string;
  storyProudDetail: string;
  storyNotes: string;
  updatedAt: string;
  photos: ContentFeedPhoto[];
}

export interface ContentFeedPhoto {
  id: string;
  url: string;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
}
