import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Select, Avatar, Icon, fmtDate, useToast } from '../ui.jsx';

const ROLES = [{ value: 'member', label: 'Team member' }, { value: 'admin', label: 'Admin' }, { value: 'owner', label: 'Owner' }];
const ROLE_HELP = 'Team members create and run onboardings. Admins can also invite people and change agency settings.';

export default function Team() {
  const { me, users, refresh } = useOutletContext();
  const [f, setF] = useState({ name: '', email: '', role: 'member' });
  const [link, setLink] = useState(null);
  const [err, setErr] = useState('');
  const [toast, show] = useToast();
  const isAdmin = me.role === 'owner' || me.role === 'admin';
  const full = (p) => `${location.origin}${p}`;
  async function invite(e) {
    e.preventDefault(); setErr('');
    try { const r = await api.post('/api/admin/users', f); setLink({ name: f.name, url: full(r.invitePath) }); setF({ name: '', email: '', role: 'member' }); refresh(); }
    catch (x) { setErr(x.message); }
  }
  async function update(u, patch) { try { await api.put(`/api/admin/users/${u.id}`, patch); refresh(); show('Updated'); } catch (x) { show(x.message); } }
  async function reinvite(u) { const r = await api.post(`/api/admin/users/${u.id}/invite`); setLink({ name: u.name, url: full(r.invitePath) }); refresh(); }
  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="page-head"><div><h1>Your <em>team</em></h1><div className="date">{users.filter((u) => u.active).length} active members · {ROLE_HELP}</div></div></div>
      {isAdmin && (
        <form className="card" onSubmit={invite}>
          <div className="card-title">Invite a team member</div>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr 1.3fr 180px auto', alignItems: 'end' }}>
            <Field label="Name"><Input value={f.name} onChange={(v) => setF({ ...f, name: v })} required /></Field>
            <Field label="Work email"><Input type="email" value={f.email} onChange={(v) => setF({ ...f, email: v })} required /></Field>
            <Field label="Role"><Select value={f.role} onChange={(v) => setF({ ...f, role: v })} options={ROLES.slice(0, 2)} /></Field>
            <div className="field"><button className="btn primary"><Icon.plus />Create invite</button></div>
          </div>
          {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
        </form>
      )}
      {link && (
        <div className="card" style={{ borderColor: 'var(--navy)' }}>
          <div className="card-title">Invite link for {link.name}</div>
          <p className="small muted">Send this link to them on Slack or email. It works once and expires in 7 days.</p>
          <div className="copybox"><code>{link.url}</code><button className="btn sm" onClick={() => { navigator.clipboard.writeText(link.url); show('Invite link copied'); }}><Icon.link />Copy</button></div>
        </div>
      )}
      <div className="card" style={{ padding: 0 }}>
        <table className="table">
          <thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Last sign-in</th>{isAdmin && <th style={{ width: 280 }} />}</tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ opacity: u.active ? 1 : 0.5 }}>
                <td><div className="row"><Avatar user={u} /><div><div style={{ fontWeight: 600 }}>{u.name}{u.id === me.id && <span className="muted small"> (you)</span>}</div><div className="muted small">{u.email}</div></div></div></td>
                <td>{isAdmin && u.id !== me.id && (u.role !== 'owner' || me.role === 'owner')
                  ? <select className="select sm" style={{ width: 150 }} value={u.role} onChange={(e) => update(u, { role: e.target.value })}>{(me.role === 'owner' ? ROLES : ROLES.slice(0, 2)).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
                  : <span className="badge">{ROLES.find((r) => r.value === u.role).label}</span>}</td>
                <td>{!u.active ? <span className="badge">Deactivated</span> : u.invitePending ? <span className="badge amber">Invite pending</span> : <span className="badge green">Active</span>}{u.claudeConnected && <span className="badge blue" style={{ marginLeft: 6 }}>Claude connected</span>}</td>
                <td className="small muted">{u.lastLogin ? fmtDate(u.lastLogin, true) : 'Never'}</td>
                {isAdmin && <td>{u.id !== me.id && (u.role !== 'owner' || me.role === 'owner') && (
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn sm" onClick={() => reinvite(u)}>{u.invitePending ? 'New invite link' : 'Reset password'}</button>
                    {u.active ? <button className="btn sm ghost" onClick={() => confirm(`Deactivate ${u.name}? They will no longer be able to sign in.`) && update(u, { active: false })}>Deactivate</button>
                      : <button className="btn sm ghost" onClick={() => update(u, { active: true })}>Reactivate</button>}
                  </div>
                )}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {toast}
    </div>
  );
}
