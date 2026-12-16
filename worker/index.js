import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { buildConfig, rid, COMPANY_FIELDS, accessItemsFor, looksLikeSecret } from '../shared/catalog.js';
import { computeSteps, accessSummary, openThreads, isAgreed } from '../shared/progress.js';
import { CONTRACT_TYPES, typeLabel } from '../shared/contracts.js';
import { ensureTemplates, latestTemplates, docFromTemplate, threadLabel } from './contractsLib.js';
import { mountOAuth } from './oauth.js';
import { mountMcp } from './mcp.js';
import ASSETS from './assets.gen.js';

const app = new Hono();
const now = () => new Date().toISOString();
const SESSION_DAYS = 14;
const INVITE_DAYS = 7;

// ---------- crypto helpers ----------
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (buf) => b64(buf).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));

function secretOf(env) {
  const s = env.ENCRYPTION_KEY || env.ADMIN_PASSWORD;
  if (!s) throw new Error('ENCRYPTION_KEY is not configured');
  return s;
}
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: 100000 }, key, 256);
  return b64(bits);
}
async function newPasswordRecord(password) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  return { pw_salt: salt, pw_hash: await hashPassword(password, salt) };
}
const validPassword = (p) => typeof p === 'string' && p.length >= 10;
const normEmail = (e) => String(e || '').trim().toLowerCase();

// ---------- sessions ----------
async function startSession(c, user) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const sig = await hmac(secretOf(c.env), `${exp}.${user.id}`);
  setCookie(c, 'kw_session', `${exp}.${user.id}.${sig}`, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400 });
  await c.env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(now(), user.id).run();
}
async function sessionUser(c) {
  const v = getCookie(c, 'kw_session');
  if (!v) return null;
  const [exp, uid, sig] = v.split('.');
  if (!exp || !uid || !sig || Number(exp) < Date.now()) return null;
  if (!safeEq(sig, await hmac(secretOf(c.env), `${exp}.${uid}`))) return null;
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE id = ? AND active = 1').bind(uid).first();
  return u || null;
}
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, lastLogin: u.last_login, createdAt: u.created_at, invitePending: !!u.invite_token });
const isAdminRole = (u) => u.role === 'owner' || u.role === 'admin';

// ---------- db helpers ----------
const parse = (row) => row && { ...row, config: JSON.parse(row.config), data: JSON.parse(row.data || '{}') };
async function getById(db, id) { return parse(await db.prepare('SELECT * FROM onboardings WHERE id = ?').bind(id).first()); }
async function getByToken(db, token) { return parse(await db.prepare('SELECT * FROM onboardings WHERE token = ?').bind(token).first()); }
async function getComments(db, id) { return (await db.prepare('SELECT * FROM comments WHERE onboarding_id = ? ORDER BY created_at').bind(id).all()).results; }
async function getActivity(db, id) { return (await db.prepare('SELECT * FROM activity WHERE onboarding_id = ? ORDER BY created_at DESC LIMIT 100').bind(id).all()).results; }
async function log(db, id, actor, message) {
  await db.prepare('INSERT INTO activity (id, onboarding_id, actor, message, created_at) VALUES (?,?,?,?,?)').bind(rid(12), id, actor, message, now()).run();
}
async function saveData(db, ob, data, status) {
  await db.prepare('UPDATE onboardings SET data = ?, status = COALESCE(?, status), updated_at = ? WHERE id = ?').bind(JSON.stringify(data), status || null, now(), ob.id).run();
}
async function getSetting(db, key, fallback) {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? JSON.parse(row.value) : fallback;
}
async function putSetting(db, key, value) {
  await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(value)).run();
}
const AGENCY_DEFAULT = { name: 'Kilowott', accessEmail: '', mccId: '', metaBusinessId: '' };
const getAgency = (db) => getSetting(db, 'agency', AGENCY_DEFAULT);

const CLIENT_SECTIONS = ['company', 'brand', 'people', 'costs', 'ai', 'access', 'ack', 'contract', 'welcomeSeen', 'kickoff'];

