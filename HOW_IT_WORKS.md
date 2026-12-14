# How ShopNest works

A walk through the important decisions, in the order an interviewer usually asks about them.
Each section ends with the question it answers. File paths point to the code.

---

## 1. The big picture

```
Browser (React)  ──/api──▶  Express API  ──▶  MongoDB
      │                         │
      │                         ├──▶ Razorpay (create payment order)
      └── Razorpay window ──────┘     Cloudinary (product images)
```

- The website calls the API at **`/api` on its own domain**. In development Vite forwards `/api` to the API
  (`web/vite.config.ts`); in production Vercel does the same (`web/vercel.json`); in Docker it's nginx (`web/nginx.conf`).
- Why bother? Because login lives in **cookies**, and browsers increasingly block cookies sent to *another* domain
  (third-party cookies). Same origin = first-party cookies = no surprises.

**Q: Why put the website and the API on the same origin?**

---

## 2. Login: httpOnly cookies + refresh-token rotation

Files: `backend/src/services/tokens.ts`, `backend/src/routes/auth.ts`, `web/src/store/api.ts`

- On login the server sets two **httpOnly** cookies (JavaScript can't read them, so an XSS bug can't steal them):
  - `sn_access`: a JWT valid for **15 minutes**, sent with every request.
  - `sn_refresh`: a random string valid for **7 days**, sent **only to `/api/auth`**, stored in MongoDB as a **SHA-256 hash**.
- When the access cookie expires, an API call gets **401**. The website then calls `/api/auth/refresh` once and repeats
  the request. If five requests fail together, they all wait for **one** shared refresh (`refreshing` promise in `api.ts`).
- **Rotation**: every refresh marks the old refresh token as used and issues a new one in the same *family*.
- **Reuse detection**: if an already-used token comes back later, someone copied it. The server **revokes the whole family**,
  logging out both the thief and the real user. A 10-second grace period allows two tabs refreshing at the same moment.
- Logout revokes the family and clears the cookies.
- A third cookie, `sn_session=1`, is **not** secret and not httpOnly. It only tells the website "a session exists",
  so guests don't fire pointless `/auth/me` requests.
- Login gives the **same error** for "wrong password" and "no such email", and compares against a dummy hash when
  the email doesn't exist, so timing doesn't reveal which emails are registered.

**Q: localStorage vs cookies for tokens?** localStorage is readable by any script on the page (XSS → token stolen).
httpOnly cookies aren't, but they are sent automatically, which opens **CSRF**. See next section.

---

## 3. CSRF and other security

Files: `backend/src/middleware/csrf.ts`, `backend/src/app.ts`, `backend/src/routes/uploads.ts`

- Cookies are `SameSite=Lax`, so other sites can't trigger our cookies on background POSTs.
- On top of that, `csrfGuard` rejects state-changing requests whose `Origin` isn't ours, and requires JSON
  (or multipart for uploads). A plain HTML form on another site can't send JSON.
- Every input is validated with **Zod** (`parse()` throws a readable 400).
- Login and register are **rate-limited** (10 per 15 min per IP). `trust proxy` is set so the real client IP is used behind Vercel/Render.
- Uploads: max 5 MB; the file type is decided from the **first bytes** of the file (JPEG/PNG/WebP magic numbers),
  not the name or the browser's claim. SVG is refused because it can contain scripts. File names are random UUIDs.
- Admin routes check the role on the **server** (`requireAdmin`). The website's guards only make redirects nicer.

**Q: How do you protect a cookie-based API from CSRF?**

---

## 4. Catalog: search, filters, pagination, indexes

Files: `backend/src/routes/products.ts`, `backend/src/models/Product.ts`, `web/src/hooks/useCatalogParams.ts`

- Search uses a MongoDB **text index** on name (weight 10), brand (5) and description (1); results are sorted by `textScore`.
  Trade-off: text search matches whole words (with stemming), not partial words like "head" → "headphones".
