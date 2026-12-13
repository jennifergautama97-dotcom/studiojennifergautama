import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../../_lib/auth';
import { getPhotoStream, getPhotoMetadata, isPrivateStore } from '../../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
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
      return res.status(404).json({ error: 'File not found' });
    }

    const { contentType, size } = metadata;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Length', size);

    if (req.method === 'HEAD') {
      return res.status(200).end();
    }

    const stream = await getPhotoStream(pathname);
    if (!stream) {
      return res.status(404).json({ error: 'File not found' });
    }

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
    console.error('Error serving file:', error);
    return res.status(500).json({ error: 'Failed to serve file' });
  }
}
