import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Icon, useToast } from '../ui.jsx';

export function ClaudeExplainer() {
  return (
    <div className="why small">
      Claude reads a proposal and pre-fills the onboarding for you: scope, services, fees, milestones, recommended accesses and the questions to ask the client.
      It connects through a <b>Claude API key</b> from the Claude Console (console.anthropic.com, under API keys). A claude.ai chat subscription cannot be used by other apps, so an API key is needed.
      Each proposal analysis typically costs a few cents to tens of cents.
    </div>
  );
}

export default function Profile() {
  const { me, refresh } = useOutletContext();
  const [name, setName] = useState(me.name);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, show] = useToast();
  async function saveName() { await api.put('/api/admin/me', { name }); refresh(); show('Name updated'); }
  async function savePw(e) {
    e.preventDefault();
    try { await api.put('/api/admin/me', { currentPassword: pw.current, newPassword: pw.next }); setPw({ current: '', next: '' }); show('Password changed'); } catch (x) { show(x.message); }
  }
  async function saveKey(remove) {
    setBusy(true);
    try { await api.put('/api/admin/me/ai-key', { apiKey: remove ? '' : key }); setKey(''); await refresh(); show(remove ? 'Your Claude key was removed' : 'Claude connected'); } catch (x) { show(x.message); }
    setBusy(false);
  }
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>My <em>profile</em></h1><div className="date">{me.email}</div></div></div>
      <div className="card">
        <div className="row between mb-16"><div className="card-title" style={{ margin: 0 }}>Claude connection</div>
          {me.ai.available ? <span className="badge green"><Icon.check />{me.ai.source === 'personal' ? 'Using your own key' : 'Using the team key'}</span> : <span className="badge red">Not connected</span>}</div>
        <ClaudeExplainer />
        <div className="mt-16">
          {me.hasPersonalKey ? (
            <div className="row"><span>Your personal Claude key is connected. Analyses you run are billed to it.</span><span className="spacer" /><button className="btn sm" disabled={busy} onClick={() => saveKey(true)}>Disconnect</button></div>
          ) : (
            <>
              <Field label="Your Claude API key" hint={me.ai.source === 'team' ? 'Optional: the team key is already available to you. Add your own if you want usage billed to your account.' : 'Starts with sk-ant-. It is encrypted and never shown again.'}>
                <Input type="password" value={key} onChange={setKey} placeholder="sk-ant-…" autoComplete="off" />
              </Field>
              <button className="btn primary" disabled={!key || busy} onClick={() => saveKey(false)}>{busy ? 'Checking key…' : 'Connect Claude'}</button>
            </>
          )}
        </div>
      </div>
      <div className="card">
        <div className="card-title">Your details</div>
        <Field label="Name" hint="Shown to clients when you reply to their comments"><Input value={name} onChange={setName} /></Field>
        <button className="btn" onClick={saveName} disabled={name === me.name}>Save name</button>
      </div>
      <form className="card" onSubmit={savePw}>
        <div className="card-title">Change password</div>
        <div className="form-grid">
          <Field label="Current password"><Input type="password" value={pw.current} onChange={(v) => setPw({ ...pw, current: v })} required /></Field>
          <Field label="New password" hint="At least 10 characters"><Input type="password" value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} required minLength={10} /></Field>
        </div>
        <button className="btn">Change password</button>
      </form>
      {toast}
    </div>
  );
}
