import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { COMPANY_FIELDS, BRAND_FIELDS, STAKEHOLDER_ROLES, PAYMENT_RATIONALE, FOOTNOTES, accessItemsFor, fillPlaceholders, looksLikeSecret } from '../../shared/catalog.js';
import { computeSteps } from '../../shared/progress.js';
import ContractDoc from '../ContractDoc.jsx';
import { Icon, Logo, Field, Input, Textarea, Select, Bar, StatusIco, ACCESS_STATUS, useAutosave, SaveStatus, money, timeAgo, fmtDate, useToast } from '../ui.jsx';

export default function Portal() {
  const { token } = useParams();
  const [ob, setOb] = useState(null);
  const [err, setErr] = useState(null);
  const [step, setStep] = useState(null);
  const [menu, setMenu] = useState(false);
  const [toast, show] = useToast();
  const top = useRef();

  useEffect(() => {
    api.get(`/api/c/${token}`).then((r) => { setOb(r); }).catch(() => setErr(true));
  }, [token]);

  const base = `/api/c/${token}`;
  const saveSection = useCallback(async (section, value) => {
    // Optimistic local merge so checkboxes and buttons respond instantly.
    setOb((o) => {
      const d = { ...o.data };
      if (section === 'access') {
        const cur = { ...(d.access || {}) };
        Object.entries(value).forEach(([k, v]) => { cur[k] = { ...(cur[k] || {}), ...v }; });
        d.access = cur;
      } else if (value && typeof value === 'object') d[section] = { ...(d[section] || {}), ...value };
      else d[section] = value;
      return { ...o, data: d };
    });
    const r = await api.put(`${base}/section/${section}`, value);
    setOb((o) => ({ ...o, data: r.data }));
    return r;
  }, [base]);

  const prog = useMemo(() => ob && computeSteps(ob.config, ob.data, ob.comments), [ob]);
  useEffect(() => {
    if (prog && !step) {
      const first = prog.steps.find((s) => !s.done);
      setStep(first ? first.id : prog.steps[prog.steps.length - 1].id);
    }
  }, [prog]);

  if (err) return <div className="login-wrap"><div className="card login-card"><Logo /><h2>This link is not active</h2><p className="muted mt-8">Please contact your Kilowott account manager for a new link.</p></div></div>;
  if (!ob || !prog || !step) return <div className="empty">Loading…</div>;

  const idx = prog.steps.findIndex((s) => s.id === step);
  const go = (id) => { setStep(id); setMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const next = () => idx < prog.steps.length - 1 && go(prog.steps[idx + 1].id);
  const prev = () => idx > 0 && go(prog.steps[idx - 1].id);
  const ctx = { ob, setOb, saveSection, base, next, prev, show, go, prog };
  const Comp = STEPS[step];

  return (
    <div className="portal">
      <div className="mobile-top">
        <div><div style={{ fontWeight: 900, fontSize: 19 }}>KILOWOTT</div><div className="muted small">{prog.percent}% complete</div></div>
        <button className="btn sm" onClick={() => setMenu(!menu)}>Steps <Icon.down /></button>
      </div>
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <Logo sub="Client Onboarding" />
        <div style={{ padding: '0 12px 18px' }}>
          <div style={{ fontFamily: 'var(--serif)', fontSize: 21, lineHeight: 1.2 }}>{ob.clientName}</div>
          <div className="muted small mb-16">{ob.projectName}</div>
          <div className="row between mb-8"><span className="label">Progress</span><span className="num">{prog.percent}%</span></div>
          <Bar value={prog.percent} tone="red" />
        </div>
        <ol className="stepper">
          {prog.steps.map((s, i) => (
            <li key={s.id} className={`${s.id === step ? 'active' : ''} ${s.done ? 'done' : ''}`}>
              <button onClick={() => go(s.id)}>
                <span className="idx">{s.done ? <Icon.check /> : i + 1}</span>
                <span><div className="t">{s.label}</div><div className="s">{s.short}</div></span>
              </button>
            </li>
          ))}
        </ol>
        <div className="sidebar-foot small muted" style={{ display: 'block' }}>Your answers save automatically. You can close this page and come back any time using the same link.</div>
      </aside>
      <main className="portal-main" ref={top}>
        <Comp {...ctx} stepIndex={idx} stepInfo={prog.steps[idx]} />
        <div className="step-nav">
          <button className="btn ghost" onClick={prev} disabled={idx === 0}>Back</button>
          <span className="muted small">Step {idx + 1} of {prog.steps.length}</span>
          {idx < prog.steps.length - 1 ? <button className="btn primary" onClick={next}>Continue <Icon.chevron /></button> : <span />}
        </div>
      </main>
      {toast}
    </div>
  );
}

function StepHead({ n, title, children }) {
  return (
    <div className="step-head">
      <span className="label">Step {n}</span>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}

// ---------------- Welcome ----------------
function Welcome({ ob, saveSection, next }) {
  const c = ob.config;
  const scope = (c.scope || '').split('\n').map((s) => s.trim()).filter(Boolean);
  async function start() { if (!ob.data.welcomeSeen) await saveSection('welcomeSeen', true); next(); }
  return (
    <>
      <div className="hero mb-16">
        <span className="label" style={{ color: '#9aa3b8' }}>Welcome</span>
        <h1 className="mt-8">Hello, <em style={{ color: '#ff6b81' }}>{ob.clientName}</em></h1>
        <p className="mt-16" style={{ maxWidth: 560, fontSize: 16 }}>{c.welcome}</p>
        <button className="btn red mt-8" onClick={start}>Let's get started <Icon.chevron /></button>
      </div>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card" style={{ marginTop: 0 }}>
          <div className="card-title">What we will deliver</div>
          {scope.length ? <ul style={{ paddingLeft: 18, margin: 0 }}>{scope.map((s, i) => <li key={i} style={{ marginBottom: 8 }}>{s}</li>)}</ul> : <p className="muted">Your scope will appear here.</p>}
          {c.timeline && <><div className="card-title mt-24">Timeline</div><p>{c.timeline}</p></>}
        </div>
        <div>
          {(c.team || []).length > 0 && (
            <div className="card" style={{ marginTop: 0 }}>
              <div className="card-title">Your Kilowott team</div>
              {c.team.map((t, i) => <div key={i} className="row" style={{ padding: '8px 0' }}><div className="avatar sm red">{(t.name || '?').slice(0, 1)}</div><div><div style={{ fontWeight: 500 }}>{t.name}</div><div className="muted small">{t.role}{t.email ? ` · ${t.email}` : ''}</div></div></div>)}
            </div>
          )}
          <div className="card">
            <div className="card-title">How this works</div>
            <ol style={{ paddingLeft: 18, margin: 0 }} className="small">
              <li>Share your company and invoicing details.</li>
              <li>Review the contract. Comment on any clause you want to discuss.</li>
              <li>Review the commercials and approve recommended costs.</li>
              <li>Grant access to your accounts with step-by-step guides.</li>
              <li>Tell us about your brand and goals, then book the kickoff.</li>
            </ol>
            <p className="muted small mt-8">Most clients finish in 20 to 30 minutes. You can stop and continue any time.</p>
          </div>
          <div className="card">
            <div className="card-title">Ways of working</div>
            <p className="small mb-8">This is a remote engagement. We meet and work together over Google Meet or Zoom, Slack and email.</p>
          </div>
        </div>
      </div>
    </>
  );
}

// ---------------- Company ----------------
function Company({ ob, saveSection, stepIndex }) {
  const [v, update, status] = useAutosave(ob.data.company, (p) => saveSection('company', p));
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Company & <em>invoicing</em></>}>These details go on your contract and invoices. Please make sure they match your registered company information.</StepHead>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Company</div><SaveStatus status={status} /></div>
        <div className="form-grid">
          {COMPANY_FIELDS.map((f) => (
            <div key={f.key} className={f.type === 'textarea' ? 'full' : ''}>
              {f.key === 'signatoryName' && <div className="card-title mt-16">Authorised signatory</div>}
              <Field label={f.label} hint={f.hint} required={f.required}>
                {f.type === 'textarea' ? <Textarea value={v[f.key]} onChange={(x) => update({ [f.key]: x })} rows={2} />
                  : f.type === 'select' ? <Select value={v[f.key] || f.options[0]} onChange={(x) => update({ [f.key]: x })} options={f.options} />
                  : <Input type={f.type || 'text'} value={v[f.key]} onChange={(x) => update({ [f.key]: x })} />}
              </Field>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ---------------- Contract ----------------
function Contract(props) {
  return (props.ob.config.contracts || []).length ? <ContractDocs {...props} /> : <LegacyContract {...props} />;
}

function ContractDocs({ ob, setOb, base, stepIndex, show }) {
  const docs = ob.config.contracts;
  const [active, setActive] = useState(docs[0].id);
  const [open, setOpen] = useState({});
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(() => localStorage.getItem('kw_client_name') || ((ob.data.people || {}).primary || {}).name || (ob.data.company || {}).signatoryName || '');
  const doc = docs.find((d) => d.id === active) || docs[0];
  const threads = ob.data.threads || {};
  const byKey = {};
  ob.comments.forEach((c) => { (byKey[c.clause_id] = byKey[c.clause_id] || []).push(c); });
  const openIn = (d) => Object.keys(byKey).filter((k) => k.startsWith(d.id + ':') && !(threads[k] && threads[k].resolved)).length;
  const agreedAt = (d) => { const a = ((ob.data.contract || {}).agreed || {})[d.id]; return a && a.at && (!d.updatedAt || a.at >= d.updatedAt) ? a : null; };
  const needName = () => { if (!name.trim()) { alert('Please add your name first, so our team knows who is writing.'); return true; } localStorage.setItem('kw_client_name', name); return false; };
  async function send(key) {
    const body = (draft[key] || '').trim(); if (!body || needName()) return;
    if (looksLikeSecret(body) && !confirm('This looks like it contains a password or key. Comments are not a safe place for those. Send anyway?')) return;
    const r = await api.post(`${base}/comments`, { clauseId: key, body, name });
    setOb((o) => ({ ...o, comments: r.comments, data: r.data }));
    setDraft({ ...draft, [key]: '' });
    show('Comment sent to Kilowott');
  }
  async function agree(d, val) {
    if (val && needName()) return;
    setBusy(true);
    try {
      const r = await api.post(`${base}/contracts/${d.id}/agree`, { agreed: val, name });
      setOb((o) => ({ ...o, data: r.data }));
      show(val ? `Thanks. You agreed to the ${d.title}.` : 'Agreement withdrawn');
    } finally { setBusy(false); }
  }
  const openHere = openIn(doc);
  const ag = agreedAt(doc);
  const edited = doc.updatedAt && ((ob.data.contract || {}).agreed || {})[doc.id] && !ag;
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Contract <em>review</em></>}>These are the full draft agreements for your project. Read each one, comment on any section you want to discuss, and our team will reply here. When you are happy with a document, mark it as agreed. We send the final versions for signature once everything is agreed.</StepHead>
      <div className="card flat mb-16">
        <div className="row between wrap">
          <div className="doc-tabs">
            {docs.map((d) => {
              const n = openIn(d), a = agreedAt(d);
              return (
                <button key={d.id} className={`doc-tab ${d.id === doc.id ? 'on' : ''}`} onClick={() => setActive(d.id)}>
                  {d.title}
                  {n ? <span className="badge amber">{n}</span> : a ? <span className="badge green">Agreed</span> : null}
                </button>
              );
            })}
          </div>
          <div className="row no-print"><span className="small muted">Commenting as</span><input className="input sm" style={{ width: 180 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>
        </div>
      </div>
      {edited && <div className="callout amber mb-16">Kilowott updated this document after you agreed to it. Please read it again and confirm.</div>}
      <div className="card doc-card">
        <div className="row between mb-16 no-print">
          <div className="muted small">{openHere ? `${openHere} open discussion${openHere > 1 ? 's' : ''} in this document` : 'No open discussions in this document'}</div>
          <button className="btn sm" onClick={() => window.print()}>Print or save as PDF</button>
        </div>
        <h2 className="doc-title">{doc.title}</h2>
        <ContractDoc
          doc={doc} config={ob.config} data={ob.data}
          sectionHead={(sec) => {
            const key = `${doc.id}:${sec.id}`, cs = byKey[key] || [];
            const res = threads[key] && threads[key].resolved;
            return (
              <button className={`btn sm ghost no-print ${cs.length ? '' : 'faint'}`} onClick={() => setOpen({ ...open, [key]: !(open[key] ?? cs.length > 0) })}>
                {cs.length ? (res ? <span className="badge green">Resolved</span> : <span className="badge amber">{cs.length} comment{cs.length > 1 ? 's' : ''}</span>) : 'Comment'}
              </button>
            );
          }}
          sectionFoot={(sec) => {
            const key = `${doc.id}:${sec.id}`, cs = byKey[key] || [];
            if (!(open[key] ?? cs.length > 0)) return null;
            return (
              <div className="thread no-print">
                {cs.map((m) => <div key={m.id} className={`msg ${m.author === 'kilowott' ? 'kw' : ''}`}><div className="who">{m.author === 'kilowott' ? `${m.author_name} · Kilowott` : m.author_name}<span className="when">{timeAgo(m.created_at)}</span></div><div className="body">{m.body}</div></div>)}
                <textarea className="textarea" rows={2} placeholder={cs.length ? 'Reply…' : `Question or change request about "${sec.heading || 'this section'}"…`} value={draft[key] || ''} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
                <SecretWarning text={draft[key]} />
                <button className="btn sm primary mt-8" onClick={() => send(key)} disabled={!(draft[key] || '').trim()}>Send comment</button>
              </div>
            );
          }}
        />
      </div>
      <label className={`checkrow mt-16 no-print ${openHere ? 'disabled' : ''}`}>
        <input type="checkbox" disabled={busy || (!!openHere && !ag)} checked={!!ag} onChange={(e) => agree(doc, e.target.checked)} />
        <span><b>I have read the {doc.title} and agree to it.</b><div className="muted small">{openHere && !ag ? 'You can agree once the open discussions on this document are resolved.' : ag ? `Agreed by ${ag.name || 'you'} ${timeAgo(ag.at)}.` : 'This is not a signature. We send the final version for signature once every document is agreed.'}</div></span>
      </label>
    </>
  );
}

function LegacyContract({ ob, setOb, base, saveSection, stepIndex, show }) {
  const [open, setOpen] = useState({});
  const [draft, setDraft] = useState({});
  const [name, setName] = useState(() => localStorage.getItem('kw_client_name') || ((ob.data.people || {}).primary || {}).name || (ob.data.company || {}).signatoryName || '');
  const threads = ob.data.threads || {};
  const byClause = {};
  ob.comments.forEach((c) => { (byClause[c.clause_id] = byClause[c.clause_id] || []).push(c); });
  const openCount = Object.keys(byClause).filter((k) => !(threads[k] && threads[k].resolved)).length;
  const reviewed = ob.data.contract && ob.data.contract.reviewed;
  async function send(cid) {
    const body = (draft[cid] || '').trim(); if (!body) return;
    if (!name.trim()) return alert('Please add your name so our team knows who is asking.');
    localStorage.setItem('kw_client_name', name);
    const r = await api.post(`${base}/comments`, { clauseId: cid, body, name });
    setOb((o) => ({ ...o, comments: r.comments, data: r.data }));
    setDraft({ ...draft, [cid]: '' });
    show('Comment sent to Kilowott');
  }
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Contract <em>review</em></>}>Here is the draft Statement of Work. Read through each clause. If anything needs clarifying or changing, comment directly on that clause and our team will reply here.</StepHead>
      <div className="card flat mb-16">
        <div className="row between wrap">
          <div className="row">{openCount ? <span className="badge amber">{openCount} open discussion{openCount > 1 ? 's' : ''}</span> : <span className="badge green">No open discussions</span>}<span className="muted small">{ob.config.clauses.length} clauses</span></div>
          <div className="row"><span className="small muted">Commenting as</span><input className="input sm" style={{ width: 180 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>
        </div>
      </div>
      {ob.config.clauses.map((cl, i) => {
        const cs = byClause[cl.id] || [];
        const isOpen = open[cl.id] ?? (cs.length > 0);
        const res = threads[cl.id] && threads[cl.id].resolved;
        return (
          <div key={cl.id} className="clause">
            <div className="clause-head" onClick={() => setOpen({ ...open, [cl.id]: !isOpen })}>
              <span className="n">{String(i + 1).padStart(2, '0')}</span>
              <span className="tt">{cl.title}</span>
              {cs.length > 0 && (res ? <span className="badge green">Resolved</span> : <span className="badge amber">{cs.length} comment{cs.length > 1 ? 's' : ''}</span>)}
              <span style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', display: 'inline-grid', width: 18 }}><Icon.chevron /></span>
            </div>
            {isOpen && (
              <>
                <div className="clause-body">{fillPlaceholders(cl.body, ob.config)}</div>
                <div className="thread">
                  {cs.map((m) => <div key={m.id} className={`msg ${m.author === 'kilowott' ? 'kw' : ''}`}><div className="who">{m.author === 'kilowott' ? `${m.author_name} · Kilowott` : m.author_name}<span className="when">{timeAgo(m.created_at)}</span></div><div className="body">{m.body}</div></div>)}
                  <textarea className="textarea" rows={2} placeholder={cs.length ? 'Reply…' : 'Have a question or want to suggest a change? Write it here…'} value={draft[cl.id] || ''} onChange={(e) => setDraft({ ...draft, [cl.id]: e.target.value })} />
                  <SecretWarning text={draft[cl.id]} />
                  <button className="btn sm primary mt-8" onClick={() => send(cl.id)} disabled={!(draft[cl.id] || '').trim()}>Send comment</button>
                </div>
              </>
            )}
          </div>
        );
      })}
      <label className="checkrow mt-16">
        <input type="checkbox" checked={!!reviewed} onChange={(e) => saveSection('contract', { reviewed: e.target.checked, at: new Date().toISOString() })} />
        <span><b>I have read all the clauses.</b><div className="muted small">Any open comments will be resolved with our team. Once everything is agreed, we will send the final version for signature.</div></span>
      </label>
    </>
  );
}

// ---------------- Commercials ----------------
function Commercials({ ob, saveSection, stepIndex }) {
  const c = ob.config;
  const fee = Number(String(c.totalFee || '').replace(/[^0-9.]/g, '')) || 0;
  const ack = ob.data.ack || {};
  const [by, setBy] = useState(ack.by || '');
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Commercials & <em>milestones</em></>}>How and when invoices are raised, and why we structure payments this way.</StepHead>
      <div className="grid-2" style={{ gridTemplateColumns: '1fr 1.6fr', alignItems: 'start' }}>
        <div className="card stat" style={{ marginTop: 0 }}>
          <div className="label">{c.engagement === 'retainer' ? 'Monthly fee' : 'Project fee'}</div>
          <div className="value">{money(c.totalFee, c.currency) || 'To be confirmed'}</div>
          <div className="sub">Excluding taxes · {c.paymentTerms}</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <div className="card-title">Invoicing milestones</div>
          {c.milestones.map((m, i) => (
            <div key={m.id || i} className="milestone">
              <span className="n">{i + 1}</span>
              <div><div style={{ fontWeight: 500 }}>{m.name}</div><div className="muted small">{m.trigger}</div></div>
              <div style={{ textAlign: 'right' }}>{m.percent ? <><div className="num" style={{ fontSize: 15 }}>{m.percent}%</div>{fee ? <div className="muted small">{money(fee * m.percent / 100, c.currency)}</div> : null}</> : null}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-title">Why milestone payments</div>
        <div className="grid-2">
          {PAYMENT_RATIONALE.map((r) => <div key={r.title}><div style={{ fontWeight: 600, marginBottom: 4 }}>{r.title}</div><p className="small muted">{r.body}</p></div>)}
        </div>
        <div className="why" style={{ marginTop: 6 }}>Paying on time keeps your project moving at full speed. If an invoice is more than 15 days overdue, work may pause until the account is up to date, and timelines shift accordingly.</div>
      </div>
      <div className="card flat">
        <ul className="note-list">{FOOTNOTES.map((f) => <li key={f}>{f}</li>)}</ul>
      </div>
      <label className="checkrow mt-16">
        <input type="checkbox" checked={!!ack.commercials} onChange={(e) => saveSection('ack', { commercials: e.target.checked, at: new Date().toISOString(), by })} />
        <span style={{ flex: 1 }}><b>I understand the fees, milestones and payment terms.</b>
          <div className="row mt-8"><span className="small muted">Name</span><input className="input sm" style={{ maxWidth: 240 }} value={by} onClick={(e) => e.preventDefault()} onChange={(e) => setBy(e.target.value)} onBlur={() => ack.commercials && saveSection('ack', { by })} placeholder="Your name" /></div>
        </span>
      </label>
    </>
  );
}

// ---------------- Third-party costs ----------------
function Costs({ ob, saveSection, stepIndex }) {
  const c = ob.config;
  const dec = ob.data.costs || {};
  const [notes, setNotes] = useState({});
  const set = (id, patch) => saveSection('costs', { [id]: { ...(dec[id] || {}), ...patch } });
  const monthly = c.costs.filter((l) => l.cycle === 'monthly').reduce((a, l) => a + (Number(l.amount) || 0), 0);
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Third-party <em>costs</em></>}>These are the tools and services we recommend for your project. They are not part of our fees. Please approve or decline each one, or ask us a question.</StepHead>
      {monthly > 0 && <div className="card flat mb-16 row between"><span className="label">Estimated recurring total</span><span style={{ fontFamily: 'var(--serif)', fontSize: 26 }}>{money(monthly, c.currency)} <span className="muted small">/ month</span></span></div>}
      {c.costs.map((l) => {
        const d = dec[l.id] || {};
        return (
          <div key={l.id} className="cost-line">
            <div>
              <div className="row wrap"><b>{l.name}</b><span className="badge">{l.payer}</span></div>
              <div className="muted small mt-8">{l.purpose}</div>
              <div className="small mt-8">Account owner: {l.owner || 'Client'}</div>
              {(d.decision === 'question' || d.decision === 'declined' || d.note) && (
                <input className="input sm mt-8" placeholder={d.decision === 'declined' ? 'Optional: tell us why' : 'Your question'} defaultValue={d.note || ''} onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })} onBlur={() => notes[l.id] !== undefined && set(l.id, { note: notes[l.id] })} />
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--serif)', fontSize: 24 }}>{money(l.amount, c.currency) || 'To be confirmed'}</div>
              <div className="muted small mb-8">{l.cycle}</div>
              <div className="decision">
                {[['approved', 'Approve'], ['declined', 'Decline'], ['question', 'Ask']].map(([k, t]) => <button key={k} className={`${k} ${d.decision === k ? 'on' : ''}`} onClick={() => set(l.id, { decision: k, at: new Date().toISOString() })}>{t}</button>)}
              </div>
            </div>
          </div>
        );
      })}
      <p className="muted small mt-16">Prices shown are estimates based on current vendor pricing and may change. You keep ownership of every account you pay for.</p>
    </>
  );
}

// ---------------- AI usage ----------------
function AiCosts({ ob, saveSection, stepIndex }) {
  const ai = ob.config.ai;
  const cur = ob.config.currency;
  const d = ob.data.ai || {};
  const [cap, setCap] = useState(d.cap || ai.cap || '');
  const [q, setQ] = useState(d.question || '');
  const sum = (k) => ai.lines.reduce((a, l) => a + (Number(l[k]) || 0), 0);
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>AI usage <em>costs</em></>}>Parts of your project use AI tools. Usage is billed by volume, so costs move month to month. Here is our best estimate, and how we keep it under control.</StepHead>
      <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="card stat"><div className="label">Low month</div><div className="value">{money(sum('low'), cur)}</div><div className="sub">Light usage</div></div>
        <div className="card stat"><div className="label">Expected month</div><div className="value red">{money(sum('expected'), cur)}</div><div className="sub">Typical for your scope</div></div>
        <div className="card stat"><div className="label">High month</div><div className="value">{money(sum('high'), cur)}</div><div className="sub">Peak production months</div></div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead><tr><th>Tool</th><th>Used for</th><th>Low</th><th>Expected</th><th>High</th></tr></thead>
          <tbody>{ai.lines.map((l) => <tr key={l.id}><td style={{ fontWeight: 500 }}>{l.tool}</td><td className="small muted">{l.useCase}</td><td className="num">{money(l.low, cur)}</td><td className="num">{money(l.expected, cur)}</td><td className="num">{money(l.high, cur)}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="grid-2 mt-16" style={{ alignItems: 'start' }}>
        <div className="card" style={{ marginTop: 0 }}>
          <div className="card-title">How it is billed</div>
          <p>{ai.billing}</p>
          <div className="why">{ai.note}</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <div className="card-title">Spend controls</div>
          <Field label={`Monthly cap (${cur})`} hint="We will never exceed this without your written approval. You can adjust it.">
            <Input value={cap} onChange={setCap} onBlur={() => saveSection('ai', { cap })} />
          </Field>
          <p className="small muted">We alert you when usage reaches {ai.alert || 80}% of the cap.</p>
          <Field label="Questions about AI usage (optional)"><Textarea value={q} onChange={setQ} onBlur={() => saveSection('ai', { question: q })} rows={2} /></Field>
        </div>
      </div>
      <label className="checkrow mt-16">
        <input type="checkbox" checked={!!d.approved} onChange={(e) => saveSection('ai', { approved: e.target.checked, approvedAt: new Date().toISOString(), cap })} />
        <span><b>I approve AI usage up to the monthly cap of {money(cap, cur) || 'the amount above'}.</b><div className="muted small">Estimates are reviewed with you every month.</div></span>
      </label>
    </>
  );
}

// ---------------- Access ----------------
function Access({ ob, saveSection, stepIndex }) {
  const items = accessItemsFor(ob.config);
  const st = ob.data.access || {};
  const [open, setOpen] = useState(null);
  const [local, setLocal] = useState({});
  const groups = {};
  items.forEach((a) => { (groups[a.group || 'Other'] = groups[a.group || 'Other'] || []).push(a); });
  const done = items.filter((a) => ['client_done', 'verified', 'na'].includes((st[a.id] || {}).status)).length;
  const save = (id, patch) => saveSection('access', { [id]: patch });
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Access & <em>accounts</em></>}>Follow the steps for each item to give our team access. We use invites and partner access wherever possible, so you never need to share passwords, and you can remove access at any time.</StepHead>
      <div className="card flat mb-16">
        <div className="row between mb-8"><span className="label">{done} of {items.length} granted</span><span className="small muted">We confirm each item on our side once we can see it</span></div>
        <Bar value={items.length ? (done / items.length) * 100 : 0} tone="navy" />
      </div>
      <div className="why mb-16" style={{ background: 'var(--red-soft)', color: '#7a0a1c' }}><b>Please do not type passwords here.</b> If a tool has no way to invite users, share the login through a password manager such as 1Password or Bitwarden.</div>
      {Object.entries(groups).map(([g, list]) => (
        <div key={g}>
          <div className="group-title">{g}</div>
          {list.map((a) => {
            const s = st[a.id] || {};
            const status = s.status || 'pending';
            const isOpen = open === a.id;
            const lv = local[a.id] || {};
            return (
              <div key={a.id} className="access-item">
                <div className="head" onClick={() => setOpen(isOpen ? null : a.id)}>
                  <StatusIco status={status} />
                  <span className="tt">{a.label}</span>
                  {status !== 'pending' && <span className={`badge ${ACCESS_STATUS[status].tone}`}>{status === 'client_done' ? 'Granted, we are checking' : ACCESS_STATUS[status].label}</span>}
                  <span style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', display: 'inline-grid', width: 18 }}><Icon.chevron /></span>
                </div>
                {isOpen && (
                  <div className="content">
                    {status === 'issue' && <div className="why" style={{ background: 'var(--red-soft)', color: '#7a0a1c' }}><b>Our team flagged this:</b> {s.adminNote || 'We could not confirm access yet. Please check and try again.'}</div>}
                    {a.why && <div className="why">{fillPlaceholders(a.why, ob.config)}</div>}
                    {(a.steps || []).length > 0 && <ol>{a.steps.filter(Boolean).map((x, i) => <li key={i}>{fillPlaceholders(x, ob.config)}</li>)}</ol>}
                    <div className="form-grid">
                      {a.ask && <Field label={a.ask}><Input value={lv.value ?? s.value} onChange={(v) => setLocal({ ...local, [a.id]: { ...lv, value: v } })} onBlur={() => lv.value !== undefined && !looksLikeSecret(lv.value) && save(a.id, { value: lv.value })} /><SecretWarning text={lv.value} blocked /></Field>}
                      <Field label="Notes for our team (optional)"><Input value={lv.note ?? s.note} onChange={(v) => setLocal({ ...local, [a.id]: { ...lv, note: v } })} onBlur={() => lv.note !== undefined && !looksLikeSecret(lv.note) && save(a.id, { note: lv.note })} /><SecretWarning text={lv.note} blocked /></Field>
                    </div>
                    {status === 'verified' || status === 'na' ? <span className="badge green">Confirmed by Kilowott</span> : (
                      <div className="row">
                        {status !== 'client_done'
                          ? <button className="btn primary" onClick={() => { save(a.id, { status: 'client_done', ...(lv.value !== undefined ? { value: lv.value } : {}), ...(lv.note !== undefined ? { note: lv.note } : {}) }); setOpen(null); }}><Icon.check />{a.method === 'info' ? 'Done, details shared' : "I've granted access"}</button>
                          : <button className="btn" onClick={() => save(a.id, { status: 'pending' })}>Undo</button>}
                        {status === 'pending' && <span className="muted small">Not sure? Leave a note and we will help.</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

// ---------------- Brand ----------------
function Brand({ ob, saveSection, stepIndex }) {
  const [v, update, status] = useAutosave(ob.data.brand, (p) => saveSection('brand', p));
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Brand & <em>context</em></>}>Help us understand your brand, your customers and what success looks like. The more we know now, the faster we can deliver.</StepHead>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>About your brand</div><SaveStatus status={status} /></div>
        {BRAND_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            {f.type === 'textarea' ? <Textarea value={v[f.key]} onChange={(x) => update({ [f.key]: x })} rows={3} /> : <Input value={v[f.key]} onChange={(x) => update({ [f.key]: x })} placeholder="https://" />}
            <SecretWarning text={v[f.key]} />
          </Field>
        ))}
      </div>
      <label className="checkrow mt-16">
        <input type="checkbox" checked={!!v.done} onChange={(e) => update({ done: e.target.checked })} />
        <span><b>This section is complete.</b><div className="muted small">You can still come back and add more later.</div></span>
      </label>
    </>
  );
}

// ---------------- People ----------------
function People({ ob, saveSection, stepIndex }) {
  const [v, update, status] = useAutosave(ob.data.people, (p) => saveSection('people', p));
  const setRole = (k, patch) => update({ [k]: { ...(v[k] || {}), ...patch } });
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Your <em>people</em></>}>Who should we work with day to day, and who signs things off? Leave a role blank if it is the same person as the day-to-day contact.</StepHead>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Contacts</div><SaveStatus status={status} /></div>
        {STAKEHOLDER_ROLES.map((r) => {
          const p = v[r.key] || {};
          return (
            <div key={r.key} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 6, marginBottom: 16 }}>
              <div style={{ fontWeight: 600 }}>{r.label}{r.key === 'primary' && <span className="req" style={{ color: 'var(--red)' }}> *</span>}</div>
              <div className="muted small mb-8">{r.hint}</div>
              <div className="form-grid">
                <Field label="Name"><Input value={p.name} onChange={(x) => setRole(r.key, { name: x })} /></Field>
                <Field label="Job title"><Input value={p.title} onChange={(x) => setRole(r.key, { title: x })} /></Field>
                <Field label="Email"><Input type="email" value={p.email} onChange={(x) => setRole(r.key, { email: x })} /></Field>
                <Field label="Phone"><Input value={p.phone} onChange={(x) => setRole(r.key, { phone: x })} /></Field>
              </div>
            </div>
          );
        })}
        <div className="form-grid">
          <Field label="Preferred way to communicate"><Select value={v.channel || ''} onChange={(x) => update({ channel: x })} options={['', 'Slack (shared channel)', 'Email', 'Microsoft Teams', 'WhatsApp']} /></Field>
          <Field label="Your working hours & time zone"><Input value={v.timezone} onChange={(x) => update({ timezone: x })} placeholder="e.g. 9am to 5pm CET" /></Field>
        </div>
      </div>
    </>
  );
}

// ---------------- Kickoff ----------------
function Kickoff({ ob, saveSection, base, setOb, prog, go, stepIndex, show }) {
  const [v, update, status] = useAutosave(ob.data.kickoff, (p) => saveSection('kickoff', p));
  const remaining = prog.steps.filter((s) => !s.done && s.id !== 'kickoff');
  async function submit() {
    const r = await api.post(`${base}/submit`);
    setOb((o) => ({ ...o, data: r.data })); show('Submitted. Thank you!');
  }
  const submitted = ob.data.submittedAt;
  return (
    <>
      <StepHead n={stepIndex + 1} title={<>Review & <em>kickoff</em></>}>Almost there. Check anything still open, then submit and book your kickoff call.</StepHead>
      {submitted && <div className="hero mb-16"><h2 style={{ color: '#fff' }}>Thank you, we have everything we need to start.</h2><p className="mt-8">Submitted on {fmtDate(submitted, true)}. Your account manager will be in touch to confirm the kickoff. You can still update any section.</p></div>}
      <div className="card">
        <div className="card-title">Checklist</div>
        {prog.steps.filter((s) => s.id !== 'kickoff').map((s) => (
          <div key={s.id} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
            <StatusIco status={s.done ? 'verified' : 'pending'} />
            <span style={{ flex: 1 }}>{s.label}{s.detail && <span className="muted small"> · {s.detail}</span>}</span>
            {!s.done && <button className="btn sm" onClick={() => go(s.id)}>Finish</button>}
          </div>
        ))}
      </div>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Kickoff call</div><SaveStatus status={status} /></div>
        {ob.config.kickoffLink && <a className="btn red mb-16" href={ob.config.kickoffLink} target="_blank" rel="noreferrer">Book your kickoff call</a>}
        <Field label="Preferred days and times for kickoff"><Input value={v.times} onChange={(x) => update({ times: x })} placeholder="e.g. Tue or Thu afternoons" /></Field>
        <Field label="Anything you want to cover in the kickoff?"><Textarea value={v.questions} onChange={(x) => update({ questions: x })} rows={3} /><SecretWarning text={v.questions} /></Field>
      </div>
      {!submitted && (
        <div className="card flat mt-16 row between wrap">
          <span>{remaining.length ? <>{remaining.length} step{remaining.length > 1 ? 's' : ''} still open. You can submit now and finish them later.</> : 'Everything is complete.'}</span>
          <button className="btn red" onClick={submit}>Submit onboarding</button>
        </div>
      )}
    </>
  );
}

const STEPS = { welcome: Welcome, company: Company, contract: Contract, commercials: Commercials, costs: Costs, ai: AiCosts, access: Access, brand: Brand, stakeholders: People, kickoff: Kickoff };

// Warns when someone types what looks like a password or API key. Access must be granted by invitation, never by sharing logins.
function SecretWarning({ text, blocked }) {
  if (!looksLikeSecret(text)) return null;
  return (
    <div className="secret-warn" role="alert">
      <b>This looks like a password or key.</b> Please do not share logins here. Invite our team with the steps above instead{blocked ? ', and remove it from this field. It has not been saved.' : '. If we really need a credential, we will send you a secure password manager link.'}
    </div>
  );
}
