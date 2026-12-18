import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './auth';

// Sends a short Telegram message when Jennifer changes something in the admin, so the person making her videos
// knows without keeping a session open. Only the kind of change and a link are sent, never names,
// notes or photos. A failed alert must never stop her save, so errors are logged and ignored.
export async function notify(req: VercelRequest, text: string, path = '/admin/'): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: `${text}\nhttps://${req.headers.host}${path}` }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) console.error('Telegram alert failed:', response.status);
  } catch (error) {
    console.error('Telegram alert failed:', error instanceof Error ? error.message : error);
  }
}

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The admin calls this once after a batch of uploads, or after saving a new update with no files
export async function handleNotify(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!requireAuth(req, res)) return;

  const { projectId, newUpdate, toUpdate, photos, videos } = req.body || {};
  if (typeof projectId !== 'string') {
    return res.status(400).json({ error: 'projectId is required' });
  }
  const files = [photos > 0 && many(photos, 'photo'), videos > 0 && many(videos, 'video')].filter(Boolean).join(' and ');
  const text = newUpdate
    ? `New update added${files ? ` with ${files}` : ''}`
    : `${files || 'Nothing'} added to ${toUpdate ? 'an update' : 'a project'}`;
  await notify(req, text, `/admin/#project-${encodeURIComponent(projectId)}`);
  return res.status(200).json({ success: true });
}
