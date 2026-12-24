import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './auth';
import { getProject, getUpdate } from './blob';

// Sends a short Telegram message when Jennifer changes something in the admin, so the person making her videos
// knows without keeping a session open. It says what changed, in which project, with a link, but never
// sends her notes or photos. A failed alert must never stop her save, so errors are logged and ignored.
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
const list = (items: string[]) => items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] || '';
const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// The admin calls this once when the update window closes, or after a batch of project photos.
// It sends counts and the project name, but never the note itself, which can mention clients.
export async function handleNotify(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!requireAuth(req, res)) return;

  const { projectId, updateId, newUpdate, noteChanged, photos, videos, failed } = req.body || {};
  // Files that did not upload. Only the kind, size and reason are sent on, and anything in the reason
  // that looks like a file name or a path is taken out.
  if (Array.isArray(failed) && failed.length) {
    const lines = failed.slice(0, 10).map(f =>
      `${f?.kind === 'video' ? 'video' : 'photo'}, ${Math.round(Number(f?.size) / 1024 / 1024) || 0} MB: ` +
      String(f?.error || 'failed').replace(/\S*[/\\]\S*|\S+\.\w{2,5}(?!\w)/g, '[file]').slice(0, 120));
    await notify(req, `${many(failed.length, 'upload')} failed\n${lines.join('\n')}`);
    return res.status(200).json({ success: true });
  }
  if (typeof projectId !== 'string') {
    return res.status(400).json({ error: 'projectId is required' });
  }
  const project = await getProject(projectId), update = typeof updateId === 'string' ? await getUpdate(updateId) : null;
  const name = project?.name || 'A project', files = [photos > 0 && many(photos, 'photo'), videos > 0 && many(videos, 'video')].filter((x): x is string => !!x);
  let text;
  if (update && newUpdate) {
    const parts = [...files, ...(update.notes.trim() ? ['a note'] : [])];
    text = `${name}: new update (${day(update.date)})${parts.length ? ` with ${list(parts)}` : ''}`;
  } else if (update) {
    const changes = [...(files.length ? [`${list(files)} added`] : []), ...(noteChanged ? ['note changed'] : [])];
    text = `${name}, ${day(update.date)} update: ${changes.join(', ') || 'changed'}`;
  } else {
    text = `${name}: ${list(files) || 'nothing'} added to the project photos`;
  }
  await notify(req, text, `/admin/#project-${encodeURIComponent(projectId)}`);
  return res.status(200).json({ success: true });
}
