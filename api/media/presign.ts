import type { VercelRequest, VercelResponse } from '@vercel/node';
import { issueSignedToken, presignUrl, type BlobAccessType } from '@vercel/blob';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { isPrivateStore } from '../_lib/blob';

const MAX_SIZE = 100 * 1024 * 1024; // 100MB
const ALLOWED_TYPES = [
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
    const { projectId, filename, contentType, size, updateId } = req.body || {};

    if (!projectId || !filename || !contentType) {
      return res.status(400).json({ error: 'projectId, filename, and contentType are required' });
    }

    if (!ALLOWED_TYPES.some(t => contentType.startsWith(t.split('/')[0]))) {
      return res.status(400).json({ error: 'Invalid content type. Must be image/* or video/*' });
    }

    if (size && size > MAX_SIZE) {
      return res.status(400).json({ error: 'File too large. Maximum size is 100MB' });
    }

    const pathname = `admin/photos/${projectId}/${Date.now()}-${filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const validUntil = Date.now() + 5 * 60 * 1000;

    const signedToken = await issueSignedToken({
      pathname,
      operations: ['put'],
      validUntil,
    });

    const access: BlobAccessType = isPrivateStore() ? 'private' : 'public';
    
    const { presignedUrl } = await presignUrl(signedToken, {
      pathname,
      operation: 'put',
      access,
    });

    return res.status(200).json({
      uploadUrl: presignedUrl,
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
