import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' })); // any unexpected API call fails the test
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
  document.cookie = 'sn_session=; max-age=0; path=/';
});
afterAll(() => server.close());
