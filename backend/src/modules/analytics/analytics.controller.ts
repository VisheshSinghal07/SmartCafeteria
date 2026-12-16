import { Request, Response, NextFunction } from 'express';
import { analyticsService } from './analytics.service';
import { sendSuccess } from '../../utils/response';

export class AnalyticsController {
  async getOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getOverview(Number(req.query.days || 14));
      return sendSuccess(res, data, 'Campus analytics retrieved');
    } catch (error) {
      return next(error);
    }
  }
}

export const analyticsController = new AnalyticsController();
