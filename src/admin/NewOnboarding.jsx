import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { MODULES, ACCESS_ITEMS, AI_BILLING_OPTIONS, rid } from '../../shared/catalog.js';
import { Field, Input, Textarea, Select, Icon, money } from '../ui.jsx';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED', 'SEK', 'AUD', 'CAD'];

export default function NewOnboarding() {
  const { me, users } = useOutletContext();
  const [mode, setMode] = useState(me.ai.available ? 'ai' : 'manual');
  const [review, setReview] = useState(null);
  return (
    <div style={{ maxWidth: 980 }}>
      <div className="page-head"><div><h1>New <em>onboarding</em></h1><div className="date">Start from the proposal and let Claude pre-fill it, or set it up by hand.</div></div></div>
      {!review && (
        <div className="segmented mb-16">
          <button className={mode === 'ai' ? 'active' : ''} onClick={() => setMode('ai')}>From a proposal (AI)</button>
          <button className={mode === 'manual' ? 'active' : ''} onClick={() => setMode('manual')}>Manual setup</button>
        </div>
      )}
      {review ? <Review result={review} users={users} me={me} onBack={() => setReview(null)} />
        : mode === 'ai' ? <Analyse me={me} onResult={setReview} /> : <Manual users={users} me={me} />}
    </div>
  );
}

