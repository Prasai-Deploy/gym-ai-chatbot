import path from 'path';
import fs from 'fs';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import pinoHttp from 'pino-http';
import { logger } from '@logger/index';
import { errorHandler } from '@middleware/errorHandler';
import { healthRouter } from './health';
import { publicConfigRouter } from './publicConfig';
import { NotFoundError, PublicAppError } from '@errors/AppError';
import { registerMemberEmailWebhook, registerPublicMemberCallback } from '@modules/organization/gymMemberCommunications.controller';

export const app = express();

// Security Middlewares - Relax CSP for SPA fonts, icons, and media
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());

// Retired payment paths stop before body parsing, authentication, or provider handling.
app.use([
  '/api/v1/billing',
  '/api/v1/organizations/current/billing',
  '/api/v1/analytics/financials',
  '/api/v1/analytics/revenue',
  '/api/v1/analytics/executive',
  '/api/v1/analytics/kpis',
], (_req, _res, next) => {
  next(new PublicAppError('BILLING_RETIRED', 'Billing is unavailable in this edition of STRIVA.', 410));
});

app.use(['/api/v1/ai', '/api/v1/coach', '/api/v1/intelligence', '/api/v1/organizations/current/advisor'], (_req, _res, next) => {
  next(new PublicAppError('AI_RETIRED', 'This feature has been retired.', 410));
});
app.post('/api/v1/integrations/webhook/:provider', (_req, _res, next) => {
  next(new PublicAppError('WEARABLE_WEBHOOK_DISABLED', 'Wearable webhooks are unavailable.', 410));
});
app.use([
  '/api/v1/identity/me', '/api/v1/identity/profile', '/api/v1/identity/demo',
  '/api/v1/exercises', '/api/v1/workouts', '/api/v1/nutrition', '/api/v1/progress', '/api/v1/integrations',
  '/api/v1/admin/membership-plans', '/api/v1/admin/assign-plan',
], (_req, _res, next) => {
  next(new PublicAppError('CONSUMER_APP_RETIRED', 'This feature has been retired.', 410));
});

// The provider signs the original JSON bytes.
registerMemberEmailWebhook(app);

// Parsing & Compression
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(compression());

// Sprint 3E — Enterprise Security Middleware
import { correlationIdMiddleware, rateLimitMiddleware, securityHeadersMiddleware } from '@middleware/security.middleware';
app.use(correlationIdMiddleware);
app.use(securityHeadersMiddleware);
app.use(rateLimitMiddleware);

// Logging Middleware
if (process.env.NODE_ENV !== 'test') {
  app.use(pinoHttp({ logger }));
}

// Infrastructure Routes
app.use('/health', healthRouter);
app.use('/api/v1/health', healthRouter);
app.use('/api/v1/public-config', publicConfigRouter);
registerPublicMemberCallback(app);

import { identityRouter } from '../modules/identity/routes';
import { adminExerciseRouter } from '../modules/exercise/routes';
import { adminWorkoutRouter } from '../modules/workout/routes';
import { adminRouter } from '../modules/admin/routes';
import { platformRouter } from '../modules/admin/platform.routes';
import { organizationRouter } from '../modules/organization';
import { analyticsRouter } from '../modules/analytics';
import { attendanceRouter } from '../modules/attendance';
import { trainerRouter } from '../modules/trainer';
import { memberPortalRouter } from '../modules/organization/memberPortal.routes';

// Domain Routes
app.use('/api/v1/identity', identityRouter);
app.use('/api/v1/member', memberPortalRouter);
app.use('/api/v1/admin/exercises', adminExerciseRouter);
app.use('/api/v1/admin/workouts', adminWorkoutRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/platform', platformRouter);
app.use('/api/v1/organizations', organizationRouter);
app.use('/api/v1/analytics', analyticsRouter);
app.use('/api/v1/attendance', attendanceRouter);
app.use('/api/v1/trainers', trainerRouter);



// Production Frontend Static Serving & SPA Fallback
const possibleDistPaths = [
  path.resolve(process.cwd(), 'dist'),
  path.resolve(process.cwd(), '../dist'),
  path.resolve(__dirname, '../../dist'),
  path.resolve(__dirname, '../../../dist'),
  path.resolve(__dirname, '../../../../dist'),
];

const clientDistPath = possibleDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html'))) || possibleDistPaths[0];
const distExists = fs.existsSync(clientDistPath);
const indexExists = fs.existsSync(path.join(clientDistPath, 'index.html'));

logger.info(`[Startup Diagnostic] process.cwd(): ${process.cwd()}`);
logger.info(`[Startup Diagnostic] selected clientDistPath: ${clientDistPath}`);
logger.info(`[Startup Diagnostic] fs.existsSync(clientDistPath): ${distExists}`);
logger.info(`[Startup Diagnostic] fs.existsSync(index.html): ${indexExists}`);

if (process.env.NODE_ENV === 'production' || distExists || indexExists) {
  logger.info(`Serving frontend from: ${clientDistPath}`);
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    const normalizedPath = req.path.replace(/\/$/, '') || '/';
    const unknownAuthPath = normalizedPath.startsWith('/auth/') && normalizedPath !== '/auth/callback';
    if (normalizedPath.startsWith('/api') || unknownAuthPath) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Catch-all 404
app.use('*', (_req, _res, next) => {
  next(new NotFoundError());
});

// Global Error Handler
app.use(errorHandler);
