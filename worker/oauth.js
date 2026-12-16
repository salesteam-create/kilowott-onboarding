// OAuth 2.1 authorization server for the Claude custom connector.
// Claude (claude.ai, Desktop, mobile, Claude Code) registers itself with
// Dynamic Client Registration, sends the team member here to sign in with
// their Kilowott portal account, and receives a token scoped to that person.
import { rid } from '../shared/catalog.js';

const ACCESS_TTL = 3600; // 1 hour
const REFRESH_DAYS = 60;
const CODE_TTL = 600; // 10 minutes
const SCOPE = 'onboarding';

// Only Claude's own callbacks are accepted, so the sign-in cannot be reused by other apps.
const HOSTED_CALLBACKS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
function isLoopback(u) {
  try { const x = new URL(u); return x.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(x.hostname); } catch { return false; }
}
const allowedRedirect = (u) => HOSTED_CALLBACKS.includes(u) || isLoopback(u);
function redirectMatches(registered, given) {
  return registered.some((r) => {
    if (r === given) return true;
    if (isLoopback(r) && isLoopback(given)) {
      const a = new URL(r), b = new URL(given); // port-agnostic loopback match (RFC 8252)
      return a.hostname === b.hostname && a.pathname === b.pathname;
    }
    return false;
  });
}

