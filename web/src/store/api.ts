import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import type { AdminOrder, Address, Cart, Checkout, Facets, Order, OrderStatus, Page, Product, Review, Stats, User } from '../types';

/**
 * Login lives in httpOnly cookies, which the browser sends by itself: JavaScript never sees a token.
 * The API is on the same origin (/api), proxied by Vite in development and by Vercel in production.
 */
const rawBaseQuery = fetchBaseQuery({ baseUrl: `${window.location.origin}/api`, credentials: 'include' });

/** One refresh at a time: if 5 requests get 401 together, they all wait for the same refresh. */
let refreshing: Promise<boolean> | null = null;

/**
 * The access cookie lives 15 minutes. When a request gets 401, try to refresh the session once
 * (which rotates the refresh token), then repeat the original request.
 */
export const baseQueryWithRefresh: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  let result = await rawBaseQuery(args, api, extra);
  const url = typeof args === 'string' ? args : args.url;
  if (result.error?.status === 401 && !url.startsWith('/auth/')) {
    refreshing ??= Promise.resolve(rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extra))
      .then((r) => !r.error)
      .finally(() => {
        refreshing = null;
      });
    if (await refreshing) {
      result = await rawBaseQuery(args, api, extra);
    } else {
      api.dispatch(shopApi.util.upsertQueryData('me', undefined, null)); // session is over: show as logged out
    }
  }
  return result;
};

export interface ProductQuery {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: 'true';
  sort?: string;
  page?: number;
  limit?: number;
}

