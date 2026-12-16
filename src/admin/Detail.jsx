import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { MODULES, ACCESS_ITEMS, COMPANY_FIELDS, BRAND_FIELDS, STAKEHOLDER_ROLES, AI_BILLING_OPTIONS, accessItemsFor, rid } from '../../shared/catalog.js';
import { computeSteps, accessSummary, openThreads } from '../../shared/progress.js';
import ContractAdmin from './ContractAdmin.jsx';
import { Avatar, Bar, StatusBadge, Icon, Field, Input, Textarea, Select, StatusIco, ACCESS_STATUS, fmtDate, timeAgo, money, useToast } from '../ui.jsx';

const TABS = [
  ['overview', 'Overview'], ['setup', 'Setup'], ['responses', 'Client details'], ['contract', 'Contract'], ['access', 'Access'], ['costs', 'Costs & approvals'],
];

export default function Detail() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'overview';
  const [ob, setOb] = useState(null);
  const [toast, show] = useToast();
  const load = () => api.get(`/api/admin/onboardings/${id}`).then(setOb);
  useEffect(() => { load(); }, [id]);
  if (!ob) return <div className="empty">Loading…</div>;

  const prog = computeSteps(ob.config, ob.data, ob.comments);
  const acc = accessSummary(ob.config, ob.data);
  const threads = openThreads(ob.config, ob.data, ob.comments).length;
  const counts = { contract: threads, access: acc.clientDone };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="row mb-8"><StatusBadge status={ob.status} /><span className="muted small">Created {fmtDate(ob.createdAt)}</span></div>
          <h1>{ob.clientName}</h1>
          <div className="date">{ob.projectName}</div>
        </div>
        <div className="row">
          <a className="btn" href={`/o/${ob.token}`} target="_blank" rel="noreferrer"><Icon.eye />View as client</a>
          <OwnerSelect ob={ob} onDone={load} />
          <StatusSelect ob={ob} onDone={load} />
        </div>
      </div>
      <div className="tabs">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setSp({ tab: k })}>{l}{counts[k] ? <span className="count">{counts[k]}</span> : null}</button>)}
      </div>
      {tab === 'overview' && <Overview ob={ob} prog={prog} acc={acc} reload={load} show={show} />}
      {tab === 'setup' && <Setup ob={ob} reload={load} show={show} />}
      {tab === 'responses' && <Responses ob={ob} show={show} />}
      {tab === 'contract' && ((ob.config.contracts || []).length || !(ob.config.clauses || []).length ? <ContractAdmin ob={ob} setOb={setOb} reload={load} show={show} /> : <Contract ob={ob} setOb={setOb} reload={load} />)}
      {tab === 'access' && <Access ob={ob} setOb={setOb} />}
      {tab === 'costs' && <Costs ob={ob} />}
      {toast}
    </>
  );
}

