import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { tenantMiddleware } from '@middleware/tenant.middleware';
import { getRole, requireRoles } from '@middleware/rbac.middleware';
import { analyticsEngine } from './AnalyticsEngine';
import {
  attendanceAnalytics,
  workoutAnalytics,
  nutritionAnalytics,
} from './AnalyticsEngines';
import { ownerAnalyticsService } from './ownerAnalytics.service';
import { DateRange, ReportFormat } from './analytics.types';
import { PublicAppError, ValidationError } from '@errors/AppError';
import { AttendanceService } from '../attendance/attendance.service';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);
analyticsRouter.use(tenantMiddleware);

const attendanceService = new AttendanceService();

function getPeriod(req: any): DateRange {
  return {
    from: (req.query.from as string) || new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
    to:   (req.query.to as string)   || new Date().toISOString().split('T')[0],
  };
}

function getOrgId(req: any): string {
  const orgId = req.organizationContext?.organizationId;
  if (!orgId || orgId.trim() === '') {
    throw new ValidationError('Organization tenant context is required for analytics (fail-closed)');
  }
  return orgId;
}

// ─── Canonical STRIVA V2 Gym Owner Analytics ─────────────────────────────────

/**
 * GET /api/v1/analytics/overview
 * Canonical Gym Owner Analytics unified overview.
 * Scoped strictly to authenticated organization.
 */
analyticsRouter.get(
  '/overview',
  requireAuth,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  async (req, res, next) => {
    try {
      const bounds = ownerAnalyticsService.parseTimeWindow(
        req.query.window as string,
        req.query.from as string,
        req.query.to as string
      );
      const data = await ownerAnalyticsService.getOverview(getOrgId(req), bounds);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/analytics/members
 * Scoped member analytics (active, trial, inactive, growth).
 */
analyticsRouter.get(
  '/members',
  requireAuth,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  async (req, res, next) => {
    try {
      const bounds = ownerAnalyticsService.parseTimeWindow(
        req.query.window as string,
        req.query.from as string,
        req.query.to as string
      );
      const data = await ownerAnalyticsService.getMemberAnalytics(getOrgId(req), bounds);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/analytics/attendance
 * Scoped attendance analytics from canonical attendance_logs.
 */
analyticsRouter.get(
  '/attendance',
  requireAuth,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  async (req, res, next) => {
    try {
      const bounds = ownerAnalyticsService.parseTimeWindow(
        req.query.window as string,
        req.query.from as string,
        req.query.to as string
      );
      const data = await ownerAnalyticsService.getAttendanceAnalytics(getOrgId(req), bounds);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/analytics/trainers
 * Scoped trainer analytics from trainer_member_assignments.
 */
analyticsRouter.get(
  '/trainers',
  requireAuth,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  async (req, res, next) => {
    try {
      const bounds = ownerAnalyticsService.parseTimeWindow(
        req.query.window as string,
        req.query.from as string,
        req.query.to as string
      );
      const data = await ownerAnalyticsService.getTrainerAnalytics(getOrgId(req), bounds);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/v1/analytics/retention
 * Deterministic attendance-based retention calculation.
 */
analyticsRouter.get(
  '/retention',
  requireAuth,
  requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']),
  async (req, res, next) => {
    try {
      const bounds = ownerAnalyticsService.parseTimeWindow(
        req.query.window as string,
        req.query.from as string,
        req.query.to as string
      );
      const data = await ownerAnalyticsService.getRetentionAnalytics(getOrgId(req), bounds);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// ─── Attendance Self-History & Operational Fallbacks ─────────────────────────
analyticsRouter.get('/attendance/history', requireAuth, async (req: any, res, next) => {
  try {
    const orgId = getOrgId(req);
    const targetUserId = (req.query.userId as string) || req.user.id;
    const callerRole = getRole(req);

    if (targetUserId !== req.user.id) {
      const isStaff = ['Platform Super Admin', 'Organization Owner', 'Gym Manager', 'Front Desk', 'Trainer'].includes(callerRole);
      if (!isStaff) {
        throw new ValidationError('Members cannot view attendance history of other members');
      }
    }

    const data = await attendanceService.getHistory(orgId, targetUserId);
    res.json({ success: true, data: data || [] });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.post('/attendance/checkin', requireAuth, async (req: any, res, next) => {
  try {
    const orgId = getOrgId(req);
    const callerRole = getRole(req);
    const data = await attendanceService.checkIn(req.user.id, callerRole, orgId, req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.post('/attendance/checkout', requireAuth, async (req: any, res, next) => {
  try {
    const orgId = getOrgId(req);
    const { attendanceId } = req.body;
    if (!attendanceId) throw new ValidationError('attendanceId is required for check-out');
    const callerRole = getRole(req);
    const data = await attendanceService.checkOut(req.user.id, callerRole, orgId, attendanceId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ─── Additional Workouts & Nutrition Telemetry ──────────────────────────────
analyticsRouter.get('/workouts', requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']), async (req, res, next) => {
  try {
    const data = await workoutAnalytics.compute(getOrgId(req), getPeriod(req));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/nutrition', requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']), async (req, res, next) => {
  try {
    const data = await nutritionAnalytics.compute(getOrgId(req), getPeriod(req));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ─── Reports & Export ────────────────────────────────────────────────────────
analyticsRouter.post('/reports', requireRoles(['Platform Super Admin', 'Organization Owner', 'Gym Manager']), async (req, res, next) => {
  try {
    const { reportType, format } = req.body ?? {};
    if (['executive', 'revenue', 'members', 'trainers', 'retention'].includes(reportType)) {
      throw new PublicAppError('BILLING_RETIRED', 'This report contains billing data and is unavailable.', 410);
    }
    if (reportType !== 'attendance' && reportType !== 'workouts' && reportType !== 'nutrition') {
      throw new ValidationError('Choose an attendance, workout, or nutrition report.');
    }
    if (format !== 'json' && format !== 'csv' && format !== 'pdf_blueprint') {
      throw new ValidationError('Choose a supported report format.');
    }
    const result = await analyticsEngine.exportReport(getOrgId(req), getPeriod(req), reportType, format);

    if (format === 'csv' && result.csvContent) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}-report.csv"`);
      return res.send(result.csvContent);
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});
