import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isAuthenticated, checkAdminPasswordConfigured, requireEnvVar } from '../_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) {
    return;
  }

  const authenticated = isAuthenticated(req);
  return res.status(200).json({ authenticated });
}