const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
export const sha256 = async (s) => b64url(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randomToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const nowIso = () => new Date().toISOString();
const inSecs = (s) => new Date(Date.now() + s * 1000).toISOString();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function baseUrl(c) {
  if (c.env.PUBLIC_URL) return c.env.PUBLIC_URL.replace(/\/$/, '');
  const u = new URL(c.req.url);
  const proto = c.req.header('x-forwarded-proto');
  return `${proto ? proto.split(',')[0] : u.protocol.replace(':', '')}://${u.host}`;
}

async function issueTokens(db, clientId, userId) {
  const access = randomToken(), refresh = randomToken(), t = nowIso();
  await db.batch([
    db.prepare('INSERT INTO oauth_tokens (token_hash, kind, client_id, user_id, scope, expires_at, created_at) VALUES (?,?,?,?,?,?,?)').bind(await sha256(access), 'access', clientId, userId, SCOPE, inSecs(ACCESS_TTL), t),
    db.prepare('INSERT INTO oauth_tokens (token_hash, kind, client_id, user_id, scope, expires_at, created_at) VALUES (?,?,?,?,?,?,?)').bind(await sha256(refresh), 'refresh', clientId, userId, SCOPE, inSecs(REFRESH_DAYS * 86400), t),
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refresh, scope: SCOPE };
}

// Returns the portal user for a valid bearer token, or null.
export async function userFromBearer(c) {
  const h = c.req.header('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return { user: null, given: false };
  const row = await c.env.DB.prepare(
    "SELECT t.*, u.id AS uid FROM oauth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.kind = 'access' AND t.revoked = 0 AND u.active = 1"
  ).bind(await sha256(m[1].trim())).first();
  if (!row || new Date(row.expires_at) < new Date()) return { user: null, given: true };
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(row.uid).first();
  c.executionCtx?.waitUntil?.(c.env.DB.prepare('UPDATE oauth_tokens SET last_used = ? WHERE token_hash = ?').bind(nowIso(), row.token_hash).run());
  return { user, given: true, clientId: row.client_id };
}

function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
body{margin:0;background:#f6f4ef;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#14161f;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px;box-sizing:border-box}
.card{background:#fff;border:1px solid #e7e3da;border-radius:18px;padding:32px;max-width:440px;width:100%;box-shadow:0 1px 2px rgba(0,0,0,.03)}
.logo{height:22px;display:block;margin-bottom:6px}.sub{font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#6b6f7b;margin-bottom:26px}
h1{font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;margin:0 0 10px}h1 em{color:#d83a2e}
p,li{font-size:14.5px;line-height:1.55;color:#3b3f4c}ul{padding-left:18px;margin:10px 0 18px}
.who{background:#f6f4ef;border-radius:12px;padding:12px 14px;font-size:14px;margin:16px 0}
.row{display:flex;gap:10px;margin-top:22px}button{flex:1;border-radius:999px;padding:12px 18px;font-size:15px;font-weight:600;cursor:pointer;border:1px solid #14161f;background:#fff;color:#14161f}
button.primary{background:#1b2340;border-color:#1b2340;color:#fff}.muted{color:#6b6f7b;font-size:13px}
</style></head><body><div class="card"><img class="logo" src="/kilowott-logo.png" alt="Kilowott"><div class="sub">Client Onboarding</div>${body}</div></body></html>`;
}
const SEC = { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };
const htmlRes = (c, html, status = 200) => c.html(html, status, SEC);

export function mountOAuth(app, { sessionUser, hmac, secretOf }) {
  const prm = (c) => c.json({
    resource: `${baseUrl(c)}/mcp`,
    authorization_servers: [baseUrl(c)],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Kilowott Onboarding',
  });
  app.get('/.well-known/oauth-protected-resource', prm);
  app.get('/.well-known/oauth-protected-resource/mcp', prm);

  app.get('/.well-known/oauth-authorization-server', (c) => {
    const b = baseUrl(c);
    return c.json({
      issuer: b,
      authorization_endpoint: `${b}/oauth/authorize`,
      token_endpoint: `${b}/oauth/token`,
      registration_endpoint: `${b}/oauth/register`,
      revocation_endpoint: `${b}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [SCOPE, 'offline_access'],
    });
  });

  // RFC 7591 Dynamic Client Registration (public clients only).
  app.post('/oauth/register', async (c) => {
    let body;
    try { body = await c.req.json(); } catch { return c.json({ error: 'invalid_client_metadata', error_description: 'Body must be JSON.' }, 400); }
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
    if (!uris.length || uris.length > 10) return c.json({ error: 'invalid_redirect_uri', error_description: 'redirect_uris is required.' }, 400);
    const bad = uris.find((u) => !allowedRedirect(u));
    if (bad) return c.json({ error: 'invalid_redirect_uri', error_description: 'This portal only accepts Claude as a client.' }, 400);
    const id = `kwc_${rid(24)}`;
    const name = String(body.client_name || 'Claude').slice(0, 80);
    await c.env.DB.prepare('INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?,?,?,?)').bind(id, name, JSON.stringify(uris), nowIso()).run();
    return c.json({
      client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris,
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
    }, 201);
  });

  async function loadClient(db, clientId) {
    const row = clientId && await db.prepare('SELECT * FROM oauth_clients WHERE id = ?').bind(String(clientId)).first();
    return row ? { ...row, redirect_uris: JSON.parse(row.redirect_uris) } : null;
  }
  const PARAMS = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource'];
  const csrfFor = (c, user, p) => hmac(secretOf(c.env), `oauth-consent.${user.id}.${p.client_id}.${p.redirect_uri}.${p.code_challenge}`);

  // Checks the request. Returns { error page } for problems that must not redirect, or { redirectError } / { client }.
  async function validate(c, p) {
    const client = await loadClient(c.env.DB, p.client_id);
    if (!client) return { page: 'This sign-in link is not valid. Remove the connector in Claude and add it again.' };
    if (!p.redirect_uri || !redirectMatches(client.redirect_uris, p.redirect_uri)) return { page: 'The return address in this sign-in link is not allowed.' };
    if (p.response_type !== 'code') return { redirectError: 'unsupported_response_type' };
    if (!p.code_challenge || p.code_challenge_method !== 'S256') return { redirectError: 'invalid_request', desc: 'PKCE with S256 is required.' };
    if (p.resource) {
      const b = baseUrl(c);
      if (![`${b}/mcp`, b, `${b}/`].includes(p.resource)) return { redirectError: 'invalid_target' };
    }
    return { client };
  }
  function redirectWith(c, uri, params) {
    const u = new URL(uri);
    for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
    return c.redirect(u.toString(), 302);
  }

  app.get('/oauth/authorize', async (c) => {
    const p = Object.fromEntries(PARAMS.map((k) => [k, c.req.query(k) || '']));
    const v = await validate(c, p);
    if (v.page) return htmlRes(c, page('Sign-in problem', `<h1>Something is <em>off</em></h1><p>${esc(v.page)}</p>`), 400);
    if (v.redirectError) return redirectWith(c, p.redirect_uri, { error: v.redirectError, error_description: v.desc, state: p.state });
    const user = await sessionUser(c);
    if (!user) {
      const next = new URL(c.req.url);
      return c.redirect(`/admin/login?next=${encodeURIComponent(next.pathname + next.search)}`, 302);
    }
    const csrf = await csrfFor(c, user, p);
    const hidden = PARAMS.map((k) => `<input type="hidden" name="${k}" value="${esc(p[k])}">`).join('');
    const where = isLoopback(p.redirect_uri) ? 'Claude Code on your computer' : 'Claude';
    return htmlRes(c, page('Connect Claude', `
      <h1>Connect <em>Claude</em></h1>
      <p>${esc(where)} is asking to use the onboarding portal as you. It will be able to:</p>
      <ul><li>Create draft onboardings from proposals you share with it</li><li>Read onboardings, progress and access checklists</li><li>Update internal AI briefs and add access items</li></ul>
      <div class="who">Signed in as <b>${esc(user.name)}</b><br><span class="muted">${esc(user.email)}</span></div>
      <p class="muted">Claude cannot send anything to clients, change a status or delete onboardings. You can disconnect any time on the Claude connector page in the portal.</p>
      <form method="post" action="/oauth/authorize">${hidden}<input type="hidden" name="csrf" value="${esc(csrf)}">
        <div class="row"><button name="decision" value="deny">Cancel</button><button class="primary" name="decision" value="allow">Allow</button></div>
      </form>`));
  });

  app.post('/oauth/authorize', async (c) => {
    const form = await c.req.parseBody();
    const p = Object.fromEntries(PARAMS.map((k) => [k, String(form[k] || '')]));
    const v = await validate(c, p);
    if (v.page) return htmlRes(c, page('Sign-in problem', `<h1>Something is <em>off</em></h1><p>${esc(v.page)}</p>`), 400);
    if (v.redirectError) return redirectWith(c, p.redirect_uri, { error: v.redirectError, state: p.state });
    const user = await sessionUser(c);
    if (!user) return htmlRes(c, page('Signed out', '<h1>Please sign in <em>again</em></h1><p>Your session ended. Go back to Claude and try connecting again.</p>'), 401);
    const expected = await csrfFor(c, user, p);
    if (String(form.csrf || '') !== expected) return htmlRes(c, page('Expired', '<h1>This page <em>expired</em></h1><p>Go back to Claude and try connecting again.</p>'), 400);
    if (form.decision !== 'allow') return redirectWith(c, p.redirect_uri, { error: 'access_denied', state: p.state });
    const code = randomToken();
    await c.env.DB.prepare('INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, scope, expires_at) VALUES (?,?,?,?,?,?,?)')
      .bind(await sha256(code), v.client.id, user.id, p.redirect_uri, p.code_challenge, SCOPE, inSecs(CODE_TTL)).run();
    return redirectWith(c, p.redirect_uri, { code, state: p.state, iss: baseUrl(c) });
  });

  async function readForm(c) {
    const ct = (c.req.header('content-type') || '').toLowerCase();
    if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) return c.req.parseBody();
    if (ct.includes('application/json')) return c.req.json();
    return null;
  }
  const tokenErr = (c, error, desc, status = 400) => c.json({ error, ...(desc ? { error_description: desc } : {}) }, status, { 'Cache-Control': 'no-store' });

  app.post('/oauth/token', async (c) => {
    const db = c.env.DB;
    const f = await readForm(c);
    if (!f) return tokenErr(c, 'invalid_request', 'Use application/x-www-form-urlencoded.', 415);
    const grant = String(f.grant_type || '');
    const clientId = String(f.client_id || '');
    if (grant === 'authorization_code') {
      const codeHash = await sha256(String(f.code || ''));
      const row = await db.prepare('SELECT * FROM oauth_codes WHERE code_hash = ?').bind(codeHash).first();
      if (!row) return tokenErr(c, 'invalid_grant', 'Unknown or used code.');
      await db.prepare('DELETE FROM oauth_codes WHERE code_hash = ?').bind(codeHash).run(); // single use
      if (new Date(row.expires_at) < new Date()) return tokenErr(c, 'invalid_grant', 'Code expired.');
      if (clientId && clientId !== row.client_id) return tokenErr(c, 'invalid_grant', 'Client mismatch.');
      if (String(f.redirect_uri || '') !== row.redirect_uri) return tokenErr(c, 'invalid_grant', 'redirect_uri mismatch.');
      if ((await sha256(String(f.code_verifier || ''))) !== row.code_challenge) return tokenErr(c, 'invalid_grant', 'PKCE verification failed.');
      const u = await db.prepare('SELECT id FROM users WHERE id = ? AND active = 1').bind(row.user_id).first();
      if (!u) return tokenErr(c, 'invalid_grant', 'Account is not active.');
      return c.json(await issueTokens(db, row.client_id, row.user_id), 200, { 'Cache-Control': 'no-store' });
    }
    if (grant === 'refresh_token') {
      const h = await sha256(String(f.refresh_token || ''));
      const row = await db.prepare("SELECT t.* FROM oauth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.kind = 'refresh' AND t.revoked = 0 AND u.active = 1").bind(h).first();
      if (!row || new Date(row.expires_at) < new Date()) return tokenErr(c, 'invalid_grant', 'Refresh token is not valid.');
      if (clientId && clientId !== row.client_id) return tokenErr(c, 'invalid_grant', 'Client mismatch.');
      await db.prepare('UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?').bind(h).run(); // rotate
      return c.json(await issueTokens(db, row.client_id, row.user_id), 200, { 'Cache-Control': 'no-store' });
    }
    return tokenErr(c, 'unsupported_grant_type');
  });

  app.post('/oauth/revoke', async (c) => {
    const f = (await readForm(c)) || {};
    if (f.token) await c.env.DB.prepare('UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?').bind(await sha256(String(f.token))).run();
    return c.body(null, 200);
  });
}
