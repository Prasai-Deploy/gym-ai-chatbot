import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '@database/supabase';
import { getRole } from '@middleware/rbac.middleware';
import { OrganizationRepository } from './organization.repository';
import { ORGANIZATION_STAFF_ROLES, OrganizationService } from './organization.service';
import { ForbiddenError, NotFoundError, ValidationError } from '@errors/AppError';

const service = new OrganizationService(new OrganizationRepository(supabaseAdmin));

const memberDirectoryQuery = z.object({
  page: z.string().regex(/^\d+$/).default('1').transform(Number).pipe(z.number().int().min(1).max(10000)),
  limit: z.string().regex(/^\d+$/).default('10').transform(Number).pipe(z.number().int().min(1).max(100)),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'active', 'trial', 'inactive']).default('all'),
  role: z.string().trim().max(50).optional(),
});

export const getOrganizationDetails = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const details = await service.getOrganizationDetails(orgId, ORGANIZATION_STAFF_ROLES.includes(getRole(req)));

    res.json({
      success: true,
      data: details,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationOverview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const overview = await service.getOverview(orgId);

    res.json({
      success: true,
      data: { ...overview, viewerRole: getRole(req) },
    });
  } catch (error) {
    next(error);
  }
};

export const listOrganizations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      throw new ForbiddenError('Authenticated context required');
    }

    const orgs = await service.listUserOrganizations(userId);
    res.json({
      success: true,
      data: orgs,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationLocations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }
    const locations = await service.getLocations(orgId);
    res.json({ success: true, data: locations });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationMembers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;

    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const filters = memberDirectoryQuery.safeParse(req.query);
    if (!filters.success) throw new ValidationError('Check the member directory filters and page size.');
    const result = await service.getPaginatedMembers(orgId, filters.data);

    res.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationMemberDetail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;

    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const parsedId = z.string().uuid().safeParse(req.params.memberId);
    if (!parsedId.success) throw new ValidationError('Provide a valid member identifier.');
    const memberId = parsedId.data;

    const member = await service.getMemberDetails(orgId, memberId);
    if (!member) {
      throw new NotFoundError(`Member '${memberId}' not found in this organization`);
    }

    res.json({
      success: true,
      data: member,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationBranding = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const branding = await service.getBranding(orgId);

    res.json({
      success: true,
      data: branding || {
        business_name: 'STRIVA Fitness Engine',
        primary_color: '#F97316',
        secondary_color: '#6366F1',
        theme_mode: 'dark',
        currency: 'USD',
        country: 'USA',
        timezone: 'UTC',
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganizationStaff = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    if (!orgId) {
      throw new ForbiddenError('Organization tenant context is required');
    }

    const staff = await service.getStaff(orgId);
    res.json({
      success: true,
      data: staff,
    });
  } catch (error) {
    next(error);
  }
};

export const inviteStaff = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const invitation = await service.inviteStaff(orgId, user.id, callerRole, req.body);

    res.status(201).json({
      success: true,
      data: invitation,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    if (!user) {
      throw new ForbiddenError('Authentication required to accept invitation');
    }

    const { token } = req.body;
    if (!token) {
      throw new ForbiddenError('Invitation token is required');
    }

    const member = await service.acceptInvitation(token, user.id, user.email ?? '', getRole(req));

    res.json({
      success: true,
      data: member,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMemberRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.organizationContext?.organizationId;
    const user = (req as any).user;
    if (!orgId || !user) {
      throw new ForbiddenError('Organization tenant context and authentication required');
    }

    const callerRole = getRole(req);
    const targetUserId = req.params.userId;
    const { role, locationId } = req.body;

    await service.updateMemberRole(orgId, user.id, callerRole, targetUserId, role, locationId);

    res.json({
      success: true,
      message: 'Member role updated successfully',
    });
  } catch (error) {
    next(error);
  }
};


