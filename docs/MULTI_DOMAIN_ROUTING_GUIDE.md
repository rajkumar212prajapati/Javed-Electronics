# Javed Electronics — Multi-Domain Routing Architecture & Deployment Guide

## 1. Architecture Assessment & Resolved Routing Conflicts

Before implementing multi-domain routing, the existing codebase was audited across frontend routing (`src/App.tsx`), RBAC (`src/utils/rbacEngine.ts`), Supabase auth (`src/services/supabaseClient.ts`), and the Express API server (`server.ts`):

| Existing Pattern | Potential Conflict | Implemented Resolution |
| :--- | :--- | :--- |
| Role-only portal switching in `src/App.tsx` | A logged-in `super_admin` opening `warehouse.javedelectronics.in` would load `AdminDashboard`, and a `store_manager` opening `finance.javedelectronics.in` would not be blocked by hostname. | Added hostname-first module resolution (`DomainRoutingContext` + `evaluateDomainModuleAccess`) so each subdomain locks strictly to its mapped module and verifies RBAC permissions before rendering. |
| Single-host preview/dev URLs (`localhost`, `*.run.app`, `*.vercel.app`) | Strict unknown-domain 404 blocking would break local development and preview URLs. | Environment-aware passthrough (`dev_unified`) preserves 100% of existing behavior on dev/preview hostnames while enabling `?__domain=<host>` simulation for QA testing of every subdomain and unknown 404 host. |
| Origin-scoped `localStorage` for sessions | Signing in on `admin.javedelectronics.in` would not carry the session to `finance.javedelectronics.in` or `warehouse.javedelectronics.in`. | Added server-issued `HttpOnly; Secure; SameSite=None; Partitioned; Domain=.javedelectronics.in` session cookies (`je_rbac_session`) alongside Bearer tokens, plus a cross-subdomain cookie-backed Supabase Auth storage adapter for `*.javedelectronics.in`. |
| Unscoped backend `/api/*` host acceptance | Storefront or unregistered hostnames could invoke internal admin/finance endpoints directly. | Added Express host-validation and domain-module middleware in `server.ts`: rejects malformed hosts (`400`), returns `404` for unknown domains, enforces `API_PREFIX_ALLOWED_DOMAIN_MODULES`, and validates RBAC role-to-domain authorization server-side. |
| Missing Vercel multi-domain deployment config | No `vercel.json` or serverless Express entrypoint existed. | Added `vercel.json` (SPA + `/api/*` rewrites, apex-to-`www` redirect, HSTS/security headers) and `api/index.ts` serverless adapter. |

---

## 2. Canonical Domain-to-Module Mapping

| Domain | Module | Target Component | Auth & RBAC Requirement |
| :--- | :--- | :--- | :--- |
| `www.javedelectronics.in` *(alias: `javedelectronics.in`)* | `storefront` | Customer Storefront | Public browsing; customer login/signup |
| `admin.javedelectronics.in` | `admin` | Admin Dashboard | Operational Login + Executive/Admin/Catalogue/Marketing/Affiliate RBAC |
| `warehouse.javedelectronics.in` | `warehouse` | Warehouse Management System (`WmsStation`) | Operational Login or Packer Desk-OTP Login + `warehouse_wms.view` |
| `store.javedelectronics.in` | `store` | Store Operations (`AdminDashboard` / `POSTerminal` / `VendorPortalView` / `ServiceProviderHub`) | Operational Login + `orders` / `pos` / `inventory` / `service_store` |
| `rider.javedelectronics.in` | `rider` | Delivery Rider Application (`DeliveryStaffPortal`) | Operational Login + `rider_portal.view` |
| `ops.javedelectronics.in` | `ops` | Operations Dashboard (`DispatchDashboard` / Operations SLA) | Operational Login + `dispatch.view` / `orders.view` |
| `finance.javedelectronics.in` | `finance` | Finance Dashboard (`FinanceDashboard`) | Operational Login + `finance.view` / `gst_taxation.view` |
| Any unregistered hostname | `unknown_domain` | `DomainUnknown404Page` | HTTP `404` on both backend and SPA |

Custom domains can be added at runtime via **Admin → Security & settings → System & compliance → Domain routing**.

---

## 3. Required DNS Records (Vercel)

Configure the following DNS records at your domain registrar (Cloudflare, GoDaddy, Namecheap, Route53, etc.). If using Cloudflare, set Proxy Status to **DNS Only (grey cloud)** during initial Vercel TLS verification.

| Record Type | Host / Name | Value / Target | TTL | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `A` | `@` | `76.76.21.21` | Auto / 300 | Apex domain (`javedelectronics.in`) 301 redirect to `www.javedelectronics.in` |
| `CNAME` | `www` | `cname.vercel-dns.com` | Auto / 300 | Customer Storefront (`www.javedelectronics.in`) |
| `CNAME` | `admin` | `cname.vercel-dns.com` | Auto / 300 | Admin Dashboard (`admin.javedelectronics.in`) |
| `CNAME` | `warehouse` | `cname.vercel-dns.com` | Auto / 300 | Warehouse Management System (`warehouse.javedelectronics.in`) |
| `CNAME` | `store` | `cname.vercel-dns.com` | Auto / 300 | Store Operations (`store.javedelectronics.in`) |
| `CNAME` | `rider` | `cname.vercel-dns.com` | Auto / 300 | Delivery Rider Application (`rider.javedelectronics.in`) |
| `CNAME` | `ops` | `cname.vercel-dns.com` | Auto / 300 | Operations Dashboard (`ops.javedelectronics.in`) |
| `CNAME` | `finance` | `cname.vercel-dns.com` | Auto / 300 | Finance Dashboard (`finance.javedelectronics.in`) |

