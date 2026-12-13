import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, verifyContentApiToken, checkAdminPasswordConfigured, checkBlobTokenConfigured, checkContentApiTokenConfigured, requireEnvVar } from '../_lib/auth';
import { getProjects, createProject, getAdminData } from '../_lib/blob';
import type { ContentFeedProject, ContentFeedPhoto } from '../_lib/types';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // GET is public with API token (content feed)
  if (req.method === 'GET') {
    if (!requireEnvVar(res, 'CONTENT_API_TOKEN', checkContentApiTokenConfigured())) return;
    if (!requireEnvVar(res, 'BLOB_READ_WRITE_TOKEN', checkBlobTokenConfigured())) return;

    const authHeader = req.headers.authorization;
    
    if (!verifyContentApiToken(authHeader)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const data = await getAdminData();
      const sinceParam = req.query.since as string | undefined;
      const sinceDate = sinceParam ? new Date(sinceParam) : null;

      let projects = data.projects.filter((p) => p.okToShare);

      if (sinceDate && !isNaN(sinceDate.getTime())) {
        projects = projects.filter((p) => new Date(p.updatedAt) >= sinceDate);
      }

      const contentFeed: ContentFeedProject[] = projects.map((project) => {
        const projectPhotos = data.photos
          .filter((p) => p.projectId === project.id && p.useForContent)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((p): ContentFeedPhoto => ({
            id: p.id,
            url: p.url,
            stage: p.stage,
            shot: p.shot,
            note: p.note,
          }));

        return {
          id: project.id,
          name: project.name,
          location: project.location,
          type: project.type,
          status: project.status,
          storyDifficultRequest: project.storyDifficultRequest,
          storyConstraints: project.storyConstraints,
          storySolution: project.storySolution,
          storyProudDetail: project.storyProudDetail,
          storyNotes: project.storyNotes,
          updatedAt: project.updatedAt,
          photos: projectPhotos,
        };
      });

      return res.status(200).json(contentFeed);
    } catch (error) {
      console.error('Error fetching content feed:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  // POST requires admin auth (create project)
  if (req.method === 'POST') {
    if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
    if (!requireEnvVar(res, 'BLOB_READ_WRITE_TOKEN', checkBlobTokenConfigured())) return;

    if (!requireAuth(req, res)) return;

    try {
      const body = req.body || {};

      const project = await createProject({
        name: body.name || '',
        location: body.location || '',
        type: body.type || 'other',
        status: body.status || 'in_progress',
        storyDifficultRequest: body.storyDifficultRequest || '',
        storyConstraints: body.storyConstraints || '',
        storySolution: body.storySolution || '',
        storyProudDetail: body.storyProudDetail || '',
        storyNotes: body.storyNotes || '',
        okToShare: body.okToShare !== false,
        heroImageUrl: body.heroImageUrl,
      });

      return res.status(200).json(project);
    } catch (error) {
      console.error('Error creating project:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
