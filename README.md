# Casiguro Transaction Management System — Frontend

Web app for Casiguro Enterprises, a Philippine printing / products-and-services business. It covers the whole flow:
catalog → quotation → order → production → payments → completed transaction, with live updates between users.

**Stack:** React 18 · TypeScript · Vite · Tailwind CSS · Recharts · React Router · Socket.IO client

It needs the API from the separate [`backend`](../backend) repository.

## Requirements

- **Node.js 20+** (developed on Node 24)
- The **backend running**, with its database set up (`npm run db:setup`) and an admin created (`npm run create-admin`).
  See the backend README.

## Setup

```bash
npm install
cp .env.sample .env     # optional locally: without it the app uses http://localhost:5000
npm run dev             # http://localhost:5173
```

Sign in with the admin account made by `npm run create-admin`. New staff use **Register**: they verify their email
with a code, then wait for an admin to approve them under **Accounts & Audit**.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload (port 5173) |
| `npm run build` | Type-checks and builds the production bundle into `dist/` |
| `npm run preview` | Serves the built `dist/` locally |
| `npx tsc -b` | Type-check only |

### Environment variables

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend base URL, with no trailing slash. Defaults to `http://localhost:5000`. On Vercel: `/`, meaning "this site", whose `/api/*` is forwarded to the backend by `vercel.json`. |
| `VITE_SOCKET_URL` | Live-update (Socket.IO) server. Defaults to `VITE_API_URL`; **required** when that is `/` (Vercel can't forward WebSockets). On Vercel: the backend's HTTPS URL. |

Vite bakes `VITE_*` values in at **build time**. After changing one, restart `npm run dev` or rebuild.

## Deploying to Vercel (free Hobby plan)

`vercel.json` holds the build settings and two rewrites:
- `/api/*` is **forwarded to the backend** (`https://159-223-82-88.sslip.io`, the DigitalOcean droplet). The browser
  only ever talks to the Vercel site, so the login cookie is first-party. Called directly, the backend would be another
  site, and Safari, iPhones, Brave and incognito windows block its cookie (login works, then every request is 401).
  **If the backend address changes, update the destination in `vercel.json`.**
- Every other path goes to `index.html`, so React Router links such as `/accounts/5` work on reload.

1. Sign in at vercel.com with GitHub → **Add New → Project** → import this repository. Vercel reads `vercel.json`;
   leave the root directory as `./`.
2. Under **Environment Variables** add `VITE_API_URL` = `/` and `VITE_SOCKET_URL` = the backend's HTTPS URL
   (`https://159-223-82-88.sslip.io`, no trailing slash). Live updates connect to it directly; they don't use the cookie.
3. Deploy. Every push to `main` redeploys; other branches get preview URLs.
4. In the backend `.env`, set `CLIENT_ORIGIN` to the exact Vercel URL (`https://casiguro-app.vercel.app`) and restart
   it. Add preview URLs there too (comma-separated) if you want them to reach the API.

Changing a `VITE_*` value needs a **redeploy** (Deployments → ⋯ → Redeploy), since Vite bakes it in at build time.

## Features

| Area | Who | What |
|---|---|---|
| Dashboard | Admin | Active orders, deadlines, payments collected this month |
| Order Management | All | Quotations (draft → sent → accepted/rejected, PDF export) and direct orders, with an optional down payment |
| Production Monitoring | All | Per-item progress ("add finished pcs"), status, payments and reference documents |
| Completed Transactions | All | Finished and cancelled orders. SOA / PR / PO / J.O. / SI-OR / DR numbers |
| Customer Overview | All | Customers, their orders and payments |
| Product & Service Catalog | Admin | Items, priced options, categories, images |
| Statistics | Admin | Sales charts and the **Export to Excel** sales sheet |
| Notifications | All | Activity feed, read state per user |
| Accounts & Audit | Admin | Approve, reject, deactivate or promote accounts. Per-account activity log with CSV export |

## Project structure

```
src/
  pages/            One file per screen (Dashboard, OrderManagement, ProductionMonitoring, CompletedTransactions,
                    CustomerOverview, ProductServiceCatalog, Statistics, Notifications, Accounts, AccountDetail,
                    Login, Register)
  components/
    accounts/       Account actions, audit log table, promote-admin flow
    catalog/        Catalog grid/picker and shopping cart used by orders and quotations
    orders/         New/Update order modals, payments, reference documents, production quantity input
    quotations/     New quotation modal, items table, details + PDF
    layout/         App shell, sidebar, logo
    ui/             Shared primitives (Button, Modal, Field, PriceInput, …)
  utils/
    RestAPI.ts      BASE_URL (from VITE_API_URL) and apiRequest, the fetch wrapper (cookies, errors, 401 sign-out)
    *API.ts         One API module per backend area (orders, quotations, catalog, accounts, reports, …)
    socket.ts       Socket.IO connection and event subscriptions
  context/          Signed-in user (AuthProvider)
  routes/           Route guards (signed in, admin only)
  types/            Shared TypeScript types
  lib/              Constants and helpers (currency, dates, cn)
  App.tsx           Routes, plus the shared orders/notifications state kept live over the socket
```

> Deploying: see **Deploying to Vercel** above. The backend's server setup is in the backend repo's `DEPLOYMENT.md`.

## Design system

Colors, typography, spacing and component styling come from the CASIGURO Enterprises login screen: pink, fuchsia and
sky gradient accents, rounded-2xl/3xl cards, Poppins for display headings and Inter for body text.
