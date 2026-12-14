# ShopNest: MERN E-commerce Store with Admin Dashboard

[![CI](https://github.com/akshat11011/shopnest/actions/workflows/ci.yml/badge.svg)](https://github.com/akshat11011/shopnest/actions/workflows/ci.yml)

A full-stack online store built with **MongoDB, Express, React and Node.js** (TypeScript end to end).
Customers browse, search, filter, add to cart, pay (Razorpay, test mode) and track orders. Admins manage
products and orders and see a sales dashboard.

**Live demo: https://shopnest-iota-eight.vercel.app** · Demo logins are one click on the login page (a customer, and a **read-only** admin).

> Hosted on free plans: the first request after a quiet period can take ~50 seconds while the API wakes up.

![Home page](docs/screenshots/home.png)

## Features

**Shop**
- Catalog with **full-text search**, category / brand / price / in-stock filters, sorting and pagination.
  Filters live in the URL, so a filtered page can be shared and the back button undoes a filter.
- Product pages with image gallery, stock badges, discounts and **verified-buyer reviews** (one per customer, averages kept up to date).
- **Guest cart** in the browser, merged into the account cart on login (quantities capped by stock).
- Checkout with address validation (Indian mobile + pincode), **Razorpay** payment window, order tracking timeline,
  pay-later and cancel.

**Admin**
- Sales dashboard: revenue per day (chart + table view), average order, orders by status, top products, low stock.
  All numbers come from **MongoDB aggregation pipelines**.
- Create / edit / hide products with **image upload** (Cloudinary, or local disk in development).
- Move orders through `pending → paid → shipped → delivered` (or cancel); invalid jumps are rejected by the server.
- A **read-only demo admin**: recruiters can see everything; the server blocks every change.

**Under the hood**
- **httpOnly cookie auth**: 15-minute access token + 7-day refresh token with **rotation and reuse detection**
  (a stolen refresh token logs out that whole login). JavaScript in the page never sees a token.
- **No overselling**: stock is reserved with a conditional atomic update inside a **MongoDB transaction**;
  if any item fails, the whole order rolls back. Unpaid orders release their stock after 30 minutes.
- **Prices are computed on the server** from the database; the browser's numbers are never trusted.
- **Payment verification**: an order becomes "paid" only after the server checks the HMAC-SHA256 signature
  against the payment-provider order id it stored itself.
- Security: Zod validation on every input, rate-limited login, Helmet headers, CORS + origin check + JSON-only bodies
  (CSRF defence for cookies), upload type checked by file bytes (not by name), bcrypt password hashing.
- Accessibility: keyboard-friendly menus and dialogs, labels on every control, skip link, chart has a table view.
- Dark mode (no flash on reload), responsive down to phone size.

| Catalog with filters | Product page |
|---|---|
| ![Catalog](docs/screenshots/catalog.png) | ![Product](docs/screenshots/product.png) |

| Payment (test mode) | Order tracking |
|---|---|
| ![Payment](docs/screenshots/payment.png) | ![Order](docs/screenshots/order.png) |

| Admin dashboard | Dark mode |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Dashboard, dark](docs/screenshots/dashboard-dark.png) |

## Tech stack

| Part | Tech |
|---|---|
| Website | React 19, Vite, Redux Toolkit + **RTK Query**, React Router, Tailwind CSS 4, Recharts |
| API | Node.js 24, **Express 5**, Mongoose 9, Zod, JWT, bcrypt, Multer, Helmet, express-rate-limit |
| Database | MongoDB (Atlas in production; replica set for transactions) |
| Payments / images | Razorpay (test mode), Cloudinary |
| Testing | Vitest, Supertest, mongodb-memory-server, React Testing Library, MSW, Playwright (browser run) |
| DevOps | Docker Compose, GitHub Actions CI, Render (API), Vercel (website) |

## Run it

**Option 1: Docker** (needs Docker Desktop)
```bash
docker compose up --build
# open http://localhost:8080
```

**Option 2: Node.js 24** (no database setup needed: the API starts an in-memory MongoDB with demo data)
```bash
cd backend && npm install && npm run dev     # API on http://localhost:4200
cd web && npm install && npm run dev         # website on http://localhost:5173
```
Demo logins: `demo@shopnest.dev` (customer) and `admin@shopnest.dev` (read-only admin), password `ShopNestDemo1`.
Without Razorpay keys, checkout uses a built-in demo payment window that is signed and verified the same way.
The live demo uses **Razorpay test mode**: pay with UPI ID `success@razorpay` or a Razorpay test card (no real money).

## Tests

```bash
cd backend && npm test   # 38 API tests on a real (in-memory) MongoDB replica set
cd web && npm test       # 21 website tests with a mocked API
```
Highlights: two buyers racing for the last item (exactly one wins), rollback when one cart item fails,
forged and replayed payment signatures rejected, refresh-token theft detection, one refresh shared by parallel 401s.
CI also builds the Docker images and smoke-tests the whole stack on every push.

## Project structure

```
backend/   Express API: src/routes, src/services (orders, payments, tokens, storage), src/models, tests/
web/       React website: src/pages, src/components, src/store (RTK Query + guest cart), src/test/
docker-compose.yml   MongoDB (replica set) + API + nginx-served website
render.yaml          API deployment (Render Blueprint)
```

See **[HOW_IT_WORKS.md](HOW_IT_WORKS.md)** for the design decisions, explained.
