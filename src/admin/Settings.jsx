import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Field, Input, useToast } from '../ui.jsx';

export default function Settings() {
  const [s, setS] = useState(null);
  const [toast, show] = useToast();
  useEffect(() => { api.get('/api/admin/settings').then(setS); }, []);
  if (!s) return null;
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));
  async function save() { await api.put('/api/admin/settings', s); show('Settings saved'); }
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>Agency <em>settings</em></h1><div className="date">Used in the access instructions clients see. New onboardings copy these values.</div></div></div>
      <div className="card">
        <Field label="Agency name"><Input value={s.name} onChange={set('name')} /></Field>
        <Field label="Access email" hint="The shared Kilowott address clients invite to their tools (e.g. a team access mailbox)."><Input value={s.accessEmail} onChange={set('accessEmail')} type="email" /></Field>
        <Field label="Google Ads MCC ID"><Input value={s.mccId} onChange={set('mccId')} placeholder="123-456-7890" /></Field>
        <Field label="Meta Business ID"><Input value={s.metaBusinessId} onChange={set('metaBusinessId')} /></Field>
        <button className="btn primary" onClick={save}>Save settings</button>
      </div>
      {toast}
    </div>
  );
}
