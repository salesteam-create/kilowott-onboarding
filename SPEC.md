# Kilowott Client Onboarding Tool: Spec (v1)

One place where a new client completes everything we need to start work, and where the Kilowott team tracks it.

## Two views, one dataset

- **Client portal**: private magic link, guided step by step, progress saved, only relevant steps shown.
- **Kilowott admin**: create an onboarding, pick service modules, pre-fill from the proposal, review submissions, verify accesses, see blockers across all clients.

## Service modules

Ticked when an onboarding is created. Each module adds its own access items, questions and cost lines. Shared items (domain, GA4, GSC, GTM, CMS) are asked once even if several modules need them.

Modules: SEO, Paid Ads, Social Media, Website Build, E-commerce (Shopify), HubSpot/CRM, AI and Automation.

## Client stages

1. **Welcome and engagement overview**: scope (pre-filled from proposal), team, timeline, ways of working (remote: Meet/Zoom, Slack, email).
2. **Company and invoicing details**: company name, address, tax/GST no., billing email, PO requirement, secondary contact email, signatory name, designation, email, address.
3. **Contract review**: SOW/MSA/NDA/DPA shown clause by clause. Client can comment, question or propose a change on any clause. Threaded replies from Kilowott, each thread resolved. No e-signing in v1 (link out to e-sign tool when ready).
4. **Commercials and milestones**: milestone schedule, why milestones are structured this way, payment terms, late payment policy, standard footnotes. Client acknowledges.
5. **Third-party costs and approvals**: each recommended tool/hosting/CMS as a line item (purpose, cost, billing cycle, who pays vendor, account owner). Approve / decline / ask per line.
6. **AI tool usage costs**: tools used, what each is used for, estimated monthly range (low / expected / high), billing method, monthly cap and alert threshold. Clearly marked as an estimate that is reviewed monthly. Client approves the cap.
7. **Access and accounts**: per-module checklist, step-by-step grant instructions per item. Status: Requested, Client marked done, Verified by Kilowott, Issue. No passwords stored; delegated access only, password-manager share for exceptions.
8. **Brand, assets and business context**: logos, guidelines, fonts, imagery, tone, competitors, audience, goals/KPIs, past reports.
9. **Stakeholders and communication**: approvers, day-to-day contact, escalation contact, channel preference.
10. **Kickoff**: book call, review summary, confirm.

## Access checklists

| Module | Items |
|---|---|
| Common | Domain registrar, DNS, GA4, GTM, Search Console, Google Business Profile, CMS admin |
| SEO | GA4, GSC, GTM, CMS editor/admin, GBP, Bing Webmaster, existing SEO tools, past reports |
| Paid Ads | Google Ads (MCC link), Meta Business Manager partner access (ad account, pixel/dataset, page, Instagram), LinkedIn Campaign Manager, TikTok/Microsoft Ads, Merchant Center, conversion definitions, billing confirmation |
| Social | Meta Business Suite, LinkedIn page admin, X, YouTube, scheduler, approval workflow |
| Website Build | Registrar, DNS, current hosting, current CMS, content inventory, sitemap, form destinations, email DNS (SPF/DKIM), legal pages |
| E-commerce (Shopify) | Collaborator request, apps list, payments and shipping setup, product export, Merchant Center, Meta catalogue, domain/DNS |
| HubSpot/CRM | Super admin or scoped user, properties and pipelines, integrations, sending domain |
| AI and Automation | Client-owned API accounts and keys, usage caps, data-handling sign-off, systems to connect |

## Admin features (v1)

- Create onboarding, select modules, pre-fill scope, contract, milestones, costs, AI estimates.
- Per-client and all-client status board: % complete, blocked, overdue.
- Reply to and resolve contract threads; verify access items.

## Team & AI (v1.1)

- Individual accounts with roles (owner, admin, member), invite links, account manager per onboarding, dashboard filter per person.
- Claude-powered setup from a proposal: summary, services, scope, fee, milestones, accesses with reasons, costs, AI cost estimates, client questions, internal watch-outs. Human review before anything is created. (Replaced in v1.2 by the Claude connector.)

## Claude connector (v1.2)
- API keys removed. AI help comes from each member's own Claude account through a custom connector (remote MCP + OAuth) pointing at the portal.
- Optional and recommended: dashboard tip (dismissable), Claude connector page with setup steps for Team and personal plans, connection status and disconnect.
- Google Workspace sign-in shown as a placeholder; real SSO after approval.
- Runs on Cloudflare today; Docker/Railway entry point included for the move.

## Later (v2)

- HubSpot deal pull, auto-drafted finance and delivery emails, Zoho Project creation.
- Automated reminders, offboarding / access revocation checklist, e-sign integration.

## Open items

- Hosting choice (Cloudflare vs Railway vs Vercel).
- Branding reference screenshot.
- AI cost structure from recent proposals (Aslan, Mangalore) to model the AI usage section.


## Contracts, alerts and credential warning (v1.3)

- Templates: table `contract_templates` (type, title, entity, version, body, notes, created_by). Latest version per type is current. Seeded from `contracts/*.md` via `shared/contractSeeds.js` when the table is empty. Entities: India (Kilowott Agency Private Limited, Caleb Fernandez, Director) for MSA, SOW, NDA, DPA; Norway (Kilowott AS, Judah Ben Fernandez, Byråleder) for the Partnership Agreement.
- Template format: `## Heading` = commentable section; `1.2 text` clause; `- text` bullet; `| a | b |` table; `[[signatures]]`; `{{key}}` or `{{key|default}}` placeholders. Placeholder catalogue and rendering in `shared/contracts.js`.
- Per onboarding: `config.contracts[] = {id, type, title, entity, templateId, version, body, vars, effectiveDate, addedAt, updatedAt, edited}`. Values resolve as: team value for this client > value from the onboarding (company details, scope, fee, milestones) > template default > highlighted as "to be confirmed".
- Comments use `clause_id = "<docId>:<sectionId>"` with the existing thread resolve flow. Agreement: `data.contract.agreed[docId] = {at, name}`; valid only if later than the document's `updatedAt`. Contract step is done when every document is agreed and no thread is open. Onboardings created before v1.3 keep the old clause view.
- API: `GET /api/admin/templates`, `GET /api/admin/templates/:type/versions`, `GET /api/admin/templates/version/:id`, `POST /api/admin/templates/:type` (admins), `POST|PUT|DELETE /api/admin/onboardings/:id/contracts[/:doc]`, `POST /api/c/:token/contracts/:doc/agree`.
- Alerts: client actions are written to `activity` with actor `client`; `GET /api/admin/notifications` returns the latest 60 with unread state from `users.notif_seen_at`; `POST /api/admin/notifications/seen`.
- Credential warning: `looksLikeSecret()` in `shared/catalog.js`, used in the client UI and in the access save route.
- Claude connector: `create_onboarding` accepts `contracts` (default msa + sow); `get_onboarding` returns contract documents and agreement state, and labels discussions by document and section.
