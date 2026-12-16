// Contract templates: parsing, placeholder resolution and rendering.
// Template source format (see /contracts/*.md):
//   front matter (type, title, entity, source) between --- lines
//   "## Heading" starts a section; clients comment per section
//   lines: "1.2 text" clause, "- text" bullet, "| a | b |" table row, "[[signatures]]", else paragraph
//   placeholders: {{key}} or {{key|default}}

export const CONTRACT_TYPES = [
  { type: 'msa', label: 'Master Service Agreement', short: 'MSA', defaultOn: true, hint: 'Base terms with Kilowott Agency Pvt Ltd. Signed once per client.' },
  { type: 'sow', label: 'Statement of Work', short: 'SOW', defaultOn: true, hint: 'Scope, commercials and milestones for this project.' },
  { type: 'nda', label: 'Non-Disclosure Agreement', short: 'NDA', defaultOn: false, hint: 'Only if the client asks for one before sharing information.' },
  { type: 'dpa', label: 'Data Processing Agreement', short: 'DPA', defaultOn: false, hint: 'When we handle personal data for an EU/EEA client (GDPR).' },
  { type: 'partnership', label: 'Partnership Agreement', short: 'Partnership', defaultOn: false, hint: 'Equity or partnership deals with Kilowott AS. Needs Judah.' },
];
export const typeLabel = (t) => (CONTRACT_TYPES.find((x) => x.type === t) || { label: t }).label;

export const ENTITIES = {
  india: { name: 'Kilowott Agency Private Limited', signer: 'Caleb Fernandez', title: 'Director', address: 'Nordic Intent HQ, Lane 4, PDA Colony, Bardez Goa 403521, India' },
  norway: { name: 'Kilowott AS', signer: 'Judah Ben Fernandez', title: 'Byråleder', address: 'Haugstentunet 16, 1637 Gamle Fredrikstad, Norway' },
};

// Labels for placeholders. "auto" ones are filled from the onboarding; the rest the team fills per client.
export const PLACEHOLDERS = {
  effective_date: { label: 'Effective date', auto: true },
  signing_date: { label: 'Signing date', auto: true },
  client_name: { label: 'Client registered name', auto: true },
  client_org_no: { label: 'Client org. / tax number', auto: true },
  client_address: { label: 'Client registered address', auto: true },
  client_signatory_name: { label: 'Client signatory name', auto: true },
  client_signatory_title: { label: 'Client signatory designation', auto: true },
  client_signatory_email: { label: 'Client signatory email', auto: true },
  client_signatory_address: { label: 'Client signatory address', auto: true },
  client_secondary_email: { label: 'Client secondary contact email', auto: true },
  client_billing_email: { label: 'Client billing email', auto: true },
  project_name: { label: 'Project name', auto: true },
  project_summary: { label: 'Project summary (what we are building and why)', multiline: true },
  scope: { label: 'Scope (one item per line)', auto: true, multiline: true },
  commercials: { label: 'Commercials (fee lines)', auto: true, multiline: true },
  milestones_table: { label: 'Invoicing milestones table', auto: true, multiline: true },
  main_agreement: { label: 'Main agreement this DPA sits under', auto: true },
  client_platforms: { label: 'Client platforms holding personal data (one per line)', multiline: true },
  special_category_data: { label: 'Special category data processed (Art. 9)', multiline: true },
  additional_data_categories: { label: 'Extra personal data categories (one "- item" per line)', multiline: true },
  additional_data_subjects: { label: 'Extra data subject categories (one "- item" per line)', multiline: true },
  sensitive_data_note: { label: 'Sensitive data note for SCC Annex I' },
  platform_description: { label: 'Platform description' },
  arbitration_seat: { label: 'Seat of arbitration' },
  court: { label: 'Court for SCC disputes' },
  prior_work: { label: 'Earlier work with the company', multiline: true },
  consideration_table: { label: 'Consideration table (| Component | Value | Cash | Shares |)', multiline: true },
  consideration_summary: { label: 'Consideration summary (totals, cash, shares, board seat)', multiline: true },
  share_count: { label: 'Number and class of shares' },
  share_registration: { label: 'Share acquisition and registration details', multiline: true },
  share_settles: { label: 'What the shares settle' },
  share_value: { label: 'Total share value' },
  share_allocation_note: { label: 'Share allocation note', multiline: true },
  dividend_year: { label: 'First dividend year' },
  future_cash_percent: { label: 'Future work: cash %' },
  future_share_percent: { label: 'Future work: shares %' },
  revenue_expected: { label: 'When revenue is expected' },
  preferred_partner_months: { label: 'Preferred partner period (months)' },
  board_nominee: { label: 'Board nominee' },
  general_meeting_date: { label: 'General meeting date' },
  dno_insurance: { label: 'D&O insurance wording', multiline: true },
  compliance_scope: { label: 'Regulatory compliance detail (starts with ", including ...")' },
};
export const phLabel = (k) => (PLACEHOLDERS[k] && PLACEHOLDERS[k].label) || k.replace(/_/g, ' ');

