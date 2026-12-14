import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { HttpError } from '../utils/HttpError';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie-based auth (on top of SameSite=Lax cookies):
 * a state-changing request must come from one of our own origins, and must be JSON or a
 * multipart upload, which a third-party site can't send with our cookies without CORS approval.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (SAFE.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !env.clientOrigins.includes(origin)) throw new HttpError(403, 'Request from an unknown origin');
  const type = req.headers['content-type'] ?? '';
  const hasBody = Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'] !== undefined;
  if (hasBody && !type.startsWith('application/json') && !type.startsWith('multipart/form-data')) {
    throw new HttpError(415, 'Send JSON');
  }
  next();
}
