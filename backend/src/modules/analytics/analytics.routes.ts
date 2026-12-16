import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRoles } from '../../middleware/authGuard';
import { validate } from '../../middleware/validate';
import { analyticsController } from './analytics.controller';
import { analyticsOverviewSchema } from './analytics.schema';

const router = Router();
router.use(authenticate, requireRoles(Role.ADMIN));
router.get('/overview', validate(analyticsOverviewSchema), analyticsController.getOverview);

export const analyticsRoutes = router;
