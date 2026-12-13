import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { uploadPhoto, createPhoto, getProjectPhotos, isPrivateStore } from '../_lib/blob';
import type { MediaType } from '../_lib/types';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '50mb',
    },
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  if (!requireAuth(req, res)) return;

  try {
    const { file, filename, contentType, projectId, updateId } = req.body || {};

    if (!file || !projectId) {
      return res.status(400).json({ error: 'File and projectId are required' });
    }

    const isVideo = contentType?.startsWith('video/');
    const mediaType: MediaType = isVideo ? 'video' : 'photo';
    const defaultFilename = isVideo ? 'video.mp4' : 'photo.jpg';
    const defaultContentType = isVideo ? 'video/mp4' : 'image/jpeg';

    const buffer = Buffer.from(file, 'base64');
    const { url, pathname } = await uploadPhoto(
      buffer, 
      filename || defaultFilename, 
      contentType || defaultContentType, 
      projectId
    );

    const existingPhotos = await getProjectPhotos(projectId);
    const maxSortOrder = existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1);

    const photo = await createPhoto({
      projectId,
      updateId: updateId || undefined,
      url: isPrivateStore() ? `/api/photos/file/${pathname}` : url,
      pathname,
      mediaType,
      useOnWebsite: false,
      useForContent: true,
      stage: 'after',
      shot: 'wide',
      note: '',
      sortOrder: maxSortOrder + 1,
    });

    return res.status(200).json(photo);
  } catch (error) {
    console.error('Error uploading photo:', error);
    return res.status(500).json({ error: 'Upload failed' });
  }
}