function publicView(ob, comments) {
  // Never send internal team notes (AI brief etc.) to the client.
  const { internal, ...config } = ob.config;
  return { id: ob.id, clientName: ob.client_name, projectName: ob.project_name, status: ob.status, config, data: ob.data, comments, updatedAt: ob.updated_at };
}

// ---------- client API ----------
app.get('/api/c/:token', async (c) => {
  const ob = await getByToken(c.env.DB, c.req.param('token'));
  if (!ob || ob.status === 'archived') return c.json({ error: 'not_found' }, 404);
  return c.json(publicView(ob, await getComments(c.env.DB, ob.id)));
});

app.put('/api/c/:token/section/:section', async (c) => {
  const db = c.env.DB;
  const section = c.req.param('section');
  if (!CLIENT_SECTIONS.includes(section)) return c.json({ error: 'bad_section' }, 400);
  const ob = await getByToken(db, c.req.param('token'));
  if (!ob || ob.status === 'archived') return c.json({ error: 'not_found' }, 404);
  const value = await c.req.json();
  const data = ob.data;
  const before = JSON.parse(JSON.stringify(data));
  if (section === 'access') {
    const cur = data.access || {};
    for (const [k, v] of Object.entries(value || {})) {
      const prev = cur[k] || {};
      // Never store anything that looks like a password or key in access fields.
      const okText = (x) => typeof x === 'string' && !looksLikeSecret(x);
      const next = { ...prev, note: okText(v.note) ? v.note.slice(0, 2000) : prev.note, value: okText(v.value) ? v.value.slice(0, 500) : prev.value };
      if (v.status && ['pending', 'client_done'].includes(v.status) && prev.status !== 'verified') {
        if (v.status !== prev.status) next.clientAt = now();
        next.status = v.status;
      }
      cur[k] = next;
    }
    data.access = cur;
  } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    data[section] = { ...(data[section] || {}), ...value };
  } else {
    data[section] = value;
  }
  await saveData(db, ob, data, ob.status === 'draft' || ob.status === 'sent' ? 'in_progress' : null);
  await logClientChanges(db, ob, section, before, data);
  return c.json({ ok: true, data });
});