const PH_RE = /\{\{\s*([a-z0-9_]+)\s*(?:\|([^}]*))?\}\}/g;

export function parseFrontMatter(src) {
  const m = String(src || '').match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  if (!m) return { meta, body: String(src || '') };
  m[1].split('\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  return { meta, body: String(src).slice(m[0].length) };
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'section';

export function parseSections(body) {
  const sections = [];
  let cur = null;
  const seen = {};
  for (const line of String(body || '').split('\n')) {
    const h = line.match(/^##\s+(.*)$/);
    if (h) {
      let id = slug(h[1]);
      seen[id] = (seen[id] || 0) + 1;
      if (seen[id] > 1) id += '-' + seen[id];
      cur = { id, heading: h[1].trim(), lines: [] };
      sections.push(cur);
    } else {
      if (!cur) { cur = { id: 'intro', heading: '', lines: [] }; sections.push(cur); }
      cur.lines.push(line);
    }
  }
  sections.forEach((s) => { while (s.lines.length && !s.lines[s.lines.length - 1].trim()) s.lines.pop(); while (s.lines.length && !s.lines[0].trim()) s.lines.shift(); });
  return sections.filter((s) => s.heading || s.lines.length);
}

export function placeholdersIn(body) {
  const out = new Set();
  String(body || '').replace(PH_RE, (_, k) => { out.add(k); return ''; });
  return [...out];
}

// ---- values ----
const ORD = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function longDate(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d)) return String(iso || '');
  return `${ORD(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const fmtMoney = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

export function autoValues(config = {}, data = {}, doc = {}) {
  const co = data.company || {};
  const v = {
    effective_date: longDate(doc.effectiveDate || doc.addedAt),
    signing_date: '________________',
    client_name: co.companyName || config.clientName || '',
    client_org_no: co.taxId || '',
    client_address: co.companyAddress || '',
    client_signatory_name: co.signatoryName || '',
    client_signatory_title: co.signatoryTitle || '',
    client_signatory_email: co.signatoryEmail || '',
    client_signatory_address: co.signatoryAddress || '',
    client_secondary_email: co.secondaryEmail || '',
    client_billing_email: co.billingEmail || '',
    project_name: config.projectName || '',
    scope: String(config.scope || '').trim(),
  };
  const cur = config.currency || '';
  const fee = Number(String(config.totalFee || '').replace(/[^0-9.]/g, ''));
  if (fee) v.commercials = `${config.projectName || 'Project fee'}: ${cur} ${fmtMoney(fee)}`;
  const ms = (config.milestones || []).filter((m) => m.name);
  if (ms.length) {
    const rows = ['| Invoicing Milestone | Trigger | Fee (' + cur + ') |'];
    ms.forEach((m) => {
      const amt = fee && m.percent ? fmtMoney((fee * Number(m.percent)) / 100) : (m.percent ? `${m.percent}%` : '');
      rows.push(`| ${m.name} | ${m.trigger || ''} | ${amt} |`);
    });
    if (fee && ms.some((m) => m.percent)) rows.push(`| Total |  | ${fmtMoney(fee)} ${cur} |`);
    v.milestones_table = rows.join('\n');
  }
  if (v.client_name) v.main_agreement = `the Master Service Agreement between ${v.client_name} and Kilowott Agency Private Limited dated ${v.effective_date}, including every Statement of Work issued under it`;
  return v;
}

// value for key: team override > auto > template default. Returns { value, missing, source }
export function resolver(config, data, doc) {
  const auto = autoValues(config, data, doc);
  const vars = (doc && doc.vars) || {};
  return (key, def) => {
    if (vars[key] !== undefined && String(vars[key]).trim() !== '') return { value: String(vars[key]), source: 'custom' };
    if (auto[key]) return { value: auto[key], source: 'auto' };
    if (def !== undefined) return { value: def, source: 'default' };
    return { value: '', missing: true, source: 'missing' };
  };
}

// Expand whole-line multi-line placeholders, then split each line into typed blocks with inline parts.
export function renderSection(section, resolve) {
  const lines = [];
  for (const raw of section.lines) {
    const whole = raw.trim().match(/^\{\{\s*([a-z0-9_]+)\s*(?:\|([^}]*))?\}\}$/);
    if (whole) {
      const r = resolve(whole[1], whole[2]);
      if (r.missing) { lines.push(raw); continue; }
      if (!String(r.value).trim()) continue;
      String(r.value).split('\n').forEach((l) => lines.push(l));
      continue;
    }
    lines.push(raw);
  }
  const blocks = [];
  let table = null;
  for (const line of lines) {
    const t = line.trim();
    if (!t) { table = null; continue; }
    if (t.startsWith('|')) {
      const cells = t.replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
      if (cells.every((x) => /^:?-*:?$/.test(x))) continue;
      if (!table) { table = { kind: 'table', rows: [] }; blocks.push(table); }
      table.rows.push(cells.map((x) => inline(x, resolve)));
      continue;
    }
    table = null;
    if (t === '[[signatures]]') { blocks.push({ kind: 'signatures' }); continue; }
    let m = t.match(/^(\d+(?:\.\d+)+)\s+(.*)$/);
    if (m) { blocks.push({ kind: 'clause', num: m[1], depth: m[1].split('.').length - 1, parts: inline(m[2], resolve) }); continue; }
    m = t.match(/^-\s+(.*)$/);
    if (m) { blocks.push({ kind: 'bullet', parts: inline(m[1], resolve) }); continue; }
    blocks.push({ kind: 'para', parts: inline(t, resolve) });
  }
  return blocks;
}

function inline(text, resolve) {
  const parts = [];
  let last = 0;
  String(text).replace(PH_RE, (all, key, def, idx) => {
    if (idx > last) parts.push({ t: text.slice(last, idx) });
    const r = resolve(key, def);
    parts.push({ ph: key, value: r.value, missing: !!r.missing, source: r.source });
    last = idx + all.length;
    return all;
  });
  if (last < text.length) parts.push({ t: text.slice(last) });
  return parts;
}

export function signatureBlock(doc, config, data) {
  const ent = ENTITIES[doc.entity] || ENTITIES.india;
  const co = (data && data.company) || {};
  return {
    left: { label: doc.type === 'dpa' ? 'For the Data Processor' : doc.type === 'nda' ? `For ${ent.name}` : 'For the Service Provider', name: ent.signer, title: ent.title, address: ent.address, entity: ent.name },
    right: { label: doc.type === 'dpa' ? 'For the Data Controller' : `For ${co.companyName || config.clientName || 'the Client'}`, name: co.signatoryName || '', title: co.signatoryTitle || '', address: co.signatoryAddress || co.companyAddress || '' },
  };
}
// Partnership signs for Kilowott AS / Company.
export function docSignature(doc, config, data) {
  const s = signatureBlock(doc, config, data);
  if (doc.type === 'partnership') { s.left.label = 'For Kilowott AS'; }
  return s;
}

export function missingIn(doc, config, data) {
  const resolve = resolver(config, data, doc);
  const out = new Set();
  const { body } = parseFrontMatter(doc.body);
  String(body).replace(PH_RE, (_, k, def) => { if (resolve(k, def).missing) out.add(k); return ''; });
  return [...out];
}

// ---- HTML (Drive export, printing) ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const partsHtml = (parts, mode) => parts.map((p) => {
  if (p.t !== undefined) return esc(p.t);
  if (mode === 'template') return `<span style="background:#fff3c4">{{${esc(p.ph)}}}</span>`;
  if (p.missing) return `<span style="background:#fff3c4">[${esc(phLabel(p.ph))}]</span>`;
  return esc(p.value);
}).join('');

// mode 'template' keeps placeholders visible ({{key}}); 'filled' resolves them.
export function docToHtml(doc, config = {}, data = {}, mode = 'filled') {
  const { meta, body } = parseFrontMatter(doc.body);
  const resolve = mode === 'template' ? (k, def) => ({ value: '', missing: true, def }) : resolver(config, data, doc);
  const title = doc.title || meta.title || typeLabel(doc.type);
  let h = `<h1 style="text-align:center">${esc(title)}</h1>`;
  for (const s of parseSections(body)) {
    if (s.heading && s.heading !== 'Parties' && s.heading !== 'Signatures') h += `<h2>${esc(s.heading)}</h2>`;
    let tableOpen = false;
    for (const b of renderSection(s, resolve)) {
      if (b.kind === 'table') {
        h += '<table border="1" cellpadding="6" style="border-collapse:collapse;width:100%">' + b.rows.map((r, i) => '<tr>' + r.map((c) => (i === 0 ? `<th>${partsHtml(c, mode)}</th>` : `<td>${partsHtml(c, mode)}</td>`)).join('') + '</tr>').join('') + '</table>';
      } else if (b.kind === 'clause') {
        h += `<p style="margin-left:${b.depth * 24}px">${esc(b.num)} ${partsHtml(b.parts, mode)}</p>`;
      } else if (b.kind === 'bullet') {
        h += `<p style="margin-left:24px">&bull; ${partsHtml(b.parts, mode)}</p>`;
      } else if (b.kind === 'signatures') {
        const sg = docSignature({ ...doc, entity: doc.entity || meta.entity }, config, data);
        const side = (x) => `<td style="vertical-align:top;width:50%"><b>${esc(x.label)}</b><br><br>Sign: ______________________<br>Name: ${esc(x.name || (mode === 'template' ? '{{client_signatory_name}}' : ''))}<br>Title: ${esc(x.title || (mode === 'template' ? '{{client_signatory_title}}' : ''))}<br>Address: ${esc(x.address || (mode === 'template' ? '{{client_signatory_address}}' : ''))}</td>`;
        h += `<table cellpadding="8" style="width:100%"><tr>${side(sg.left)}${side(sg.right)}</tr></table>`;
      } else {
        h += `<p>${partsHtml(b.parts, mode)}</p>`;
      }
      tableOpen = false;
    }
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Arial,sans-serif;font-size:11pt;line-height:1.5">${h}</body></html>`;
}
