import { Router } from 'express';
import { requireAuth } from '@middleware/auth';
import { tenantMiddleware } from '@middleware/tenant.middleware';
import { OWNER_WORKSPACE_ROLES, requireRoles } from '@middleware/rbac.middleware';
import { checkIn, checkOut, getTodayAttendance, getCheckInTrend, getHistory, searchMembers } from './attendance.controller';

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth, tenantMiddleware, requireRoles(OWNER_WORKSPACE_ROLES));

attendanceRouter.post('/checkin', checkIn);
attendanceRouter.post('/checkout', checkOut);
attendanceRouter.get('/members/search', searchMembers);
attendanceRouter.get('/today', getTodayAttendance);
attendanceRouter.get('/trend', getCheckInTrend);
attendanceRouter.get('/history', getHistory);
