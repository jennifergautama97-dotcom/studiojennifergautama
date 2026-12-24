import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from './auth';
import { getAccessMode } from './blob';

// The same limit as acceptedFiles in admin/app.js, and under the 512MB that Blob can cache
const MAX_SIZE = 500 * 1024 * 1024;
const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/mov'
];

export async function createUploadUrl(pathname: string, minutes = 5): Promise<string> {
  const { issueSignedToken, presignUrl } = await import('@vercel/blob');

  const signedToken = await issueSignedToken({
    pathname,
    operations: ['put'],
    validUntil: Date.now() + minutes * 60 * 1000,
  });

  const { presignedUrl } = await presignUrl(signedToken, {
    pathname,
    operation: 'put',
    access: await getAccessMode(),
  });
  return presignedUrl;
}

export async function handlePresign(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  try {
    const { projectId, filename, contentType, size, updateId, pathname: resumed } = req.body || {};

    if (!projectId || !filename || !contentType) {
      return res.status(400).json({ error: 'projectId, filename, and contentType are required' });
    }

    if (!ALLOWED_TYPES.some(t => contentType.startsWith(t.split('/')[0]))) {
      return res.status(400).json({ error: 'Invalid content type. Must be image/* or video/*' });
    }

    if (size && size > MAX_SIZE) {
      return res.status(400).json({ error: 'File too large. Maximum size is 500MB' });
    }

    const folder = `admin/photos/${projectId}/`;
    if (resumed && !String(resumed).startsWith(folder)) {
      return res.status(400).json({ error: 'Invalid pathname' });
    }
    // An upload that was paused carries on in the same file, with a new link
    const pathname = resumed || `${folder}${Date.now()}-${filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

    return res.status(200).json({
      // Phone uploads can be slow, and a link that runs out halfway through a file fails it
      uploadUrl: await createUploadUrl(pathname, 12 * 60),
      access: await getAccessMode(),
      pathname,
      projectId,
      updateId: updateId || null,
      contentType,
    });
  } catch (error) {
    console.error('Error generating presigned URL:', error);
    const message = error instanceof Error ? error.message : 'Failed to generate upload URL';
    return res.status(500).json({ error: message });
  }
}
