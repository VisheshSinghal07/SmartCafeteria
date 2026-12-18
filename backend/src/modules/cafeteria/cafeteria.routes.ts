import { Router } from 'express';
import { cafeteriaController } from './cafeteria.controller';
import { authenticate, authenticateOptional, requireRoles, requireVerifiedEmail } from '../../middleware/authGuard';
import { validate } from '../../middleware/validate';
import { handoverLimiter } from '../../middleware/rateLimiter';
import {
  createMenuItemSchema,
  updateMenuItemSchema,
  createOrderSchema,
  createCounterOrderSchema,
  updateOrderStatusSchema,
  collectOrderSchema,
  setItemReadySchema,
  removeItemSchema,
  handoverLookupSchema,
  handoverSchema,
  createOfferSchema,
  updateOfferSchema,
  upsertReviewSchema,
} from './cafeteria.schema';
import { Role } from '@prisma/client';

const router = Router();

// Public / Authenticated read
// Optional auth: signed-in staff may also list removed dishes.
router.get('/menu', authenticateOptional, cafeteriaController.getMenu);
router.get('/menu/:id', cafeteriaController.getMenuItemById);
router.get('/menu/:id/reviews', cafeteriaController.getReviews);
router.get('/offers', cafeteriaController.getOffers);

// Protected routes
router.use(authenticate);

// Menu management (Staff & Admin)
router.post('/menu', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(createMenuItemSchema), cafeteriaController.createMenuItem);
router.patch('/menu/:id', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(updateMenuItemSchema), cafeteriaController.updateMenuItem);
router.delete('/menu/:id', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), cafeteriaController.archiveMenuItem);

router.post('/offers', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(createOfferSchema), cafeteriaController.createOffer);
router.patch('/offers/:id', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(updateOfferSchema), cafeteriaController.updateOffer);

// Reviews (customers; posting requires a collected order containing the dish)
router.get('/menu/:id/reviews/mine', cafeteriaController.getMyReview);
router.put('/menu/:id/reviews/mine', requireVerifiedEmail, validate(upsertReviewSchema), cafeteriaController.upsertReview);
router.delete('/menu/:id/reviews/mine', cafeteriaController.deleteMyReview);

// Moderation (Staff & Admin)
router.delete('/menu/:id/reviews/:reviewId', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), cafeteriaController.deleteReview);

// Insights (Staff & Admin)
router.get('/stats', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), cafeteriaController.getStats);

// Orders
router.get('/payment-options', cafeteriaController.getPaymentOptions);
router.get('/orders/:id/slip', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), cafeteriaController.getSlipCodes);
router.get('/orders', cafeteriaController.getOrders);
router.get('/orders/:id', cafeteriaController.getOrderById);
router.get('/orders/:id/reorder', cafeteriaController.getReorderLines);
router.post('/orders', requireVerifiedEmail, validate(createOrderSchema), cafeteriaController.createOrder);
router.post('/orders/counter', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(createCounterOrderSchema), cafeteriaController.createCounterOrder);
router.patch('/orders/:id/status', validate(updateOrderStatusSchema), cafeteriaController.updateOrderStatus);
router.post('/orders/:id/collect', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(collectOrderSchema), cafeteriaController.collectOrder);
router.patch('/orders/:id/items/:itemId', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(setItemReadySchema), cafeteriaController.setItemReady);

router.post('/orders/:id/items/:itemId/cancel', requireRoles(Role.CAFETERIA_STAFF, Role.ADMIN), validate(removeItemSchema), cafeteriaController.removeItem);

// Handing food over, by scanning the customer's QR code
const handoverRoles = requireRoles(Role.HANDOVER, Role.CAFETERIA_STAFF, Role.ADMIN);
router.post('/handover/lookup', handoverRoles, handoverLimiter, validate(handoverLookupSchema), cafeteriaController.lookupHandover);
router.post('/handover', handoverRoles, handoverLimiter, validate(handoverSchema), cafeteriaController.handOver);

export const cafeteriaRoutes = router;
