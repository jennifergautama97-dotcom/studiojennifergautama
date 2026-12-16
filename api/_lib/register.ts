import type { VercelRequest, VercelResponse } from '@vercel/node';
import { head } from '@vercel/blob';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from './auth';
import { createPhoto, uploadPoster, getProjectPhotos, isPrivateStore } from './blob';
import type { MediaType } from './types';

export async function handleRegister(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  try {
    const { pathname, contentType, projectId, updateId, poster } = req.body || {};

    if (!pathname || !projectId) {
      return res.status(400).json({ error: 'pathname and projectId are required' });
    }

    const isVideo = contentType?.startsWith('video/');
    const mediaType: MediaType = isVideo ? 'video' : 'photo';

    const { url } = await head(pathname);

    const existingPhotos = await getProjectPhotos(projectId);
    const maxSortOrder = existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1);

    const photo = await createPhoto({
      projectId,
      updateId: updateId || undefined,
      url: isPrivateStore() ? `/api/photos/file/${pathname}` : url,
      pathname,
      ...(await uploadPoster(poster, projectId)),
      mediaType,
      useOnWebsite: false,
      useForContent: true,
      // Site visits show work in progress, and the content feed relies on this label
      stage: updateId ? 'during' : 'after',
      shot: 'wide',
      note: '',
      sortOrder: maxSortOrder + 1,
    });

    return res.status(200).json(photo);
  } catch (error) {
    handleBlobError(error, res);
  }
}
