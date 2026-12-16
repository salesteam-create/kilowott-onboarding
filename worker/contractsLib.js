// Contract template library helpers shared by the REST API and the Claude connector.
import { rid } from '../shared/catalog.js';
import { CONTRACT_TYPES, parseFrontMatter, parseSections } from '../shared/contracts.js';
import CONTRACT_SEEDS from '../shared/contractSeeds.js';

const now = () => new Date().toISOString();

// ---------- contract templates ----------
export async function ensureTemplates(db) {
  const n = await db.prepare('SELECT COUNT(*) AS n FROM contract_templates').first();
  if (n && n.n > 0) return;
  const t = now();
  await db.batch(CONTRACT_SEEDS.map((s) => db.prepare('INSERT INTO contract_templates (id, type, title, entity, version, body, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(rid(12), s.type, s.title, s.entity, 1, s.body, `Imported from ${s.source}`, 'Kilowott', t)));
}
export async function latestTemplates(db) {
  await ensureTemplates(db);
  const rows = (await db.prepare('SELECT * FROM contract_templates ORDER BY type, version DESC').all()).results;
  const out = {};
  for (const r of rows) { if (!out[r.type]) out[r.type] = { ...r, versions: 0 }; out[r.type].versions++; }
  return CONTRACT_TYPES.map((t) => out[t.type]).filter(Boolean);
}
export function docFromTemplate(tpl) {
  return { id: `d${rid(6)}`, type: tpl.type, title: tpl.title, entity: tpl.entity, templateId: tpl.id, version: tpl.version, body: tpl.body, vars: {}, addedAt: now(), updatedAt: null };
}
// Human label for a discussion thread id: legacy clause id, or "<docId>:<sectionId>".
export function threadLabel(config, cid) {
  const [docId, secId] = String(cid).split(':');
  const doc = secId && (config.contracts || []).find((d) => d.id === docId);
  if (doc) {
    const sec = parseSections(parseFrontMatter(doc.body).body).find((x) => x.id === secId);
    return `${doc.title}, ${sec ? (sec.heading || 'Opening') : secId}`;
  }
  const cl = (config.clauses || []).find((x) => x.id === cid);
  return cl ? cl.title : cid;
}

