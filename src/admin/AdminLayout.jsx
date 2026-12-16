import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { Icon, Logo, initials } from '../ui.jsx';

export default function AdminLayout() {
  const nav = useNavigate();
  const loc = useLocation();
  const [me, setMe] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api.get('/api/admin/me').then(setMe).catch(() => nav('/admin/login'));
  }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  if (!me) return null;
  async function logout() { await api.post('/api/admin/logout'); nav('/admin/login'); }
  return (
    <div className="shell">
      <div className="mobile-top">
        <div style={{ fontWeight: 900, fontSize: 20 }}>KILOWOTT</div>
        <button className="icon-btn" onClick={() => setOpen(!open)}><Icon.menu /></button>
      </div>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Logo sub="Client Onboarding" />
        <NavLink end to="/admin" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon.grid />Dashboard</NavLink>
        <NavLink to="/admin/new" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon.plus />New onboarding</NavLink>
        <div className="nav-label">Setup</div>
        <NavLink to="/admin/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon.gear />Agency settings</NavLink>
        <div className="sidebar-foot">
          <div className="avatar">{initials(me.name)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{me.name}</div>
            <div className="muted small">Kilowott team</div>
          </div>
          <button className="icon-btn" title="Sign out" onClick={logout}><Icon.logout /></button>
        </div>
      </aside>
      <main className="main"><Outlet context={{ me }} /></main>
    </div>
  );
}
