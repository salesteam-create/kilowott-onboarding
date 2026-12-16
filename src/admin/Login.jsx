import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Field, Input, Logo, Icon } from '../ui.jsx';

export default function Login() {
  const nav = useNavigate();
  const [state, setState] = useState(null);
  const [f, setF] = useState({ email: '', password: '', name: '', setupKey: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [params] = useSearchParams();
  // Only return to our own OAuth consent page (used when connecting Claude).
  const next = params.get('next') || '';
  const safeNext = next.startsWith('/oauth/authorize?') ? next : '';
  const done = () => (safeNext ? window.location.assign(safeNext) : nav('/admin'));
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => { api.get('/api/auth/state').then(setState).catch(() => setState({ needsSetup: false })); }, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      if (state.needsSetup) await api.post('/api/auth/setup', f);
      else await api.post('/api/admin/login', { email: f.email, password: f.password });
      done();
    } catch (x) { setErr(x.message === 'unauthorized' ? 'Email or password is not correct.' : x.message); }
    setBusy(false);
  }
  if (!state) return null;
  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <Logo sub="Onboarding · Team" />
        {state.needsSetup ? (
          <>
            <h2 className="mb-8">Set up your team</h2>
            <p className="muted small mb-16">Create the owner account. You can invite the rest of the team afterwards.</p>
            <Field label="Setup key" hint="The one-time setup password you were given"><Input type="password" value={f.setupKey} onChange={set('setupKey')} required /></Field>
            <Field label="Your name"><Input value={f.name} onChange={set('name')} required /></Field>
            <Field label="Work email"><Input type="email" value={f.email} onChange={set('email')} required /></Field>
            <Field label="Choose a password" hint="At least 10 characters"><Input type="password" value={f.password} onChange={set('password')} required minLength={10} /></Field>
          </>
        ) : (
          <>
            <h2 className="mb-8">Welcome back</h2>
            {safeNext && <p className="muted small mb-16">Sign in to connect Claude to your portal account.</p>}
            <button type="button" className="btn google" onClick={() => setNote('Google sign-in with your Kilowott account is coming once the portal is approved. For now, sign in with your email and password.')}><Icon.google />Continue with Google</button>
            {note && <p className="small mt-8" style={{ color: 'var(--muted)' }}>{note}</p>}
            <div className="divider">or with email</div>
            <Field label="Work email"><Input type="email" value={f.email} onChange={set('email')} required autoFocus /></Field>
            <Field label="Password"><Input type="password" value={f.password} onChange={set('password')} required /></Field>
          </>
        )}
        {err && <p style={{ color: 'var(--red)' }}>{err}</p>}
        <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : state.needsSetup ? 'Create owner account' : 'Sign in'}</button>
        {!state.needsSetup && <p className="muted small mt-16">New to the team? Ask an admin for an invite link.</p>}
      </form>
    </div>
  );
}
