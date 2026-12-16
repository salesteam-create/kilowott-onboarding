import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { CONTRACT_TYPES, ENTITIES, placeholdersIn, parseFrontMatter, phLabel } from '../../shared/contracts.js';
import ContractDoc from '../ContractDoc.jsx';
import { fmtDate, useToast } from '../ui.jsx';

// Contract library: the master templates every new onboarding copies from. Versioned; admins publish new versions.
export default function Contracts() {
  const { me } = useOutletContext();
  const canEdit = me.role === 'owner' || me.role === 'admin';
  const [list, setList] = useState(null);
  const [type, setType] = useState('msa');
  const [mode, setMode] = useState('read');
  const [versions, setVersions] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [toast, show] = useToast();
  const load = () => api.get('/api/admin/templates').then(setList);
  useEffect(() => { load(); }, []);
  useEffect(() => { api.get(`/api/admin/templates/${type}/versions`).then(setVersions); setViewing(null); setMode('read'); }, [type, list]);
  if (!list) return <div className="empty">Loading…</div>;
  const cur = list.find((t) => t.type === type);
  const shown = viewing || cur;
  const meta = CONTRACT_TYPES.find((t) => t.type === type);
  const ent = ENTITIES[shown ? shown.entity : 'india'];
  const keys = shown ? placeholdersIn(parseFrontMatter(shown.body).body) : [];
  const sample = { clientName: 'Client name', projectName: 'Project name', currency: 'EUR', milestones: [] };

  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="page-head"><div><h1>Contract <em>library</em></h1><div className="date">The master templates. New onboardings copy the latest version; changes here never alter documents already sent to a client.</div></div></div>
      <div className="card flat mb-16">
        <div className="doc-tabs">
          {CONTRACT_TYPES.map((t) => {
            const row = list.find((x) => x.type === t.type);
            return <button key={t.type} className={`doc-tab ${t.type === type ? 'on' : ''}`} onClick={() => setType(t.type)}>{t.label}{row && <span className="badge">v{row.version}</span>}</button>;
          })}
        </div>
      </div>
      {cur && (
        <>
          <div className="card">
            <div className="row between wrap">
              <div>
                <div className="card-title" style={{ marginBottom: 4 }}>{cur.title}</div>
                <div className="muted small">{meta.hint} Signed for {ent.name} by {ent.signer}, {ent.title}.</div>
              </div>
              {canEdit && mode === 'read' && !viewing && <button className="btn" onClick={() => setMode('edit')}>Edit template</button>}
            </div>
            {viewing && <div className="callout amber mt-16">You are viewing version {viewing.version} from {fmtDate(viewing.created_at)}. <button className="btn sm ghost" onClick={() => setViewing(null)}>Back to the latest</button></div>}
            {keys.length > 0 && <p className="small mt-16"><span className="muted">Filled per client: </span>{keys.map((k) => phLabel(k)).join(', ')}.</p>}
          </div>
          {mode === 'edit'
            ? <Editor cur={cur} onDone={() => { setMode('read'); load(); show('New version published'); }} onCancel={() => setMode('read')} />
            : <div className="card doc-card"><h2 className="doc-title">{shown.title}</h2><ContractDoc admin doc={{ ...shown, id: 'tpl', vars: {} }} config={sample} data={{}} /></div>}
          <div className="card">
            <div className="card-title">Version history</div>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Version</th><th>Published</th><th>By</th><th>Notes</th><th /></tr></thead>
              <tbody>{versions.map((v) => (
                <tr key={v.id}>
                  <td>v{v.version}</td><td>{fmtDate(v.created_at)}</td><td>{v.created_by || '-'}</td><td className="small">{v.notes || '-'}</td>
                  <td>{v.version !== cur.version && <button className="btn sm ghost" onClick={() => api.get(`/api/admin/templates/version/${v.id}`).then((x) => { setViewing(x); setMode('read'); window.scrollTo({ top: 0, behavior: 'smooth' }); })}>View</button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
        </>
      )}
      {toast}
    </div>
  );
}

function Editor({ cur, onDone, onCancel }) {
  const [text, setText] = useState(cur.body);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  async function publish() {
    if (!notes.trim()) return alert('Add a short note on what changed, for example "Caleb: payment terms 30 to 15 days".');
    setBusy(true);
    try { await api.post(`/api/admin/templates/${cur.type}`, { body: text, notes, title: cur.title }); onDone(); }
    catch (e) { alert(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="card">
      <p className="muted small">Format: "## Heading" starts a section the client can comment on, "1.2 text" is a numbered clause, "- text" a bullet, "| a | b |" a table row, {'{{key}}'} a value filled per client ({'{{key|default}}'} sets a default), and [[signatures]] the signature block. Publishing creates a new version. Documents already added to onboardings keep their copy.</p>
      <textarea className="textarea mono" rows={30} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="field mt-16"><label>What changed</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Caleb's review: liability cap wording" /></div>
      <div className="row">
        <button className="btn primary" disabled={busy || text === cur.body} onClick={publish}>{busy ? 'Publishing…' : `Publish as v${cur.version + 1}`}</button>
        <button className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
