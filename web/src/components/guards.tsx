import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useMeQuery } from '../store/api';
import { Spinner } from './ui';

/** Pages that need a login. The server checks too; this only gives a nicer redirect. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useMeQuery();
  const location = useLocation();
  if (isLoading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return children;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useMeQuery();
  const location = useLocation();
  if (isLoading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}
