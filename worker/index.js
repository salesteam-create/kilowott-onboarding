import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { buildConfig, rid } from '../shared/catalog.js';
import { computeSteps, accessSummary, openThreads } from '../shared/progress.js';
import { analyzeProposal, testKey, AiError, AI_MODEL } from './ai.js';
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
async function aesKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`enc:${secretOf(env)}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function encryptStr(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return `${b64(iv)}.${b64(ct)}`;
}
async function decryptStr(env, blob) {
  if (!blob) return null;
  const [iv, ct] = blob.split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(env), unb64(ct));
  return new TextDecoder().decode(pt);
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
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, lastLogin: u.last_login, createdAt: u.created_at, invitePending: !!u.invite_token, hasPersonalKey: !!u.api_key_enc });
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
  if (section === 'access') {
    const cur = data.access || {};
    for (const [k, v] of Object.entries(value || {})) {
      const prev = cur[k] || {};
      const next = { ...prev, note: typeof v.note === 'string' ? v.note.slice(0, 2000) : prev.note, value: typeof v.value === 'string' ? v.value.slice(0, 500) : prev.value };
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
  const clause = (ob.config.clauses || []).find((x) => x.id === clauseId);
  await log(db, ob.id, 'client', `Commented on clause "${clause ? clause.title : clauseId}"`);
  return c.json({ ok: true, comments: await getComments(db, ob.id), data });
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
async function resolveAiKey(c) {
  const u = c.get('user');
  if (u.api_key_enc) { try { return { key: await decryptStr(c.env, u.api_key_enc), source: 'personal' }; } catch { /* fall through */ } }
  const org = await getSetting(c.env.DB, 'ai_org_key', null);
  if (org && org.enc) { try { return { key: await decryptStr(c.env, org.enc), source: 'team' }; } catch { /* ignore */ } }
  return { key: null, source: null };
}

app.get('/api/admin/me', async (c) => {
  const ai = await resolveAiKey(c);
  return c.json({ ...publicUser(c.get('user')), ai: { available: !!ai.key, source: ai.source, model: AI_MODEL } });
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

async function storeKey(c, apiKey, save) {
  const key = String(apiKey || '').trim();
  if (!key) { await save(null); return c.json({ ok: true, removed: true }); }
  try { await testKey(key, c.env); } catch { return c.json({ error: 'That key did not work with the Claude API. Check it and try again.' }, 400); }
  await save(await encryptStr(c.env, key));
  return c.json({ ok: true });
}
app.put('/api/admin/me/ai-key', async (c) => {
  const { apiKey } = await c.req.json();
  return storeKey(c, apiKey, (blob) => c.env.DB.prepare('UPDATE users SET api_key_enc = ? WHERE id = ?').bind(blob, c.get('user').id).run());
});

app.get('/api/admin/users', async (c) => {
  const rows = (await c.env.DB.prepare('SELECT * FROM users ORDER BY active DESC, created_at').all()).results;
  return c.json(rows.map(publicUser));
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
  const org = await getSetting(c.env.DB, 'ai_org_key', null);
  return c.json({ ...(await getAgency(c.env.DB)), hasTeamAiKey: !!(org && org.enc) });
});
app.put('/api/admin/settings', requireAdmin, async (c) => {
  const v = await c.req.json();
  const clean = { name: v.name || 'Kilowott', accessEmail: v.accessEmail || '', mccId: v.mccId || '', metaBusinessId: v.metaBusinessId || '' };
  await putSetting(c.env.DB, 'agency', clean);
  return c.json({ ok: true });
});
app.put('/api/admin/settings/ai-key', requireAdmin, async (c) => {
  const { apiKey } = await c.req.json();
  return storeKey(c, apiKey, (blob) => putSetting(c.env.DB, 'ai_org_key', blob ? { enc: blob, by: actor(c), at: now() } : null));
});

// ---------- AI ----------
app.post('/api/admin/ai/analyze', async (c) => {
  const { key, source } = await resolveAiKey(c);
  if (!key) return c.json({ error: 'No Claude API key is connected. Add yours in My profile, or ask an admin to add a team key in Agency settings.' }, 400);
  const body = await c.req.json();
  const text = String(body.text || '').slice(0, 400000);
  const pdfBase64 = body.pdfBase64 ? String(body.pdfBase64) : null;
  if (!text.trim() && !pdfBase64) return c.json({ error: 'Paste the proposal text or upload a PDF.' }, 400);
  if (pdfBase64 && pdfBase64.length > 30 * 1024 * 1024) return c.json({ error: 'That PDF is too large (max ~20 MB).' }, 400);
  try {
    const out = await analyzeProposal({ apiKey: key, env: c.env, text, pdfBase64, fileName: body.fileName, hints: body.hints });
    return c.json({ ...out, keySource: source, by: actor(c), at: now(), fileName: body.fileName || null });
  } catch (err) {
    if (err instanceof AiError) return c.json({ error: err.message }, err.status);
    return c.json({ error: 'Something went wrong while analysing the proposal.' }, 500);
  }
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
  const clause = (ob.config.clauses || []).find((x) => x.id === c.req.param('clause'));
  await log(db, ob.id, actor(c), `${resolved ? 'Resolved' : 'Reopened'} discussion on "${clause ? clause.title : c.req.param('clause')}"`);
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

app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

// ---------- static frontend (embedded at build time) ----------
const TYPES = { js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', html: 'text/html; charset=utf-8', svg: 'image/svg+xml', json: 'application/json' };
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow' };
app.get('*', (c) => {
  const path = c.req.path;
  const body = ASSETS[path];
  if (body !== undefined && path !== '/index.html') {
    const ext = path.split('.').pop();
    return new Response(body, { headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY } });
  }
  return new Response(ASSETS['/index.html'], { headers: { 'Content-Type': TYPES.html, 'Cache-Control': 'no-cache', ...SECURITY } });
});

export default app;
