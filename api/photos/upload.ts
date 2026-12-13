import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { uploadPhoto, createPhoto, getProjectPhotos, isPrivateStore } from '../_lib/blob';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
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
    const { file, filename, contentType, projectId } = req.body || {};

    if (!file || !projectId) {
      return res.status(400).json({ error: 'File and projectId are required' });
    }

    const buffer = Buffer.from(file, 'base64');
    const { url, pathname } = await uploadPhoto(
      buffer, 
      filename || 'photo.jpg', 
      contentType || 'image/jpeg', 
      projectId
    );

    const existingPhotos = await getProjectPhotos(projectId);
    const maxSortOrder = existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1);

    const photo = await createPhoto({
      projectId,
      url: isPrivateStore() ? `/api/photos/file/${pathname}` : url,
      pathname,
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
