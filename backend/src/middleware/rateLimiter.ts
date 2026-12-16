import rateLimit from 'express-rate-limit';
import { config } from '../config';

export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  // Polling GET requests (dashboard/kitchen boards refreshing every 15-30s)
  // shouldn't compete with write traffic for the same budget, or a busy
  // dashboard can lock legitimate staff out of the API.
  skip: req => req.method === 'GET',
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes',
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
