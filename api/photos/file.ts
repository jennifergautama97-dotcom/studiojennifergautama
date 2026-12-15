import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isAuthenticated, verifyContentApiToken, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { getPhotoStream, getPhotoMetadata, isInContentFeed } from '../_lib/blob';

// Serves /api/photos/file/<pathname>. vercel.json rewrites that to ?path=<pathname>, because
// [...path] file names only match nested paths in Next.js.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  const hasSession = isAuthenticated(req);
  if (!hasSession && !verifyContentApiToken(req.headers.authorization)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { path } = req.query;
  if (!path) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  const pathname = Array.isArray(path) ? path.join('/') : path;
  
  if (!pathname.startsWith('admin/photos/') && !pathname.startsWith('admin/videos/')) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    if (!hasSession && !(await isInContentFeed(pathname))) {
      return res.status(403).json({ error: 'Access denied' });
    }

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

    const photo = await getPhotoStream(pathname, req.headers.range);
    if (!photo) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Safari only plays video when its Range requests get a 206 with just those bytes
    const range = photo.contentRange?.match(/^bytes (\d+)-(\d+)\//);
    if (photo.contentRange && range) {
      res.status(206);
      res.setHeader('Content-Range', photo.contentRange);
      res.setHeader('Content-Length', Number(range[2]) - Number(range[1]) + 1);
    }

    await pipeline(Readable.fromWeb(photo.stream as NodeReadableStream), res);
  } catch (error) {
    // Players drop the connection whenever they seek, after the response has started
    if (res.headersSent) return;
    console.error('Error serving file:', error);
    return res.status(500).json({ error: 'Failed to serve file' });
  }
}
