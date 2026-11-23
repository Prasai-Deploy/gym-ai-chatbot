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
import { NotFoundError, PublicAppError } from '@errors/AppError';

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

// OAuth Direct Fallback Endpoints
app.get('/auth/google', (req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL || 'https://ymrblyiwohvxptiqjfsi.supabase.co';
  const appUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/$/, '') : `${req.protocol}://${req.get('host')}`;
  const redirectUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(`${appUrl}/auth/callback`)}`;
  res.redirect(redirectUrl);
});

app.get('/auth/google/callback', (req, res) => {
  const appUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/$/, '') : `${req.protocol}://${req.get('host')}`;
  res.redirect(`${appUrl}/auth/callback`);
});

import { identityRouter } from '../modules/identity/routes';
import { exerciseRouter, adminExerciseRouter } from '../modules/exercise/routes';
import { workoutRouter, adminWorkoutRouter } from '../modules/workout/routes';
import { progressRouter } from '../modules/progress/routes';
import { intelligenceRouter } from '../modules/intelligence/routes';
import { aiRouter } from '../modules/ai/routes';
import { adminRouter } from '../modules/admin/routes';
import { organizationRouter } from '../modules/organization';
import { integrationRouter } from '../modules/integrations';
import { analyticsRouter } from '../modules/analytics';
import { nutritionRouter } from '../modules/nutrition/routes';
import { attendanceRouter } from '../modules/attendance';
import { trainerRouter } from '../modules/trainer';

// Domain Routes
app.use('/api/v1/identity', identityRouter);
app.use('/api/v1/exercises', exerciseRouter);
app.use('/api/v1/admin/exercises', adminExerciseRouter);
app.use('/api/v1/workouts', workoutRouter);
app.use('/api/v1/admin/workouts', adminWorkoutRouter);
app.use('/api/v1/nutrition', nutritionRouter);
app.use('/api/v1/progress', progressRouter);
app.use('/api/v1/intelligence', intelligenceRouter);
app.use('/api/v1/ai', aiRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/organizations', organizationRouter);
app.use('/api/v1/integrations', integrationRouter);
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
    // Bypass SPA fallback strictly for backend API paths and server-side OAuth endpoints
    if (
      normalizedPath.startsWith('/api') ||
      normalizedPath === '/auth/google' ||
      normalizedPath === '/auth/google/callback'
    ) {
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
