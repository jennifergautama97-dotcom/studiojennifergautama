export type ProjectType = 'hdb' | 'condo' | 'landed' | 'commercial' | 'other';
export type ProjectStatus = 'in_progress' | 'completed';
export type PhotoStage = 'before' | 'during' | 'after' | 'render';
export type PhotoShot = 'wide' | 'detail';

export type MediaType = 'photo' | 'video';

export interface Photo {
  id: string;
  projectId: string;
  updateId?: string;
  url: string;
  pathname?: string;
  // Small still of a video, so lists don't have to load the video itself
  posterUrl?: string;
  posterPathname?: string;
  mediaType: MediaType;
  useOnWebsite: boolean;
  useForContent: boolean;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Update {
  id: string;
  projectId: string;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  location: string;
  type: ProjectType;
  status: ProjectStatus;
  summary: string;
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

export interface ProjectListItem extends Project {
  updateCount: number;
  photoCount: number;
  videoCount: number;
}

// A note from Jennifer on a post, for the next version or the next video
// A reel by someone else that did well, whose format the post follows. Without its own `url`, the post's
// first video is this reel and nothing has been made for her yet, so it is never offered to post
export interface PostExample {
  link: string;
  by: string;
  stats: { value: string; label: string }[];
  why: string[];
  url?: string;
  pathname?: string;
  posterUrl?: string;
  posterPathname?: string;
}

// One phone position, with a picture of what she should see on the screen
export interface PostShot {
  title: string;
  steps: string[];
  posterUrl?: string;
  posterPathname?: string;
}

export interface PostComment {
  id: string;
  text: string;
  createdAt: string;
}

export interface VideoFile {
  url: string;
  pathname: string;
  addedAt: string;
}

// One post. It starts as a story video made outside the admin. Jennifer adds herself talking, and the
// two come back edited together as the final video. The files are removed some time after posting,
// which leaves url empty. The rest stays, as a record of which updates have been used.
export interface Video {
  id: string;
  title: string;
  caption: string;
  url: string;
  pathname: string;
  projectIds: string[];
  updateIds: string[];
  // What Jennifer says, with the second each line starts at in the story video
  script?: { at: number; say: string }[];
  example?: PostExample;
  // An honest word on what we have made so far, and what she films for it
  soFar?: string;
  film?: string[];
  shots?: PostShot[];
  // What she looks at before leaving the place, while she can still film it again
  check?: string[];
  // What she says to the camera instead, when the clip cannot be filmed any more
  backup?: string[];
  onHold?: boolean;
  posterUrl?: string;
  posterPathname?: string;
  talk?: VideoFile;
  // What she films for `shots`, in the order the files arrive
  clips?: VideoFile[];
  final?: VideoFile;
  comments?: PostComment[];
  posted: boolean;
  postedAt?: string;
  removeFileAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminData {
  projects: Project[];
  photos: Photo[];
  updates: Update[];
  videos: Video[];
  version: number;
}

export interface ContentFeedUpdate {
  id: string;
  date: string;
  notes: string;
  updatedAt: string;
  media: ContentFeedMedia[];
}

export interface ContentFeedMedia {
  id: string;
  url: string;
  type: MediaType;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
}

export interface ContentFeedProject {
  id: string;
  name: string;
  location: string;
  type: ProjectType;
  status: ProjectStatus;
  summary: string;
  storyDifficultRequest: string;
  storyConstraints: string;
  storySolution: string;
  storyProudDetail: string;
  storyNotes: string;
  updatedAt: string;
  photos: ContentFeedPhoto[];
  updates: ContentFeedUpdate[];
}

export interface ContentFeedPhoto {
  id: string;
  url: string;
  type: MediaType;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
}
