import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, ACCESS_COOKIE } from '../services/tokens';
import { HttpError } from '../utils/HttpError';

export type Role = 'customer' | 'admin';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; readOnly: boolean };
    }
  }
}

/** Reads the httpOnly access-token cookie. JavaScript in the page can never see this token. */
function readUser(req: Request) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return undefined;
  try {
    const payload = verifyAccessToken(token);
    return { id: payload.sub, role: payload.role, readOnly: payload.readOnly };
  } catch {
    return undefined;
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const user = readUser(req);
  if (!user) throw new HttpError(401, 'Please log in');
  req.user = user;
  next();
}

/** Role-based access: only admins get past this. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user!.role !== 'admin') throw new HttpError(403, 'Admins only');
    if (req.user!.readOnly && req.method !== 'GET') throw new HttpError(403, 'The demo admin account is read-only');
    next();
  });
}

export function currentUser(req: Request) {
  if (!req.user) throw new HttpError(401, 'Please log in');
  return req.user;
}
