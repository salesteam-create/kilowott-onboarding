import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { Icon, Logo, initials } from '../ui.jsx';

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
