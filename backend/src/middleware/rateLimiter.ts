import rateLimit from 'express-rate-limit';
import { Request } from 'express';
import { config } from '../config';
import { verifyAccessToken } from '../utils/jwt';

/** Who is asking: the signed-in user when there is one, else the IP address.
 *  Students on campus wifi share one IP, so limiting by IP alone would block the whole campus. */
const whoIsAsking = (req: Request): string => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      return `user:${verifyAccessToken(header.slice(7)).userId}`;
    } catch {
      // fall through to the address
    }
  }
  return `ip:${req.ip}`;
};

export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  keyGenerator: whoIsAsking,
  standardHeaders: true,
  legacyHeaders: false,
  // Polling GET requests (dashboard/kitchen boards refreshing every 15-30s)
  // shouldn't compete with write traffic for the same budget, or a busy
  // dashboard can lock legitimate staff out of the API.
  skip: req => req.method === 'GET',
  message: {
    success: false,
    message: 'You are doing that too quickly. Please wait a moment and try again.',
  },
});

/** Tight limiter for login — the main brute-force surface in the API. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: req => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  message: {
    success: false,
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  message: {
    success: false,
    message: 'Too many password reset requests. Please try again later.',
  },
});

/** Handover and pickup-PIN checks: a 4-digit PIN has only 10,000 possibilities, so wrong guesses are capped per staff account. */
export const handoverLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: whoIsAsking,
  message: {
    success: false,
    message: 'Too many wrong codes. Please wait a few minutes and try again.',
  },
});