app.post('/api/c/:token/comments', async (c) => {
  const db = c.env.DB;
  const ob = await getByToken(db, c.req.param('token'));
  if (!ob || ob.status === 'archived') return c.json({ error: 'not_found' }, 404);
  const { clauseId, body, name } = await c.req.json();
  if (!body || !clauseId) return c.json({ error: 'missing' }, 400);
  await db.prepare('INSERT INTO comments (id, onboarding_id, clause_id, author, author_name, body, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(rid(12), ob.id, clauseId, 'client', String(name || ob.client_name).slice(0, 80), String(body).slice(0, 5000), now()).run();
  const data = ob.data;
  data.threads = data.threads || {};
  data.threads[clauseId] = { resolved: false };
  await saveData(db, ob, data, null);
  await log(db, ob.id, 'client', `Commented on "${threadLabel(ob.config, clauseId)}"`);
  return c.json({ ok: true, comments: await getComments(db, ob.id), data });
});

// Log the client changes the team should hear about (these feed the in-app alerts).
async function logClientChanges(db, ob, section, before, after) {
  const msgs = [];
  if (section === 'access') {
    for (const [k, v] of Object.entries(after.access || {})) {
      const prev = (before.access || {})[k] || {};
      if (v.status === 'client_done' && prev.status !== 'client_done') {
        const item = accessItemsFor(ob.config).find((a) => a.id === k);
        msgs.push(`Marked access as granted: ${item ? item.label || k : k}`);
      }
    }
  } else if (section === 'costs') {
    for (const [k, v] of Object.entries(after.costs || {})) {
      const prev = (before.costs || {})[k] || {};
      if (v.decision && v.decision !== prev.decision) {
        const line = (ob.config.costs || []).find((x) => x.id === k);
        msgs.push(`${v.decision === 'approved' ? 'Approved' : v.decision === 'declined' ? 'Declined' : 'Updated'} third-party cost: ${line ? line.name : k}`);
      }
    }
  } else if (section === 'ai') {
    if ((after.ai || {}).approved && !(before.ai || {}).approved) msgs.push('Approved the AI usage estimate');
  } else if (section === 'company') {
    const req = COMPANY_FIELDS.filter((f) => f.required);
    const full = (d) => req.every((f) => String((d.company || {})[f.key] || '').trim());
    if (full(after) && !full(before)) msgs.push('Completed company and invoicing details');
  } else if (section === 'ack') {
    if ((after.ack || {}).commercials && !(before.ack || {}).commercials) msgs.push('Accepted the commercials and milestones');
  } else if (section === 'brand') {
    if ((after.brand || {}).done && !(before.brand || {}).done) msgs.push('Finished the brand and context step');
  }
  for (const m of msgs.slice(0, 10)) await log(db, ob.id, 'client', m);
}

app.post('/api/c/:token/contracts/:doc/agree', async (c) => {
  const db = c.env.DB;
  const ob = await getByToken(db, c.req.param('token'));
  if (!ob || ob.status === 'archived') return c.json({ error: 'not_found' }, 404);
  const doc = (ob.config.contracts || []).find((d) => d.id === c.req.param('doc'));
  if (!doc) return c.json({ error: 'not_found' }, 404);
  const { agreed, name } = await c.req.json();
  const data = ob.data;
  data.contract = data.contract || {};
  data.contract.agreed = data.contract.agreed || {};
  if (agreed) data.contract.agreed[doc.id] = { at: now(), name: String(name || '').slice(0, 80) };
  else delete data.contract.agreed[doc.id];
  await saveData(db, ob, data, ob.status === 'draft' || ob.status === 'sent' ? 'in_progress' : null);
  await log(db, ob.id, 'client', agreed ? `Agreed to the ${doc.title}` : `Withdrew agreement to the ${doc.title}`);
  return c.json({ ok: true, data });
});

app.post('/api/c/:token/submit', async (c) => {
  const db = c.env.DB;
  const ob = await getByToken(db, c.req.param('token'));
  if (!ob || ob.status === 'archived') return c.json({ error: 'not_found' }, 404);
  ob.data.submittedAt = now();
  await saveData(db, ob, ob.data, 'submitted');
  await log(db, ob.id, 'client', 'Submitted the onboarding');
  return c.json({ ok: true, data: ob.data });
});

// ---------- auth ----------
app.get('/api/auth/state', async (c) => {
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  return c.json({ needsSetup: !n || n.n === 0 });
});

app.post('/api/auth/setup', async (c) => {
  const db = c.env.DB;
  const n = await db.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (n && n.n > 0) return c.json({ error: 'already_setup' }, 400);
  const { setupKey, name, email, password } = await c.req.json();
  if (!c.env.ADMIN_PASSWORD || !safeEq(String(setupKey || ''), c.env.ADMIN_PASSWORD)) return c.json({ error: 'That setup key is not correct.' }, 401);
  if (!name || !normEmail(email).includes('@')) return c.json({ error: 'Name and a valid email are required.' }, 400);
  if (!validPassword(password)) return c.json({ error: 'Password must be at least 10 characters.' }, 400);
  const user = { id: rid(12), email: normEmail(email), name: String(name).slice(0, 80), role: 'owner', ...(await newPasswordRecord(password)) };
  await db.prepare('INSERT INTO users (id, email, name, role, pw_hash, pw_salt, active, created_at) VALUES (?,?,?,?,?,?,1,?)')
    .bind(user.id, user.email, user.name, user.role, user.pw_hash, user.pw_salt, now()).run();
  // Existing onboardings without an owner go to the first account.
  await db.prepare('UPDATE onboardings SET owner_id = ? WHERE owner_id IS NULL').bind(user.id).run();
  await startSession(c, user);
  return c.json({ ok: true });
});

app.post('/api/admin/login', async (c) => {
  const { email, password } = await c.req.json();
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(normEmail(email)).first();
  const fail = () => c.json({ error: 'Email or password is not correct.' }, 401);
  if (!u || !u.active || !u.pw_hash) { await hashPassword(String(password || 'x'), b64(new Uint8Array(16))); return fail(); }
  if (!safeEq(await hashPassword(String(password || ''), u.pw_salt), u.pw_hash)) return fail();
  await startSession(c, u);
  return c.json({ ok: true });
});
app.post('/api/admin/logout', (c) => { deleteCookie(c, 'kw_session', { path: '/' }); return c.json({ ok: true }); });

app.get('/api/auth/invite/:token', async (c) => {
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE invite_token = ? AND active = 1').bind(c.req.param('token')).first();
  if (!u || new Date(u.invite_expires) < new Date()) return c.json({ error: 'invalid' }, 404);
  return c.json({ name: u.name, email: u.email });
});
app.post('/api/auth/invite/:token', async (c) => {
  const db = c.env.DB;
  const u = await db.prepare('SELECT * FROM users WHERE invite_token = ? AND active = 1').bind(c.req.param('token')).first();
  if (!u || new Date(u.invite_expires) < new Date()) return c.json({ error: 'This invite link has expired. Ask an admin for a new one.' }, 404);
  const { password, name } = await c.req.json();
  if (!validPassword(password)) return c.json({ error: 'Password must be at least 10 characters.' }, 400);
  const rec = await newPasswordRecord(password);
  await db.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, invite_token = NULL, invite_expires = NULL, name = COALESCE(?, name) WHERE id = ?')
    .bind(rec.pw_hash, rec.pw_salt, name ? String(name).slice(0, 80) : null, u.id).run();
  await startSession(c, u);
  return c.json({ ok: true });
});

app.use('/api/admin/*', async (c, next) => {
  if (c.req.path === '/api/admin/login' || c.req.path === '/api/admin/logout') return next();
  const u = await sessionUser(c);
  if (!u) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', u);
  return next();
});
const requireAdmin = async (c, next) => (isAdminRole(c.get('user')) ? next() : c.json({ error: 'Only admins can do this.' }, 403));
const actor = (c) => c.get('user').name;

// ---------- me / team ----------
app.get('/api/admin/me', async (c) => {
  const u = c.get('user');
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last FROM oauth_tokens WHERE user_id = ? AND kind = 'refresh' AND revoked = 0 AND expires_at > ?").bind(u.id, now()).first();
  return c.json({ ...publicUser(u), claude: { connected: !!(row && row.n), since: row && row.last } });
});

// Disconnect every Claude connector session for this person.
app.delete('/api/admin/me/claude', async (c) => {
  await c.env.DB.prepare('UPDATE oauth_tokens SET revoked = 1 WHERE user_id = ?').bind(c.get('user').id).run();
  return c.json({ ok: true });
});

app.put('/api/admin/me', async (c) => {
  const u = c.get('user');
  const { name, currentPassword, newPassword } = await c.req.json();
  if (name) await c.env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(String(name).slice(0, 80), u.id).run();
  if (newPassword) {
    if (!safeEq(await hashPassword(String(currentPassword || ''), u.pw_salt), u.pw_hash)) return c.json({ error: 'Current password is not correct.' }, 400);
    if (!validPassword(newPassword)) return c.json({ error: 'Password must be at least 10 characters.' }, 400);
    const rec = await newPasswordRecord(newPassword);
    await c.env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?').bind(rec.pw_hash, rec.pw_salt, u.id).run();
  }
  return c.json({ ok: true });
});

app.get('/api/admin/users', async (c) => {
  const db = c.env.DB;
  const rows = (await db.prepare('SELECT * FROM users ORDER BY active DESC, created_at').all()).results;
  const linked = new Set((await db.prepare("SELECT DISTINCT user_id FROM oauth_tokens WHERE kind = 'refresh' AND revoked = 0 AND expires_at > ?").bind(now()).all()).results.map((r) => r.user_id));
  return c.json(rows.map((u) => ({ ...publicUser(u), claudeConnected: linked.has(u.id) })));
});

app.post('/api/admin/users', requireAdmin, async (c) => {
  const db = c.env.DB;
  const { name, email, role } = await c.req.json();
  const e = normEmail(email);
  if (!name || !e.includes('@')) return c.json({ error: 'Name and a valid email are required.' }, 400);
  const r = ['admin', 'member'].includes(role) ? role : 'member';
  if (await db.prepare('SELECT id FROM users WHERE email = ?').bind(e).first()) return c.json({ error: 'Someone with that email is already on the team.' }, 400);
  const token = rid(32), expires = new Date(Date.now() + INVITE_DAYS * 864e5).toISOString();
  await db.prepare('INSERT INTO users (id, email, name, role, invite_token, invite_expires, active, created_at) VALUES (?,?,?,?,?,?,1,?)')
    .bind(rid(12), e, String(name).slice(0, 80), r, token, expires, now()).run();
  return c.json({ ok: true, invitePath: `/admin/invite/${token}` });
});

app.put('/api/admin/users/:id', requireAdmin, async (c) => {
  const db = c.env.DB;
  const me = c.get('user');
  const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(c.req.param('id')).first();
  if (!target) return c.json({ error: 'not_found' }, 404);
  const { role, active } = await c.req.json();
  if (target.role === 'owner' && me.role !== 'owner') return c.json({ error: 'Only the owner can change the owner account.' }, 403);
  if (target.id === me.id && (active === false || (role && role !== me.role))) return c.json({ error: 'You cannot change your own role or deactivate yourself.' }, 400);
  if (role && !['owner', 'admin', 'member'].includes(role)) return c.json({ error: 'bad_role' }, 400);
  if (role === 'owner' && me.role !== 'owner') return c.json({ error: 'Only the owner can make someone an owner.' }, 403);
  await db.prepare('UPDATE users SET role = COALESCE(?, role), active = COALESCE(?, active) WHERE id = ?')
    .bind(role || null, active === undefined ? null : active ? 1 : 0, target.id).run();
  if (active === false) await db.prepare('UPDATE oauth_tokens SET revoked = 1 WHERE user_id = ?').bind(target.id).run();
  return c.json({ ok: true });
});

app.post('/api/admin/users/:id/invite', requireAdmin, async (c) => {
  const db = c.env.DB;
  const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(c.req.param('id')).first();
  if (!target) return c.json({ error: 'not_found' }, 404);
  if (target.role === 'owner' && c.get('user').role !== 'owner') return c.json({ error: 'Only the owner can reset the owner account.' }, 403);
  const token = rid(32), expires = new Date(Date.now() + INVITE_DAYS * 864e5).toISOString();
  await db.prepare('UPDATE users SET invite_token = ?, invite_expires = ? WHERE id = ?').bind(token, expires, target.id).run();
  return c.json({ ok: true, invitePath: `/admin/invite/${token}` });
});

// ---------- settings ----------
app.get('/api/admin/settings', async (c) => {
  return c.json(await getAgency(c.env.DB));
});
app.put('/api/admin/settings', requireAdmin, async (c) => {
  const v = await c.req.json();
  const clean = { name: v.name || 'Kilowott', accessEmail: v.accessEmail || '', mccId: v.mccId || '', metaBusinessId: v.metaBusinessId || '' };
  await putSetting(c.env.DB, 'agency', clean);
  return c.json({ ok: true });
});
// ---------- onboardings ----------
app.get('/api/admin/onboardings', async (c) => {
  const db = c.env.DB;
  const rows = (await db.prepare("SELECT * FROM onboardings WHERE status != 'archived' ORDER BY updated_at DESC").all()).results.map(parse);
  const comments = (await db.prepare('SELECT onboarding_id, clause_id FROM comments').all()).results;
  return c.json(rows.map((ob) => {
    const cm = comments.filter((x) => x.onboarding_id === ob.id);
    return {
      id: ob.id, clientName: ob.client_name, projectName: ob.project_name, status: ob.status, ownerId: ob.owner_id,
      modules: ob.config.modules, currency: ob.config.currency, totalFee: ob.config.totalFee, aiAssisted: !!(ob.config.internal && ob.config.internal.aiBrief),
      updatedAt: ob.updated_at, createdAt: ob.created_at,
      progress: computeSteps(ob.config, ob.data, cm), access: accessSummary(ob.config, ob.data), openThreads: openThreads(ob.config, ob.data, cm).length,
    };
  }));
});

app.post('/api/admin/onboardings', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json();
  if (!body.clientName || !body.projectName) return c.json({ error: 'missing' }, 400);
  const agency = await getAgency(db);
  const config = buildConfig({ ...body, agency });
  if (body.prefill) Object.assign(config, body.prefill);
  // Full contract documents replace the old clause list for new onboardings.
  const wanted = Array.isArray(body.contracts) ? body.contracts : CONTRACT_TYPES.filter((t) => t.defaultOn).map((t) => t.type);
  const tpls = await latestTemplates(db);
  config.contracts = tpls.filter((t) => wanted.includes(t.type)).map(docFromTemplate);
  config.clauses = [];
  const id = rid(10), token = rid(24), t = now();
  const ownerId = body.ownerId || c.get('user').id;
  await db.prepare('INSERT INTO onboardings (id, token, client_name, project_name, status, config, data, created_at, updated_at, owner_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(id, token, body.clientName, body.projectName, 'draft', JSON.stringify(config), JSON.stringify(body.data || {}), t, t, ownerId).run();
  await log(db, id, actor(c), body.prefill && body.prefill.internal && body.prefill.internal.aiBrief ? 'Created the onboarding from a proposal with Claude' : 'Created the onboarding');
  return c.json({ id, token });
});

app.get('/api/admin/onboardings/:id', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  return c.json({ ...publicView(ob, await getComments(db, ob.id)), internal: ob.config.internal || {}, ownerId: ob.owner_id, token: ob.token, activity: await getActivity(db, ob.id), createdAt: ob.created_at });
});