export const shopApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithRefresh,
  tagTypes: ['Me', 'Product', 'Cart', 'Order', 'Review', 'Stats'],
  endpoints: (b) => ({
    // ----- Auth -----
    /** The signed-in user, or null. Called once on load; the cookie decides. */
    me: b.query<User | null, void>({
      queryFn: async (_arg, api, extra) => {
        // No session hint cookie = never logged in (or logged out): don't ask the server.
        if (!document.cookie.split('; ').includes('sn_session=1')) return { data: null };
        const res = await baseQueryWithRefresh('/auth/me', api, extra);
        if (res.error?.status === 401) {
          const refreshed = await baseQueryWithRefresh({ url: '/auth/refresh', method: 'POST' }, api, extra);
          if (refreshed.error) return { data: null };
          return { data: (refreshed.data as { user: User }).user };
        }
        if (res.error) return { error: res.error };
        return { data: (res.data as { user: User }).user };
      },
      providesTags: ['Me'],
    }),
    login: b.mutation<User, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      transformResponse: (r: { user: User }) => r.user,
    }),
    register: b.mutation<User, { name: string; email: string; password: string }>({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
      transformResponse: (r: { user: User }) => r.user,
    }),
    logout: b.mutation<void, void>({ query: () => ({ url: '/auth/logout', method: 'POST' }) }),

    // ----- Catalog -----
    products: b.query<Page<Product>, ProductQuery>({
      query: (params) => ({ url: '/products', params }),
      providesTags: ['Product'],
    }),
    facets: b.query<Facets, string | undefined>({
      query: (category) => ({ url: '/products/facets', params: category ? { category } : {} }),
      providesTags: ['Product'],
    }),
    product: b.query<Product, string>({
      query: (slug) => `/products/${slug}`,
      transformResponse: (r: { product: Product }) => r.product,
      providesTags: ['Product'],
    }),
    reviews: b.query<Page<Review>, { productId: string; page: number }>({
      query: ({ productId, page }) => ({ url: `/products/${productId}/reviews`, params: { page } }),
      providesTags: ['Review'],
    }),
    saveReview: b.mutation<void, { productId: string; rating: number; comment: string }>({
      query: ({ productId, ...body }) => ({ url: `/products/${productId}/reviews`, method: 'PUT', body }),
      invalidatesTags: ['Review', 'Product'],
    }),
    deleteReview: b.mutation<void, string>({
      query: (productId) => ({ url: `/products/${productId}/reviews`, method: 'DELETE' }),
      invalidatesTags: ['Review', 'Product'],
    }),

    // ----- Cart (signed in) -----
    cart: b.query<Cart, void>({ query: () => '/cart', providesTags: ['Cart'] }),
    setCartItem: b.mutation<Cart, { productId: string; quantity: number }>({
      query: ({ productId, quantity }) => ({ url: `/cart/items/${productId}`, method: 'PUT', body: { quantity } }),
      // Put the server's answer straight into the cache: no extra refetch.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(shopApi.util.upsertQueryData('cart', undefined, data));
      },
    }),
    mergeCart: b.mutation<Cart, { productId: string; quantity: number }[]>({
      query: (items) => ({ url: '/cart/merge', method: 'POST', body: { items } }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(shopApi.util.upsertQueryData('cart', undefined, data));
      },
    }),

    // ----- Orders + payment -----
    placeOrder: b.mutation<{ order: Order; checkout: Checkout }, Address>({
      query: (address) => ({ url: '/orders', method: 'POST', body: { address } }),
      invalidatesTags: ['Cart', 'Order', 'Product'],
    }),
    retryCheckout: b.mutation<Checkout, string>({
      query: (id) => ({ url: `/orders/${id}/checkout`, method: 'POST' }),
      transformResponse: (r: { checkout: Checkout }) => r.checkout,
    }),
    mockPay: b.mutation<{ paymentId: string; signature: string }, string>({
      query: (id) => ({ url: `/orders/${id}/mock-pay`, method: 'POST' }),
    }),
    verifyPayment: b.mutation<Order, { id: string; paymentId: string; signature: string }>({
      query: ({ id, ...body }) => ({ url: `/orders/${id}/verify`, method: 'POST', body }),
      transformResponse: (r: { order: Order }) => r.order,
      invalidatesTags: ['Order'],
    }),
    myOrders: b.query<Order[], void>({
      query: () => '/orders',
      transformResponse: (r: { items: Order[] }) => r.items,
      providesTags: ['Order'],
    }),
    order: b.query<Order, string>({
      query: (id) => `/orders/${id}`,
      transformResponse: (r: { order: Order }) => r.order,
      providesTags: ['Order'],
    }),
    cancelOrder: b.mutation<Order, string>({
      query: (id) => ({ url: `/orders/${id}/cancel`, method: 'POST' }),
      transformResponse: (r: { order: Order }) => r.order,
      invalidatesTags: ['Order', 'Product'],
    }),

    // ----- Admin -----
    stats: b.query<Stats, number>({ query: (days) => ({ url: '/admin/stats', params: { days } }), providesTags: ['Stats'] }),
    adminProducts: b.query<Page<Product>, ProductQuery>({
      query: (params) => ({ url: '/admin/products', params }),
      providesTags: ['Product'],
    }),
    adminProduct: b.query<Product, string>({
      query: (id) => `/admin/products/${id}`,
      transformResponse: (r: { product: Product }) => r.product,
      providesTags: ['Product'],
    }),
    saveProduct: b.mutation<Product, { id?: string; body: Partial<Product> }>({
      query: ({ id, body }) => ({ url: id ? `/products/${id}` : '/products', method: id ? 'PATCH' : 'POST', body }),
      transformResponse: (r: { product: Product }) => r.product,
      invalidatesTags: ['Product', 'Stats'],
    }),
    hideProduct: b.mutation<void, string>({
      query: (id) => ({ url: `/products/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Product', 'Stats'],
    }),
    uploadImage: b.mutation<{ url: string; publicId: string }, File>({
      query: (file) => {
        const body = new FormData();
        body.append('image', file);
        return { url: '/uploads', method: 'POST', body };
      },
    }),
    adminOrders: b.query<Page<AdminOrder>, { status?: OrderStatus; page: number }>({
      query: (params) => ({ url: '/admin/orders', params }),
      providesTags: ['Order'],
    }),
    setOrderStatus: b.mutation<Order, { id: string; status: OrderStatus }>({
      query: ({ id, status }) => ({ url: `/admin/orders/${id}`, method: 'PATCH', body: { status } }),
      invalidatesTags: ['Order', 'Stats', 'Product'],
    }),
  }),
});

export const {
  useMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useProductsQuery,
  useFacetsQuery,
  useProductQuery,
  useReviewsQuery,
  useSaveReviewMutation,
  useDeleteReviewMutation,
  useCartQuery,
  useSetCartItemMutation,
  useMergeCartMutation,
  usePlaceOrderMutation,
  useRetryCheckoutMutation,
  useMockPayMutation,
  useVerifyPaymentMutation,
  useMyOrdersQuery,
  useOrderQuery,
  useCancelOrderMutation,
  useStatsQuery,
  useAdminProductsQuery,
  useAdminProductQuery,
  useSaveProductMutation,
  useHideProductMutation,
  useUploadImageMutation,
  useAdminOrdersQuery,
  useSetOrderStatusMutation,
} = shopApi;
