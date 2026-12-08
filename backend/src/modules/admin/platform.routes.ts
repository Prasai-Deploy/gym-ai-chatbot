import { Router } from 'express';
import { supabaseAdmin } from '@database/supabase';
import { requireAuth } from '@middleware/auth.middleware';
import { requireRoles } from '@middleware/rbac.middleware';
import { PlatformGymsService } from './platformGyms.service';

export const platformRouter = Router();
const gyms = new PlatformGymsService(supabaseAdmin);

platformRouter.use(requireAuth, requireRoles(['Platform Super Admin']));
platformRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

platformRouter.get('/gyms', async (req, res, next) => {
  try {
    res.json({ success: true, data: await gyms.list(req.query) });
  } catch (error) { next(error); }
});

platformRouter.post('/gyms', async (req, res, next) => {
  try {
    const data = await gyms.create(req.user.id, req.body);
    res.status(data.created ? 201 : 200).json({ success: true, data });
  } catch (error) { next(error); }
});

platformRouter.put('/gyms/:gymId/owner', async (req, res, next) => {
  try {
    res.json({ success: true, data: await gyms.assignOwner(req.user.id, req.params.gymId, req.body) });
  } catch (error) { next(error); }
});
