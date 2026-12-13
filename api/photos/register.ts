import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { createPhoto, getProjectPhotos, isPrivateStore } from '../_lib/blob';
import type { MediaType } from '../_lib/types';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  try {
    const { pathname, contentType, projectId, updateId } = req.body || {};

    if (!pathname || !projectId) {
      return res.status(400).json({ error: 'pathname and projectId are required' });
    }

    const isVideo = contentType?.startsWith('video/');
    const mediaType: MediaType = isVideo ? 'video' : 'photo';

    const existingPhotos = await getProjectPhotos(projectId);
    const maxSortOrder = existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1);

    const displayUrl = isPrivateStore() 
      ? `/api/photos/file/${pathname}` 
      : `https://${process.env.BLOB_STORE_ID || 'blob'}.public.blob.vercel-storage.com/${pathname}`;

    const photo = await createPhoto({
      projectId,
      updateId: updateId || undefined,
      url: displayUrl,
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
    handleBlobError(error, res);
  }
}
