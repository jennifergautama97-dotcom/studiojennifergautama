import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { getUpdate, updateUpdate, deleteUpdate, getUpdatePhotos } from '../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  const { id } = req.query;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid update ID' });
  }

  if (req.method === 'GET') {
    try {
      const update = await getUpdate(id);
      if (!update) {
        return res.status(404).json({ error: 'Update not found' });
      }
      const photos = await getUpdatePhotos(id);
      return res.status(200).json({ ...update, photos });
    } catch (error) {
      console.error('Error fetching update:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const body = req.body || {};
      
      const update = await updateUpdate(id, {
        date: body.date,
        notes: body.notes,
      });

      if (!update) {
        return res.status(404).json({ error: 'Update not found' });
      }

      return res.status(200).json(update);
    } catch (error) {
      console.error('Error updating update:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const deleted = await deleteUpdate(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Update not found' });
      }
      return res.status(200).json({ success: true });
    } catch (error) {
      console.error('Error deleting update:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
