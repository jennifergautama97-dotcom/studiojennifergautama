import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';

const MAX_SIZE = 100 * 1024 * 1024; // 100MB
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/mov'
];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  try {
    const { pathname, projectId, updateId, contentType } = req.body || {};

    if (!pathname || !projectId) {
      return res.status(400).json({ error: 'pathname and projectId are required' });
    }

    if (contentType && !ALLOWED_CONTENT_TYPES.includes(contentType)) {
      return res.status(400).json({ error: 'Invalid content type' });
    }

    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) {
      return res.status(503).json({ error: 'BLOB_READ_WRITE_TOKEN not configured for client uploads' });
    }

    const clientToken = await generateClientTokenFromReadWriteToken({
      token,
      pathname,
      onUploadCompleted: {
        callbackUrl: `${req.headers.origin || ''}/api/photos/upload-callback`,
        tokenPayload: JSON.stringify({ projectId, updateId }),
      },
      allowedContentTypes: ALLOWED_CONTENT_TYPES,
      maximumSizeInBytes: MAX_SIZE,
    });

    return res.status(200).json({ clientToken, pathname });
  } catch (error) {
    console.error('Error generating upload token:', error);
    const message = error instanceof Error ? error.message : 'Failed to generate upload token';
    return res.status(400).json({ error: message });
  }
}