- Filters become one MongoDB query; **compound indexes** like `{ isActive, category, price }` match the common filters and sorts.
- Pagination uses `skip/limit` with **`_id` as a tie-breaker** in the sort, so items with equal prices never repeat or vanish
  between pages. (For very deep pages, cursor pagination would be faster; 24 items don't need it.)
- `/products/facets` uses one `$facet` aggregation to return brand counts and the price range for the sidebar.
- On the website, **the URL is the state**: `?category=home&brand=Hearth&sort=price_asc&page=2`. RTK Query caches each
  distinct query, so going back is instant.

**Q: How would you make product search fast? What does an index cost?** (Faster reads, slower writes, more memory.)

---

## 5. Cart

Files: `backend/src/routes/cart.ts`, `web/src/hooks/useCart.ts`, `web/src/store/guestCart.ts`

- Logged in: the cart lives on the server (one per user), so it follows you across devices.
  Updates use atomic operators (`$set` on the matching line, else `$push`), not read-modify-write.
- Guest: the cart lives in Redux + **localStorage**. On login, `useMergeGuestCartOnLogin` sends it to `/cart/merge`;
  the server adds quantities, caps them by stock, and skips sold-out items.
- `useCart()` hides the difference: pages call `setQuantity()` without knowing which cart they're using.
- The cart view flags problems per line (`out_of_stock`, `low_stock`, `unavailable`) and blocks checkout until fixed.

**Q: Where should a cart live: client or server?**

---

## 6. Placing an order without overselling (the most important part)

File: `backend/src/services/orders.ts` → `placeOrder()`

One **MongoDB transaction**:
1. For each cart line: `updateOne({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } })`.
   The condition and the decrement happen **atomically**. If two people buy the last item at the same time, only one
   update matches; the other gets `modifiedCount: 0` → "Only N left".
2. Create the order with a **snapshot** of name, image and price taken **from the database**.
3. Empty the cart.

If any step throws, the transaction **rolls back**: no stock is lost and no half order exists.
Transactions need a **replica set** (Atlas is one; Docker Compose and the tests start a one-node replica set).

- Unpaid orders hold stock, so `expireStaleOrders()` cancels them after 30 minutes and puts the stock back.
- Cancelling uses a conditional update (`status in [pending, paid]`) so an order can't be cancelled twice (which would restock twice).
- Status changes follow a fixed map (`NEXT_STATUS`): you can't jump from `paid` to `delivered` or cancel after shipping.
- Money is stored in **paise (integers)**: no floating-point rounding errors (0.1 + 0.2 ≠ 0.3).

Tests: "never oversells" fires two orders in parallel for 1 item; "rolls back everything" makes the second item fail.

**Q: Two users click "Buy" on the last item at the same moment. What happens?**

---

## 7. Payments: why the server verifies

Files: `backend/src/services/payments.ts`, `backend/src/routes/orders.ts`, `web/src/hooks/usePayment.tsx`, `web/src/lib/razorpay.ts`

1. Checkout → our server creates the order **and** a Razorpay order for the total (in paise), and stores Razorpay's order id.
2. The browser opens Razorpay's window. On success Razorpay returns `payment_id` and a **signature**.
3. The browser sends those to `/orders/:id/verify`. The server computes
   `HMAC_SHA256(stored_razorpay_order_id + "|" + payment_id, key_secret)` and compares it in **constant time**.
4. Only then is the order marked `paid` (and only if it was still `pending`).

Why the *stored* id: otherwise someone could pay for a cheap order and replay that proof on an expensive one.
A test does exactly that and expects a rejection.

Without Razorpay keys (development, demo), a **mock provider** signs payments the same way with its own secret,
so the same verification code runs. In production a **webhook** from Razorpay would be the backup for customers who close the tab
right after paying (see "What I'd add next").

**Q: Why can't the website just tell the server "payment succeeded"?**

---

## 8. Admin dashboard: aggregation pipelines

File: `backend/src/routes/admin.ts` → `/admin/stats`

Six queries run in parallel (`Promise.all`):
- revenue / order count / average: `$match` paid statuses + date → `$group`
- revenue per day: `$group` by `$dateToString` **in the Asia/Kolkata timezone**, then days with no sales are filled with 0
- orders by status: `$group` by status
- top products: `$unwind` items → `$group` by product → `$sort` by revenue → `$limit 5`
- low stock and customer count: simple queries

The chart (Recharts) is **lazy-loaded**, so shoppers never download the charting library (~110 kB gzipped saved).
It also has a **table view** for screen readers.

**Q: What's an aggregation pipeline? Why not compute this in JavaScript?** (Less data over the wire; the database does it next to the data.)

---

## 9. Website state: RTK Query

File: `web/src/store/api.ts`

- Every API call is an RTK Query endpoint: caching, loading/error states and de-duplication for free.
- **Tags** keep data fresh: placing an order invalidates `Cart`, `Order` and `Product` (stock changed), so those refetch.
- Cart updates put the server's response straight into the cache (`upsertQueryData`): no extra request.
- Logout calls `resetApiState()` so the next user never sees the previous user's cached data.

**Q: Redux vs RTK Query vs React Query?**

---

## 10. Testing

| Where | What | How |
|---|---|---|
| `backend/tests` (38) | API behaviour, races, rollback, payments, auth theft, roles, uploads, dashboard maths | Vitest + Supertest on an in-memory **replica set** (real MongoDB, not mocks) |
| `web/src/test` (21) | refresh logic, filters in URL, guest cart, checkout + payment flow, route guards, money formatting | Vitest + React Testing Library + **MSW** (fake API; any unexpected request fails the test) |
| CI | all of the above + Docker images built and the whole stack smoke-tested | GitHub Actions |

**Mutation checks** (break the code on purpose, confirm a test fails): removing the stock condition fails 2 tests;
making every 401 start its own refresh fails 1 test.

---

## 11. What I'd add next

- **Razorpay webhook** (`payment.captured`) as a second path to mark orders paid.
- Order confirmation **emails**.
- Cursor-based pagination and Atlas Search (partial-word, typo-tolerant search) for a large catalog.
- Coupons, wishlists, multiple saved addresses.
- Background job queue for stale-order expiry when running more than one server.
