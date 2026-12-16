# Kilowott Client Onboarding

One place where a new client completes everything we need to start: invoicing details, contract review (full MSA, SOW and other agreements, commented section by section), commercials and milestones, third-party cost approvals, AI usage estimates and caps, access to their accounts, brand context, contacts and kickoff. The Kilowott team tracks it all from an admin dashboard.

See `SPEC.md` for the product logic.

## How it works

- **Team accounts**: each person signs in with their own email and password. The first visit asks for the one-time setup key (the `ADMIN_PASSWORD` secret) to create the owner account. Owners and admins invite people from **Team** (invite links, valid 7 days), change roles, reset passwords and deactivate accounts. Roles: owner, admin (manage team + settings), team member (run onboardings). Each onboarding has an account manager, and the dashboard filters by person.
- **Admin** (`/admin`): create an onboarding, pick services (SEO, Ads, Social, Website, Shopify, HubSpot, AI). Each service switches on its own access checklist and cost lines. Edit scope, milestones, costs and AI estimates in the **Setup** tab, choose and prepare the contract documents in the **Contract** tab, then copy the client link.
- **Client** (`/o/<token>`): private link, 10 guided steps, autosaves, works on mobile.
- Admin verifies each access item, replies to and resolves contract comments, sees cost decisions, and can copy a pre-filled finance email draft.

- **Claude connector (optional, recommended)**: the portal is also a remote MCP server at `/mcp`. Team members add it as a custom connector in their own Claude account (Team plan: an owner adds it once under Organization settings > Connectors; Pro/Max: Customize > Connectors > Add custom connector). Then they drop a proposal into Claude and ask it to set up the onboarding. Claude does the reading on their own plan and calls the portal's tools to create a draft. No API keys. Tools: `get_onboarding_playbook`, `list_onboardings`, `get_onboarding`, `create_onboarding`, `update_onboarding_brief`, `add_access_items`. Claude cannot send anything to clients, change statuses or delete. Contact and invoicing values are not returned to Claude. Sign-in is OAuth 2.1 (PKCE, dynamic client registration limited to Claude's callback URLs, rotating refresh tokens); members can disconnect on the Claude connector page, and deactivating a member revokes their tokens.
- **Contract library** (`/admin/contracts`): versioned master templates for the MSA, SOW, NDA, DPA and Partnership Agreement. The source text lives in `contracts/*.md` (taken word for word from the December 2026 client contracts, client details replaced with `{{placeholders}}`) and seeds the database on first use; after that admins publish new versions in the portal with a note on what changed. New onboardings copy the latest MSA + SOW by default; the team adds NDA, DPA or Partnership when needed. Each client gets its own copy: client details fill in from the Company step, the team fills the rest under **Contract details** or edits the text for that client only. Clients read the full documents, comment per section, and mark each document as agreed; any later edit by the team asks them to agree again. No e-signing yet. To change the seed text, edit `contracts/*.md` (`npm run build` regenerates `shared/contractSeeds.js`); `node scripts/build-contracts.mjs --html <dir>` writes Google Docs-ready HTML.
- **Client activity alerts**: a bell in the sidebar lists client actions (comments, agreements, access granted, cost decisions, company details completed, submission), with an unread count per team member and a "Mine only" filter. In-app only; no email yet.
- **Credential warning**: if a client types something that looks like a password or API key (access fields, comments, brand notes), the portal warns them. Access fields refuse to save it, and the server drops it too.
- **Google sign-in**: the button on the login page is a placeholder until the portal is approved. Email and password sign-in is live.

## Hosting

- **Cloudflare (current)**: `npm run deploy`. Database is D1; apply new files in `migrations/` with `wrangler d1 execute kilowott-onboarding --remote --file=...`.
- **Railway (ready)**: `Dockerfile` and `railway.json` are included. `server/node.js` runs the same app on Node with a SQLite file. Create a service from the repo, add a volume mounted at `/data`, and set `ADMIN_PASSWORD`, `ENCRYPTION_KEY` and (optionally) `PUBLIC_URL`. The schema is created on first start. Moving data from Cloudflare is a one-off export/import of the D1 tables.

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

Secrets: `ADMIN_PASSWORD` (one-time setup key for the owner account) and `ENCRYPTION_KEY` (signs sessions and consent forms; changing it signs everyone out). Local dev reads them from `.dev.vars`.

## Security notes

- Clients never type passwords: access is granted through invites, partner access and collaborator requests. A password manager is recommended for exceptions.
- Client links are long random tokens; admins can reset a link from the Overview tab.
- Passwords are PBKDF2-SHA256 hashed (100k iterations). Sessions are HMAC-signed, HttpOnly cookies.
- Connector tokens are stored only as SHA-256 hashes; authorization codes are single use and expire after 10 minutes.
