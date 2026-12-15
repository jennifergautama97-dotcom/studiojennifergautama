import type { VercelRequest, VercelResponse } from '@vercel/node';
import { head } from '@vercel/blob';
import { isAuthenticated, verifyContentApiToken, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { getVideos, createVideo, updateVideo, deleteVideo, getAccessMode } from '../_lib/blob';
import { createUploadUrl } from '../_lib/presign';

// Videos are made outside the admin and sent in with the content token. Jennifer sees them with her
// admin login. One file with ?id= and ?step=, because this is the last function Vercel Hobby allows.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  const hasToken = verifyContentApiToken(req.headers.authorization);
  if (!hasToken && !isAuthenticated(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    if (req.method === 'GET') {
      return res.status(200).json(await getVideos());
    }

    if (req.method === 'POST') {
      if (!hasToken) {
        return res.status(403).json({ error: 'Content token required' });
      }

      if (req.query.step === 'presign') {
        const pathname = `admin/videos/${Date.now()}.mp4`;
        return res.status(200).json({ uploadUrl: await createUploadUrl(pathname), pathname });
      }

      const { pathname, title, caption, projectIds, updateIds } = req.body || {};
      if (!pathname?.startsWith('admin/videos/') || !title) {
        return res.status(400).json({ error: 'pathname and title are required' });
      }

      const { url } = await head(pathname);
      const video = await createVideo({
        title,
        caption: caption || '',
        url: (await getAccessMode()) === 'private' ? `/api/photos/file/${pathname}` : url,
        pathname,
        projectIds: projectIds || [],
        updateIds: updateIds || [],
        posted: false,
      });
      return res.status(200).json(video);
    }

    const { id } = req.query;
    if (typeof id !== 'string') {
      return res.status(400).json({ error: 'Invalid video ID' });
    }

    if (req.method === 'PUT') {
      const video = await updateVideo(id, { posted: req.body?.posted });
      if (!video) {
        return res.status(404).json({ error: 'Video not found' });
      }
      return res.status(200).json(video);
    }

    if (req.method === 'DELETE') {
      const deleted = await deleteVideo(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Video not found' });
      }
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    handleBlobError(error, res);
  }
}
