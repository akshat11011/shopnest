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
- [x] Shop: home, catalog with filters (URL query params), product page, reviews
- [x] Cart, checkout (Razorpay / mock), order history + order detail
- [x] Auth pages, protected routes, admin-only routes
- [x] Admin: products (create/edit/delete, image upload), orders (status), dashboard charts
- [x] Responsive + dark mode + loading/error/empty states + accessibility basics
- [x] Tests: 21 web (Vitest + RTL + MSW, strict unhandled-request mode; mutation check: break refresh dedupe → 1 fails) + 24-step Edge E2E (guest cart, merge on login, checkout, demo pay, cancel, review, read-only admin, real admin upload/create/ship, dark mode, phone)
- [x] Session hint cookie (guests make no /auth calls), admin dashboard lazy-loaded (shopper bundle ~150 kB gzip)

## Phase 3 — Ship
- [x] Docker Compose (mongo replica set + api + nginx web); verified by the CI smoke job (Docker Desktop not running locally)
- [x] GitHub Actions CI
- [x] README + HOW_IT_WORKS.md (interview guide)
- [x] GitHub repo github.com/akshat11011/shopnest + push
- [x] Deploy: Atlas db `shopnest`, Render https://shopnest-api-onv2.onrender.com, Vercel https://shopnest-iota-eight.vercel.app (CLIENT_ORIGIN set)
- [x] Razorpay test keys on Render: live order → Razorpay window → paid (verified by user 2026-12-14)
- [ ] Optional: Cloudinary (admin uploads survive restarts; demo admin is read-only so not needed for the demo)
- [x] Live test (Edge: browse, search, guest cart, login via Vercel→Render cookies, pay, cancel/restock, demo admin read-only) + link in README
