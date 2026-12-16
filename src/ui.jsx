import React, { useEffect, useRef, useState, useCallback } from 'react';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' };
export const Icon = {
  grid: () => <svg {...P}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  plus: () => <svg {...P}><path d="M12 5v14M5 12h14"/></svg>,
  gear: () => <svg {...P}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>,
  logout: () => <svg {...P}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>,
  check: () => <svg {...P} strokeWidth="2.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>,
  x: () => <svg {...P} strokeWidth="2.4"><path d="M6 6l12 12M18 6L6 18"/></svg>,
  alert: () => <svg {...P} strokeWidth="2.4"><path d="M12 7v6M12 17h.01"/></svg>,
  trash: () => <svg {...P}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>,
  chevron: () => <svg {...P}><path d="M9 6l6 6-6 6"/></svg>,
  down: () => <svg {...P}><path d="M6 9l6 6 6-6"/></svg>,
  users: () => <svg {...P}><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/></svg>,
  link: () => <svg {...P}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>,
  eye: () => <svg {...P}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>,
  menu: () => <svg {...P}><path d="M4 7h16M4 12h16M4 17h16"/></svg>,
  spark: () => <svg {...P}><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>,
  user: () => <svg {...P}><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>,
  copy: () => <svg {...P}><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>,
  google: () => <svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>,
  bell: () => <svg {...P}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>,
  doc: () => <svg {...P}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>,
};

export function Logo({ sub = 'Client Onboarding' }) {
  return (
    <div className="brand">
      <img className="wordmark" src="/kilowott-logo.png" alt="Kilowott" />
      <div className="sub">{sub}</div>
    </div>
  );
}

export function Field({ label, hint, required, children }) {
  return (
    <label className="field">
      <span>{label}{required && <span className="req">*</span>}</span>
      {hint && <small>{hint}</small>}
      {children}
    </label>
  );
}

export function Input({ value, onChange, type = 'text', ...rest }) {
  return <input className="input" type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />;
}
export function Textarea({ value, onChange, ...rest }) {
  return <textarea className="textarea" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />;
}
export function Select({ value, onChange, options, ...rest }) {
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Bar({ value, tone }) {
  return <div className={`bar ${tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

const STATUS = {
  draft: ['Draft', ''], sent: ['Sent to client', 'blue'], in_progress: ['In progress', 'amber'], submitted: ['Submitted', 'green'], complete: ['Complete', 'navy'], archived: ['Archived', ''],
};
export function StatusBadge({ status }) {
  const [t, tone] = STATUS[status] || [status, ''];
  return <span className={`badge ${tone}`}><span className="dot" />{t}</span>;
}

export const ACCESS_STATUS = {
  pending: { label: 'Waiting', tone: '' },
  client_done: { label: 'Client says granted', tone: 'blue' },
  verified: { label: 'Verified', tone: 'green' },
  issue: { label: 'Needs attention', tone: 'red' },
  na: { label: 'Not applicable', tone: 'green' },
};

export function StatusIco({ status }) {
  const s = status || 'pending';
  return <span className={`status-ico ${s}`}>{s === 'verified' || s === 'na' ? <Icon.check /> : s === 'issue' ? <Icon.alert /> : s === 'client_done' ? <Icon.check /> : null}</span>;
}

export function useToast() {
  const [msg, setMsg] = useState(null);
  const t = useRef();
  const show = useCallback((m) => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(null), 2400); }, []);
  const node = msg ? <div className="toast">{msg}</div> : null;
  return [node, show];
}

// Debounced autosave: returns [state, setState(patch), saveState]
export function useAutosave(initial, save, delay = 700) {
  const [state, setState] = useState(initial || {});
  const [status, setStatus] = useState('idle');
  const pending = useRef(null);
  const timer = useRef();
  const flush = useCallback(async () => {
    if (!pending.current) return;
    const patch = pending.current; pending.current = null;
    setStatus('saving');
    try { await save(patch); setStatus('saved'); } catch { setStatus('error'); }
  }, [save]);
  const update = useCallback((patch) => {
    setState((s) => ({ ...s, ...patch }));
    pending.current = { ...(pending.current || {}), ...patch };
    setStatus('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  }, [flush, delay]);
  useEffect(() => () => { clearTimeout(timer.current); }, []);
  useEffect(() => {
    const h = () => { if (pending.current) flush(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [flush]);
  return [state, update, status, flush];
}

export function SaveStatus({ status }) {
  const t = { idle: '', dirty: 'Unsaved…', saving: 'Saving…', saved: 'All changes saved', error: 'Could not save. Check connection' }[status];
  return <span className="saving" style={status === 'error' ? { color: 'var(--red)' } : null}>{t}</span>;
}

export function fmtDate(iso, withTime) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) });
}
export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export function money(v, cur) {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  if (!isFinite(n) || String(v).match(/[a-zA-Z]/)) return String(v);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(n); } catch { return `${cur} ${n}`; }
}
export function initials(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

const AV = ['#474b55', '#2f5aa8', '#1c8a4a', '#a86400', '#7a3fa0', '#0f7c86', '#b0413e'];
export function avatarColor(id) { let h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AV[h % AV.length]; }
export function Avatar({ user, size }) {
  if (!user) return null;
  return <span className={`avatar ${size || 'sm'}`} title={user.name} style={{ background: avatarColor(user.id) }}>{initials(user.name)}</span>;
}
