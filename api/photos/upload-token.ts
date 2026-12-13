import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';

const MAX_SIZE = 100 * 1024 * 1024; // 100MB

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  try {
    const body = req.body as HandleUploadBody;

    const jsonResponse = await handleUpload({
      body,
      request: req as unknown as Request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const payload = clientPayload ? JSON.parse(clientPayload) : {};
        const { projectId, updateId } = payload;

        if (!projectId) {
          throw new Error('projectId is required');
        }

        return {
          allowedContentTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'video/mov'],
          maximumSizeInBytes: MAX_SIZE,
          tokenPayload: JSON.stringify({ projectId, updateId }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        console.log('Upload completed:', blob.pathname);
      },
    });

    return res.status(200).json(jsonResponse);
  } catch (error) {
    console.error('Error handling upload:', error);
    const message = error instanceof Error ? error.message : 'Upload failed';
    return res.status(400).json({ error: message });
  }
}