app.put('/api/admin/onboardings/:id/config', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const config = await c.req.json();
  // The setup editor works on the client-facing config; keep internal notes unless explicitly sent.
  if (!config.internal && ob.config.internal) config.internal = ob.config.internal;
  // Contract documents are managed through their own endpoints; never overwrite them from the setup editor.
  config.contracts = ob.config.contracts || [];
  await db.prepare('UPDATE onboardings SET config = ?, client_name = ?, project_name = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(config), config.clientName || ob.client_name, config.projectName || ob.project_name, now(), ob.id).run();
  await log(db, ob.id, actor(c), 'Updated the onboarding setup');
  return c.json({ ok: true });
});

app.put('/api/admin/onboardings/:id/owner', async (c) => {
  const db = c.env.DB;
  const { ownerId } = await c.req.json();
  const u = await db.prepare('SELECT name FROM users WHERE id = ? AND active = 1').bind(ownerId).first();
  if (!u) return c.json({ error: 'Unknown team member.' }, 400);
  await db.prepare('UPDATE onboardings SET owner_id = ?, updated_at = ? WHERE id = ?').bind(ownerId, now(), c.req.param('id')).run();
  await log(db, c.req.param('id'), actor(c), `Assigned the onboarding to ${u.name}`);
  return c.json({ ok: true });
});

