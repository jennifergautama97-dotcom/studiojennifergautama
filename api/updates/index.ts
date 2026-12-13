import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar } from '../_lib/auth';
import { createUpdate, getProjectUpdates } from '../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;
  if (!requireAuth(req, res)) return;

  if (req.method === 'GET') {
    const { projectId } = req.query;
    if (typeof projectId !== 'string') {
      return res.status(400).json({ error: 'projectId is required' });
    }
    
    try {
      const updates = await getProjectUpdates(projectId);
      return res.status(200).json(updates);
    } catch (error) {
      console.error('Error fetching updates:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const body = req.body || {};
      
      if (!body.projectId) {
        return res.status(400).json({ error: 'projectId is required' });
      }

      const update = await createUpdate({
        projectId: body.projectId,
        date: body.date || new Date().toISOString().split('T')[0],
        notes: body.notes || '',
      });

      return res.status(200).json(update);
    } catch (error) {
      console.error('Error creating update:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
