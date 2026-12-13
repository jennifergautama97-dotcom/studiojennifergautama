import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { updatePhoto, deletePhoto } from '../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  if (!requireAuth(req, res)) return;

  const { id } = req.query;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid photo ID' });
  }

  if (req.method === 'PUT') {
    try {
      const body = req.body || {};
      
      const updateData: Parameters<typeof updatePhoto>[1] = {
        useOnWebsite: body.useOnWebsite,
        useForContent: body.useForContent,
        stage: body.stage,
        shot: body.shot,
        note: body.note,
        sortOrder: body.sortOrder,
      };
      
      if ('updateId' in body) {
        updateData.updateId = body.updateId;
      }
      
      const photo = await updatePhoto(id, updateData);

      if (!photo) {
        return res.status(404).json({ error: 'Photo not found' });
      }

      return res.status(200).json(photo);
    } catch (error) {
      console.error('Error updating photo:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const deleted = await deletePhoto(id);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Photo not found' });
      }

      return res.status(200).json({ success: true });
    } catch (error) {
      console.error('Error deleting photo:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