app.put('/api/admin/onboardings/:id/status', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { status } = await c.req.json();
  if (!['draft', 'sent', 'in_progress', 'submitted', 'complete', 'archived'].includes(status)) return c.json({ error: 'bad_status' }, 400);
  await db.prepare('UPDATE onboardings SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), ob.id).run();
  await log(db, ob.id, actor(c), `Status changed to ${status.replace('_', ' ')}`);
  return c.json({ ok: true });
});

app.put('/api/admin/onboardings/:id/access/:item', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { status, adminNote } = await c.req.json();
  const item = c.req.param('item');
  const data = ob.data;
  data.access = data.access || {};
  const prev = data.access[item] || {};
  data.access[item] = { ...prev, ...(status ? { status, adminAt: now(), adminBy: actor(c) } : {}), ...(adminNote !== undefined ? { adminNote: String(adminNote).slice(0, 1000) } : {}) };
  await saveData(db, ob, data, null);
  if (status) await log(db, ob.id, actor(c), `Marked access "${item}" as ${status.replace('_', ' ')}`);
  return c.json({ ok: true, data });
});

app.post('/api/admin/onboardings/:id/comments', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { clauseId, body } = await c.req.json();
  if (!body || !clauseId) return c.json({ error: 'missing' }, 400);
  await db.prepare('INSERT INTO comments (id, onboarding_id, clause_id, author, author_name, body, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(rid(12), ob.id, clauseId, 'kilowott', actor(c), String(body).slice(0, 5000), now()).run();
  const data = ob.data;
  data.threads = data.threads || {};
  if (!data.threads[clauseId]) data.threads[clauseId] = { resolved: false };
  await saveData(db, ob, data, null);
  return c.json({ ok: true, comments: await getComments(db, ob.id) });
});

