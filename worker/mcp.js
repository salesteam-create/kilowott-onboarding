// Remote MCP server (Streamable HTTP, JSON responses) so team members can use
// the portal from their own Claude account as a custom connector.
// Claude does the reading and reasoning on the member's plan; these tools only
// read and write portal data as that member.
import {
  MODULES, ACCESS_ITEMS, MILESTONE_TEMPLATES, COST_TEMPLATES, AI_TEMPLATES, AI_BILLING_OPTIONS, COMPANY_FIELDS,
  buildConfig, rid, accessItemsFor,
} from '../shared/catalog.js';
import { computeSteps, accessSummary, openThreads, isAgreed } from '../shared/progress.js';
import { latestTemplates, docFromTemplate, threadLabel } from './contractsLib.js';
import { userFromBearer, baseUrl } from './oauth.js';

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const SERVER_INFO = { name: 'kilowott-onboarding', title: 'Kilowott Onboarding', version: '1.2.0' };
const INSTRUCTIONS = `Kilowott's client onboarding portal. Use it when a Kilowott team member wants to set up or check a client onboarding.
To set up an onboarding from a proposal: read the proposal the user shared, call get_onboarding_playbook for the valid service and access ids, then call create_onboarding with what the proposal actually says. Never invent fees, prices or dates; leave them empty when the proposal does not state them.
Onboardings are created as drafts for the team to review in the portal. Nothing is sent to the client by these tools.
Client-facing text (scope, questions) must be plain, professional English with no em dashes.`;

const s = { type: 'string' };
const arr = (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) });
const MODULE_IDS = MODULES.map((m) => m.id);
const ACCESS_IDS = ACCESS_ITEMS.map((a) => a.id);
const BRIEF_PROPS = {
  summary: { type: 'string', description: 'Internal 2 to 4 sentence summary of the deal for the Kilowott team.' },
  clientQuestions: arr(s, 'Specific questions to ask the client before kickoff (missing info, decisions, dependencies).'),
  internalNotes: arr(s, 'Risks, dependencies or watch-outs for the Kilowott team.'),
  contractFlags: arr(s, 'Points where the standard contract terms may need adjusting for this deal.'),
};
const CUSTOM_ACCESS = { type: 'object', required: ['label', 'reason'], properties: { label: s, reason: s, steps: arr(s, 'Steps the client follows to grant it.') } };

