# ShopNest (MERN e-commerce + admin) — progress

On "resume where you left": continue from the first unchecked item.
Rules: no fabricated claims on the CV; no `Co-Authored-By: Claude` lines in commits; secrets only in .env / host dashboards, never in chat.

## Phase 0 — Setup
- [x] Folders: `MERN/Projects/shop-app`, `MERN/Projects/job-portal`, `MERN/CV`
- [x] Version check (Dec 2026): express 5.3, mongoose 9.13, zod 4.6, react 19.3, vite 8.4, react-router 8.5, RTK 2.16, tailwind 4.3, recharts 3.11, vitest 5.1, razorpay 2.9, cloudinary 2.11
- [x] Plan approved by user

## Phase 1 — Backend (Express + MongoDB)
- [x] Scaffold, env config, DB, error handling, security (helmet, rate limit, CORS with credentials)
- [x] Auth: register/login/logout, httpOnly access + refresh cookies (rotation), roles (customer/admin), /me
- [x] Products: CRUD (admin), list with search / category / price filter / sort / pagination, text + compound indexes, slug
- [x] Images: upload (admin) → Cloudinary (local disk fallback in dev)
- [x] Cart (server-side, per user) with stock checks
- [x] Orders: create from cart (price snapshot, stock reservation in a transaction), status flow, my orders, admin list/update
- [x] Payments: Razorpay order + signature verification (mock provider when no keys)
- [x] Reviews: one per user per product, rating average
- [x] Admin dashboard: aggregation (revenue by day, top products, order status counts)
- [x] Seed script (demo products + admin/demo users)
- [x] Tests (Vitest + Supertest + in-memory replica set): 38 passing; mutation check (remove stock guard → 2 fail)
- [x] Extras: read-only demo admin, CSRF origin + JSON-only guard, refresh-token reuse detection, unpaid-order expiry, guest-cart merge

## Phase 2 — Frontend (React + Vite + RTK Query + Tailwind)
- [ ] Shop: home, catalog with filters (URL query params), product page, reviews
- [ ] Cart, checkout (Razorpay / mock), order history + order detail
- [ ] Auth pages, protected routes, admin-only routes
- [ ] Admin: products (create/edit/delete, image upload), orders (status), dashboard charts
- [ ] Responsive + dark mode + loading/error/empty states + accessibility basics
- [ ] Tests (Vitest + RTL) + browser E2E run

## Phase 3 — Ship
- [ ] Docker Compose (mongo + api + web)
- [ ] GitHub Actions CI
- [ ] README + HOW_IT_WORKS.md (interview guide)
- [ ] GitHub repo (user creates) + push
- [ ] Deploy: Atlas db `shopnest`, Render (API), Vercel (web), Cloudinary + Razorpay test keys (user, in dashboards only)
- [ ] Live test + links in README
