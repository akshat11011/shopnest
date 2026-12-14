import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserModel, toPublicUser } from '../models/User';
import { parse } from '../middleware/validate';
import { currentUser, requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { clearSessionCookies, REFRESH_COOKIE, revokeRefreshToken, rotateRefreshToken, startSession } from '../services/tokens';
import { HttpError } from '../utils/HttpError';

export const authRouter = Router();

const email = z.string().trim().toLowerCase().pipe(z.email('must be a valid email'));
const registerSchema = z.object({
  name: z.string().trim().min(2, 'must be at least 2 characters').max(60),
  email,
  password: z.string().min(8, 'must be at least 8 characters').max(72), // bcrypt ignores bytes past 72
});
const loginSchema = z.object({ email, password: z.string().min(1).max(72) });

// A real hash of a random string: comparing against it when the email doesn't exist
// takes as long as a real check, so response times don't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-' + Math.random(), 10);

authRouter.post('/register', authLimiter, async (req, res) => {
  const body = parse(registerSchema, req.body);
  if (await UserModel.exists({ email: body.email })) throw new HttpError(409, 'An account with this email already exists');
  const user = await UserModel.create({ name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, 10) });
  const pub = toPublicUser(user);
  await startSession(res, pub);
  res.status(201).json({ user: pub });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const body = parse(loginSchema, req.body);
  const user = await UserModel.findOne({ email: body.email }).select('+passwordHash');
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Wrong email or password'); // same message either way
  const pub = toPublicUser(user);
  await startSession(res, pub);
  res.json({ user: pub });
});

/** Called by the website when the 15-minute access cookie has expired. */
authRouter.post('/refresh', async (req, res) => {
  try {
    const { userId, family } = await rotateRefreshToken(req.cookies?.[REFRESH_COOKIE]);
    const user = await UserModel.findById(userId);
    if (!user) throw new HttpError(401, 'Please log in');
    const pub = toPublicUser(user);
    await startSession(res, pub, family);
    res.json({ user: pub });
  } catch (err) {
    clearSessionCookies(res);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await revokeRefreshToken(req.cookies?.[REFRESH_COOKIE]);
  clearSessionCookies(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(currentUser(req).id);
  if (!user) throw new HttpError(401, 'Please log in');
  res.json({ user: toPublicUser(user) });
});
