import { Router } from 'express';
import { ExerciseController } from './controllers/ExerciseController';
import { AdminExerciseController } from './controllers/AdminExerciseController';
import { ExerciseService } from './services/ExerciseService';
import { ExerciseRepository } from './repositories/ExerciseRepository';
import { supabase, supabaseAdmin } from '@database/supabase';
import { requireAuth } from '@middleware/auth';
import { requireRoles } from '@middleware/rbac.middleware';

const requireCatalogAdmin = requireRoles(['Platform Super Admin']);

const router = Router();
const adminRouter = Router();

// DI wiring
const repository = new ExerciseRepository(supabase);
const service = new ExerciseService(repository);
const controller = new ExerciseController(service);
const adminController = new AdminExerciseController(new ExerciseService(new ExerciseRepository(supabaseAdmin)));

// Public/Member Endpoints
router.get('/', requireAuth, controller.searchExercises);
router.get('/search', requireAuth, controller.searchExercises);
router.get('/categories', requireAuth, controller.getCategories);
router.get('/muscles', requireAuth, controller.getMuscleGroups);
router.get('/equipment', requireAuth, controller.getEquipment);
router.get('/:id', requireAuth, controller.getExercise);

// Admin Endpoints
adminRouter.post('/', requireAuth, requireCatalogAdmin, adminController.createExercise);
adminRouter.put('/:id', requireAuth, requireCatalogAdmin, adminController.updateExercise);
adminRouter.delete('/:id', requireAuth, requireCatalogAdmin, adminController.deleteExercise);

export const exerciseRouter = router;
export const adminExerciseRouter = adminRouter;
