import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, admin, ORIGIN, PASSWORD, signUp } from './helpers';
import { RefreshTokenModel } from '../src/models/RefreshToken';

const cookies = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []);
const cookieValue = (res: request.Response, name: string) => cookies(res).find((c) => c.startsWith(`${name}=`))?.split(';')[0].split('=')[1];

describe('auth', () => {
  it('registers, sets httpOnly cookies, and never returns the password', async () => {
    const res = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Asha', email: 'Asha@Test.dev', password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(String), name: 'Asha', email: 'asha@test.dev', role: 'customer', readOnly: false });
    expect(JSON.stringify(res.body)).not.toContain('password');
    const set = cookies(res);
    expect(set.find((c) => c.startsWith('sn_access='))).toMatch(/HttpOnly/i);
    expect(set.find((c) => c.startsWith('sn_refresh='))).toMatch(/Path=\/api\/auth.*HttpOnly|HttpOnly.*Path=\/api\/auth/i);
  });

  it('rejects a duplicate email, a weak password and a bad email', async () => {
    await signUp('Asha', 'asha@test.dev');
    const dup = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Asha', email: 'asha@test.dev', password: PASSWORD });
    expect(dup.status).toBe(409);
    const weak = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Bo', email: 'bo@test.dev', password: 'short' });
    expect(weak.status).toBe(400);
    const bad = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Bo', email: 'not-an-email', password: PASSWORD });
    expect(bad.status).toBe(400);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    await signUp('Asha', 'asha@test.dev');
    const wrong = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email: 'asha@test.dev', password: 'wrong-password' });
    const unknown = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email: 'nobody@test.dev', password: 'wrong-password' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('/me works with the cookie and fails without it', async () => {
    const { agent } = await signUp('Asha', 'asha@test.dev');
    expect((await agent.get('/api/auth/me')).body.user.email).toBe('asha@test.dev');
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('rotates the refresh token, and a stolen (reused) one logs out the whole session family', async () => {
    const login = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Asha', email: 'asha@test.dev', password: PASSWORD });
    const first = cookieValue(login, 'sn_refresh')!;

    const refreshed = await request(app).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${first}`);
    expect(refreshed.status).toBe(200);
    const second = cookieValue(refreshed, 'sn_refresh')!;
    expect(second).not.toBe(first);

    // An attacker replays the first token later (after the grace period).
    await RefreshTokenModel.updateMany({ usedAt: { $ne: null } }, { usedAt: new Date(Date.now() - 60_000) });
    const replay = await request(app).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${first}`);
    expect(replay.status).toBe(401);

    // ...which also kills the legitimate user's newer token.
    const victim = await request(app).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${second}`);
    expect(victim.status).toBe(401);
  });

  it('allows two tabs to refresh with the same token at the same moment', async () => {
    const login = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Asha', email: 'asha@test.dev', password: PASSWORD });
    const token = cookieValue(login, 'sn_refresh')!;
    const [a, b] = await Promise.all([1, 2].map(() => request(app).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${token}`)));
    expect([a.status, b.status]).toEqual([200, 200]);
  });

  it('logout revokes the refresh token', async () => {
    const login = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({ name: 'Asha', email: 'asha@test.dev', password: PASSWORD });
    const token = cookieValue(login, 'sn_refresh')!;
    await request(app).post('/api/auth/logout').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${token}`).expect(204);
    const after = await request(app).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', `sn_refresh=${token}`);
    expect(after.status).toBe(401);
  });
});

describe('security guards', () => {
  it('blocks state-changing requests from other websites', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'a@b.dev', password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('only accepts JSON bodies (no form posts from other sites)', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/x-www-form-urlencoded').send('email=a@b.dev&password=x');
    expect(res.status).toBe(415);
  });

  it('customers get 403 on admin routes; the demo admin can read but not write', async () => {
    const { agent } = await signUp();
    expect((await agent.get('/api/admin/stats')).status).toBe(403);
    const demo = await admin({ readOnly: true });
    expect((await demo.get('/api/admin/stats')).status).toBe(200);
    const write = await demo.post('/api/products').set('Origin', ORIGIN).send({});
    expect(write.status).toBe(403);
    expect(write.body.message).toMatch(/read-only/);
  });
});
