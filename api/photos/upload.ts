import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { uploadPhoto, uploadPoster, createPhoto, getProjectPhotos, isPrivateStore } from '../_lib/blob';
import { handlePresign } from '../_lib/presign';
import { handleRegister } from '../_lib/register';
import { handleNotify } from '../_lib/notify';
import type { MediaType } from '../_lib/types';

// Vercel Hobby allows 12 functions per deployment and every file in api/ outside _lib is one,
// so the direct-upload steps share this function instead of having their own routes.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.query.step === 'presign') return handlePresign(req, res);
  if (req.query.step === 'register') return handleRegister(req, res);
  if (req.query.step === 'notify') return handleNotify(req, res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  if (!requireAuth(req, res)) return;

  try {
    const { file, filename, contentType, projectId, updateId, poster } = req.body || {};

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
