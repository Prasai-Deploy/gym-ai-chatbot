import { getRole } from '@middleware/rbac.middleware';
import { Request, Response, NextFunction } from 'express';
import { AttendanceService } from './attendance.service';
import { ForbiddenError, ValidationError } from '@errors/AppError';
import { z } from 'zod';

const service = new AttendanceService();

export const checkIn = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const record = await service.checkIn(user.id, callerRole, orgId, req.body);

    res.status(201).json({ success: true, data: record });
  } catch (error) {
    next(error);
  }
};

export const checkOut = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const attendanceId = req.body.attendanceId;
    if (!attendanceId) {
      throw new ValidationError('attendanceId is required for check-out');
    }

    const callerRole = getRole(req);
    const record = await service.checkOut(user.id, callerRole, orgId, attendanceId);

    res.json({ success: true, data: record });
  } catch (error) {
    next(error);
  }
};

export const getTodayAttendance = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const overview = await service.getTodayOverview(orgId);
    res.json({ success: true, data: overview });
  } catch (error) {
    next(error);
  }
};

export const getCheckInTrend = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) throw new ForbiddenError('Organization tenant context and authentication required');
    res.json({ success: true, data: await service.getCheckInTrend(orgId) });
  } catch (error) {
    next(error);
  }
};

export const getHistory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const isStaff = ['Platform Super Admin', 'Organization Owner', 'Gym Manager', 'Front Desk', 'Trainer'].includes(callerRole);

    const memberId = req.query.memberId === undefined ? undefined : z.guid().safeParse(req.query.memberId);
    if (memberId && (!memberId.success || req.query.userId !== undefined)) throw new ValidationError('Provide one valid member identifier.');
    let targetUserId = req.query.userId as string | undefined;

    if (!targetUserId && !isStaff) {
      // Member defaulting to own history
      targetUserId = user.id;
    }

    // If querying another user's history, must be staff
    if (targetUserId && targetUserId !== user.id) {
      if (!isStaff) {
        throw new ForbiddenError('Members cannot view attendance history of other members');
      }
    }

    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const history = await service.getHistory(orgId, targetUserId, limit, memberId?.data);

    res.json({ success: true, data: history });
  } catch (error) {
    next(error);
  }
};

export const searchMembers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context required');
    }

    const query = z.string().trim().max(100).safeParse(req.query.q ?? req.query.search ?? '');
    const limit = z.coerce.number().int().min(1).max(100).safeParse(req.query.limit ?? 10);
    if (!query.success || !limit.success) throw new ValidationError('Provide a valid member search and limit.');
    const results = await service.searchMembers(orgId, query.data, limit.data);

    res.json({ success: true, data: results });
  } catch (error) {
    next(error);
  }
};


