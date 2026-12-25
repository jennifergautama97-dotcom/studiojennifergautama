import type { VercelRequest, VercelResponse } from '@vercel/node';
import { head } from '@vercel/blob';
import { isAuthenticated, verifyContentApiToken, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { getVideos, createVideo, updateVideo, addVideoComment, addClip, setVideoFile, deleteVideo, uploadPoster, getAccessMode } from '../_lib/blob';
import { createUploadUrl } from '../_lib/presign';
import { notify } from '../_lib/notify';
import type { PostExample, PostShot } from '../_lib/types';

const MAX_COMMENT_LENGTH = 2000;
const MAX_TALK_SIZE = 500 * 1024 * 1024;
const TALK_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };

async function uploadedFile(pathname: string): Promise<{ url: string; pathname: string }> {
  const { url } = await head(pathname);
  return { url: (await getAccessMode()) === 'private' ? `/api/photos/file/${pathname}` : url, pathname };
}

async function withExampleFiles(example?: PostExample & { poster?: string }): Promise<PostExample | undefined> {
  if (!example) return undefined;
  const { poster, pathname, ...text } = example;
  return { ...text, ...(pathname ? await uploadedFile(pathname) : {}), ...(await uploadPoster(poster, 'posts')) };
}

async function withShotPictures(shots?: (PostShot & { poster?: string })[]): Promise<PostShot[] | undefined> {
  return shots && Promise.all(shots.map(async ({ poster, ...shot }) => ({ ...shot, ...(await uploadPoster(poster, 'posts')) })));
}

// Story and final videos are made outside the admin and sent in with the content token. Jennifer sees
// them with her admin login, and adds her talking head. One file with ?id= and ?step=, because this is
// the last function Vercel Hobby allows.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  const hasToken = verifyContentApiToken(req.headers.authorization);
  if (!hasToken && !isAuthenticated(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    if (req.method === 'GET') {
      return res.status(200).json(await getVideos());
    }

    if (req.method === 'POST') {
      if (req.query.step === 'presign-talk') {
        const { contentType, size, pathname: resumed } = req.body || {};
        const extension = TALK_TYPES[String(contentType).split(';')[0]];
        if (!extension) {
          return res.status(400).json({ error: 'Please choose a video' });
        }
        if (size > MAX_TALK_SIZE) {
          return res.status(400).json({ error: 'That video is over 500MB. Record in 1080p instead of 4K and try again.' });
        }
        if (resumed && !String(resumed).startsWith('admin/videos/talk-')) {
          return res.status(400).json({ error: 'Invalid pathname' });
        }
        const pathname = resumed || `admin/videos/talk-${Date.now()}.${extension}`;
        // Phone uploads can be slow, and a link that runs out halfway through a file fails it
        return res.status(200).json({ uploadUrl: await createUploadUrl(pathname, 12 * 60), pathname, access: await getAccessMode() });
      }

      if (req.query.step === 'comment') {
        const { id } = req.query, text = String(req.body?.text || '').trim();
        if (typeof id !== 'string' || !text || text.length > MAX_COMMENT_LENGTH) {
          return res.status(400).json({ error: text ? 'That comment is too long' : 'Please write a comment' });
        }
        const video = await addVideoComment(id, text);
        if (!video) {
          return res.status(404).json({ error: 'Video not found' });
        }
        // Like the other alerts, it says where but not what, because her words can mention clients
        if (!hasToken) await notify(req, `New comment on "${video.title}"`, `/admin/#post-${id}`);
        return res.status(200).json(video);
      }

      if (!hasToken) {
        return res.status(403).json({ error: 'Content token required' });
      }

      if (req.query.step === 'presign') {
        const pathname = `admin/videos/${Date.now()}.mp4`;
        return res.status(200).json({ uploadUrl: await createUploadUrl(pathname), pathname });
      }

      const { pathname, title, caption, projectIds, updateIds, script, example, soFar, film, shots, check, backup, onHold, poster } = req.body || {};
      if (!pathname?.startsWith('admin/videos/') || !title || (example?.pathname && !String(example.pathname).startsWith('admin/videos/'))) {
        return res.status(400).json({ error: 'pathname and title are required' });
      }

      const video = await createVideo({
        ...(await uploadedFile(pathname)),
        ...(await uploadPoster(poster, 'posts')),
        title,
        caption: caption || '',
        projectIds: projectIds || [],
        updateIds: updateIds || [],
        script,
        example: await withExampleFiles(example),
        soFar,
        film,
        shots: await withShotPictures(shots),
        check,
        backup,
        onHold,
        posted: false,
      });
      return res.status(200).json(video);
    }

    const { id } = req.query;
    if (typeof id !== 'string') {
      return res.status(400).json({ error: 'Invalid video ID' });
    }

    if (req.method === 'PUT') {
      const { posted, talkPathname, clipPathname, finalPathname, pathname, title, caption, projectIds, updateIds, script, example, soFar, film, shots, check, backup, onHold, poster } = req.body || {};
      let video;

      if (talkPathname !== undefined) {
        if (talkPathname !== null && !String(talkPathname).startsWith('admin/videos/talk-')) {
          return res.status(400).json({ error: 'Invalid talking head' });
        }
        video = await setVideoFile(id, 'talk', talkPathname && await uploadedFile(talkPathname));
        // The content token is the laptop tools, so only her own uploads send an alert
        if (video && talkPathname && !hasToken) await notify(req, `Talking head uploaded for "${video.title}". Ready for the final edit.`, `/admin/#post-${id}`);
      } else if (clipPathname !== undefined) {
        if (!String(clipPathname).startsWith('admin/videos/talk-')) {
          return res.status(400).json({ error: 'Invalid clip' });
        }
        video = await addClip(id, await uploadedFile(clipPathname));
        // Clips arrive together, so only the first one sends an alert
        if (video?.clips?.length === 1 && !hasToken) await notify(req, `First clip uploaded for "${video.title}". More may follow.`, `/admin/#post-${id}`);
      } else if (posted !== undefined) {
        video = await updateVideo(id, { posted });
      } else {
        if (!hasToken) {
          return res.status(403).json({ error: 'Content token required' });
        }
        const sent = finalPathname || pathname;
        if ([sent, example?.pathname].some(p => p && !String(p).startsWith('admin/videos/'))) {
          return res.status(400).json({ error: 'Invalid pathname' });
        }
        video = await setVideoFile(id, finalPathname ? 'final' : 'story', sent ? await uploadedFile(sent) : null, {
          title, caption, projectIds, updateIds, script, soFar, film, check, backup, onHold,
          shots: await withShotPictures(shots),
          example: await withExampleFiles(example), ...(await uploadPoster(poster, 'posts')),
        });
      }

      if (!video) {
        return res.status(404).json({ error: 'Video not found' });
      }
      return res.status(200).json(video);
    }

    if (req.method === 'DELETE') {
      const deleted = await deleteVideo(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Video not found' });
      }
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    handleBlobError(error, res);
  }
}
