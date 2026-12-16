import React, { useMemo, useState } from 'react';
import { api } from '../api.js';
import { CONTRACT_TYPES, PLACEHOLDERS, phLabel, placeholdersIn, parseFrontMatter, resolver, missingIn } from '../../shared/contracts.js';
import { isAgreed } from '../../shared/progress.js';
import ContractDoc from '../ContractDoc.jsx';
import { Icon, timeAgo, fmtDate } from '../ui.jsx';

// Admin contract tab: choose documents, fill client-specific details, edit text, answer comments.
export default function ContractAdmin({ ob, setOb, reload, show }) {
  const docs = ob.config.contracts || [];
  const [active, setActive] = useState(docs[0] && docs[0].id);
  const [panel, setPanel] = useState('read');
  const [drafts, setDrafts] = useState({});
  const [adding, setAdding] = useState('');
  const doc = docs.find((d) => d.id === active) || docs[0];
  const threads = ob.data.threads || {};
  const byKey = {};
  ob.comments.forEach((c) => { (byKey[c.clause_id] = byKey[c.clause_id] || []).push(c); });
  const openIn = (d) => Object.keys(byKey).filter((k) => k.startsWith(d.id + ':') && !(threads[k] && threads[k].resolved)).length;
  const setConfig = (config) => setOb((o) => ({ ...o, config }));

  async function addDoc() {
    if (!adding) return;
    try {
      const r = await api.post(`/api/admin/onboardings/${ob.id}/contracts`, { type: adding });
      setConfig(r.config); setAdding('');
      const added = r.config.contracts.find((d) => d.type === adding);
      if (added) setActive(added.id);
      show('Document added');
    } catch (e) { alert(e.message); }
  }
  async function removeDoc(d) {
    if (!confirm(`Remove the ${d.title} from this onboarding? Client comments on it stay in the history.`)) return;
    const r = await api.del(`/api/admin/onboardings/${ob.id}/contracts/${d.id}`);
    setConfig(r.config); setActive(r.config.contracts[0] && r.config.contracts[0].id);
  }
  async function reply(key) {
    const body = (drafts[key] || '').trim(); if (!body) return;
    const r = await api.post(`/api/admin/onboardings/${ob.id}/comments`, { clauseId: key, body });
    setDrafts((d) => ({ ...d, [key]: '' })); setOb((o) => ({ ...o, comments: r.comments }));
  }
  async function resolveThread(key, resolved) {
    const r = await api.put(`/api/admin/onboardings/${ob.id}/threads/${encodeURIComponent(key)}`, { resolved });
    setOb((o) => ({ ...o, data: r.data }));
  }

  const available = CONTRACT_TYPES.filter((t) => !docs.some((d) => d.type === t.type));

  return (
    <div style={{ maxWidth: 1000 }}>
      <div className="card flat mb-16">
        <div className="row between wrap">
          <div className="doc-tabs">
            {docs.map((d) => {
              const n = openIn(d), miss = missingIn(d, ob.config, ob.data).length, ag = isAgreed(d, ob.data);
              return (
                <button key={d.id} className={`doc-tab ${doc && d.id === doc.id ? 'on' : ''}`} onClick={() => setActive(d.id)}>
                  {d.title}
                  {n ? <span className="badge red">{n} open</span> : ag ? <span className="badge green">Agreed</span> : miss ? <span className="badge amber">{miss} to fill</span> : null}
                </button>
              );
            })}
            {!docs.length && <span className="muted small">No documents yet. Add the MSA and SOW to start.</span>}
          </div>
          {available.length > 0 && (
            <div className="row">
              <select className="select sm" value={adding} onChange={(e) => setAdding(e.target.value)}>
                <option value="">Add a document…</option>
                {available.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
              </select>
              <button className="btn sm" disabled={!adding} onClick={addDoc}><Icon.plus />Add</button>
            </div>
          )}
        </div>
        {adding && <p className="muted small mt-8">{(CONTRACT_TYPES.find((t) => t.type === adding) || {}).hint}</p>}
      </div>

      {doc && (
        <>
          <div className="row between wrap mb-16">
            <div className="tabs sub">
              {[['read', 'Document & comments'], ['details', 'Contract details'], ['edit', 'Edit text']].map(([k, l]) => (
                <button key={k} className={panel === k ? 'active' : ''} onClick={() => setPanel(k)}>{l}{k === 'details' && missingIn(doc, ob.config, ob.data).length ? <span className="count">{missingIn(doc, ob.config, ob.data).length}</span> : null}</button>
              ))}
            </div>
            <div className="row">
              <span className="muted small">Template v{doc.version}{doc.edited ? ' · edited for this client' : ''}</span>
              <button className="btn sm ghost" onClick={() => removeDoc(doc)}>Remove</button>
            </div>
          </div>
          <AgreementBar doc={doc} ob={ob} />
          {panel === 'read' && (
            <div className="card doc-card">
              <h2 className="doc-title">{doc.title}</h2>
              <ContractDoc
                admin doc={doc} config={ob.config} data={ob.data}
                sectionHead={(sec) => {
                  const key = `${doc.id}:${sec.id}`, cs = byKey[key] || [];
                  if (!cs.length) return null;
                  const res = threads[key] && threads[key].resolved;
                  return res ? <span className="badge green">Resolved</span> : <span className="badge red">{cs.length} comment{cs.length > 1 ? 's' : ''}</span>;
                }}
                sectionFoot={(sec) => {
                  const key = `${doc.id}:${sec.id}`, cs = byKey[key] || [];
                  if (!cs.length) return null;
                  const res = threads[key] && threads[key].resolved;
                  return (
                    <div className="thread">
                      {cs.map((m) => <div key={m.id} className={`msg ${m.author === 'kilowott' ? 'kw' : ''}`}><div className="who">{m.author_name}{m.author === 'kilowott' ? ' · Kilowott' : ' · Client'}<span className="when">{timeAgo(m.created_at)}</span></div><div className="body">{m.body}</div></div>)}
                      <textarea className="textarea" rows={2} placeholder="Reply to the client…" value={drafts[key] || ''} onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })} />
                      <div className="row mt-8">
                        <button className="btn sm primary" onClick={() => reply(key)} disabled={!(drafts[key] || '').trim()}>Reply</button>
                        {res ? <button className="btn sm" onClick={() => resolveThread(key, false)}>Reopen</button> : <button className="btn sm" onClick={() => resolveThread(key, true)}><Icon.check />Mark resolved</button>}
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          )}
          {panel === 'details' && <Details key={doc.id} ob={ob} doc={doc} setConfig={setConfig} show={show} />}
          {panel === 'edit' && <EditText key={doc.id + (doc.updatedAt || '')} ob={ob} doc={doc} setConfig={setConfig} show={show} />}
        </>
      )}
    </div>
  );
}

function AgreementBar({ doc, ob }) {
  const a = ((ob.data.contract || {}).agreed || {})[doc.id];
  const ok = isAgreed(doc, ob.data);
  if (ok) return <div className="callout green mb-16">Agreed by {a.name || 'the client'} on {fmtDate(a.at, true)}.</div>;
  if (a) return <div className="callout amber mb-16">The client agreed on {fmtDate(a.at, true)}, but the document changed afterwards. They need to agree again.</div>;
  return null;
}

function Details({ ob, doc, setConfig, show }) {
  const keys = useMemo(() => placeholdersIn(parseFrontMatter(doc.body).body), [doc.body]);
  const resolve = resolver(ob.config, ob.data, { ...doc, vars: {} });
  const [vars, setVars] = useState(doc.vars || {});
  const [eff, setEff] = useState(doc.effectiveDate ? doc.effectiveDate.slice(0, 10) : '');
  const [saving, setSaving] = useState(false);
  const missing = missingIn({ ...doc, vars }, ob.config, ob.data);
  async function save() {
    setSaving(true);
    try {
      const r = await api.put(`/api/admin/onboardings/${ob.id}/contracts/${doc.id}`, { vars, effectiveDate: eff || null });
      setConfig(r.config); show('Contract details saved');
    } finally { setSaving(false); }
  }
  const auto = keys.filter((k) => PLACEHOLDERS[k] && PLACEHOLDERS[k].auto && k !== 'effective_date');
  const manual = keys.filter((k) => !(PLACEHOLDERS[k] && PLACEHOLDERS[k].auto));
  const row = (k) => {
    const base = resolve(k, undefined);
    const meta = PLACEHOLDERS[k] || {};
    const isMissing = missing.includes(k);
    return (
      <div className="field" key={k}>
        <label>{phLabel(k)} {isMissing && <span className="badge amber">Needed</span>}</label>
        {meta.multiline
          ? <textarea className="textarea" rows={4} value={vars[k] ?? ''} placeholder={base.value || (meta.auto ? 'Filled from the onboarding when available' : '')} onChange={(e) => setVars({ ...vars, [k]: e.target.value })} />
          : <input className="input" value={vars[k] ?? ''} placeholder={base.value || ''} onChange={(e) => setVars({ ...vars, [k]: e.target.value })} />}
        {meta.auto && <div className="hint">{base.value ? 'Filled from the onboarding. Type here only to override it for this contract.' : 'Comes from the onboarding (client details, setup). Not available yet.'}</div>}
      </div>
    );
  };
  return (
    <div className="card">
      <p className="muted small mb-16">Values here apply to this client's copy only. Client details (company name, address, signatory) fill in automatically once the client completes the Company step, so you can send the documents before that.</p>
      <div className="field">
        <label>Effective date</label>
        <input className="input" type="date" value={eff} onChange={(e) => setEff(e.target.value)} style={{ maxWidth: 220 }} />
        <div className="hint">Leave empty to use the date the document was added ({fmtDate(doc.addedAt)}).</div>
      </div>
      {manual.length > 0 && <><div className="card-title mt-16">For this client</div>{manual.map(row)}</>}
      {auto.length > 0 && <><div className="card-title mt-16">Filled automatically</div>{auto.map(row)}</>}
      <div className="row mt-16">
        <button className="btn primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save details'}</button>
        {missing.length > 0 && <span className="muted small">{missing.length} value{missing.length > 1 ? 's' : ''} still empty. The client sees them highlighted as "to be confirmed".</span>}
      </div>
    </div>
  );
}

function EditText({ ob, doc, setConfig, show }) {
  const [text, setText] = useState(doc.body);
  const [saving, setSaving] = useState(false);
  const agreed = ((ob.data.contract || {}).agreed || {})[doc.id];
  async function save(payload, msg) {
    if (agreed && !confirm('The client has already agreed to this document. Saving a change means they need to agree again. Continue?')) return;
    setSaving(true);
    try {
      const r = await api.put(`/api/admin/onboardings/${ob.id}/contracts/${doc.id}`, payload);
      setConfig(r.config); show(msg);
    } catch (e) { alert(e.message); } finally { setSaving(false); }
  }
  return (
    <div className="card">
      <p className="muted small">Edits apply to this client's copy only, not the template in the Contract library. Keep the format: "## Heading" starts a section, "1.2 text" is a numbered clause, "- text" is a bullet, {'{{key}}'} is a value from Contract details. Changing a heading moves its comments out of view, so avoid renaming sections that already have comments.</p>
      <textarea className="textarea mono" rows={28} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row mt-16">
        <button className="btn primary" disabled={saving || text === doc.body} onClick={() => save({ body: text }, 'Document text saved')}>Save text</button>
        <button className="btn" disabled={saving || text === doc.body} onClick={() => setText(doc.body)}>Discard changes</button>
        <button className="btn ghost" disabled={saving} onClick={() => confirm('Replace this client\'s copy with the latest template from the Contract library? Your edits to the text are lost; contract details stay.') && save({ resetToTemplate: true }, 'Reset to the latest template')}>Reset to latest template</button>
      </div>
    </div>
  );
}
