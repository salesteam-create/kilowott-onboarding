import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Icon, useToast } from '../ui.jsx';

export const CONNECTOR_URL = () => `${location.origin}/mcp`;

const PROMPTS = [
  'Set up a Kilowott onboarding from this proposal. [attach the proposal PDF]',
  'Which of my onboardings are waiting on the client, and what is missing?',
  'Summarise where Acme stands and draft a friendly follow-up email to their team.',
  'The Acme project now includes Meta ads. Add the accesses we need for that.',
];

function Copy({ text, show, label = 'Copy' }) {
  return <button type="button" className="btn sm" onClick={() => { navigator.clipboard.writeText(text); show('Copied'); }}><Icon.copy />{label}</button>;
}

export default function Connector() {
  const { me, refresh } = useOutletContext();
  const [toast, show] = useToast();
  const [busy, setBusy] = useState(false);
  const url = CONNECTOR_URL();
  const isOwner = me.role === 'owner' || me.role === 'admin';
  async function disconnect() {
    if (!confirm('Disconnect Claude from your portal account? Claude will ask you to sign in again next time.')) return;
    setBusy(true);
    await api.del('/api/admin/me/claude');
    await refresh(); setBusy(false); show('Claude disconnected');
  }
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="page-head"><div><h1>Claude <em>connector</em></h1><div className="date">Optional, recommended. Use the portal from your own Claude account.</div></div></div>

      <div className={`card ${me.claude.connected ? '' : 'recommend'}`}>
        <div className="row between wrap mb-8">
          <div className="card-title" style={{ margin: 0 }}>Your connection</div>
          {me.claude.connected
            ? <span className="badge green"><Icon.check />Connected</span>
            : <span className="badge">Not connected yet</span>}
        </div>
        <p className="mb-16">Add the portal to Claude once. Then drop a proposal into a Claude chat and ask it to set up the onboarding. Claude reads the proposal on your own Claude plan and creates a draft here with the scope, fees, milestones, costs, recommended accesses and the questions to ask the client. No API keys, nothing extra to pay.</p>
        <div className="label mb-8">Connector URL</div>
        <div className="codebox"><code>{url}</code><Copy text={url} show={show} /></div>
        {me.claude.connected && (
          <div className="row mt-16"><span className="muted small">Claude can act as you in the portal. It cannot send anything to clients, change a status or delete onboardings.</span><span className="spacer" /><button className="btn sm" disabled={busy} onClick={disconnect}>Disconnect</button></div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title">On the Kilowott Team plan</div>
          <p className="small muted">An owner of the Claude Team workspace adds it once for everyone{isOwner ? ' (that may be you)' : ''}:</p>
          <ol className="steps-list">
            <li>In Claude, open <b>Organization settings → Connectors</b>.</li>
            <li>Click <b>Add</b>, choose <b>Custom → Web</b>, paste the connector URL and name it <b>Kilowott Onboarding</b>.</li>
            <li>Leave the sign-in method on OAuth and click <b>Add</b>.</li>
          </ol>
          <p className="small muted mt-16">Then each person connects their own account:</p>
          <ol className="steps-list">
            <li>Open <b>Customize → Connectors</b> in Claude.</li>
            <li>Find <b>Kilowott Onboarding</b> and click <b>Connect</b>.</li>
            <li>Sign in to this portal and click <b>Allow</b>.</li>
          </ol>
        </div>
        <div className="card">
          <div className="card-title">On a personal Pro or Max plan</div>
          <ol className="steps-list">
            <li>In Claude, open <b>Customize → Connectors</b>.</li>
            <li>Click <b>+ Add</b>, then <b>Add custom connector</b>.</li>
            <li>Paste the connector URL, name it <b>Kilowott Onboarding</b> and click <b>Add</b>.</li>
            <li>Click <b>Connect</b>, sign in to this portal and click <b>Allow</b>.</li>
          </ol>
          <p className="small muted mt-16">Using Claude Code instead? Run:</p>
          <div className="codebox"><code>claude mcp add --transport http kilowott {url}</code><Copy text={`claude mcp add --transport http kilowott ${url}`} show={show} /></div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Things to ask Claude</div>
        <p className="small muted">Turn the connector on in the chat (the tools menu under the message box), then try:</p>
        {PROMPTS.map((p) => <div key={p} className="row mb-8"><div className="codebox" style={{ flex: 1, fontFamily: 'var(--sans)' }}><code>{p}</code></div></div>)}
        <div className="why small mt-16">
          Everything Claude creates is a <b>draft</b> for you to review here before the client sees it. Claude only sees what the tools return: client contact details and invoicing values stay in the portal.
          The portal works fully without Claude. This is an optional shortcut.
        </div>
      </div>
      {toast}
    </div>
  );
}
