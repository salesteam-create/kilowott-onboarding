import { COMPANY_FIELDS, accessItemsFor } from './catalog.js';

export const STEP_DEFS = [
  { id: 'welcome', label: 'Welcome', short: 'Overview of the engagement' },
  { id: 'company', label: 'Company & invoicing', short: 'Billing and signatory details' },
  { id: 'contract', label: 'Contract review', short: 'Read, comment, clarify' },
  { id: 'commercials', label: 'Commercials', short: 'Milestones and payment terms' },
  { id: 'costs', label: 'Third-party costs', short: 'Approve recommended tools' },
  { id: 'ai', label: 'AI usage costs', short: 'Estimates and monthly cap' },
  { id: 'access', label: 'Access & accounts', short: 'Grant access to your tools' },
  { id: 'brand', label: 'Brand & context', short: 'Assets, goals, audience' },
  { id: 'stakeholders', label: 'People', short: 'Contacts and approvals' },
  { id: 'kickoff', label: 'Review & kickoff', short: 'Submit and book kickoff' },
];

export function openThreads(config, data, comments) {
  const threads = (data && data.threads) || {};
  const byClause = {};
  (comments || []).forEach((c) => { byClause[c.clause_id] = (byClause[c.clause_id] || 0) + 1; });
  return Object.keys(byClause).filter((cid) => !(threads[cid] && threads[cid].resolved));
}

// A document counts as agreed only if the client agreed after its last edit by the team.
export function isAgreed(doc, data = {}) {
  const a = ((data.contract || {}).agreed || {})[doc.id];
  if (!a || !a.at) return false;
  return !doc.updatedAt || a.at >= doc.updatedAt;
}

export function computeSteps(config, data = {}, comments = []) {
  const steps = [];
  const items = accessItemsFor(config);
  for (const def of STEP_DEFS) {
    let visible = true, done = false, detail = '';
    switch (def.id) {
      case 'welcome':
        done = !!data.welcomeSeen; break;
      case 'company': {
        const req = COMPANY_FIELDS.filter((f) => f.required);
        const c = data.company || {};
        const n = req.filter((f) => String(c[f.key] || '').trim()).length;
        done = n === req.length; detail = `${n}/${req.length} required fields`; break;
      }
      case 'contract': {
        const open = openThreads(config, data, comments).length;
        if ((config.contracts || []).length) {
          const docs = config.contracts;
          const n = docs.filter((d) => isAgreed(d, data)).length;
          done = n === docs.length && open === 0;
          detail = open ? `${open} open discussion${open > 1 ? 's' : ''}` : `${n}/${docs.length} documents agreed`;
          break;
        }
        done = !!(data.contract && data.contract.reviewed) && open === 0;
        detail = open ? `${open} open discussion${open > 1 ? 's' : ''}` : (data.contract && data.contract.reviewed ? 'Reviewed' : 'Not reviewed yet');
        break;
      }
      case 'commercials':
        done = !!(data.ack && data.ack.commercials); break;
      case 'costs': {
        const lines = config.costs || [];
        visible = lines.length > 0;
        const dec = (data.costs || {});
        const n = lines.filter((l) => dec[l.id] && (dec[l.id].decision === 'approved' || dec[l.id].decision === 'declined')).length;
        done = n === lines.length; detail = `${n}/${lines.length} decided`; break;
      }
      case 'ai':
        visible = !!(config.ai && config.ai.enabled);
        done = !!(data.ai && data.ai.approved); break;
      case 'access': {
        visible = items.length > 0;
        const st = data.access || {};
        const n = items.filter((i) => st[i.id] && ['client_done', 'verified', 'na'].includes(st[i.id].status)).length;
        const v = items.filter((i) => st[i.id] && ['verified', 'na'].includes(st[i.id].status)).length;
        done = n === items.length; detail = `${n}/${items.length} granted · ${v} verified`; break;
      }
      case 'brand':
        done = !!(data.brand && data.brand.done); break;
      case 'stakeholders': {
        const p = (data.people || {}).primary || {};
        done = !!(p.name && p.email); break;
      }
      case 'kickoff':
        done = !!data.submittedAt; break;
    }
    if (visible) steps.push({ ...def, done, detail });
  }
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, total: steps.length, percent: Math.round((doneCount / steps.length) * 100) };
}

export function accessSummary(config, data = {}) {
  const items = accessItemsFor(config);
  const st = data.access || {};
  const count = (s) => items.filter((i) => (st[i.id] && st[i.id].status) === s).length;
  return { total: items.length, pending: items.length - count('client_done') - count('verified') - count('issue') - count('na'), clientDone: count('client_done'), verified: count('verified') + count('na'), issue: count('issue') };
}
