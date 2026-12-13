import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyPassword, setAuthCookie, checkAdminPasswordConfigured, requireEnvVar } from '../_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) {
    return;
  }

  try {
    const { password } = req.body || {};

    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required' });
    }

    if (!verifyPassword(password)) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    if (!setAuthCookie(res)) {
      return res.status(503).json({ error: 'ADMIN_PASSWORD not configured' });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
