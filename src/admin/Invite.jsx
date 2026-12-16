import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Logo } from '../ui.jsx';

export default function Invite() {
  const { token } = useParams();
  const nav = useNavigate();
  const [inv, setInv] = useState(undefined);
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api.get(`/api/auth/invite/${token}`).then((r) => { setInv(r); setName(r.name); }).catch(() => setInv(null)); }, [token]);
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (pw !== pw2) return setErr('Passwords do not match.');
    try { await api.post(`/api/auth/invite/${token}`, { password: pw, name }); nav('/admin'); } catch (x) { setErr(x.message); }
  }
  if (inv === undefined) return null;
  return (
    <div className="login-wrap">
      {inv === null ? (
        <div className="card login-card"><Logo /><h2>This invite link has expired</h2><p className="muted mt-8">Ask an admin on your team for a new link.</p></div>
      ) : (
        <form className="card login-card" onSubmit={submit}>
          <Logo sub="Onboarding · Team" />
          <h2 className="mb-8">Join the team</h2>
          <p className="muted small mb-16">You are setting up access for <b>{inv.email}</b>.</p>
          <Field label="Your name"><Input value={name} onChange={setName} required /></Field>
          <Field label="Choose a password" hint="At least 10 characters"><Input type="password" value={pw} onChange={setPw} required minLength={10} /></Field>
          <Field label="Confirm password"><Input type="password" value={pw2} onChange={setPw2} required /></Field>
          {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
          <button className="btn primary" style={{ width: '100%' }}>Join and sign in</button>
        </form>
      )}
    </div>
  );
}