// ---------------- Step 1: analyse ----------------
function Analyse({ me, onResult }) {
  const [tab, setTab] = useState('pdf');
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [clientName, setClientName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [elapsed, setElapsed] = useState(0);

  async function run() {
    setErr(''); setBusy(true); setElapsed(0);
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    try {
      let pdfBase64 = null;
      if (tab === 'pdf' && file) {
        pdfBase64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
      }
      const out = await api.post('/api/admin/ai/analyze', { text: tab === 'text' ? text : '', pdfBase64, fileName: file && tab === 'pdf' ? file.name : null, hints: { clientName } });
      onResult(out);
    } catch (x) { setErr(x.message); }
    clearInterval(t); setBusy(false);
  }

  if (!me.ai.available) {
    return (
      <div className="card">
        <div className="card-title">Claude is not connected yet</div>
        <p>To analyse proposals, connect a Claude API key in <Link to="/admin/profile">My profile</Link>, or ask an admin to add a team key in <Link to="/admin/settings">Agency settings</Link>.</p>
      </div>
    );
  }
  const ready = tab === 'pdf' ? !!file : text.trim().length > 50;
  const stage = elapsed < 8 ? 'Reading the proposal…' : elapsed < 25 ? 'Working out services, scope and fees…' : elapsed < 50 ? 'Matching the accesses the work needs…' : 'Writing questions for the client…';
  return (
    <div className="card">
      <div className="row between mb-16">
        <div className="card-title" style={{ margin: 0 }}>Analyse a proposal with Claude</div>
        <span className="badge blue"><Icon.spark />{me.ai.source === 'personal' ? 'Your Claude key' : 'Team Claude key'}</span>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button className={tab === 'pdf' ? 'active' : ''} onClick={() => setTab('pdf')}>Upload PDF</button>
        <button className={tab === 'text' ? 'active' : ''} onClick={() => setTab('text')}>Paste text</button>
      </div>
      {tab === 'pdf' ? (
        <label className="dropzone">
          <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} style={{ display: 'none' }} />
          <Icon.doc />
          <div><b>{file ? file.name : 'Choose the proposal PDF'}</b><div className="muted small">{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'Export Google Docs or slides as PDF first'}</div></div>
        </label>
      ) : (
        <Field label="Proposal text" hint="Paste the full proposal, or at least the scope, commercials and timeline."><Textarea value={text} onChange={setText} rows={10} /></Field>
      )}
      <div className="mt-16" style={{ maxWidth: 360 }}><Field label="Client name (optional)" hint="Helps if the proposal uses a short name"><Input value={clientName} onChange={setClientName} /></Field></div>
      {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
      <div className="row">
        <button className="btn red" disabled={!ready || busy} onClick={run}><Icon.spark />{busy ? 'Analysing…' : 'Analyse with Claude'}</button>
        {busy && <span className="muted small">{stage} ({elapsed}s, usually under a minute)</span>}
      </div>
    </div>
  );
}

// ---------------- Step 2: review ----------------
function Review({ result, users, me, onBack }) {
  const nav = useNavigate();
  const r = result.result;
  const [f, setF] = useState({
    clientName: r.clientName || '', projectName: r.projectName || '', engagement: r.engagement || 'project',
    currency: CURRENCIES.includes((r.currency || '').toUpperCase()) ? r.currency.toUpperCase() : 'USD',
    totalFee: r.totalFee || '', modules: r.modules || [], scope: (r.scope || []).join('\n'), timeline: r.timeline || '', ownerId: me.id,
  });
  const reasons = useMemo(() => Object.fromEntries((r.access || []).map((a) => [a.id, a.reason])), [r]);
  const [access, setAccess] = useState(() => new Set((r.access || []).map((a) => a.id)));
  const [custom, setCustom] = useState(() => (r.customAccess || []).map((c) => ({ ...c, on: true })));
  const [costs, setCosts] = useState(() => (r.thirdPartyCosts || []).map((c) => ({ ...c, on: true })));
  const [useMilestones, setUseMilestones] = useState((r.milestones || []).length > 0);
  const [useAi, setUseAi] = useState(!!(r.aiCosts && r.aiCosts.needed));
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const toggleModule = (id) => setF((s) => ({ ...s, modules: s.modules.includes(id) ? s.modules.filter((m) => m !== id) : [...s.modules, id] }));
  const toggleAccess = (id) => setAccess((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const recommended = ACCESS_ITEMS.filter((a) => access.has(a.id) || reasons[a.id]);
  const others = ACCESS_ITEMS.filter((a) => !reasons[a.id] && !access.has(a.id) && a.modules.some((m) => f.modules.includes(m)));

  async function create() {
    if (!f.clientName || !f.projectName) return alert('Client and project name are required.');
    if (!f.modules.length) return alert('Pick at least one service.');
    setBusy(true);
    const prefill = {
      scope: f.scope, timeline: f.timeline, totalFee: f.totalFee,
      access: ACCESS_ITEMS.filter((a) => access.has(a.id)).map((a) => a.id),
      customAccess: custom.filter((c) => c.on).map((c) => ({ id: `custom_${rid(6)}`, group: 'Other', label: c.label, method: 'info', why: c.reason, ask: 'Details', steps: c.steps || [] })),
      costs: costs.filter((c) => c.on).map((c) => ({ id: rid(), name: c.name, purpose: c.purpose, amount: c.amount, cycle: c.cycle, payer: 'Client pays vendor', owner: 'Client' })),
      internal: { aiBrief: { summary: r.summary, clientQuestions: r.clientQuestions || [], internalNotes: r.internalNotes || [], contractFlags: r.contractFlags || [], accessReasons: reasons, by: result.by, at: result.at, fileName: result.fileName, model: result.model } },
    };
    if (useMilestones) prefill.milestones = r.milestones.map((m) => ({ id: rid(), name: m.name, percent: m.percent ? Number(m.percent) : null, trigger: m.trigger }));
    if (useAi) prefill.ai = { enabled: true, lines: r.aiCosts.lines.map((l) => ({ ...l, id: rid() })), billing: AI_BILLING_OPTIONS[1], cap: r.aiCosts.suggestedCap || '', alert: '80', note: 'AI usage depends on volume and changes month to month. These are estimates based on the planned scope. We review actual usage with you every month and refine the estimate.' };
    const out = await api.post('/api/admin/onboardings', { clientName: f.clientName, projectName: f.projectName, modules: f.modules, engagement: f.engagement, currency: f.currency, ownerId: f.ownerId, prefill });
    nav(`/admin/o/${out.id}?tab=setup`);
  }

  return (
    <>
      <div className="card" style={{ background: 'var(--navy)', color: '#fff', borderColor: 'var(--navy)' }}>
        <div className="row between"><span className="label" style={{ color: '#9aa3b8' }}><Icon.spark /> Claude's read of the proposal</span><button className="btn sm" onClick={onBack}>Start over</button></div>
        <p className="mt-8" style={{ fontSize: 16, color: '#e3e7f0' }}>{r.summary}</p>
        <p className="small" style={{ color: '#9aa3b8', margin: 0 }}>Review everything below. Nothing is shared with the client until you send them the link.</p>
      </div>

      <div className="card">
        <div className="card-title">Basics</div>
        <div className="form-grid">
          <Field label="Client name" required><Input value={f.clientName} onChange={set('clientName')} /></Field>
          <Field label="Project name" required><Input value={f.projectName} onChange={set('projectName')} /></Field>
          <Field label="Engagement"><Select value={f.engagement} onChange={set('engagement')} options={[{ value: 'project', label: 'Project (milestone billing)' }, { value: 'retainer', label: 'Retainer (monthly billing)' }]} /></Field>
          <div className="form-grid" style={{ gap: '0 12px' }}>
            <Field label="Currency"><Select value={f.currency} onChange={set('currency')} options={CURRENCIES} /></Field>
            <Field label="Fee"><Input value={f.totalFee} onChange={set('totalFee')} placeholder="Not stated" /></Field>
          </div>
          <Field label="Account manager"><Select value={f.ownerId} onChange={set('ownerId')} options={users.filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))} /></Field>
        </div>
        <div className="label mb-8">Services</div>
        <div className="pills">{MODULES.map((m) => <button type="button" key={m.id} className={`pill toggle ${f.modules.includes(m.id) ? 'active' : ''}`} onClick={() => toggleModule(m.id)}>{m.label}</button>)}</div>
      </div>

      <div className="card">
        <div className="card-title">Scope & timeline</div>
        <Field label="Scope (one bullet per line)"><Textarea value={f.scope} onChange={set('scope')} rows={Math.min(12, Math.max(4, (r.scope || []).length + 1))} /></Field>
        <Field label="Timeline"><Textarea value={f.timeline} onChange={set('timeline')} rows={2} /></Field>
        {(r.milestones || []).length > 0 && (
          <label className="checkrow"><input type="checkbox" checked={useMilestones} onChange={(e) => setUseMilestones(e.target.checked)} />
            <span style={{ flex: 1 }}><b>Use the milestones from the proposal</b>
              {r.milestones.map((m, i) => <div key={i} className="small muted">{i + 1}. {m.name}{m.percent ? ` (${m.percent}%)` : ''}: {m.trigger}</div>)}</span></label>
        )}
      </div>

      <div className="card">
        <div className="row between"><div className="card-title" style={{ margin: 0 }}>Recommended accesses</div><span className="badge blue">{access.size} selected</span></div>
        <p className="muted small mt-8">Claude picked these from the proposal. Untick anything you do not need.</p>
        {recommended.map((a) => (
          <label key={a.id} className="checkrow mb-8"><input type="checkbox" checked={access.has(a.id)} onChange={() => toggleAccess(a.id)} />
            <span><b>{a.label}</b> <span className="muted small">· {a.group}</span>{reasons[a.id] && <div className="small muted">{reasons[a.id]}</div>}</span></label>
        ))}
        {custom.length > 0 && <div className="group-title">Not in our standard list</div>}
        {custom.map((c, i) => (
          <label key={i} className="checkrow mb-8"><input type="checkbox" checked={c.on} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
            <span><b>{c.label}</b><div className="small muted">{c.reason}</div></span></label>
        ))}
        {others.length > 0 && (
          <details className="mt-16"><summary className="small" style={{ cursor: 'pointer' }}>Other standard items for these services ({others.length})</summary>
            <div className="mod-grid mt-8">{others.map((a) => <button type="button" key={a.id} className={`mod ${access.has(a.id) ? 'on' : ''}`} onClick={() => toggleAccess(a.id)}><div className="t" style={{ fontSize: 14 }}>{a.label}</div><div className="d">{a.group}</div></button>)}</div>
          </details>
        )}
      </div>

      {(costs.length > 0 || (r.aiCosts && r.aiCosts.needed)) && (
        <div className="card">
          <div className="card-title">Third-party & AI costs</div>
          {costs.map((c, i) => (
            <label key={i} className="checkrow mb-8"><input type="checkbox" checked={c.on} onChange={(e) => setCosts(costs.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />
              <span style={{ flex: 1 }}><b>{c.name}</b> <span className="muted small">· {c.amount ? `${money(c.amount, f.currency)} / ${c.cycle}` : 'price to confirm'}</span><div className="small muted">{c.reason || c.purpose}</div></span></label>
          ))}
          {r.aiCosts && r.aiCosts.needed && (
            <label className="checkrow"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
              <span><b>Include the AI usage cost section</b>
                {r.aiCosts.lines.map((l, i) => <div key={i} className="small muted">{l.tool}: {l.useCase}{l.expected ? ` · ~${money(l.expected, f.currency)}/month` : ''}</div>)}</span></label>
          )}
          <p className="small muted mt-8">Amounts are only filled where the proposal states them. Add the rest in Setup.</p>
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title">Questions to ask the client</div>
          {(r.clientQuestions || []).length ? <ol style={{ paddingLeft: 18, margin: 0 }}>{r.clientQuestions.map((q, i) => <li key={i} className="small" style={{ marginBottom: 6 }}>{q}</li>)}</ol> : <p className="muted small">None.</p>}
        </div>
        <div className="card">
          <div className="card-title">For the team</div>
          {[...(r.internalNotes || []), ...(r.contractFlags || []).map((x) => `Contract: ${x}`)].map((n, i) => <p key={i} className="small" style={{ marginBottom: 6 }}>• {n}</p>)}
          {!(r.internalNotes || []).length && !(r.contractFlags || []).length && <p className="muted small">Nothing flagged.</p>}
        </div>
      </div>
      <p className="muted small mt-16">Questions and team notes stay internal. You will find them on the onboarding's Overview tab.</p>

      <div className="row mt-16"><button className="btn primary" disabled={busy} onClick={create}>{busy ? 'Creating…' : 'Create onboarding'}</button><button className="btn ghost" onClick={onBack}>Back</button></div>
    </>
  );
}

// ---------------- Manual ----------------
function Manual({ users, me }) {
  const nav = useNavigate();
  const [f, setF] = useState({ clientName: '', projectName: '', modules: [], engagement: 'project', currency: 'USD', scope: '', ownerId: me.id });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const toggle = (id) => setF((s) => ({ ...s, modules: s.modules.includes(id) ? s.modules.filter((m) => m !== id) : [...s.modules, id] }));
  async function submit(e) {
    e.preventDefault();
    if (!f.modules.length) return alert('Pick at least one service.');
    setBusy(true);
    const r = await api.post('/api/admin/onboardings', f);
    nav(`/admin/o/${r.id}?tab=setup`);
  }
  return (
    <form onSubmit={submit}>
      <div className="card">
        <div className="form-grid">
          <Field label="Client name" required><Input value={f.clientName} onChange={set('clientName')} required placeholder="Company name" /></Field>
          <Field label="Project name" required><Input value={f.projectName} onChange={set('projectName')} required placeholder="e.g. Website redesign + SEO" /></Field>
          <Field label="Engagement type"><Select value={f.engagement} onChange={set('engagement')} options={[{ value: 'project', label: 'Project (milestone billing)' }, { value: 'retainer', label: 'Retainer (monthly billing)' }]} /></Field>
          <Field label="Currency"><Select value={f.currency} onChange={set('currency')} options={CURRENCIES} /></Field>
          <Field label="Account manager"><Select value={f.ownerId} onChange={set('ownerId')} options={users.filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))} /></Field>
        </div>
      </div>
      <div className="card">
        <div className="card-title">Services</div>
        <p className="muted small">Each service switches on its own access checklist and cost items. Shared items like GA4 or DNS are only asked once.</p>
        <div className="mod-grid">
          {MODULES.map((m) => (
            <button type="button" key={m.id} className={`mod ${f.modules.includes(m.id) ? 'on' : ''}`} onClick={() => toggle(m.id)}>
              <div className="t">{m.label}</div><div className="d">{m.blurb}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <Field label="Scope summary" hint="Paste the scope from the proposal. You can edit everything after creating."><Textarea value={f.scope} onChange={set('scope')} rows={6} /></Field>
      </div>
      <div className="row mt-16"><button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create onboarding'}</button></div>
    </form>
  );
}
