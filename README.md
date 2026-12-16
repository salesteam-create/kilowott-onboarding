# Kilowott Client Onboarding

One place where a new client completes everything we need to start: invoicing details, contract review with clause-level comments, commercials and milestones, third-party cost approvals, AI usage estimates and caps, access to their accounts, brand context, contacts and kickoff. The Kilowott team tracks it all from an admin dashboard.

See `SPEC.md` for the product logic.

## How it works

- **Team accounts**: each person signs in with their own email and password. The first visit asks for the one-time setup key (the `ADMIN_PASSWORD` secret) to create the owner account. Owners and admins invite people from **Team** (invite links, valid 7 days), change roles, reset passwords and deactivate accounts. Roles: owner, admin (manage team + settings), team member (run onboardings). Each onboarding has an account manager, and the dashboard filters by person.
- **AI from proposals**: upload a proposal PDF (or paste text) under **New onboarding**. Claude (Opus 5.5) returns a summary, services, scope, fee, milestones, recommended accesses with reasons, third-party and AI costs, questions to ask the client, and internal watch-outs. You review and tick what to keep, then create. The brief stays internal (never sent to the client API) and the client questions can be copied as an email. Each person can connect their own Claude API key (My profile) or use a team key (Agency settings). Keys are AES-GCM encrypted at rest.
- **Admin** (`/admin`): create an onboarding, pick services (SEO, Ads, Social, Website, Shopify, HubSpot, AI). Each service switches on its own access checklist and cost lines. Edit scope, milestones, costs, AI estimates, contract clauses in the **Setup** tab, then copy the client link.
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

Apply the schema to a new database with `npm run db:init`, then each file in `migrations/` in order (`npx wrangler d1 execute kilowott-onboarding --remote --file=migrations/002_team_ai.sql`).

Secrets: `ADMIN_PASSWORD` (one-time setup key for the owner account) and `ENCRYPTION_KEY` (signs sessions and encrypts stored Claude keys; do not change it once set, or stored keys and sessions become invalid). Local dev reads them from `.dev.vars`; set `ANTHROPIC_BASE_URL` there to point at a mock.

## Security notes

- Clients never type passwords: access is granted through invites, partner access and collaborator requests. A password manager is recommended for exceptions.
- Client links are long random tokens; admins can reset a link from the Overview tab.
- Passwords are PBKDF2-SHA256 hashed (100k iterations). Sessions are HMAC-signed, HttpOnly cookies.
- Claude API keys are encrypted with AES-GCM; the browser never receives them back.
