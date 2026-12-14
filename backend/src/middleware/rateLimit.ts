import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

const common = {
  standardHeaders: 'draft-8' as const,
  legacyHeaders: false,
  skip: () => env.isTest, // tests make many requests from one "IP"
  message: { message: 'Too many requests, please try again in a few minutes' },
};

/** Slows down password guessing: 10 login/register attempts per 15 minutes per IP. */
export const authLimiter = rateLimit({ ...common, windowMs: 15 * 60_000, limit: 10 });

/** A generous overall limit for the whole API. */
export const apiLimiter = rateLimit({ ...common, windowMs: 60_000, limit: 300 });
