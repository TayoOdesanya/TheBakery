# The Bakery

Next.js / TypeScript bakery application. The default development setup runs entirely on your computer: native PostgreSQL, local files, captured messages and a development-only login simulator. No containers, Supabase account or cloud resources are needed.

## Run locally without containers

Start your existing PostgreSQL Windows service, then open PowerShell:

```powershell
cd C:\Dev\TheBakery\TheBakery
npm install
npm run local:setup
npm run dev
```

Open **http://127.0.0.1:3000**. Use that exact address consistently. Keep only one website server running on port 3000.

Setup creates a separate **bakery_local** database, applies the application migrations and adds sample products plus test accounts. It never resets the old backend database. It reuses the existing local PostgreSQL connection from `backend/.env` if needed, without printing credentials, and writes the new local configuration to ignored `.env.local`. Rerunning setup preserves existing local products, orders and account statuses.

If using a different local PostgreSQL installation, supply `LOCAL_DATABASE_URL` in `.env.local` or your shell before setup. The connection must point to localhost. Setup needs permission to create the dedicated database and the three `bakery_local_*` non-login roles. PostgreSQL 16 or 17 is suitable. npm scripts use the included project-local Node.js 22 runtime.

In a second PowerShell terminal:

```powershell
cd C:\Dev\TheBakery\TheBakery
npm run worker:watch
```

This releases expired reservations and captures order notifications in the local inbox. For a one-off run use `npm run worker`.

## Test accounts and inbox

| Purpose | Address / account |
| --- | --- |
| Website | http://127.0.0.1:3000 |
| Customer email | `customer@bakery.test` |
| Staff email | `admin@bakery.test` |
| Captured messages and codes | http://127.0.0.1:3000/dev/inbox |
| Staff portal | http://127.0.0.1:3000/admin |

Request a six-digit sign-in code and retrieve it from the development inbox. Codes expire after five minutes and are single-use, with resend cooldowns and attempt limits. Staff then generate and enter a separate captured staff test code. This is a **simulation of the second-factor flow, not real MFA**. Real Supabase authenticator MFA remains the intended production path.

The inbox is intentionally visible for local testing. Do not use real customer information. Development services reject non-loopback hosts, hosted database URLs and production mode. **Use `npm run dev`, not `npm start`, for the container-free simulator.**

## Ordering and payments

Seed products have stock for the next 30 days. Test delivery areas are **SW1, SE1 and E1**, with a GBP 15 minimum subtotal, GBP 3.50 delivery, one-day lead time, 16:00 London cutoff and 30-minute stock reservation. Change these rules in the staff portal. Dates without stock are unavailable. These are test defaults, not agreed production business rules.

After placing an order, choose **Continue to test payment**. Test exact, failed, underpaid and overpaid outcomes. No real cryptocurrency is sent or received. Returning from checkout never confirms payment. Payment exceptions remain blocked for staff review. Recording a refund request decision does not transfer funds.

Product uploads are stored in ignored `.local/uploads`. All messages are captured in the local database; the local worker does not connect to Gmail, SES or any external SMTP service.

## Checks

```powershell
npm run db:status
npm run typecheck
npm test
npm run test:local
npx playwright install chromium
npm run test:e2e
```

- `npm test`: isolated embedded PostgreSQL checks for SQL functions/RLS plus validation, callback signatures, retry behaviour and development-mode restrictions.
- `npm run test:local`: native PostgreSQL checks, including reservations from separate concurrent connections, RLS and payment transitions. Uses temporary records and cleans them up.
- `npm run test:e2e`: desktop/mobile browsing and the complete local customer/staff flow. Creates temporary accounts, orders, products and an uploaded image, then removes them. Run against this dedicated development database.
- `npm run format:check`: source formatting check.

`npm run build` validates the production application. The local auth/inbox/storage simulator deliberately refuses to serve in production mode. Cloud deployment remains a separate preparation step, not an outcome of building.

## Supabase path retained for later

Supabase SDK/RPC support and versioned SQL migrations remain in the repository. To use hosted Supabase later, change `BAKERY_RUNTIME`/`NEXT_PUBLIC_BAKERY_RUNTIME` to `supabase` and configure the Supabase keys. Local simulator accounts and sessions are not production Supabase identities. No cloud project is created by this app.

The optional old container-based commands have explicit `supabase:*` names. They are not required for this local setup. SMTP settings remain provider-independent for controlled pre-production Gmail tests and later SES. Hosted Supabase Auth custom SMTP must be configured separately from application SMTP variables.

Live cryptocurrency integration, real refunds, production email, Lightsail/Caddy deployment, backups/disaster recovery and final business/privacy policies remain deferred. The previous Express/React app is preserved in `backend/` and `frontend/`; `npm run legacy:start` starts it on port 3001.
