import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../../_lib/auth';
import { getPhotoStream, getPhotoMetadata } from '../../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  if (!requireAuth(req, res)) return;

  const { path } = req.query;
  if (!path || !Array.isArray(path)) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const pathname = path.join('/');
  
  if (!pathname.startsWith('admin/photos/')) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const metadata = await getPhotoMetadata(pathname);
    if (!metadata) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    const stream = await getPhotoStream(pathname);
    if (!stream) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    res.setHeader('Content-Type', metadata.contentType);
    res.setHeader('Content-Length', metadata.size);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const reader = stream.getReader();
    const pump = async (): Promise<void> => {
      const { done, value } = await reader.read();
      if (done) {
        res.end();
        return;
      }
      res.write(Buffer.from(value));
      return pump();
    };
    
    await pump();
  } catch (error) {
    console.error('Error serving photo:', error);
    return res.status(500).json({ error: 'Failed to serve photo' });
  }
}
