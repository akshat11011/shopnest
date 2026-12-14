import { lazy } from 'react';

// The dashboard pulls in the charting library: load it only when an admin opens it.
export const DashboardPage = lazy(() => import('./DashboardPage').then((m) => ({ default: m.DashboardPage })));
