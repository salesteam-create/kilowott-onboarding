import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { buildConfig, rid } from '../shared/catalog.js';
import { computeSteps, accessSummary, openThreads } from '../shared/progress.js';
import ASSETS from './assets.gen.js';

const app = new Hono();
const now = () => new Date().toISOString();
const SESSION_DAYS = 14;

// ---------- auth helpers ----------
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
}
function safeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function isAdmin(c) {
  const secret = c.env.ADMIN_PASSWORD;
  if (!secret) return false;
  const v = getCookie(c, 'kw_admin');
  if (!v) return false;
  const [exp, name, sig] = v.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEq(sig, await hmac(secret, `${exp}.${name}`));
}
function adminName(c) {
  const v = getCookie(c, 'kw_admin') || '';
  try { return decodeURIComponent(atob(v.split('.')[1] || '')) || 'Kilowott'; } catch { return 'Kilowott'; }
}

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
async function getSettings(db) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'agency'").first();
  return row ? JSON.parse(row.value) : { name: 'Kilowott', accessEmail: '', mccId: '', metaBusinessId: '' };
}

const SECTION_LABELS = { company: 'company & invoicing details', brand: 'brand & context', people: 'contacts', costs: 'third-party cost decisions', ai: 'AI usage approval', access: 'access checklist', ack: 'commercials acknowledgement', contract: 'contract review', welcomeSeen: 'welcome' };
const CLIENT_SECTIONS = ['company', 'brand', 'people', 'costs', 'ai', 'access', 'ack', 'contract', 'welcomeSeen', 'kickoff'];

function publicView(ob, comments) {
  return { id: ob.id, clientName: ob.client_name, projectName: ob.project_name, status: ob.status, config: ob.config, data: ob.data, comments, updatedAt: ob.updated_at };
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
    // Client may only move items between pending and client_done, and add notes.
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
    .bind(rid(12), ob.id, clauseId, 'client', (name || ob.client_name).slice(0, 80), String(body).slice(0, 5000), now()).run();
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
  if (!ob) return c.json({ error: 'not_found' }, 404);
  ob.data.submittedAt = now();
  await saveData(db, ob, ob.data, 'submitted');
  await log(db, ob.id, 'client', 'Submitted the onboarding');
  return c.json({ ok: true, data: ob.data });
});

app.post('/api/c/:token/log', async (c) => {
  const ob = await getByToken(c.env.DB, c.req.param('token'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { message } = await c.req.json();
  if (message) await log(c.env.DB, ob.id, 'client', String(message).slice(0, 300));
  return c.json({ ok: true });
});

// ---------- admin auth ----------
app.post('/api/admin/login', async (c) => {
  const { password, name } = await c.req.json();
  const secret = c.env.ADMIN_PASSWORD;
  if (!secret || !password || !safeEq(String(password), secret)) return c.json({ error: 'invalid' }, 401);
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const nm = btoa(encodeURIComponent(String(name || 'Kilowott').slice(0, 60)));
  const sig = await hmac(secret, `${exp}.${nm}`);
  setCookie(c, 'kw_admin', `${exp}.${nm}.${sig}`, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86400 });
  return c.json({ ok: true });
});
app.post('/api/admin/logout', (c) => { deleteCookie(c, 'kw_admin', { path: '/' }); return c.json({ ok: true }); });

app.use('/api/admin/*', async (c, next) => {
  if (c.req.path === '/api/admin/login' || c.req.path === '/api/admin/logout') return next();
  if (!(await isAdmin(c))) return c.json({ error: 'unauthorized' }, 401);
  return next();
});

app.get('/api/admin/me', (c) => c.json({ name: adminName(c) }));

app.get('/api/admin/settings', async (c) => c.json(await getSettings(c.env.DB)));
app.put('/api/admin/settings', async (c) => {
  const v = await c.req.json();
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('agency', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(v)).run();
  return c.json({ ok: true });
});

app.get('/api/admin/onboardings', async (c) => {
  const db = c.env.DB;
  const rows = (await db.prepare("SELECT * FROM onboardings WHERE status != 'archived' ORDER BY updated_at DESC").all()).results.map(parse);
  const comments = (await db.prepare('SELECT onboarding_id, clause_id FROM comments').all()).results;
  const out = rows.map((ob) => {
    const cm = comments.filter((x) => x.onboarding_id === ob.id);
    const prog = computeSteps(ob.config, ob.data, cm);
    return {
      id: ob.id, token: ob.token, clientName: ob.client_name, projectName: ob.project_name, status: ob.status,
      modules: ob.config.modules, currency: ob.config.currency, totalFee: ob.config.totalFee,
      updatedAt: ob.updated_at, createdAt: ob.created_at,
      progress: prog, access: accessSummary(ob.config, ob.data), openThreads: openThreads(ob.config, ob.data, cm).length,
    };
  });
  return c.json(out);
});

app.post('/api/admin/onboardings', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json();
  if (!body.clientName || !body.projectName) return c.json({ error: 'missing' }, 400);
  const agency = await getSettings(db);
  const config = buildConfig({ ...body, agency });
  if (body.prefill) Object.assign(config, body.prefill);
  const id = rid(10), token = rid(24), t = now();
  await db.prepare('INSERT INTO onboardings (id, token, client_name, project_name, status, config, data, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id, token, body.clientName, body.projectName, 'draft', JSON.stringify(config), JSON.stringify(body.data || {}), t, t).run();
  await log(db, id, adminName(c), 'Created the onboarding');
  return c.json({ id, token });
});

app.get('/api/admin/onboardings/:id', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  return c.json({ ...publicView(ob, await getComments(db, ob.id)), token: ob.token, activity: await getActivity(db, ob.id), createdAt: ob.created_at });
});

