import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, verifyContentApiToken, checkAdminPasswordConfigured, requireBlobConfigured, checkContentApiTokenConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { getProjects, createProject, getAdminData } from '../_lib/blob';
import { notify } from '../_lib/notify';
import type { ContentFeedProject, ContentFeedPhoto, ContentFeedUpdate, ContentFeedMedia } from '../_lib/types';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // GET is public with API token (content feed)
  if (req.method === 'GET') {
    if (!requireEnvVar(res, 'CONTENT_API_TOKEN', checkContentApiTokenConfigured())) return;
    if (!requireBlobConfigured(res)) return;

    const authHeader = req.headers.authorization;
    
    if (!verifyContentApiToken(authHeader)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const data = await getAdminData();
      const siteUrl = `https://${req.headers.host}`;
      const sinceParam = req.query.since as string | undefined;
      const sinceDate = sinceParam ? new Date(sinceParam) : null;

      let projects = data.projects.filter((p) => p.okToShare);

      if (sinceDate && !isNaN(sinceDate.getTime())) {
        projects = projects.filter((project) => {
          if (new Date(project.updatedAt) >= sinceDate) return true;
          const projectUpdates = data.updates.filter(u => u.projectId === project.id);
          return projectUpdates.some(u => new Date(u.updatedAt) >= sinceDate);
        });
      }

      const contentFeed: ContentFeedProject[] = projects.map((project) => {
        const projectPhotos = data.photos
          .filter((p) => p.projectId === project.id && p.useForContent && !p.updateId)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((p): ContentFeedPhoto => ({
            id: p.id,
            url: new URL(p.url, siteUrl).href,
            type: p.mediaType || 'photo',
            stage: p.stage,
            shot: p.shot,
            note: p.note,
          }));

        const projectUpdates = data.updates
          .filter(u => u.projectId === project.id)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .map((update): ContentFeedUpdate => {
            const updateMedia = data.photos
              .filter(p => p.updateId === update.id && p.useForContent)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((p): ContentFeedMedia => ({
                id: p.id,
                url: new URL(p.url, siteUrl).href,
                type: p.mediaType || 'photo',
                stage: p.stage,
                shot: p.shot,
                note: p.note,
              }));

            return {
              id: update.id,
              date: update.date,
              notes: update.notes,
              updatedAt: update.updatedAt,
              media: updateMedia,
            };
          });

        return {
          id: project.id,
          name: project.name,
          location: project.location,
          type: project.type,
          status: project.status,
          summary: project.summary,
          storyDifficultRequest: project.storyDifficultRequest,
          storyConstraints: project.storyConstraints,
          storySolution: project.storySolution,
          storyProudDetail: project.storyProudDetail,
          storyNotes: project.storyNotes,
          updatedAt: project.updatedAt,
          photos: projectPhotos,
          updates: projectUpdates,
        };
      });

      return res.status(200).json(contentFeed);
    } catch (error) {
      handleBlobError(error, res);
      return;
    }
  }

  // POST requires admin auth (create project)
  if (req.method === 'POST') {
    if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
    if (!requireBlobConfigured(res)) return;

    if (!requireAuth(req, res)) return;

    try {
      const body = req.body || {};

      const project = await createProject({
        name: body.name || '',
        location: body.location || '',
        type: body.type || 'other',
        status: body.status || 'in_progress',
        summary: body.summary || '',
        storyDifficultRequest: body.storyDifficultRequest || '',
        storyConstraints: body.storyConstraints || '',
        storySolution: body.storySolution || '',
        storyProudDetail: body.storyProudDetail || '',
        storyNotes: body.storyNotes || '',
        okToShare: body.okToShare !== false,
        heroImageUrl: body.heroImageUrl,
      });

      await notify(req, `New project created: ${project.name || 'untitled'}`, `/admin/#project-${project.id}`);
      return res.status(200).json(project);
    } catch (error) {
      handleBlobError(error, res);
      return;
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
