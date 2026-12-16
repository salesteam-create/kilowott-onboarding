import React, { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { MODULES } from '../../shared/catalog.js';
import { CONTRACT_TYPES } from '../../shared/contracts.js';
import { Field, Input, Textarea, Select, Icon } from '../ui.jsx';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED', 'SEK', 'AUD', 'CAD'];

export default function NewOnboarding() {
  const { me, users } = useOutletContext();
  return (
    <div style={{ maxWidth: 980 }}>
      <div className="page-head"><div><h1>New <em>onboarding</em></h1><div className="date">Set it up here, or let Claude pre-fill it from the proposal.</div></div></div>
      <div className="card flat mb-16 row between wrap">
        <span className="small"><Icon.spark /> {me.claude.connected
          ? <>Faster: in Claude, attach the proposal and ask <b>"Set up a Kilowott onboarding from this proposal"</b>. It appears here as a draft.</>
          : <>Optional: connect your Claude account and it can set this up from the proposal for you.</>}</span>
        {!me.claude.connected && <Link className="btn sm" to="/admin/claude">How it works</Link>}
      </div>
      <Manual users={users} me={me} />
    </div>
  );
}

// ---------------- Manual ----------------
function Manual({ users, me }) {
  const nav = useNavigate();
  const [f, setF] = useState({ clientName: '', projectName: '', modules: [], engagement: 'project', currency: 'USD', scope: '', ownerId: me.id, contracts: CONTRACT_TYPES.filter((t) => t.defaultOn).map((t) => t.type) });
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
        <div className="card-title">Contract documents</div>
        <p className="muted small">The client reviews and comments on the full documents in the portal. MSA and SOW cover most projects. You can add or remove documents later.</p>
        <div className="mod-grid">
          {CONTRACT_TYPES.map((t) => {
            const on = f.contracts.includes(t.type);
            return (
              <button type="button" key={t.type} className={`mod ${on ? 'on' : ''}`} onClick={() => setF((s) => ({ ...s, contracts: on ? s.contracts.filter((x) => x !== t.type) : [...s.contracts, t.type] }))}>
                <div className="t">{t.label}</div><div className="d">{t.hint}</div>
              </button>
            );
          })}
        </div>
      </div>
      <div className="card">
        <Field label="Scope summary" hint="Paste the scope from the proposal. You can edit everything after creating."><Textarea value={f.scope} onChange={set('scope')} rows={6} /></Field>
      </div>
      <div className="row mt-16"><button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create onboarding'}</button></div>
    </form>
  );
}