app.put('/api/admin/onboardings/:id/threads/:clause', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { resolved } = await c.req.json();
  const data = ob.data;
  data.threads = data.threads || {};
  data.threads[c.req.param('clause')] = { resolved: !!resolved, by: actor(c), at: now() };
  await saveData(db, ob, data, null);
  await log(db, ob.id, actor(c), `${resolved ? 'Resolved' : 'Reopened'} discussion on "${threadLabel(ob.config, c.req.param('clause'))}"`);
  return c.json({ ok: true, data });
});

app.post('/api/admin/onboardings/:id/rotate-link', async (c) => {
  const db = c.env.DB;
  const token = rid(24);
  await db.prepare('UPDATE onboardings SET token = ?, updated_at = ? WHERE id = ?').bind(token, now(), c.req.param('id')).run();
  await log(db, c.req.param('id'), actor(c), 'Generated a new client link (old link disabled)');
  return c.json({ token });
});

app.delete('/api/admin/onboardings/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  await db.batch([
    db.prepare('DELETE FROM comments WHERE onboarding_id = ?').bind(id),
    db.prepare('DELETE FROM activity WHERE onboarding_id = ?').bind(id),
    db.prepare('DELETE FROM onboardings WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// ---------- contract library ----------
app.get('/api/admin/templates', async (c) => c.json(await latestTemplates(c.env.DB)));

app.get('/api/admin/templates/:type/versions', async (c) => {
  await ensureTemplates(c.env.DB);
  const rows = (await c.env.DB.prepare('SELECT id, type, title, version, notes, created_by, created_at FROM contract_templates WHERE type = ? ORDER BY version DESC').bind(c.req.param('type')).all()).results;
  return c.json(rows);
});

app.get('/api/admin/templates/version/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT * FROM contract_templates WHERE id = ?').bind(c.req.param('id')).first();
  return row ? c.json(row) : c.json({ error: 'not_found' }, 404);
});

