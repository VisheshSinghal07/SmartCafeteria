import { z } from 'zod';

export const analyticsOverviewSchema = z.object({
  query: z.object({
    days: z.coerce.number().int().min(7).max(31).default(14),
  }),
});
