import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, checkBlobTokenConfigured, requireEnvVar } from '../_lib/auth';
import { getProjects } from '../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireEnvVar(res, 'BLOB_READ_WRITE_TOKEN', checkBlobTokenConfigured())) return;

  if (!requireAuth(req, res)) return;

  try {
    const projects = await getProjects();
    return res.status(200).json(projects);
  } catch (error) {
    console.error('Error fetching projects:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
