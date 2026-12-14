import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { shopApi, useLoginMutation, useMeQuery, useRegisterMutation } from '../store/api';
import { useAppDispatch } from '../store';
import { safeNext } from '../lib/safeNext';
import { errorMessage } from '../lib/format';

const DEMO = { password: 'ShopNestDemo1', customer: 'demo@shopnest.dev', admin: 'admin@shopnest.dev' };

function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const me = useMeQuery();
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const state = mode === 'login' ? loginState : registerState;

  if (me.data) return <Navigate to={next} replace />;

  const finish = (user: Parameters<typeof shopApi.util.upsertQueryData<'me'>>[2]) => {
    dispatch(shopApi.util.upsertQueryData('me', undefined, user));
    navigate(next, { replace: true });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const user = mode === 'login' ? await login({ email: form.email, password: form.password }).unwrap() : await register(form).unwrap();
    finish(user);
  };
  const demo = async (email: string) => {
    setForm({ name: '', email, password: DEMO.password });
    finish(await login({ email, password: DEMO.password }).unwrap());
  };

  return (
    <div className="mx-auto max-w-md">
      <form onSubmit={(e) => submit(e).catch(() => {})} className="card space-y-4 p-6">
        <h1 className="text-2xl font-bold">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        {mode === 'register' && (
          <div>
            <label htmlFor="name" className="label">
              Name
            </label>
            <input id="name" className="input" autoComplete="name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
        )}
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input id="email" type="email" className="input" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <input
            id="password"
            type="password"
            className="input"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'register' ? 8 : 1}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          {mode === 'register' && <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>}
        </div>
        {state.isError && (
          <p role="alert" className="text-sm text-rose-600">
            {errorMessage(state.error)}
          </p>
        )}
        <button className="btn-primary w-full py-2.5" disabled={state.isLoading}>
          {state.isLoading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <p className="text-center text-sm text-slate-500">
          {mode === 'login' ? (
            <>
              New here?{' '}
              <Link to={`/register?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-600 hover:underline">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-600 hover:underline">
                Log in
              </Link>
            </>
          )}
        </p>
      </form>
      {mode === 'login' && (
        <div className="card mt-4 space-y-3 p-5">
          <p className="text-sm font-semibold">Just looking around? Use a demo account:</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button className="btn-secondary" onClick={() => demo(DEMO.customer).catch(() => {})} disabled={state.isLoading}>
              🛍️ Demo customer
            </button>
            <button className="btn-secondary" onClick={() => demo(DEMO.admin).catch(() => {})} disabled={state.isLoading}>
              📊 Demo admin
            </button>
          </div>
          <p className="text-xs text-slate-500">The demo admin can see everything but can't change anything.</p>
        </div>
      )}
    </div>
  );
}

export const LoginPage = () => <AuthForm mode="login" />;
export const RegisterPage = () => <AuthForm mode="register" />;