app.post('/api/admin/templates/:type', requireAdmin, async (c) => {
  const db = c.env.DB;
  const type = c.req.param('type');
  if (!CONTRACT_TYPES.some((t) => t.type === type)) return c.json({ error: 'Unknown contract type.' }, 400);
  const { body, notes, title } = await c.req.json();
  if (!body || String(body).length < 50) return c.json({ error: 'The template text is empty.' }, 400);
  if (String(body).length > 200000) return c.json({ error: 'The template is too long.' }, 400);
  const cur = (await latestTemplates(db)).find((t) => t.type === type);
  const version = cur ? cur.version + 1 : 1;
  const entity = cur ? cur.entity : (type === 'partnership' ? 'norway' : 'india');
  const id = rid(12);
  await db.prepare('INSERT INTO contract_templates (id, type, title, entity, version, body, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, type, String(title || (cur && cur.title) || typeLabel(type)).slice(0, 120), entity, version, String(body), String(notes || '').slice(0, 1000), actor(c), now()).run();
  return c.json({ ok: true, id, version });
});

// ---------- contract documents per onboarding ----------
async function saveConfig(db, ob) {
  await db.prepare('UPDATE onboardings SET config = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(ob.config), now(), ob.id).run();
}

app.post('/api/admin/onboardings/:id/contracts', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { type } = await c.req.json();
  const tpl = (await latestTemplates(db)).find((t) => t.type === type);
  if (!tpl) return c.json({ error: 'Unknown contract type.' }, 400);
  ob.config.contracts = ob.config.contracts || [];
  if (ob.config.contracts.some((d) => d.type === type)) return c.json({ error: `The ${tpl.title} is already added.` }, 400);
  const doc = docFromTemplate(tpl);
  const order = CONTRACT_TYPES.map((t) => t.type);
  ob.config.contracts = [...ob.config.contracts, doc].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  await saveConfig(db, ob);
  await log(db, ob.id, actor(c), `Added the ${tpl.title} (template v${tpl.version})`);
  return c.json({ ok: true, config: ob.config });
});

app.put('/api/admin/onboardings/:id/contracts/:doc', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const doc = (ob.config.contracts || []).find((d) => d.id === c.req.param('doc'));
  if (!doc) return c.json({ error: 'not_found' }, 404);
  const { vars, body, effectiveDate, resetToTemplate } = await c.req.json();
  let textChanged = false;
  if (vars && typeof vars === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(vars)) if (/^[a-z0-9_]{1,40}$/.test(k)) clean[k] = String(v ?? '').slice(0, 20000);
    if (JSON.stringify(clean) !== JSON.stringify(doc.vars || {})) { doc.vars = clean; textChanged = true; }
  }
  if (effectiveDate !== undefined && effectiveDate !== doc.effectiveDate) { doc.effectiveDate = effectiveDate || null; textChanged = true; }
  if (typeof body === 'string' && body !== doc.body) {
    if (body.length < 50 || body.length > 200000) return c.json({ error: 'The document text is empty or too long.' }, 400);
    doc.body = body; doc.edited = true; textChanged = true;
  }
  if (resetToTemplate) {
    const tpl = (await latestTemplates(db)).find((t) => t.type === doc.type);
    if (tpl) { doc.body = tpl.body; doc.templateId = tpl.id; doc.version = tpl.version; doc.edited = false; textChanged = true; }
  }
  if (textChanged) {
    doc.updatedAt = now();
    await saveConfig(db, ob);
    const wasAgreed = ((ob.data.contract || {}).agreed || {})[doc.id];
    await log(db, ob.id, actor(c), `Edited the ${doc.title}${wasAgreed ? ' (the client needs to agree again)' : ''}`);
  }
  return c.json({ ok: true, config: ob.config });
});