const TOOLS = [
  {
    name: 'get_onboarding_playbook',
    title: 'Get the onboarding playbook',
    description: 'Returns the services, the standard access checklist (with ids), default milestones, typical third-party and AI costs, and the client invoicing fields. Call this before create_onboarding or add_access_items so you use valid ids.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_onboardings',
    title: 'List onboardings',
    description: 'Lists client onboardings with status and progress. Filter by text (client or project), status, or only the ones you own.',
    inputSchema: { type: 'object', properties: {
      search: { type: 'string', description: 'Matches client or project name.' },
      status: { type: 'string', enum: ['draft', 'sent', 'in_progress', 'submitted', 'complete', 'archived'] },
      mine: { type: 'boolean', description: 'Only onboardings where you are the account manager.' },
      limit: { type: 'integer', minimum: 1, maximum: 100 },
    } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_onboarding',
    title: 'Get an onboarding',
    description: 'Full status of one onboarding: scope, fees, milestones, cost approvals, access checklist with statuses, open contract discussions, what the client still has to do, and the internal brief. Personal contact details stay in the portal and are not returned.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'Onboarding id from list_onboardings.' } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'create_onboarding',
    title: 'Create an onboarding from a proposal',
    description: 'Creates a DRAFT onboarding pre-filled from a proposal, owned by you. Use facts from the proposal only. The team reviews it in the portal before sending the client link. Returns the portal link.',
    inputSchema: {
      type: 'object',
      required: ['clientName', 'projectName', 'modules'],
      properties: {
        clientName: s,
        projectName: { type: 'string', description: 'Short project name, e.g. "Shopify rebuild + SEO".' },
        modules: arr({ type: 'string', enum: MODULE_IDS }, 'Services in scope.'),
        engagement: { type: 'string', enum: ['project', 'retainer'] },
        currency: { type: 'string', description: 'ISO code, e.g. USD, EUR, GBP, INR.' },
        totalFee: { type: 'string', description: 'Total fee (monthly fee for retainers), digits only. Empty if not stated.' },
        contracts: { type: 'array', items: { type: 'string', enum: ['msa', 'sow', 'nda', 'dpa', 'partnership'] }, description: 'Contract documents to send for review. Default msa + sow. Add dpa when Kilowott will process personal data for an EU/EEA client, nda only if requested, partnership only for equity deals.' },
        scope: arr(s, 'Scope of work as short client-facing bullet points.'),
        timeline: s,
        milestones: arr({ type: 'object', required: ['name'], properties: { name: s, percent: { type: 'string', description: 'Digits, or empty.' }, trigger: { type: 'string', description: 'When it is invoiced.' } } }, 'Invoicing milestones from the proposal. Omit to use the Kilowott defaults.'),
        thirdPartyCosts: arr({ type: 'object', required: ['name'], properties: { name: s, purpose: s, amount: { type: 'string', description: 'Digits only if stated. Never invent prices.' }, cycle: { type: 'string', enum: ['monthly', 'annual', 'one-time', 'usage-based'] } } }),
        aiCosts: { type: 'object', description: 'Only if the work includes AI tools or token usage.', properties: {
          lines: arr({ type: 'object', required: ['tool', 'useCase'], properties: { tool: s, useCase: s, low: s, expected: s, high: s } }, 'Monthly estimates, digits only, empty where unknown.'),
          suggestedCap: { type: 'string', description: 'Monthly cap, digits only, or empty.' },
        } },
        access: arr({ type: 'object', required: ['id'], properties: { id: { type: 'string', enum: ACCESS_IDS }, reason: s } }, 'Accesses from the standard checklist that this work needs, with a one-line reason.'),
        customAccess: arr(CUSTOM_ACCESS, 'Accesses not in the standard checklist (e.g. an ERP or booking system).'),
        ...BRIEF_PROPS,
        sourceDocument: { type: 'string', description: 'File name or title of the proposal you read.' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'update_onboarding_brief',
    title: 'Update the internal brief',
    description: 'Updates the internal AI brief on an onboarding (summary, client questions, team notes, contract flags). Internal only; the client never sees it. Lists are appended unless replace is true.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: s, ...BRIEF_PROPS, replace: { type: 'boolean', description: 'Replace the lists instead of appending.' } } },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: 'add_access_items',
    title: 'Add access items',
    description: 'Adds access items to an onboarding checklist. The client sees these on their access step, so only add what the work needs.',
    inputSchema: { type: 'object', required: ['id'], properties: {
      id: s,
      access: arr({ type: 'object', required: ['id'], properties: { id: { type: 'string', enum: ACCESS_IDS }, reason: s } }),
      customAccess: arr(CUSTOM_ACCESS),
    } },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];

// ---------- helpers ----------
const now = () => new Date().toISOString();
const list = (v, max = 50, len = 1000) => (Array.isArray(v) ? v : []).map((x) => String(x ?? '').trim().slice(0, len)).filter(Boolean).slice(0, max);
const digits = (v) => String(v ?? '').replace(/[^0-9.]/g, '').slice(0, 20);
const str = (v, len = 500) => String(v ?? '').trim().slice(0, len);
const CURRENCY = /^[A-Z]{3}$/;
class ToolError extends Error {}
const parseOb = (row) => row && { ...row, config: JSON.parse(row.config), data: JSON.parse(row.data || '{}') };

function customItems(items) {
  return (Array.isArray(items) ? items : []).slice(0, 20).map((c) => ({
    id: `custom_${rid(6)}`, group: 'Other', label: str(c.label, 120), method: 'info', why: str(c.reason, 600), ask: 'Details', steps: list(c.steps, 10, 400),
  })).filter((c) => c.label);
}

async function getOb(db, id) {
  const ob = parseOb(await db.prepare('SELECT * FROM onboardings WHERE id = ?').bind(str(id, 40)).first());
  if (!ob) throw new ToolError(`No onboarding with id "${id}". Use list_onboardings to find it.`);
  return ob;
}
async function logActivity(db, id, actorName, message) {
  await db.prepare('INSERT INTO activity (id, onboarding_id, actor, message, created_at) VALUES (?,?,?,?,?)').bind(rid(12), id, actorName, message, now()).run();
}
const brief = (ob) => (ob.config.internal && ob.config.internal.aiBrief) || null;

// ---------- tool handlers ----------
const HANDLERS = {
  async get_onboarding_playbook() {
    return {
      services: MODULES,
      accessChecklist: ACCESS_ITEMS.map((a) => ({ id: a.id, label: a.label, group: a.group, services: a.modules, why: a.why })),
      defaultMilestones: MILESTONE_TEMPLATES,
      typicalThirdPartyCosts: COST_TEMPLATES,
      typicalAiCostLines: AI_TEMPLATES.map((l) => ({ tool: l.tool, useCase: l.useCase })),
      aiBillingOptions: AI_BILLING_OPTIONS,
      clientInvoicingFields: COMPANY_FIELDS.map((f) => f.label),
      notes: [
        'Pick only the accesses the work needs and give a one-line reason for each.',
        'Shared items (GA4, Search Console, DNS) are listed once even when several services use them.',
        'Leave fees, prices and dates empty when the proposal does not state them.',
      ],
    };
  },

  async list_onboardings({ db, user }, a) {
    const rows = (await db.prepare('SELECT o.*, u.name AS owner_name FROM onboardings o LEFT JOIN users u ON u.id = o.owner_id ORDER BY o.updated_at DESC').all()).results.map(parseOb);
    const comments = (await db.prepare('SELECT onboarding_id, clause_id FROM comments').all()).results;
    const q = str(a.search).toLowerCase();
    const out = rows
      .filter((r) => (a.status ? r.status === a.status : r.status !== 'archived'))
      .filter((r) => !a.mine || r.owner_id === user.id)
      .filter((r) => !q || `${r.client_name} ${r.project_name}`.toLowerCase().includes(q))
      .slice(0, Math.min(Number(a.limit) || 25, 100))
      .map((r) => {
        const cm = comments.filter((x) => x.onboarding_id === r.id);
        const p = computeSteps(r.config, r.data, cm);
        const acc = accessSummary(r.config, r.data);
        return {
          id: r.id, client: r.client_name, project: r.project_name, status: r.status, accountManager: r.owner_name || null,
          services: r.config.modules, progress: `${p.percent}% (${p.doneCount}/${p.total} steps)`,
          access: `${acc.verified}/${acc.total} verified, ${acc.clientDone} to verify, ${acc.issue} with issues`,
          openContractThreads: openThreads(r.config, r.data, cm).length, updatedAt: r.updated_at,
        };
      });
    return { count: out.length, onboardings: out };
  },

  async get_onboarding({ db, base }, a) {
    const ob = await getOb(db, a.id);
    const comments = (await db.prepare('SELECT * FROM comments WHERE onboarding_id = ? ORDER BY created_at').bind(ob.id).all()).results;
    const owner = ob.owner_id && await db.prepare('SELECT name FROM users WHERE id = ?').bind(ob.owner_id).first();
    const { config: c, data: d } = ob;
    const prog = computeSteps(c, d, comments);
    const st = d.access || {};
    const decisions = d.costs || {};
    const open = openThreads(c, d, comments);
    const company = d.company || {};
    return {
      id: ob.id, client: ob.client_name, project: ob.project_name, status: ob.status, accountManager: owner ? owner.name : null,
      links: { portal: `${base}/admin/o/${ob.id}`, client: ob.status === 'draft' ? 'Not shared yet. Review the draft in the portal, then send the client link from there.' : `${base}/o/${ob.token}` },
      services: c.modules, engagement: c.engagement, currency: c.currency, totalFee: c.totalFee || null, timeline: c.timeline || null,
      scope: c.scope || '',
      milestones: (c.milestones || []).map((m) => ({ name: m.name, percent: m.percent, trigger: m.trigger })),
      progress: { percent: prog.percent, steps: prog.steps.map((x) => ({ step: x.label, done: x.done, detail: x.detail || undefined })) },
      clientStillToDo: prog.steps.filter((x) => !x.done).map((x) => x.label),
      thirdPartyCosts: (c.costs || []).map((l) => ({ name: l.name, amount: l.amount || null, cycle: l.cycle, clientDecision: (decisions[l.id] && decisions[l.id].decision) || 'pending' })),
      aiCosts: c.ai && c.ai.enabled ? { lines: c.ai.lines.map((l) => ({ tool: l.tool, useCase: l.useCase, low: l.low, expected: l.expected, high: l.high })), cap: c.ai.cap || null, approvedByClient: !!(d.ai && d.ai.approved) } : null,
      access: accessItemsFor(c).map((i) => ({ id: i.id, label: i.label, group: i.group, status: (st[i.id] && st[i.id].status) || 'pending' })),
      openContractDiscussions: open.map((cid) => {
        const thread = comments.filter((x) => x.clause_id === cid);
        const last = thread[thread.length - 1];
        return { clause: threadLabel(c, cid), comments: thread.length, lastFrom: last.author === 'client' ? 'client' : 'Kilowott', lastComment: last.body.slice(0, 600) };
      }),
      contractDocuments: (c.contracts || []).map((x) => ({ document: x.title, templateVersion: x.version, editedForClient: !!x.edited, agreedByClient: isAgreed(x, d) })),
      invoicingDetails: { completed: COMPANY_FIELDS.filter((f) => f.required).every((f) => String(company[f.key] || '').trim()), note: 'Values stay in the portal.' },
      internalBrief: brief(ob),
      submittedAt: d.submittedAt || null, updatedAt: ob.updated_at,
    };
  },

  async create_onboarding({ db, user, base, getAgency }, a) {
    const clientName = str(a.clientName, 120), projectName = str(a.projectName, 160);
    const modules = list(a.modules).filter((m) => MODULE_IDS.includes(m));
    if (!clientName || !projectName) throw new ToolError('clientName and projectName are required.');
    if (!modules.length) throw new ToolError(`Pick at least one service from: ${MODULE_IDS.join(', ')}.`);
    const engagement = a.engagement === 'retainer' ? 'retainer' : 'project';
    const cur = str(a.currency, 3).toUpperCase();
    const config = buildConfig({ clientName, projectName, modules, engagement, currency: CURRENCY.test(cur) ? cur : 'USD', agency: await getAgency(db) });

    const accessIn = (Array.isArray(a.access) ? a.access : []).filter((x) => x && ACCESS_IDS.includes(x.id));
    const reasons = Object.fromEntries(accessIn.map((x) => [x.id, str(x.reason, 400)]));
    if (accessIn.length) config.access = [...new Set(accessIn.map((x) => x.id))];
    config.customAccess = customItems(a.customAccess);
    config.scope = list(a.scope, 60, 600).join('\n');
    config.timeline = str(a.timeline, 1000);
    config.totalFee = digits(a.totalFee);
    const ms = (Array.isArray(a.milestones) ? a.milestones : []).filter((m) => m && str(m.name)).slice(0, 12);
    if (ms.length) config.milestones = ms.map((m) => ({ id: rid(), name: str(m.name, 160), percent: digits(m.percent) ? Number(digits(m.percent)) : null, trigger: str(m.trigger, 300) }));
    const costs = (Array.isArray(a.thirdPartyCosts) ? a.thirdPartyCosts : []).filter((x) => x && str(x.name)).slice(0, 30);
    if (costs.length) config.costs = costs.map((x) => ({ id: rid(), name: str(x.name, 120), purpose: str(x.purpose, 400), amount: digits(x.amount), cycle: ['monthly', 'annual', 'one-time', 'usage-based'].includes(x.cycle) ? x.cycle : 'monthly', payer: 'Client pays vendor', owner: 'Client' }));
    const ai = a.aiCosts && Array.isArray(a.aiCosts.lines) && a.aiCosts.lines.length ? a.aiCosts : null;
    if (ai) config.ai = { ...config.ai, enabled: true, lines: ai.lines.slice(0, 20).map((l) => ({ id: rid(), tool: str(l.tool, 120), useCase: str(l.useCase, 300), low: digits(l.low), expected: digits(l.expected), high: digits(l.high) })), cap: digits(ai.suggestedCap), billing: AI_BILLING_OPTIONS[1], alert: '80',
      note: 'AI usage depends on volume and changes month to month. These are estimates based on the planned scope. We review actual usage with you every month and refine the estimate.' };
    const wanted = Array.isArray(a.contracts) && a.contracts.length ? a.contracts.map(String) : ['msa', 'sow'];
    config.contracts = (await latestTemplates(db)).filter((x) => wanted.includes(x.type)).map(docFromTemplate);
    config.clauses = [];
    config.internal = { aiBrief: {
      summary: str(a.summary, 2000), clientQuestions: list(a.clientQuestions, 30, 600), internalNotes: list(a.internalNotes, 30, 600), contractFlags: list(a.contractFlags, 30, 600),
      accessReasons: reasons, by: user.name, at: now(), fileName: str(a.sourceDocument, 200) || null, via: 'Claude connector',
    } };

    const id = rid(10), token = rid(24), t = now();
    await db.prepare('INSERT INTO onboardings (id, token, client_name, project_name, status, config, data, created_at, updated_at, owner_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(id, token, clientName, projectName, 'draft', JSON.stringify(config), '{}', t, t, user.id).run();
    await logActivity(db, id, user.name, 'Created the onboarding from a proposal with Claude');
    return {
      id, status: 'draft', portalLink: `${base}/admin/o/${id}?tab=setup`,
      created: { services: modules, accessItems: accessItemsFor(config).length, milestones: config.milestones.length, thirdPartyCosts: config.costs.length, aiCostSection: !!config.ai.enabled, clientQuestions: config.internal.aiBrief.clientQuestions.length },
      nextSteps: 'Open the portal link, review the setup and the contract documents (MSA and SOW are added by default), then send the client link from the onboarding page.',
    };
  },

  async update_onboarding_brief({ db, user }, a) {
    const ob = await getOb(db, a.id);
    const cur = brief(ob) || { clientQuestions: [], internalNotes: [], contractFlags: [] };
    const merge = (k) => (a[k] === undefined ? cur[k] || [] : a.replace ? list(a[k], 30, 600) : [...(cur[k] || []), ...list(a[k], 30, 600)].slice(0, 60));
    const next = { ...cur, summary: a.summary !== undefined ? str(a.summary, 2000) : cur.summary || '', clientQuestions: merge('clientQuestions'), internalNotes: merge('internalNotes'), contractFlags: merge('contractFlags'), by: user.name, at: now(), via: 'Claude connector' };
    ob.config.internal = { ...(ob.config.internal || {}), aiBrief: next };
    await db.prepare('UPDATE onboardings SET config = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(ob.config), now(), ob.id).run();
    await logActivity(db, ob.id, user.name, 'Updated the internal brief with Claude');
    return { ok: true, internalBrief: next };
  },

  async add_access_items({ db, user }, a) {
    const ob = await getOb(db, a.id);
    const c = ob.config;
    const add = (Array.isArray(a.access) ? a.access : []).filter((x) => x && ACCESS_IDS.includes(x.id) && !(c.access || []).includes(x.id));
    const custom = customItems(a.customAccess).filter((x) => !(c.customAccess || []).some((y) => y.label.toLowerCase() === x.label.toLowerCase()));
    if (!add.length && !custom.length) return { ok: true, added: [], note: 'Nothing new to add; those items are already on the checklist.' };
    c.access = [...(c.access || []), ...add.map((x) => x.id)];
    c.customAccess = [...(c.customAccess || []), ...custom];
    if (c.internal && c.internal.aiBrief) c.internal.aiBrief.accessReasons = { ...(c.internal.aiBrief.accessReasons || {}), ...Object.fromEntries(add.map((x) => [x.id, str(x.reason, 400)])) };
    await db.prepare('UPDATE onboardings SET config = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(c), now(), ob.id).run();
    const labels = [...add.map((x) => ACCESS_ITEMS.find((i) => i.id === x.id).label), ...custom.map((x) => x.label)];
    await logActivity(db, ob.id, user.name, `Added access items with Claude: ${labels.join(', ')}`);
    return { ok: true, added: labels, visibleToClient: ob.status !== 'draft' };
  },
};

// ---------- JSON-RPC ----------
const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function handle(msg, ctx) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg && msg.id, -32600, 'Invalid request');
  const isNotification = msg.id === undefined || msg.id === null;
  if (isNotification) return null;
  const p = msg.params || {};
  switch (msg.method) {
    case 'initialize':
      return rpcResult(msg.id, {
        protocolVersion: PROTOCOLS.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOLS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return rpcResult(msg.id, {});
    case 'tools/list':
      return rpcResult(msg.id, { tools: TOOLS });
    case 'tools/call': {
      const fn = HANDLERS[p.name];
      if (!fn) return rpcError(msg.id, -32602, `Unknown tool: ${p.name}`);
      try {
        const out = await fn(ctx, p.arguments || {});
        return rpcResult(msg.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out });
      } catch (e) {
        const text = e instanceof ToolError ? e.message : 'The portal could not complete this request. Try again, or do it in the portal.';
        if (!(e instanceof ToolError)) console.error('mcp tool error', p.name, e);
        return rpcResult(msg.id, { content: [{ type: 'text', text }], isError: true });
      }
    }
    default:
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export function mountMcp(app, { getAgency }) {
  const unauthorized = (c, given) => {
    const meta = `${baseUrl(c)}/.well-known/oauth-protected-resource`;
    const hdr = `Bearer resource_metadata="${meta}"${given ? ', error="invalid_token"' : ''}, scope="onboarding"`;
    return c.json({ error: given ? 'invalid_token' : 'unauthorized' }, 401, { 'WWW-Authenticate': hdr });
  };
  app.post('/mcp', async (c) => {
    const { user, given } = await userFromBearer(c);
    if (!user) return unauthorized(c, given);
    let body;
    try { body = await c.req.json(); } catch { return c.json(rpcError(null, -32700, 'Parse error'), 400); }
    const ctx = { db: c.env.DB, user, base: baseUrl(c), getAgency };
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((m) => handle(m, ctx)))).filter(Boolean);
      return out.length ? c.json(out) : c.body(null, 202);
    }
    const out = await handle(body, ctx);
    return out ? c.json(out) : c.body(null, 202);
  });
  app.on(['GET', 'DELETE'], '/mcp', (c) => c.body(null, 405, { Allow: 'POST' }));
}
