import React, { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Icon, useToast } from '../ui.jsx';

export default function Profile() {
  const { me, refresh } = useOutletContext();
  const [name, setName] = useState(me.name);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [toast, show] = useToast();
  async function saveName() { await api.put('/api/admin/me', { name }); refresh(); show('Name updated'); }
  async function savePw(e) {
    e.preventDefault();
    try { await api.put('/api/admin/me', { currentPassword: pw.current, newPassword: pw.next }); setPw({ current: '', next: '' }); show('Password changed'); } catch (x) { show(x.message); }
  }
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>My <em>profile</em></h1><div className="date">{me.email}</div></div></div>
      <div className="card flat row between wrap">
        <span className="small"><Icon.spark /> Claude connector: {me.claude.connected ? <b>connected</b> : 'not connected (optional)'}</span>
        <Link className="btn sm" to="/admin/claude">{me.claude.connected ? 'Manage' : 'Set it up'}</Link>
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
