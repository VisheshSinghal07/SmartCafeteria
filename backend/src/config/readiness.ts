import { prisma } from './db';
import { config } from './index';

export interface ReadinessCheck {
  status: 'ok' | 'degraded' | 'unavailable';
  detail: string;
}

export interface ReadinessReport {
  status: 'ready' | 'degraded';
  checks: {
    database: ReadinessCheck;
    email: ReadinessCheck;
    storage: ReadinessCheck;
  };
  warnings: string[];
}

/**
 * Configuration and dependency readiness without leaking credentials. This
 * is deliberately separate from liveness: a running Node process is not
 * necessarily ready to serve a production deployment.
 */
export const getReadinessReport = async (): Promise<ReadinessReport> => {
  let database: ReadinessCheck = { status: 'ok', detail: 'connected' };
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = { status: 'unavailable', detail: 'unreachable' };
  }

  const emailConfigured = config.email.configured;
  const email: ReadinessCheck = emailConfigured
    ? { status: 'ok', detail: 'smtp configured' }
    : { status: 'degraded', detail: 'console fallback' };

  const storageIsDurable = config.storage.driver === 's3';
  const storage: ReadinessCheck = storageIsDurable
    ? { status: 'ok', detail: 's3-compatible storage configured' }
    : { status: config.isProduction ? 'degraded' : 'degraded', detail: 'local disk' };

  const warnings: string[] = [];
  if (!emailConfigured) warnings.push('No SMTP or Supabase Auth email provider is configured; transactional email is console-only.');
  if (!storageIsDurable) warnings.push('Storage uses local disk; uploaded files may be lost on ephemeral redeploys.');
  if (database.status !== 'ok') warnings.push('Database is unreachable; API requests requiring persistence will fail.');

  return {
    status: database.status === 'ok' ? 'ready' : 'degraded',
    checks: { database, email, storage },
    warnings,
  };
};
