import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { shopApi } from './api';
import { guestCartReducer, loadGuestCart, saveGuestCart } from './guestCart';

const rootReducer = combineReducers({
  [shopApi.reducerPath]: shopApi.reducer,
  guestCart: guestCartReducer,
});
export type RootState = ReturnType<typeof rootReducer>;

export function makeStore(preloaded?: Partial<RootState>) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloaded,
    middleware: (getDefault) => getDefault().concat(shopApi.middleware),
  });
  // Keep the guest cart in localStorage whenever it changes.
  let last = store.getState().guestCart.lines;
  store.subscribe(() => {
    const lines = store.getState().guestCart.lines;
    if (lines !== last) {
      last = lines;
      saveGuestCart(lines);
    }
  });
  return store;
}

export const store = makeStore({ guestCart: { lines: loadGuestCart() } });

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore['dispatch'];
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
