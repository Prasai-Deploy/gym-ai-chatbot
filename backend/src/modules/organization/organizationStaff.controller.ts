import type { Request, Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '@database/supabase';
import { requireRoles } from '@middleware/rbac.middleware';
import { ForbiddenError, ValidationError } from '@errors/AppError';
import { OrganizationStaffService } from './organizationStaff.service';

const staff = new OrganizationStaffService(supabaseAdmin);
const owner = requireRoles(['Organization Owner']);
const invite = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict();
const acceptance = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();

function ownerContext(req: Request) {
  const actorId = req.user?.id;
  const organizationId = req.organizationContext?.organizationId;
  if (!actorId || !organizationId) throw new ForbiddenError('A verified gym owner is required');
  return { actorId, organizationId };
}

export function registerOrganizationStaff(current: Router, organizations: Router) {
  current.get('/staff/access', owner, async (req, res, next) => {
    try {
      const { organizationId, actorId } = ownerContext(req);
      res.json({ success: true, data: await staff.directory(organizationId, actorId) });
    } catch (error) { next(error); }
  });

  current.post('/staff/invitations', owner, async (req, res, next) => {
    try {
      const { organizationId, actorId } = ownerContext(req);
      const body = invite.safeParse(req.body);
      if (!body.success) throw new ValidationError('Enter a valid trainer email');
      const data = await staff.invite(organizationId, actorId, body.data.email);
      res.set('Cache-Control', 'no-store').status(201).json({ success: true, data });
    } catch (error) { next(error); }
  });

  current.post('/staff/:userId/revoke-access', owner, async (req, res, next) => {
    try {
      const { organizationId, actorId } = ownerContext(req);
      const id = z.guid().safeParse(req.params.userId);
      if (!id.success) throw new ValidationError('Invalid trainer ID');
      res.json({ success: true, data: await staff.revoke(organizationId, actorId, id.data) });
    } catch (error) { next(error); }
  });

  organizations.post('/invitations/accept-trainer', async (req, res, next) => {
    try {
      if (!req.user?.id) throw new ForbiddenError('Sign in to accept the invitation');
      const body = acceptance.safeParse(req.body);
      if (!body.success) throw new ValidationError('The invitation link is invalid');
      res.set('Cache-Control', 'no-store').json({ success: true, data: await staff.accept(req.user.id, body.data.token) });
    } catch (error) { next(error); }
  });
}
