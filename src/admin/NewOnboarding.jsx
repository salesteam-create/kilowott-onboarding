import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { MODULES } from '../../shared/catalog.js';
import { Field, Input, Textarea, Select } from '../ui.jsx';

export default function NewOnboarding() {
  const nav = useNavigate();
  const [f, setF] = useState({ clientName: '', projectName: '', modules: [], engagement: 'project', currency: 'USD', scope: '' });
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
    <form onSubmit={submit} style={{ maxWidth: 920 }}>
      <div className="page-head"><div><h1>New <em>onboarding</em></h1><div className="date">Pick the services and we will build the right checklist, costs and contract for this client.</div></div></div>
      <div className="card">
        <div className="form-grid">
          <Field label="Client name" required><Input value={f.clientName} onChange={set('clientName')} required placeholder="Company name" /></Field>
          <Field label="Project name" required><Input value={f.projectName} onChange={set('projectName')} required placeholder="e.g. Website redesign + SEO" /></Field>
          <Field label="Engagement type"><Select value={f.engagement} onChange={set('engagement')} options={[{ value: 'project', label: 'Project (milestone billing)' }, { value: 'retainer', label: 'Retainer (monthly billing)' }]} /></Field>
          <Field label="Currency"><Select value={f.currency} onChange={set('currency')} options={['USD', 'EUR', 'GBP', 'INR', 'AED', 'SEK', 'AUD', 'CAD']} /></Field>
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