*(If Vercel prompts for domain ownership verification on a previously used domain, add the exact `TXT` record for `_vercel` shown in your Vercel Project → Settings → Domains panel.)*

---

## 4. Vercel Deployment & SSL Configuration Steps

1. **Attach All 8 Domains to One Vercel Project** (Settings → Domains):
   - Add `javedelectronics.in` (configured to redirect to `www.javedelectronics.in` — also enforced in `vercel.json`).
   - Add `www.javedelectronics.in`, `admin.javedelectronics.in`, `warehouse.javedelectronics.in`, `store.javedelectronics.in`, `rider.javedelectronics.in`, `ops.javedelectronics.in`, and `finance.javedelectronics.in`.
   - Point all domains to the **Production** branch (`main`).
2. **Verify DNS & Automatic SSL**:
   - Once DNS records propagate (usually 2–15 minutes), Vercel automatically issues Let's Encrypt TLS 1.3 certificates for each subdomain and renews them automatically.
   - Verify each domain shows **Valid Configuration** with a green SSL badge.
3. **Configure Environment Variables Separately for Production vs. Preview/Development** (Settings → Environment Variables):
   - **Production**:
     - `APP_ENV=production`
     - `VITE_APP_ENV=production`
     - `PRIMARY_ROOT_DOMAIN=javedelectronics.in`
     - `VITE_PRIMARY_ROOT_DOMAIN=javedelectronics.in`
     - `COOKIE_DOMAIN=.javedelectronics.in`
     - `ENABLE_DOMAIN_SIMULATOR=false`
     - `VITE_ENABLE_DOMAIN_SIMULATOR=false`
     - Existing secrets: `ADMIN_API_PASSCODE`, `RBAC_SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, etc.
   - **Preview / Development**:
     - `APP_ENV=development`
     - `VITE_APP_ENV=development`
     - `COOKIE_DOMAIN=` *(leave empty)*
     - `ENABLE_DOMAIN_SIMULATOR=true`
     - `VITE_ENABLE_DOMAIN_SIMULATOR=true`
4. **Update Supabase Auth Redirect URLs** (Supabase Dashboard → Authentication → URL Configuration):
   - Site URL: `https://www.javedelectronics.in`
   - Additional Redirect URLs:
     - `https://www.javedelectronics.in/**`
     - `https://admin.javedelectronics.in/**`
     - `https://warehouse.javedelectronics.in/**`
     - `https://store.javedelectronics.in/**`
     - `https://rider.javedelectronics.in/**`
     - `https://ops.javedelectronics.in/**`
     - `https://finance.javedelectronics.in/**`
5. **Apply Optional Additive SQL Migration** (if persisting custom domains in PostgreSQL):
   - Run `supabase/migrations/20261214000000_multi_domain_routing.sql` in Supabase SQL Editor.

---

## 5. Testing Checklist

### Automated Backend & Routing Verification
Run the isolated E2E verification script:
```bash
npx tsx scripts/multi-domain-routing-e2e.test.ts
```

### Manual Pre-Launch Checklist
- [ ] `https://javedelectronics.in` redirects permanently (`301`) to `https://www.javedelectronics.in`.
- [ ] `https://www.javedelectronics.in` loads Customer Storefront with full shopping, cart, and checkout flow.
- [ ] Visiting `admin`, `warehouse`, `store`, `rider`, `ops`, or `finance` while signed out displays the **Operational Login Gate** (and Packer OTP login option on `warehouse.javedelectronics.in`).
- [ ] Signing in as a Delivery Rider on `finance.javedelectronics.in` displays **Access Denied** with a safe redirect button to `rider.javedelectronics.in`, and backend finance APIs return `403`.
- [ ] Signing in as Super Admin on `admin.javedelectronics.in` preserves the server session cookie when switching to `finance.javedelectronics.in` or `warehouse.javedelectronics.in`.
- [ ] Visiting an unregistered domain (or previewing `?__domain=unknown.javedelectronics.in` in dev) returns **HTTP 404** and renders `DomainUnknown404Page`.
- [ ] Adding a custom domain in **Admin → Security & settings → System & compliance → Domain routing** immediately routes requests for that hostname to its assigned module.

---

## 6. Rollback Instructions

If you ever need to revert to single-domain routing with zero data loss:

1. **Instant Environment Rollback (No Code Deploy Required)**:
   - In Vercel → Settings → Domains, redirect operational subdomains back to `www.javedelectronics.in` or remove custom subdomains.
   - Set `COOKIE_DOMAIN=` (empty) and `APP_ENV=development` if reverting to unified single-host preview mode.
2. **Code Rollback**:
   - Revert to the previous Git commit / Vercel production deployment via **Vercel Dashboard → Deployments → Promote Previous Deployment to Production** (instant atomic rollback).
3. **Database Rollback (Optional)**:
   - No existing tables or RLS policies were modified. If you applied `20261214000000_multi_domain_routing.sql` and want to remove it:
     ```sql
     DROP TABLE IF EXISTS public.domain_routing_configs;
     ```
