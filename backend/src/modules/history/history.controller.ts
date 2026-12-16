import { Request, Response, NextFunction } from 'express';
import { historyService } from './history.service';
import { getPagination, buildMeta } from '../../utils/pagination';
import { sendSuccess } from '../../utils/response';

export class HistoryController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { skip, take, page, limit } = getPagination(req);
      const { entries, total } = await historyService.list(req.user!.userId, {
        skip,
        take,
        entity: typeof req.query.entity === 'string' ? req.query.entity : undefined,
        entityId: typeof req.query.entityId === 'string' ? req.query.entityId : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
      });
      return sendSuccess(res, entries, 'History retrieved', 200, buildMeta(page, limit, total));
    } catch (error) {
      return next(error);
    }
  }
}

export const historyController = new HistoryController();