app.put('/api/admin/onboardings/:id/config', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const config = await c.req.json();
  await db.prepare('UPDATE onboardings SET config = ?, client_name = ?, project_name = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(config), config.clientName || ob.client_name, config.projectName || ob.project_name, now(), ob.id).run();
  await log(db, ob.id, adminName(c), 'Updated the onboarding setup');
  return c.json({ ok: true });
});

app.put('/api/admin/onboardings/:id/status', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { status } = await c.req.json();
  if (!['draft', 'sent', 'in_progress', 'submitted', 'complete', 'archived'].includes(status)) return c.json({ error: 'bad_status' }, 400);
  await db.prepare('UPDATE onboardings SET status = ?, updated_at = ? WHERE id = ?').bind(status, now(), ob.id).run();
  await log(db, ob.id, adminName(c), `Status changed to ${status.replace('_', ' ')}`);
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
  data.access[item] = { ...prev, ...(status ? { status, adminAt: now(), adminBy: adminName(c) } : {}), ...(adminNote !== undefined ? { adminNote } : {}) };
  await saveData(db, ob, data, null);
  if (status) await log(db, ob.id, adminName(c), `Marked access "${item}" as ${status.replace('_', ' ')}`);
  return c.json({ ok: true, data });
});

app.post('/api/admin/onboardings/:id/comments', async (c) => {
  const db = c.env.DB;
  const ob = await getById(db, c.req.param('id'));
  if (!ob) return c.json({ error: 'not_found' }, 404);
  const { clauseId, body } = await c.req.json();
  if (!body || !clauseId) return c.json({ error: 'missing' }, 400);
  await db.prepare('INSERT INTO comments (id, onboarding_id, clause_id, author, author_name, body, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(rid(12), ob.id, clauseId, 'kilowott', adminName(c), String(body).slice(0, 5000), now()).run();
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
  data.threads[c.req.param('clause')] = { resolved: !!resolved, by: adminName(c), at: now() };
  await saveData(db, ob, data, null);
  const clause = (ob.config.clauses || []).find((x) => x.id === c.req.param('clause'));
  await log(db, ob.id, adminName(c), `${resolved ? 'Resolved' : 'Reopened'} discussion on "${clause ? clause.title : c.req.param('clause')}"`);
  return c.json({ ok: true, data });
});

app.post('/api/admin/onboardings/:id/rotate-link', async (c) => {
  const db = c.env.DB;
  const token = rid(24);
  await db.prepare('UPDATE onboardings SET token = ?, updated_at = ? WHERE id = ?').bind(token, now(), c.req.param('id')).run();
  await log(db, c.req.param('id'), adminName(c), 'Generated a new client link (old link disabled)');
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
