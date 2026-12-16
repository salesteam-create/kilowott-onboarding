import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Icon, useToast } from '../ui.jsx';

export default function Settings() {
  const { me } = useOutletContext();
  const [s, setS] = useState(null);
  const [toast, show] = useToast();
  const isAdmin = me.role === 'owner' || me.role === 'admin';
  const load = () => api.get('/api/admin/settings').then(setS);
  useEffect(() => { load(); }, []);
  if (!s) return null;
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));
  async function save() { try { await api.put('/api/admin/settings', s); show('Settings saved'); } catch (x) { show(x.message); } }
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>Agency <em>settings</em></h1><div className="date">{isAdmin ? 'Shared by the whole team.' : 'Only admins can change these settings.'}</div></div></div>
      <div className="card">
        <div className="card-title">Access details shown to clients</div>
        <p className="muted small">Used in the access instructions clients follow. New onboardings copy these values.</p>
        <fieldset disabled={!isAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
          <Field label="Agency name"><Input value={s.name} onChange={set('name')} /></Field>
          <Field label="Access email" hint="The shared Kilowott address clients invite to their tools (e.g. a team access mailbox)."><Input value={s.accessEmail} onChange={set('accessEmail')} type="email" /></Field>
          <Field label="Google Ads MCC ID"><Input value={s.mccId} onChange={set('mccId')} placeholder="123-456-7890" /></Field>
          <Field label="Meta Business ID"><Input value={s.metaBusinessId} onChange={set('metaBusinessId')} /></Field>
          {isAdmin && <button className="btn primary" onClick={save}>Save settings</button>}
        </fieldset>
      </div>
      {toast}
    </div>
  );
}
