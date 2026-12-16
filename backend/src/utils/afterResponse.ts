import { logger } from './logger';

/**
 * Runs follow-up work (alerts, audit entries) without making the caller wait for it.
 * Tests wait, so they can check the results straight away.
 */
export const afterResponse = async (work: () => Promise<unknown>): Promise<void> => {
  const done = work().catch(error => {
    logger.error('Follow-up work failed', { error });
  });
  if (process.env.NODE_ENV === 'test') await done;
};
