import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Icon, useToast } from '../ui.jsx';
import { ClaudeExplainer } from './Profile.jsx';

export default function Settings() {
  const { me, refresh } = useOutletContext();
  const [s, setS] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, show] = useToast();
  const isAdmin = me.role === 'owner' || me.role === 'admin';
  const load = () => api.get('/api/admin/settings').then(setS);
  useEffect(() => { load(); }, []);
  if (!s) return null;
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));
  async function save() { try { await api.put('/api/admin/settings', s); show('Settings saved'); } catch (x) { show(x.message); } }
  async function saveKey(remove) {
    setBusy(true);
    try { await api.put('/api/admin/settings/ai-key', { apiKey: remove ? '' : key }); setKey(''); await load(); await refresh(); show(remove ? 'Team key removed' : 'Team Claude key connected'); } catch (x) { show(x.message); }
    setBusy(false);
  }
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
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Team Claude key</div>{s.hasTeamAiKey ? <span className="badge green"><Icon.check />Connected</span> : <span className="badge">Not set</span>}</div>
        <ClaudeExplainer />
        <p className="small muted mt-16">A team key lets everyone use the AI features. Team members can still connect their own key in My profile, which takes priority for their analyses.</p>
        {isAdmin && (s.hasTeamAiKey
          ? <button className="btn sm" disabled={busy} onClick={() => saveKey(true)}>Remove team key</button>
          : <div className="row" style={{ alignItems: 'end' }}><div style={{ flex: 1 }}><Field label="Claude API key"><Input type="password" value={key} onChange={setKey} placeholder="sk-ant-…" autoComplete="off" /></Field></div><div className="field"><button className="btn primary" disabled={!key || busy} onClick={() => saveKey(false)}>{busy ? 'Checking…' : 'Connect'}</button></div></div>)}
      </div>
      {toast}
    </div>
  );
}
