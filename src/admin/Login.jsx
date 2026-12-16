import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Logo } from '../ui.jsx';

export default function Login() {
  const nav = useNavigate();
  const [name, setName] = useState(localStorage.getItem('kw_name') || '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api.post('/api/admin/login', { password, name });
      localStorage.setItem('kw_name', name);
      nav('/admin');
    } catch { setErr('That password did not work.'); }
    setBusy(false);
  }
  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <Logo sub="Onboarding · Team login" />
        <h2 className="mb-16">Welcome back</h2>
        <Field label="Your name" hint="Shown to clients when you reply to contract comments">
          <Input value={name} onChange={setName} placeholder="e.g. Belmiro" required />
        </Field>
        <Field label="Team password">
          <Input type="password" value={password} onChange={setPassword} required autoFocus />
        </Field>
        {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
