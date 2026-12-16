import { Router } from 'express';
import { authenticate } from '../../middleware/authGuard';
import { historyController } from './history.controller';

const router = Router();
router.use(authenticate);
router.get('/', historyController.list);

export const historyRoutes = router;