app.delete('/api/admin/onboardings/:id/contracts/:doc', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const doc = (ob.config.contracts || []).find((d) => d.id === c.req.param('doc'));
  if (!doc) return c.json({ error: 'not_found' }, 404);
  ob.config.contracts = ob.config.contracts.filter((d) => d.id !== doc.id);
  await saveConfig(db, ob);
  await log(db, ob.id, actor(c), `Removed the ${doc.title}`);
  return c.json({ ok: true, config: ob.config });
});

// ---------- in-app alerts (client activity) ----------
app.get('/api/admin/notifications', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const rows = (await db.prepare(`SELECT a.id, a.onboarding_id, a.message, a.created_at, o.client_name, o.project_name, o.owner_id
    FROM activity a JOIN onboardings o ON o.id = a.onboarding_id
    WHERE a.actor = 'client' AND o.status != 'archived' ORDER BY a.created_at DESC LIMIT 60`).all()).results;
  const seen = u.notif_seen_at || '';
  const items = rows.map((r) => ({ id: r.id, onboardingId: r.onboarding_id, clientName: r.client_name, projectName: r.project_name, message: r.message, at: r.created_at, mine: r.owner_id === u.id, unread: r.created_at > seen }));
  return c.json({ items, unread: items.filter((x) => x.unread).length, seenAt: seen || null });
});

app.post('/api/admin/notifications/seen', async (c) => {
  await c.env.DB.prepare('UPDATE users SET notif_seen_at = ? WHERE id = ?').bind(now(), c.get('user').id).run();
  return c.json({ ok: true });
});

app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

// ---------- Claude custom connector (OAuth + MCP) ----------
mountOAuth(app, { sessionUser, hmac, secretOf });
mountMcp(app, { getAgency });

// ---------- static frontend (embedded at build time) ----------
const TYPES = { js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', json: 'application/json', png: 'image/png', ico: 'image/x-icon' };
const binary = (v) => (typeof v === 'object' && v.b64 ? Uint8Array.from(atob(v.b64), (ch) => ch.charCodeAt(0)) : v);
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow' };
app.get('*', (c) => {
  const path = c.req.path;
  const body = ASSETS[path];
  if (body !== undefined && path !== '/index.html') {
    const ext = path.split('.').pop();
    return new Response(binary(body), { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY } });
  }
  return new Response(ASSETS['/index.html'], { headers: { 'Content-Type': TYPES.html, 'Cache-Control': 'no-cache', ...SECURITY } });
});

export default app;
