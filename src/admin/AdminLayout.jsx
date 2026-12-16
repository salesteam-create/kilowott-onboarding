import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { Icon, Logo, initials, timeAgo } from '../ui.jsx';

const ROLE = { owner: 'Owner', admin: 'Admin', member: 'Team member' };

export default function AdminLayout() {
  const nav = useNavigate();
  const loc = useLocation();
  const [me, setMe] = useState(null);
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const refresh = useCallback(() => Promise.all([api.get('/api/admin/me'), api.get('/api/admin/users')]).then(([m, u]) => { setMe(m); setUsers(u); }), []);
  useEffect(() => { refresh().catch(() => nav('/admin/login')); }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  if (!me) return null;
  async function logout() { await api.post('/api/admin/logout'); nav('/admin/login'); }
  const link = (to, icon, label, end) => <NavLink end={end} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>{icon}{label}</NavLink>;
  return (
    <div className="shell">
      <div className="mobile-top">
        <img className="mobile-logo" src="/kilowott-logo.png" alt="Kilowott" />
        <button className="icon-btn" onClick={() => setOpen(!open)}><Icon.menu /></button>
      </div>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Logo sub="Client Onboarding" />
        {link('/admin', <Icon.grid />, 'Dashboard', true)}
        {link('/admin/new', <Icon.plus />, 'New onboarding')}
        <Alerts />
        {link('/admin/contracts', <Icon.doc />, 'Contract library')}
        <div className="nav-label">People</div>
        {link('/admin/team', <Icon.users />, 'Team')}
        {link('/admin/profile', <Icon.user />, 'My profile')}
        <div className="nav-label">Claude</div>
        {link('/admin/claude', <Icon.spark />, <>Claude connector{!me.claude.connected && <span className="nav-dot" title="Recommended" />}</>)}
        <div className="nav-label">Setup</div>
        {link('/admin/settings', <Icon.gear />, 'Agency settings')}
        <div className="sidebar-foot">
          <div className="avatar">{initials(me.name)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{me.name}</div>
            <div className="muted small">{ROLE[me.role]}</div>
          </div>
          <button className="icon-btn" title="Sign out" onClick={logout}><Icon.logout /></button>
        </div>
      </aside>
      <main className="main"><Outlet context={{ me, users, refresh }} /></main>
    </div>
  );
}

// In-app alerts: what clients did since you last looked. Polls every minute while the tab is open.
function Alerts() {
  const nav = useNavigate();
  const [st, setSt] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const [mineOnly, setMineOnly] = useState(() => localStorage.getItem('kw_alerts_mine') === '1');
  const load = useCallback(() => api.get('/api/admin/notifications').then(setSt).catch(() => {}), []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(t);
  }, [load]);
  const items = st.items.filter((x) => !mineOnly || x.mine);
  const unread = items.filter((x) => x.unread).length;
  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next && st.unread) { await api.post('/api/admin/notifications/seen'); load(); }
  }
  async function markAll() { await api.post('/api/admin/notifications/seen'); load(); }
  return (
    <div className="alerts">
      <button className={`nav-item ${open ? 'active' : ''}`} onClick={toggle}><Icon.bell />Client activity{unread > 0 && <span className="nav-count">{unread > 99 ? '99+' : unread}</span>}</button>
      {open && (
        <div className="alerts-pop">
          <div className="row between alerts-head">
            <b>Client activity</b>
            <div className="row">
              <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={mineOnly} onChange={(e) => { setMineOnly(e.target.checked); localStorage.setItem('kw_alerts_mine', e.target.checked ? '1' : '0'); }} />Mine only</label>
              {unread > 0 && <button className="btn sm ghost" onClick={markAll}>Mark all read</button>}
            </div>
          </div>
          <div className="alerts-list">
            {!items.length && <div className="muted small" style={{ padding: 14 }}>Nothing yet. Comments, approvals, access and agreements from clients show up here.</div>}
            {items.map((x) => (
              <button key={x.id} className={`alert-item ${x.unread ? 'unread' : ''}`} onClick={() => { setOpen(false); nav(`/admin/o/${x.onboardingId}`); }}>
                <div className="small"><b>{x.clientName}</b> <span className="muted">· {timeAgo(x.at)}</span></div>
                <div className="small">{x.message}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
