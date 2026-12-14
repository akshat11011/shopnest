import { createHash, randomBytes, randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';
import { RefreshTokenModel } from '../models/RefreshToken';
import { HttpError } from '../utils/HttpError';
import type { Role } from '../middleware/auth';

export const ACCESS_COOKIE = 'sn_access';
export const REFRESH_COOKIE = 'sn_refresh';
/** Not a secret: just tells the website "a session exists", so guests skip the session check. */
export const HINT_COOKIE = 'sn_session';
/** Two tabs refreshing at the same moment both present the same token; allow that briefly. */
const REUSE_GRACE_MS = 10_000;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export interface SessionUser {
  id: string;
  role: Role;
  readOnly: boolean;
}

export function signAccessToken(user: SessionUser) {
  return jwt.sign({ role: user.role, ro: user.readOnly || undefined }, env.accessSecret, { subject: user.id, expiresIn: env.accessTtlSeconds });
}

export function verifyAccessToken(token: string) {
  const payload = jwt.verify(token, env.accessSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload & { role: Role; ro?: boolean };
  return { sub: payload.sub!, role: payload.role, readOnly: Boolean(payload.ro) };
}

/** Refresh tokens are random strings (not JWTs) stored hashed, so they can be revoked. */
async function issueRefreshToken(userId: string, family: string = randomUUID()) {
  const token = randomBytes(48).toString('base64url');
  await RefreshTokenModel.create({
    user: userId,
    family,
    tokenHash: hash(token),
    expiresAt: new Date(Date.now() + env.refreshTtlDays * 86_400_000),
  });
  return token;
}

const cookieBase: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: env.isProd };

/** Log in: a short-lived access cookie for every request, and a refresh cookie sent only to /api/auth. */
export async function startSession(res: Response, user: SessionUser, family?: string) {
  const refresh = await issueRefreshToken(user.id, family);
  res.cookie(ACCESS_COOKIE, signAccessToken(user), { ...cookieBase, path: '/', maxAge: env.accessTtlSeconds * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, { ...cookieBase, path: '/api/auth', maxAge: env.refreshTtlDays * 86_400_000 });
  res.cookie(HINT_COOKIE, '1', { ...cookieBase, httpOnly: false, path: '/', maxAge: env.refreshTtlDays * 86_400_000 });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...cookieBase, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase, path: '/api/auth' });
  res.clearCookie(HINT_COOKIE, { ...cookieBase, httpOnly: false, path: '/' });
}

/**
 * Exchange a refresh token for a new pair (rotation). Returns the user id and token family.
 * Presenting an already-used token (outside the short grace window) means it was copied:
 * revoke the whole family, which logs out every session that came from that login.
 */
export async function rotateRefreshToken(token: string | undefined) {
  if (!token) throw new HttpError(401, 'Please log in');
  const row = await RefreshTokenModel.findOne({ tokenHash: hash(token) });
  if (!row || row.revokedAt || row.expiresAt < new Date()) throw new HttpError(401, 'Session expired, please log in again');

  if (row.usedAt && Date.now() - row.usedAt.getTime() > REUSE_GRACE_MS) {
    await RefreshTokenModel.updateMany({ family: row.family }, { revokedAt: new Date() });
    throw new HttpError(401, 'Session expired, please log in again');
  }
  if (!row.usedAt) {
    row.usedAt = new Date();
    await row.save();
  }
  return { userId: String(row.user), family: row.family };
}

/** Log out: revoke this login's whole token family. */
export async function revokeRefreshToken(token: string | undefined) {
  if (!token) return;
  const row = await RefreshTokenModel.findOne({ tokenHash: hash(token) });
  if (row) await RefreshTokenModel.updateMany({ family: row.family }, { revokedAt: new Date() });
}