function OwnerSelect({ ob, onDone }) {
  const { users } = useOutletContext();
  const owner = users.find((u) => u.id === ob.ownerId);
  return (
    <div className="row" style={{ gap: 6 }}>
      {owner && <Avatar user={owner} />}
      <select className="select" title="Account manager" style={{ width: 'auto', borderRadius: 999 }} value={ob.ownerId || ''} onChange={async (e) => { await api.put(`/api/admin/onboardings/${ob.id}/owner`, { ownerId: e.target.value }); onDone(); }}>
        {!ob.ownerId && <option value="">Unassigned</option>}
        {users.filter((u) => u.active || u.id === ob.ownerId).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
    </div>
  );
}

function AiBrief({ ob, show }) {
  const b = (ob.internal || {}).aiBrief;
  if (!b) return null;
  const qs = b.clientQuestions || [];
  const email = `Hi ${ob.clientName} team,

Thank you again for choosing Kilowott. Before we kick off, a few quick questions so we can plan the work properly:

${qs.map((q, i) => `${i + 1}. ${q}`).join('\n')}

You can also answer these, along with the rest of the onboarding, here: ${location.origin}/o/${ob.token}

Best regards,`;
  return (
    <div className="card" style={{ borderColor: 'var(--blue-soft)' }}>
      <div className="row between mb-8"><div className="card-title" style={{ margin: 0 }}><Icon.spark /> AI brief (internal)</div>{b.via && <span className="badge blue">{b.via}</span>}<span className="muted small">{b.by ? `${b.by}, ` : ''}{b.at ? new Date(b.at).toLocaleDateString() : ''}{b.fileName ? ` · ${b.fileName}` : ''}</span></div>
      <p>{b.summary}</p>
      {qs.length > 0 && <>
        <div className="row between mt-16 mb-8"><div className="label">Questions to ask the client</div><button className="btn sm" onClick={() => { navigator.clipboard.writeText(email); show('Client email draft copied'); }}><Icon.doc />Copy as email</button></div>
        <ol style={{ paddingLeft: 18, margin: 0 }}>{qs.map((q, i) => <li key={i} className="small" style={{ marginBottom: 4 }}>{q}</li>)}</ol>
      </>}
      {(b.internalNotes || []).length + (b.contractFlags || []).length > 0 && <>
        <div className="label mt-16 mb-8">Watch-outs</div>
        {(b.internalNotes || []).map((n, i) => <p key={i} className="small" style={{ marginBottom: 4 }}>• {n}</p>)}
        {(b.contractFlags || []).map((n, i) => <p key={`c${i}`} className="small" style={{ marginBottom: 4 }}>• <b>Contract:</b> {n}</p>)}
      </>}
    </div>
  );
}

function StatusSelect({ ob, onDone }) {
  return (
    <select className="select" style={{ width: 'auto', borderRadius: 999 }} value={ob.status} onChange={async (e) => { await api.put(`/api/admin/onboardings/${ob.id}/status`, { status: e.target.value }); onDone(); }}>
      {[['draft', 'Draft'], ['sent', 'Sent to client'], ['in_progress', 'In progress'], ['submitted', 'Submitted'], ['complete', 'Complete'], ['archived', 'Archived']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function Overview({ ob, prog, acc, reload, show }) {
  const nav = useNavigate();
  const link = `${location.origin}/o/${ob.token}`;
  async function rotate() {
    if (!confirm('Create a new client link? The current link will stop working.')) return;
    await api.post(`/api/admin/onboardings/${ob.id}/rotate-link`); reload(); show('New link created');
  }
  async function del() {
    if (!confirm(`Delete the onboarding for ${ob.clientName}? This cannot be undone.`)) return;
    await api.del(`/api/admin/onboardings/${ob.id}`); nav('/admin');
  }
  return (
    <div className="grid-2" style={{ gridTemplateColumns: '1.3fr 1fr', alignItems: 'start' }}>
      <div>
        <AiBrief ob={ob} show={show} />
        <div className="card">
          <div className="card-title">Client link</div>
          <p className="muted small">Send this private link to the client. Anyone with the link can view and fill in this onboarding.</p>
          <div className="copybox"><code>{link}</code><button className="btn sm" onClick={() => { navigator.clipboard.writeText(link); show('Link copied'); }}><Icon.link />Copy</button></div>
          <div className="row mt-16"><button className="btn sm ghost" onClick={rotate}>Reset link</button></div>
        </div>
        <div className="card">
          <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Progress</div><span className="num">{prog.percent}%</span></div>
          <Bar value={prog.percent} tone="navy" />
          <table className="table mt-16">
            <tbody>
              {prog.steps.map((s, i) => (
                <tr key={s.id}>
                  <td style={{ width: 40 }}><StatusIco status={s.done ? 'verified' : 'pending'} /></td>
                  <td><div style={{ fontWeight: 500 }}>{i + 1}. {s.label}</div>{s.detail && <div className="muted small">{s.detail}</div>}</td>
                  <td style={{ textAlign: 'right' }}>{s.done ? <span className="badge green">Done</span> : <span className="badge">Open</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div className="grid-2">
          <div className="card stat"><div className="label">Access verified</div><div className="value">{acc.verified}<span className="muted" style={{ fontSize: 22 }}>/{acc.total}</span></div><div className="sub">{acc.clientDone} waiting for you</div></div>
          <div className="card stat" style={{ marginTop: 0 }}><div className="label">Fee</div><div className="value" style={{ fontSize: 32 }}>{money(ob.config.totalFee, ob.config.currency) || '-'}</div><div className="sub">{ob.config.engagement === 'retainer' ? 'Retainer' : 'Project'} · {ob.config.currency}</div></div>
        </div>
        <div className="card mt-16">
          <div className="card-title">Activity</div>
          {ob.activity.length === 0 ? <p className="muted">No activity yet.</p> : (
            <ul className="activity">
              {ob.activity.slice(0, 25).map((a) => <li key={a.id}><b>{a.actor === 'client' ? ob.clientName : a.actor}</b> {a.message.charAt(0).toLowerCase() + a.message.slice(1)}<div className="muted small">{timeAgo(a.created_at)}</div></li>)}
            </ul>
          )}
        </div>
        <div className="row mt-16"><button className="btn sm ghost" style={{ color: 'var(--red)' }} onClick={del}><Icon.trash />Delete onboarding</button></div>
      </div>
    </div>
  );
}

// ---------------- Setup editor ----------------
function Setup({ ob, reload, show }) {
  const [c, setC] = useState(() => JSON.parse(JSON.stringify(ob.config)));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => { setC((s) => ({ ...s, [k]: v })); setDirty(true); };
  const setAg = (k, v) => set('agency', { ...c.agency, [k]: v });
  const setAi = (k, v) => set('ai', { ...c.ai, [k]: v });
  const listOps = (key) => ({
    update: (i, patch) => set(key, c[key].map((x, j) => (j === i ? { ...x, ...patch } : x))),
    remove: (i) => set(key, c[key].filter((_, j) => j !== i)),
    add: (item) => set(key, [...(c[key] || []), item]),
    move: (i, d) => { const a = [...c[key]]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set(key, a); },
  });
  async function save() {
    setSaving(true);
    await api.put(`/api/admin/onboardings/${ob.id}/config`, c);
    setSaving(false); setDirty(false); show('Setup saved'); reload();
  }
  function toggleModule(m) {
    const mods = c.modules.includes(m) ? c.modules.filter((x) => x !== m) : [...c.modules, m];
    const access = new Set(c.access);
    if (!c.modules.includes(m)) ACCESS_ITEMS.filter((a) => a.modules.includes(m)).forEach((a) => access.add(a.id));
    set('modules', mods);
    setC((s) => ({ ...s, modules: mods, access: [...access] }));
  }
  const toggleAccess = (aid) => set('access', c.access.includes(aid) ? c.access.filter((x) => x !== aid) : [...c.access, aid]);
  const groups = useMemo(() => { const g = {}; ACCESS_ITEMS.forEach((a) => { (g[a.group] = g[a.group] || []).push(a); }); return g; }, []);
  const ms = listOps('milestones'), cl = listOps('clauses'), co = listOps('costs'), tm = listOps('team'), ca = listOps('customAccess');
  const aiOps = {
    update: (i, p) => setAi('lines', c.ai.lines.map((x, j) => (j === i ? { ...x, ...p } : x))),
    remove: (i) => setAi('lines', c.ai.lines.filter((_, j) => j !== i)),
  };
  const pctTotal = c.milestones.reduce((a, m) => a + (Number(m.percent) || 0), 0);

  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="card" style={{ position: 'sticky', top: 10, zIndex: 5, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 18px' }}>
        <span className="muted small" style={{ flex: 1 }}>{dirty ? 'You have unsaved changes. The client sees updates after you save.' : 'Everything here is what the client sees.'}</span>
        <button className="btn primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>

      <div className="card">
        <div className="card-title">Basics</div>
        <div className="form-grid">
          <Field label="Client name"><Input value={c.clientName} onChange={(v) => set('clientName', v)} /></Field>
          <Field label="Project name"><Input value={c.projectName} onChange={(v) => set('projectName', v)} /></Field>
          <Field label="Engagement type"><Select value={c.engagement} onChange={(v) => set('engagement', v)} options={[{ value: 'project', label: 'Project' }, { value: 'retainer', label: 'Retainer' }]} /></Field>
          <Field label="Currency"><Select value={c.currency} onChange={(v) => set('currency', v)} options={['USD', 'EUR', 'GBP', 'INR', 'AED', 'SEK', 'AUD', 'CAD']} /></Field>
        </div>
        <div className="label mb-8">Services</div>
        <div className="pills">{MODULES.map((m) => <button type="button" key={m.id} className={`pill toggle ${c.modules.includes(m.id) ? 'active' : ''}`} onClick={() => toggleModule(m.id)}>{m.label}</button>)}</div>
      </div>

      <div className="card">
        <div className="card-title">Welcome & scope</div>
        <Field label="Welcome message"><Textarea value={c.welcome} onChange={(v) => set('welcome', v)} rows={3} /></Field>
        <Field label="Scope of work" hint="From the proposal. Each line becomes a bullet for the client."><Textarea value={c.scope} onChange={(v) => set('scope', v)} rows={7} /></Field>
        <Field label="Timeline"><Textarea value={c.timeline} onChange={(v) => set('timeline', v)} rows={2} /></Field>
        <Field label="Kickoff booking link" hint="Calendly, HubSpot meetings or Google appointment link"><Input value={c.kickoffLink} onChange={(v) => set('kickoffLink', v)} /></Field>
        <div className="label mb-8 mt-16">Your team</div>
        {(c.team || []).map((t, i) => (
          <div key={i} className="editable-row" style={{ gridTemplateColumns: '1fr 1.4fr 1.2fr auto' }}>
            <Input value={t.name} onChange={(v) => tm.update(i, { name: v })} placeholder="Name" />
            <Input value={t.role} onChange={(v) => tm.update(i, { role: v })} placeholder="Role" />
            <Input value={t.email} onChange={(v) => tm.update(i, { email: v })} placeholder="Email (optional)" />
            <button className="icon-btn" onClick={() => tm.remove(i)}><Icon.trash /></button>
          </div>
        ))}
        <button className="btn sm mt-8" onClick={() => tm.add({ name: '', role: '', email: '' })}><Icon.plus />Add team member</button>
      </div>

      <div className="card">
        <div className="card-title">Commercials & milestones</div>
        <div className="form-grid">
          <Field label={`Total fee (${c.currency})`} hint="Number only, e.g. 24000. For retainers, the monthly fee."><Input value={c.totalFee} onChange={(v) => set('totalFee', v)} /></Field>
          <Field label="Payment terms"><Input value={c.paymentTerms} onChange={(v) => set('paymentTerms', v)} /></Field>
        </div>
        <div className="label mb-8">Milestones {pctTotal ? <span className={`badge ${pctTotal === 100 ? 'green' : 'red'}`} style={{ marginLeft: 6 }}>{pctTotal}% total</span> : null}</div>
        {c.milestones.map((m, i) => (
          <div key={m.id || i} className="editable-row" style={{ gridTemplateColumns: '1.3fr 90px 1.8fr auto' }}>
            <Input value={m.name} onChange={(v) => ms.update(i, { name: v })} placeholder="Milestone" />
            <Input value={m.percent ?? ''} onChange={(v) => ms.update(i, { percent: v === '' ? null : Number(v) })} placeholder="%" type="number" />
            <Input value={m.trigger} onChange={(v) => ms.update(i, { trigger: v })} placeholder="When it is invoiced" />
            <button className="icon-btn" onClick={() => ms.remove(i)}><Icon.trash /></button>
          </div>
        ))}
        <button className="btn sm mt-8" onClick={() => ms.add({ id: rid(), name: '', percent: null, trigger: '' })}><Icon.plus />Add milestone</button>
      </div>

      <div className="card">
        <div className="card-title">Third-party costs</div>
        <p className="muted small">Recommended tools and services. The client approves or declines each line.</p>
        {c.costs.map((x, i) => (
          <div key={x.id} className="editable-row" style={{ gridTemplateColumns: '1.2fr 1.6fr 100px 110px auto' }}>
            <Input value={x.name} onChange={(v) => co.update(i, { name: v })} placeholder="Item" />
            <Input value={x.purpose} onChange={(v) => co.update(i, { purpose: v })} placeholder="Why we recommend it" />
            <Input value={x.amount} onChange={(v) => co.update(i, { amount: v })} placeholder="Amount" />
            <Select value={x.cycle} onChange={(v) => co.update(i, { cycle: v })} options={['monthly', 'annual', 'one-time', 'usage-based']} />
            <button className="icon-btn" onClick={() => co.remove(i)}><Icon.trash /></button>
            <Select value={x.payer} onChange={(v) => co.update(i, { payer: v })} options={['Client pays vendor', 'Kilowott pays, re-billed at cost']} style={{ gridColumn: '1 / 3' }} />
            <Input value={x.owner} onChange={(v) => co.update(i, { owner: v })} placeholder="Account owner" style={{ gridColumn: '3 / 5' }} />
          </div>
        ))}
        <button className="btn sm mt-8" onClick={() => co.add({ id: rid(), name: '', purpose: '', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' })}><Icon.plus />Add cost line</button>
      </div>

      <div className="card">
        <div className="row between"><div className="card-title" style={{ margin: 0 }}>AI usage costs</div>
          <label className="row small"><input type="checkbox" checked={!!c.ai.enabled} onChange={(e) => setAi('enabled', e.target.checked)} />Show to client</label></div>
        {c.ai.enabled && <>
          <p className="muted small mt-8">Monthly estimates in {c.currency}. Low / expected / high gives the client a realistic range.</p>
          {c.ai.lines.map((l, i) => (
            <div key={l.id} className="editable-row" style={{ gridTemplateColumns: '1.2fr 1.8fr 80px 80px 80px auto' }}>
              <Input value={l.tool} onChange={(v) => aiOps.update(i, { tool: v })} placeholder="Tool" />
              <Input value={l.useCase} onChange={(v) => aiOps.update(i, { useCase: v })} placeholder="What it is used for" />
              <Input value={l.low} onChange={(v) => aiOps.update(i, { low: v })} placeholder="Low" />
              <Input value={l.expected} onChange={(v) => aiOps.update(i, { expected: v })} placeholder="Exp." />
              <Input value={l.high} onChange={(v) => aiOps.update(i, { high: v })} placeholder="High" />
              <button className="icon-btn" onClick={() => aiOps.remove(i)}><Icon.trash /></button>
            </div>
          ))}
          <button className="btn sm mt-8" onClick={() => setAi('lines', [...c.ai.lines, { id: rid(), tool: '', useCase: '', low: '', expected: '', high: '' }])}><Icon.plus />Add AI line</button>
          <div className="form-grid mt-16">
            <Field label="How it is billed"><Select value={c.ai.billing} onChange={(v) => setAi('billing', v)} options={AI_BILLING_OPTIONS} /></Field>
            <div className="form-grid" style={{ gap: '0 12px' }}>
              <Field label={`Monthly cap (${c.currency})`}><Input value={c.ai.cap} onChange={(v) => setAi('cap', v)} /></Field>
              <Field label="Alert at (% of cap)"><Input value={c.ai.alert} onChange={(v) => setAi('alert', v)} /></Field>
            </div>
            <Field label="Note to client" ><Textarea value={c.ai.note} onChange={(v) => setAi('note', v)} rows={3} /></Field>
          </div>
        </>}
      </div>

      <div className="card">
        <div className="card-title">Access checklist</div>
        <p className="muted small">Pre-selected from the services. Tick or untick anything, or add a custom item.</p>
        {Object.entries(groups).map(([g, items]) => (
          <div key={g}>
            <div className="group-title">{g}</div>
            <div className="mod-grid">
              {items.map((a) => (
                <button type="button" key={a.id} className={`mod ${c.access.includes(a.id) ? 'on' : ''}`} onClick={() => toggleAccess(a.id)}>
                  <div className="t" style={{ fontSize: 14 }}>{a.label}</div>
                  <div className="d">{a.modules.map((m) => (MODULES.find((x) => x.id === m) || {}).label).join(', ')}</div>
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="group-title">Custom items</div>
        {(c.customAccess || []).map((a, i) => (
          <div key={a.id} className="editable-row" style={{ gridTemplateColumns: '1fr 1.6fr auto' }}>
            <Input value={a.label} onChange={(v) => ca.update(i, { label: v })} placeholder="Item name" />
            <Input value={(a.steps || []).join(' | ')} onChange={(v) => ca.update(i, { steps: v.split('|').map((s) => s.trim()) })} placeholder="Steps, separated by |" />
            <button className="icon-btn" onClick={() => ca.remove(i)}><Icon.trash /></button>
          </div>
        ))}
        <button className="btn sm mt-8" onClick={() => ca.add({ id: `custom_${rid(6)}`, group: 'Other', label: '', method: 'info', why: '', ask: 'Details', steps: [] })}><Icon.plus />Add custom access item</button>
        <div className="form-grid mt-24">
          <Field label="Access email shown to client"><Input value={c.agency.accessEmail} onChange={(v) => setAg('accessEmail', v)} /></Field>
          <Field label="Google Ads MCC ID"><Input value={c.agency.mccId} onChange={(v) => setAg('mccId', v)} /></Field>
          <Field label="Meta Business ID"><Input value={c.agency.metaBusinessId} onChange={(v) => setAg('metaBusinessId', v)} /></Field>
        </div>
      </div>

      {!(c.clauses || []).length ? (
      <div className="card">
        <div className="card-title">Contract documents</div>
        <p className="muted small">{(c.contracts || []).map((d) => d.title).join(', ') || 'None yet'}. Choose documents, fill client details and edit the text in the Contract tab.</p>
      </div>
      ) : (
      <div className="card">
        <div className="card-title">Contract clauses</div>
        <p className="muted small">Draft SOW shown to the client clause by clause. Use {'{clientName}'} and {'{agencyName}'} as placeholders.</p>
        {c.clauses.map((x, i) => (
          <div key={x.id} className="editable-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <div>
              <Input value={x.title} onChange={(v) => cl.update(i, { title: v })} placeholder="Clause title" />
              <Textarea value={x.body} onChange={(v) => cl.update(i, { body: v })} rows={3} style={{ marginTop: 6 }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <button className="icon-btn" title="Move up" onClick={() => cl.move(i, -1)} style={{ transform: 'rotate(-90deg)' }}><Icon.chevron /></button>
              <button className="icon-btn" title="Move down" onClick={() => cl.move(i, 1)} style={{ transform: 'rotate(90deg)' }}><Icon.chevron /></button>
              <button className="icon-btn" title="Remove" onClick={() => cl.remove(i)}><Icon.trash /></button>
            </div>
          </div>
        ))}
        <button className="btn sm mt-8" onClick={() => cl.add({ id: `c${rid(6)}`, title: '', body: '' })}><Icon.plus />Add clause</button>
      </div>
      )}
    </div>
  );
}

// ---------------- Responses ----------------
function KV({ fields, values }) {
  return (
    <dl className="kv">
      {fields.map((f) => <React.Fragment key={f.key}><dt>{f.label}</dt><dd>{values[f.key] ? String(values[f.key]) : <span className="muted">-</span>}</dd></React.Fragment>)}
    </dl>
  );
}

function Responses({ ob, show }) {
  const d = ob.data;
  const co = d.company || {};
  const people = d.people || {};
  const ms = ob.config.milestones || [];
  const fee = Number(ob.config.totalFee) || 0;
  const financeEmail = `Hi team, we have won a new project and I'm sharing the details here

Deal Name: ${ob.projectName}
Deal ID:
Client Name: ${co.companyName || ob.clientName}
Deal Value: ${money(ob.config.totalFee, ob.config.currency)}
Invoicing Milestones:
${ms.map((m, i) => `${i + 1}. ${m.name}${m.percent ? ` (${m.percent}%${fee ? `, ${money(fee * m.percent / 100, ob.config.currency)}` : ''})` : ''} - ${m.trigger}`).join('\n')}

Invoicing details:
Company Name: ${co.companyName || ''}
Company Address: ${co.companyAddress || ''}
Tax ID: ${co.taxId || ''}
Billing Email: ${co.billingEmail || ''}
Secondary Contact Email: ${co.secondaryEmail || ''}
PO Required: ${co.poRequired || 'No'}${co.poNumber ? ` (${co.poNumber})` : ''}
Name of Signatory: ${co.signatoryName || ''}
Designation: ${co.signatoryTitle || ''}
Email of Signatory: ${co.signatoryEmail || ''}
Address of Signatory: ${co.signatoryAddress || ''}`;
  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Company & invoicing</div>
          <button className="btn sm" onClick={() => { navigator.clipboard.writeText(financeEmail); show('Finance email draft copied'); }}><Icon.doc />Copy finance email draft</button></div>
        <KV fields={COMPANY_FIELDS} values={co} />
      </div>
      <div className="card">
        <div className="card-title">People</div>
        <table className="table"><thead><tr><th>Role</th><th>Name</th><th>Title</th><th>Email</th><th>Phone</th></tr></thead>
          <tbody>{STAKEHOLDER_ROLES.map((r) => { const p = people[r.key] || {}; return <tr key={r.key}><td>{r.label}</td><td>{p.name || '-'}</td><td>{p.title || '-'}</td><td>{p.email || '-'}</td><td>{p.phone || '-'}</td></tr>; })}</tbody>
        </table>
        <div className="mt-16"><dl className="kv"><dt>Preferred channel</dt><dd>{people.channel || '-'}</dd><dt>Working hours / time zone</dt><dd>{people.timezone || '-'}</dd></dl></div>
      </div>
      <div className="card">
        <div className="card-title">Brand & context</div>
        <KV fields={BRAND_FIELDS} values={d.brand || {}} />
      </div>
      <div className="card">
        <div className="card-title">Kickoff</div>
        <dl className="kv"><dt>Submitted</dt><dd>{d.submittedAt ? fmtDate(d.submittedAt, true) : 'Not yet'}</dd><dt>Preferred kickoff times</dt><dd>{(d.kickoff || {}).times || '-'}</dd><dt>Questions for kickoff</dt><dd>{(d.kickoff || {}).questions || '-'}</dd></dl>
      </div>
    </div>
  );
}

// ---------------- Contract ----------------
function Contract({ ob, setOb, reload }) {
  const [drafts, setDrafts] = useState({});
  const threads = ob.data.threads || {};
  const byClause = {};
  ob.comments.forEach((c) => { (byClause[c.clause_id] = byClause[c.clause_id] || []).push(c); });
  async function reply(cid) {
    const body = (drafts[cid] || '').trim(); if (!body) return;
    const r = await api.post(`/api/admin/onboardings/${ob.id}/comments`, { clauseId: cid, body });
    setDrafts((d) => ({ ...d, [cid]: '' })); setOb({ ...ob, comments: r.comments });
  }
  async function resolve(cid, resolved) {
    const r = await api.put(`/api/admin/onboardings/${ob.id}/threads/${cid}`, { resolved });
    setOb({ ...ob, data: r.data });
  }
  const reviewed = ob.data.contract && ob.data.contract.reviewed;
  return (
    <div style={{ maxWidth: 920 }}>
      <div className="card flat mb-16"><div className="row between"><span>{reviewed ? <span className="badge green">Client marked the contract as reviewed</span> : <span className="badge">Client has not finished reviewing</span>}</span><span className="muted small">{Object.keys(byClause).length} clause{Object.keys(byClause).length === 1 ? "" : "s"} with comments</span></div></div>
      {ob.config.clauses.map((cl, i) => {
        const cs = byClause[cl.id] || [];
        const res = threads[cl.id] && threads[cl.id].resolved;
        return (
          <div key={cl.id} className="clause">
            <div className="clause-head" style={{ cursor: 'default' }}>
              <span className="n">{String(i + 1).padStart(2, '0')}</span><span className="tt">{cl.title}</span>
              {cs.length > 0 && (res ? <span className="badge green">Resolved</span> : <span className="badge red">Open</span>)}
            </div>
            {cs.length > 0 && (
              <>
                <div className="clause-body small">{cl.body}</div>
                <div className="thread">
                  {cs.map((m) => <div key={m.id} className={`msg ${m.author === 'kilowott' ? 'kw' : ''}`}><div className="who">{m.author_name}<span className="when">{timeAgo(m.created_at)}</span></div><div className="body">{m.body}</div></div>)}
                  <textarea className="textarea" rows={2} placeholder="Reply to the client…" value={drafts[cl.id] || ''} onChange={(e) => setDrafts({ ...drafts, [cl.id]: e.target.value })} />
                  <div className="row mt-8">
                    <button className="btn sm primary" onClick={() => reply(cl.id)}>Reply</button>
                    {res ? <button className="btn sm" onClick={() => resolve(cl.id, false)}>Reopen</button> : <button className="btn sm" onClick={() => resolve(cl.id, true)}><Icon.check />Mark resolved</button>}
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------- Access ----------------
function Access({ ob, setOb }) {
  const items = accessItemsFor(ob.config);
  const st = ob.data.access || {};
  const [notes, setNotes] = useState({});
  async function setStatus(itemId, status) {
    const r = await api.put(`/api/admin/onboardings/${ob.id}/access/${itemId}`, { status, ...(notes[itemId] !== undefined ? { adminNote: notes[itemId] } : {}) });
    setOb({ ...ob, data: r.data });
  }
  const order = { client_done: 0, issue: 1, pending: 2, verified: 3, na: 4 };
  const sorted = [...items].sort((a, b) => order[(st[a.id] || {}).status || 'pending'] - order[(st[b.id] || {}).status || 'pending']);
  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead><tr><th style={{ width: 40 }} /><th>Item</th><th>Client response</th><th>Status</th><th style={{ width: 300 }}>Your action</th></tr></thead>
          <tbody>
            {sorted.map((a) => {
              const s = st[a.id] || {};
              const status = s.status || 'pending';
              return (
                <tr key={a.id}>
                  <td><StatusIco status={status} /></td>
                  <td><div style={{ fontWeight: 500 }}>{a.label}</div><div className="muted small">{a.group}</div></td>
                  <td className="small">{s.value && <div><b>{a.ask || 'Details'}:</b> {s.value}</div>}{s.note && <div className="muted">{s.note}</div>}{!s.value && !s.note && <span className="muted">-</span>}</td>
                  <td><span className={`badge ${ACCESS_STATUS[status].tone}`}>{ACCESS_STATUS[status].label}</span>{s.adminBy && <div className="muted small mt-8">by {s.adminBy}</div>}</td>
                  <td>
                    <div className="row wrap" style={{ gap: 6 }}>
                      <button className="btn sm" onClick={() => setStatus(a.id, 'verified')}><Icon.check />Verified</button>
                      <button className="btn sm" onClick={() => setStatus(a.id, 'issue')}>Issue</button>
                      <button className="btn sm ghost" onClick={() => setStatus(a.id, 'na')}>N/A</button>
                      {status !== 'pending' && <button className="btn sm ghost" onClick={() => setStatus(a.id, 'pending')}>Reset</button>}
                    </div>
                    <input className="input sm mt-8" placeholder="Note to client (shown if Issue)" defaultValue={s.adminNote || ''} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} onBlur={() => notes[a.id] !== undefined && api.put(`/api/admin/onboardings/${ob.id}/access/${a.id}`, { adminNote: notes[a.id] })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- Costs ----------------
function Costs({ ob }) {
  const dec = ob.data.costs || {};
  const ai = ob.config.ai || {};
  const aid = ob.data.ai || {};
  const label = { approved: ['Approved', 'green'], declined: ['Declined', ''], question: ['Has a question', 'amber'] };
  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="card">
        <div className="card-title">Third-party cost decisions</div>
        {ob.config.costs.length === 0 ? <p className="muted">No cost lines set up.</p> : (
          <table className="table"><thead><tr><th>Item</th><th>Cost</th><th>Decision</th><th>Client note</th></tr></thead>
            <tbody>{ob.config.costs.map((l) => { const d = dec[l.id] || {}; const [t, tone] = label[d.decision] || ['Waiting', '']; return (
              <tr key={l.id}><td><div style={{ fontWeight: 500 }}>{l.name}</div><div className="muted small">{l.purpose}</div></td><td className="num">{money(l.amount, ob.config.currency) || 'TBC'} <span className="muted">/ {l.cycle}</span></td><td><span className={`badge ${tone}`}>{t}</span></td><td className="small">{d.note || '-'}</td></tr>
            ); })}</tbody></table>
        )}
      </div>
      {ai.enabled && (
        <div className="card">
          <div className="card-title">AI usage approval</div>
          <dl className="kv">
            <dt>Status</dt><dd>{aid.approved ? <span className="badge green">Approved {aid.approvedAt ? fmtDate(aid.approvedAt) : ''}</span> : <span className="badge">Not approved yet</span>}</dd>
            <dt>Monthly cap</dt><dd>{money(aid.cap || ai.cap, ob.config.currency) || '-'}{aid.cap && aid.cap !== ai.cap ? <span className="badge amber" style={{ marginLeft: 8 }}>Client changed from {money(ai.cap, ob.config.currency)}</span> : null}</dd>
            <dt>Billing</dt><dd>{ai.billing}</dd>
            <dt>Client question</dt><dd>{aid.question || '-'}</dd>
          </dl>
        </div>
      )}
      <div className="card">
        <div className="card-title">Commercials</div>
        <dl className="kv"><dt>Acknowledged</dt><dd>{ob.data.ack && ob.data.ack.commercials ? <span className="badge green">Yes, {fmtDate(ob.data.ack.at, true)} by {ob.data.ack.by || 'client'}</span> : <span className="badge">Not yet</span>}</dd></dl>
      </div>
    </div>
  );
}
