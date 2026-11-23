import { Router } from 'express';
import { WorkoutController } from './controllers/WorkoutController';
import { AdminWorkoutController } from './controllers/AdminWorkoutController';
import { WorkoutExecutionService } from './services/WorkoutExecutionService';
import { WorkoutProgramService } from './services/WorkoutProgramService';
import { V2WorkoutSessionRepository } from './repositories/V2WorkoutSessionRepository';
import { WorkoutPlanRepository } from './repositories/WorkoutPlanRepository';
import { WorkoutProgramRepository } from './repositories/WorkoutProgramRepository';
import { supabaseAdmin } from '@database/supabase';
import { requireAuth } from '@middleware/auth';

import { requireRoles } from '@middleware/rbac.middleware';

const requireCatalogAdmin = requireRoles(['Platform Super Admin']);

const router = Router();
const adminRouter = Router();

// DI wiring
const sessionRepository = new V2WorkoutSessionRepository(supabaseAdmin);
const planRepository = new WorkoutPlanRepository(supabaseAdmin);
const programRepository = new WorkoutProgramRepository(supabaseAdmin);

const executionService = new WorkoutExecutionService(sessionRepository, planRepository);
const programService = new WorkoutProgramService(programRepository);

const controller = new WorkoutController(executionService);
const adminController = new AdminWorkoutController(programService);

router.get('/exercises', requireAuth, controller.getExerciseLibrary);

// -- MEMBER PLAN ROUTES --
router.get('/plans', requireAuth, controller.getPlans);
router.get('/plans/:id', requireAuth, controller.getPlanById);
router.post('/plans', requireAuth, controller.createPlan);
router.patch('/plans/:id', requireAuth, controller.updatePlan);

// -- MEMBER EXECUTION ROUTES --
router.get('/today', requireAuth, controller.getToday);
router.post('/sessions/start', requireAuth, controller.startSession);
router.get('/sessions/active', requireAuth, controller.getActiveSession);
router.get('/sessions/:id', requireAuth, controller.getSession);
router.post('/sessions/:id/transition', requireAuth, controller.transitionState);
router.post('/sessions/:id/complete', requireAuth, controller.completeSession);
router.post('/sets', requireAuth, controller.logSet);
router.patch('/sets/:setId', requireAuth, controller.completeSet);
router.get('/history', requireAuth, controller.getHistory);

// Legacy / Program Discovery
router.get('/programs', requireAuth, adminController.getPublishedPrograms);

// -- ADMIN ROUTES --
adminRouter.post('/programs', requireAuth, requireCatalogAdmin, adminController.createProgram);
adminRouter.post('/programs/:programId/versions/:versionId/publish', requireAuth, requireCatalogAdmin, adminController.publishVersion);

export const workoutRouter = router;
export const adminWorkoutRouter = adminRouter;
