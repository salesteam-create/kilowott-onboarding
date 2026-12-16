import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { MODULES } from '../../shared/catalog.js';
import { Bar, StatusBadge, timeAgo, Icon, Avatar } from '../ui.jsx';
import { sampleOnboarding } from './sample.js';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const { me, users } = useOutletContext();
  const [person, setPerson] = useState('everyone');
  const userById = useMemo(() => Object.fromEntries(users.map((u) => [u.id, u])), [users]);
  const nav = useNavigate();
  const [allRows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const tipKey = `kw_hide_claude_tip_${me.id}`;
  const [hideTip, setHideTip] = useState(() => localStorage.getItem(tipKey) === '1');
  const dismissTip = () => { localStorage.setItem(tipKey, '1'); setHideTip(true); };
  const load = () => api.get('/api/admin/onboardings').then(setRows);
  useEffect(() => { load(); }, []);

  const stats = useMemo(() => {
    let rows = allRows;
    if (!rows) return null;
    rows = rows.filter((r) => person === 'everyone' || r.ownerId === person);
    const active = rows.filter((r) => !['complete'].includes(r.status));
    return {
      active: active.length,
      awaiting: rows.filter((r) => ['sent', 'in_progress', 'draft'].includes(r.status)).length,
      threads: rows.reduce((a, r) => a + r.openThreads, 0),
      threadClients: rows.filter((r) => r.openThreads).length,
      verify: rows.reduce((a, r) => a + r.access.clientDone, 0),
      issues: rows.reduce((a, r) => a + r.access.issue, 0),
      submitted: rows.filter((r) => r.status === 'submitted').length,
      avg: active.length ? Math.round(active.reduce((a, r) => a + r.progress.percent, 0) / active.length) : 0,
    };
  }, [allRows, person]);

  const rows = allRows;
  const shown = (rows || []).filter((r) => (filter === 'all' || r.modules.includes(filter)) && (person === 'everyone' || r.ownerId === person));
  const activeUsers = users.filter((u) => u.active);

  async function createSample() {
    const r = await api.post('/api/admin/onboardings', sampleOnboarding());
    nav(`/admin/o/${r.id}`);
  }

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greeting()}, <em>{me.name.split(' ')[0]}</em></h1>
          <div className="date">{today}</div>
        </div>
        <div className="row">
          <button className="btn" onClick={createSample}>Create sample</button>
          <Link to="/admin/new" className="btn primary"><Icon.plus />New onboarding</Link>
        </div>
      </div>
      {!me.claude.connected && !hideTip && (
        <div className="card flat mb-16 row between wrap">
          <span className="small"><span className="badge blue" style={{ marginRight: 8 }}>Recommended</span><Icon.spark /> Add the portal to your Claude account to set up onboardings straight from a proposal.</span>
          <div className="row"><button className="btn sm ghost" onClick={dismissTip}>Not now</button><Link className="btn sm" to="/admin/claude">Connect Claude</Link></div>
        </div>
      )}

      <div className="pills mb-8">
        <button className={`pill toggle ${person === 'everyone' ? 'active' : ''}`} onClick={() => setPerson('everyone')}>Everyone</button>
        {activeUsers.map((u) => <button key={u.id} className={`pill toggle ${person === u.id ? 'active' : ''}`} onClick={() => setPerson(u.id)}>{u.id === me.id ? 'Me' : u.name.split(' ')[0]}</button>)}
      </div>
      <div className="pills mb-16 small-pills">
        <button className={`pill toggle ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All services</button>
        {MODULES.map((m) => <button key={m.id} className={`pill toggle ${filter === m.id ? 'active' : ''}`} onClick={() => setFilter(m.id)}>{m.label}</button>)}
      </div>

      {stats && (
        <div className="stats">
          <div className="card stat"><div className="label">Active onboardings</div><div className="value">{stats.active}</div><div className="sub">{stats.avg}% average completion</div></div>
          <div className="card stat"><div className="label">Waiting on client</div><div className={`value ${stats.awaiting ? 'red' : ''}`}>{stats.awaiting}</div><div className="sub">{stats.submitted} submitted, ready for kickoff</div></div>
          <div className="card stat"><div className="label">Open contract threads</div><div className={`value ${stats.threads ? 'red' : ''}`}>{stats.threads}</div><div className="sub">Across {stats.threadClients} client{stats.threadClients === 1 ? '' : 's'}</div></div>
          <div className="card stat"><div className="label">Access to verify</div><div className={`value ${stats.verify ? 'red' : ''}`}>{stats.verify}</div><div className="sub">{stats.issues} flagged with an issue</div></div>
        </div>
      )}

      <div className="card">
        <div className="row between mb-8">
          <div className="card-title" style={{ margin: 0 }}>Onboardings</div>
          <span className="muted small">{shown.length} shown</span>
        </div>
        {!rows ? <div className="empty">Loading…</div> : shown.length === 0 ? (
          <div className="empty">
            <h3 className="mb-8">No onboardings yet</h3>
            <p>Create one for a new client, or start with a sample to see how it works.</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={createSample}>Create sample</button>
              <Link to="/admin/new" className="btn primary">New onboarding</Link>
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Client</th><th>Owner</th><th>Services</th><th>Status</th><th style={{ width: 220 }}>Progress</th><th>Access</th><th>Threads</th><th>Updated</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="click" onClick={() => nav(`/admin/o/${r.id}`)}>
                    <td><div style={{ fontWeight: 600 }}>{r.clientName}{r.aiAssisted && <span className="badge blue" style={{ marginLeft: 6, padding: '1px 7px' }} title="Set up from the proposal with Claude"><Icon.spark /></span>}</div><div className="muted small">{r.projectName}</div></td>
                    <td>{userById[r.ownerId] ? <Avatar user={userById[r.ownerId]} /> : <span className="muted">-</span>}</td>
                    <td><div className="row wrap" style={{ gap: 4 }}>{r.modules.map((m) => <span key={m} className="badge">{(MODULES.find((x) => x.id === m) || {}).label}</span>)}</div></td>
                    <td><StatusBadge status={r.status} /></td>
                    <td><div className="row"><div style={{ flex: 1 }}><Bar value={r.progress.percent} tone={r.progress.percent === 100 ? 'navy' : ''} /></div><span className="num">{r.progress.percent}%</span></div><div className="muted small">{r.progress.doneCount} of {r.progress.total} steps</div></td>
                    <td className="num">{r.access.verified}/{r.access.total}{r.access.clientDone ? <span className="badge blue" style={{ marginLeft: 6 }}>{r.access.clientDone} to verify</span> : null}{r.access.issue ? <span className="badge red" style={{ marginLeft: 6 }}>{r.access.issue}</span> : null}</td>
                    <td>{r.openThreads ? <span className="badge red">{r.openThreads} open</span> : <span className="muted">-</span>}</td>
                    <td className="muted small">{timeAgo(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
