import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth, checkAdminPasswordConfigured, requireBlobConfigured, requireEnvVar, handleBlobError } from '../_lib/auth';
import { getProject, updateProject, deleteProject, getProjectPhotos, getProjectUpdates } from '../_lib/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireEnvVar(res, 'ADMIN_PASSWORD', checkAdminPasswordConfigured())) return;
  if (!requireBlobConfigured(res)) return;

  if (!requireAuth(req, res)) return;

  const { id } = req.query;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  if (req.method === 'GET') {
    try {
      const project = await getProject(id);
      
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      const photos = await getProjectPhotos(id);
      const updates = await getProjectUpdates(id);
      return res.status(200).json({ ...project, photos, updates });
    } catch (error) {
      handleBlobError(error, res);
      return;
    }
  }

  if (req.method === 'PUT') {
    try {
      const body = req.body || {};
      
      const project = await updateProject(id, {
        name: body.name,
        location: body.location,
        type: body.type,
        status: body.status,
        summary: body.summary,
        storyDifficultRequest: body.storyDifficultRequest,
        storyConstraints: body.storyConstraints,
        storySolution: body.storySolution,
        storyProudDetail: body.storyProudDetail,
        storyNotes: body.storyNotes,
        okToShare: body.okToShare,
        heroImageUrl: body.heroImageUrl,
      });

      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      return res.status(200).json(project);
    } catch (error) {
      handleBlobError(error, res);
      return;
    }
  }

  if (req.method === 'DELETE') {
    try {
      const deleted = await deleteProject(id);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Project not found' });
      }

      return res.status(200).json({ success: true });
    } catch (error) {
      handleBlobError(error, res);
      return;
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
