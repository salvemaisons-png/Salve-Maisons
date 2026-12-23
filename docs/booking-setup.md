# Booking system setup

The Supabase project is client-owned and is hosted in the Europe region. Keep ownership and billing with the client.

## Database foundation

1. In the Supabase project, open **SQL Editor** and run the files in `supabase/migrations` in timestamp order.
2. The migrations create private booking and admin credential tables, add support for listed prices that need confirmation, and prevent submitted customer, service, price, and appointment details from being edited. Payment references and booking workflow status remain updateable. Row-level security is enabled and browser roles have no table access. Do not weaken these rules; access goes through trusted server-side Vercel Functions.

## Environment variables

Add the project URL and public anon/publishable key to Vercel for the frontend. These values are public by design, but should still be configured on the client's project. Add the Supabase service-role key and Bachs API/webhook secrets only to server-side Vercel Functions. Never use a `VITE_` prefix for secrets, commit real credentials, or paste them into chat.

For the password-only admin, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel. Run `node scripts/hash-admin-password.mjs` in an interactive terminal to securely create the initial password hash, then put the printed `ADMIN_PASSWORD_HASH` in Vercel. Create a separate random `ADMIN_SESSION_SECRET` of at least 32 characters. Keep all three values server-side. The first successful login stores the hash in Supabase's private admin credentials table; password changes from `/admin` update that hash. Five failed logins trigger a 15-minute lockout. The admin page is standalone at `/admin`, outside the public site layout.

The public booking form saves requests through a server-side function and offers a Bachs-hosted checkout for fixed-price items. Custom quotes cannot be paid until the team confirms an amount. A booking is marked paid only after the server verifies Bachs' signed `checkout.completed` webhook.

The admin **Payments** tab lists payment state, Bachs checkout/payment references, verified paid totals and pending amounts. It refreshes every 15 seconds. Admin actions can confirm only webhook-verified paid bookings; completing a visit requires a confirmed booking.

## Safe local payment development

1. Keep localhost separate from the live website. Local booking submissions write to Supabase, so use a development Supabase project (or local Supabase instance) and run all migrations there. Do not use the production `SUPABASE_URL` or service-role key for checkout tests; the test bookings and paid statuses would appear in the live admin.
2. In Bachs, switch to **Sandbox** and create a sandbox secret key with `payments:read` and `payments:write`. In the ignored `.env.local`, use that key and set `BACHS_API_URL=https://sandbox-api.bachs.io`. The code defaults to sandbox when no API URL is supplied.
3. Install and pair the Bachs CLI with sandbox: `npm install -g @bachs/cli`, then `bachs login --sandbox`.
4. Run `npm run dev` and keep it running. In another terminal, run `bachs listen --forward-to localhost:8080/api/webhooks/bachs --events checkout.completed`. Put the signing secret printed by the CLI in local `BACHS_WEBHOOK_SECRET`, then restart the dev server.
5. Submit a test booking and use Bachs sandbox checkout. Confirm the CLI receives `checkout.completed` and the development booking moves to `paid`. Sandbox transactions are simulated and do not move real money.

## Production payment environment

Only after the sandbox flow works, configure the Vercel **Production** environment with `BACHS_API_URL=https://api.bachs.io`, the live `BACHS_API_KEY`, and the live webhook signing secret from the production Bachs webhook endpoint. Register `https://<production-domain>/api/webhooks/bachs` in the live Bachs Developer Portal for `checkout.completed`, then redeploy. Never reuse the sandbox key or webhook secret in Production, or the live values in local development. Keep all Bachs credentials server-side and do not use a `VITE_` prefix.
