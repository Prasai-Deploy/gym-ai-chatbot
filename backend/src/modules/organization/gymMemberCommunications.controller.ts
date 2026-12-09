import { raw, type Request, type Router } from 'express';
import { z } from 'zod';
import { env } from '@config/env';
import { supabaseAdmin } from '@database/supabase';
import { AuthError, ForbiddenError, NotFoundError, ValidationError } from '@errors/AppError';
import { requireRoles } from '@middleware/rbac.middleware';
import { rateLimitMiddleware } from '@middleware/security.middleware';
import { GymMemberCallbacksService } from './gymMemberCallbacks.service';
import { GymMemberEmailsService } from './gymMemberEmails.service';
import { ResendMemberEmail, verifyResendEmailWebhook } from './resendMemberEmail';

const callbacks = new GymMemberCallbacksService(supabaseAdmin, env.STRIVA_MEMBER_CALLBACKS === 'true');
const resendConfig = z.object({
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.string().email(),
  RESEND_WEBHOOK_SECRET: z.string().regex(/^whsec_[A-Za-z0-9+/]+={0,2}$/)
    .refine(value => Buffer.from(value.slice(6), 'base64').length >= 16),
}).safeParse(env);
const emailProvider = resendConfig.success
  ? new ResendMemberEmail(resendConfig.data.RESEND_API_KEY, resendConfig.data.RESEND_FROM_EMAIL)
  : undefined;
const emails = new GymMemberEmailsService(supabaseAdmin, emailProvider);

function ownerScope(req: Request) {
  const org = req.organizationContext?.organizationId;
  if (!org || !req.user?.id) throw new ForbiddenError('Verified gym access required.');
  return { org, actor: req.user.id };
}

export function registerGymMemberCommunications(router: Router) {
  const owner = requireRoles(['Organization Owner']);
  router.get('/callbacks', owner, async (req, res, next) => {
    try {
      const { org, actor } = ownerScope(req);
      res.set('Cache-Control', 'private, no-store').json({ success: true, data: await callbacks.read(org, actor) });
    } catch (error) { next(error); }
  });
  router.post('/callbacks/:callbackId/resolve', owner, async (req, res, next) => {
    try {
      const { org, actor } = ownerScope(req);
      await callbacks.resolve(org, actor, req.params.callbackId);
      res.set('Cache-Control', 'private, no-store').status(204).end();
    } catch (error) { next(error); }
  });
  router.post('/members/:memberId/callback-link', owner, async (req, res, next) => {
    try {
      const { org, actor } = ownerScope(req);
      res.set('Cache-Control', 'private, no-store').status(201).json({
        success: true,
        data: await callbacks.create(org, actor, req.params.memberId),
      });
    } catch (error) { next(error); }
  });
  router.get('/members/:memberId/emails', owner, async (req, res, next) => {
    try {
      const { org } = ownerScope(req);
      res.set('Cache-Control', 'private, no-store').json({ success: true, data: await emails.read(org, req.params.memberId) });
    } catch (error) { next(error); }
  });
  router.post('/members/:memberId/emails', owner, async (req, res, next) => {
    try {
      const { org, actor } = ownerScope(req);
      const data = await emails.send(org, actor, req.params.memberId, req.body);
      res.set('Cache-Control', 'private, no-store').json({ success: true, data });
    } catch (error) { next(error); }
  });
}

export function registerPublicMemberCallback(router: Router) {
  router.post('/api/v1/member-callbacks/request', async (req, res, next) => {
    try {
      await callbacks.request(req.is('application/json') ? req.body : null);
      res.set('Cache-Control', 'no-store').status(204).end();
    } catch (error) { next(error); }
  });
}

export function registerMemberEmailWebhook(router: Router) {
  router.post('/api/v1/member-email/resend-webhook', rateLimitMiddleware, raw({ type: 'application/json', limit: '32kb' }),
    async (req, res, next) => {
      try {
        if (!resendConfig.success) throw new NotFoundError('Email event endpoint unavailable.');
        if (!Buffer.isBuffer(req.body) || !verifyResendEmailWebhook(resendConfig.data.RESEND_WEBHOOK_SECRET, req.body, {
          id: req.get('svix-id'), timestamp: req.get('svix-timestamp'), signature: req.get('svix-signature'),
        })) throw new AuthError('Invalid email event signature.');
        let payload: unknown;
        try { payload = JSON.parse(req.body.toString('utf8')); } catch { throw new ValidationError('Invalid email event.'); }
        await emails.applyEvent(payload);
        res.set('Cache-Control', 'no-store').status(204).end();
      } catch (error) { next(error); }
    });
}
