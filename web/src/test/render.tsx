import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeStore, type RootState } from '../store';
import { routes } from '../router';

/** Render the real app (real routes, real store) at a URL. */
export function renderApp(url: string, preloaded?: Partial<RootState>) {
  const store = makeStore(preloaded);
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  const utils = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...utils, store, router };
}
