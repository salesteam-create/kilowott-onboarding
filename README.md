# Kilowott Client Onboarding

One place where a new client completes everything we need to start: invoicing details, contract review with clause-level comments, commercials and milestones, third-party cost approvals, AI usage estimates and caps, access to their accounts, brand context, contacts and kickoff. The Kilowott team tracks it all from an admin dashboard.

See `SPEC.md` for the product logic.

## How it works

- **Admin** (`/admin`): sign in with the team password, create an onboarding, pick services (SEO, Ads, Social, Website, Shopify, HubSpot, AI). Each service switches on its own access checklist and cost lines. Edit scope, milestones, costs, AI estimates, contract clauses in the **Setup** tab, then copy the client link.
- **Client** (`/o/<token>`): private link, 10 guided steps, autosaves, works on mobile.
- Admin verifies each access item, replies to and resolves contract comments, sees cost decisions, and can copy a pre-filled finance email draft.

## Stack

- React + Vite frontend (`src/`), shared logic (`shared/`), Hono API on Cloudflare Workers (`worker/`), Cloudflare D1 (SQLite) database (`schema.sql`).
- The frontend is embedded into the Worker at build time (`scripts/embed-assets.mjs`), so deploy is a single upload.
- Portable: Hono runs on Node too, so this can move to Railway or Vercel later (swap D1 for SQLite/Postgres).

## Commands

```bash
npm install
npm run build          # build frontend + embed into worker
npx wrangler dev       # local dev at http://localhost:8787 (needs .dev.vars with ADMIN_PASSWORD=...)
npm run deploy         # build + deploy to Cloudflare
npx wrangler secret put ADMIN_PASSWORD   # change the team password
```

Apply the schema to a new database with `npm run db:init`.

## Security notes

- Clients never type passwords: access is granted through invites, partner access and collaborator requests. A password manager is recommended for exceptions.
- Client links are long random tokens; admins can reset a link from the Overview tab.
- Admin session is an HMAC-signed, HttpOnly cookie.
