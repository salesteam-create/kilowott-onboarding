import React, { useMemo } from 'react';
import { parseFrontMatter, parseSections, renderSection, resolver, docSignature, phLabel } from '../shared/contracts.js';

// Renders one contract document. Used by the client portal and the admin views.
// props: doc, config, data, admin (show where values come from), sectionHead(section) and sectionFoot(section) slots.
export default function ContractDoc({ doc, config, data, admin, sectionHead, sectionFoot, onlySection }) {
  const sections = useMemo(() => parseSections(parseFrontMatter(doc.body).body), [doc.body]);
  const resolve = useMemo(() => resolver(config, data, doc), [config, data, doc]);
  return (
    <div className="contract-doc">
      {sections.filter((s) => !onlySection || s.id === onlySection).map((s) => (
        <div key={s.id} className="cdoc-sec" id={`sec-${doc.id}-${s.id}`}>
          <div className="cdoc-head">
            <h3>{s.heading || 'Opening'}</h3>
            {sectionHead && sectionHead(s)}
          </div>
          <div className="cdoc-body">
            {renderSection(s, resolve).map((b, i) => <Block key={i} b={b} admin={admin} doc={doc} config={config} data={data} />)}
          </div>
          {sectionFoot && sectionFoot(s)}
        </div>
      ))}
    </div>
  );
}

function Parts({ parts, admin }) {
  return parts.map((p, i) => {
    if (p.t !== undefined) return <React.Fragment key={i}>{p.t}</React.Fragment>;
    if (p.missing) return <mark key={i} className="ph missing" title={admin ? `Fill in "${phLabel(p.ph)}" under Contract details` : 'To be confirmed by Kilowott'}>[{phLabel(p.ph)}]</mark>;
    if (admin) return <span key={i} className={`ph ${p.source}`} title={`${phLabel(p.ph)} (${p.source === 'auto' ? 'from the onboarding' : p.source === 'custom' ? 'set for this client' : 'template default'})`}>{p.value}</span>;
    return <React.Fragment key={i}>{p.value}</React.Fragment>;
  });
}

function Block({ b, admin, doc, config, data }) {
  if (b.kind === 'clause') return <p className="cl" style={{ paddingLeft: Math.min(b.depth, 3) * 22 }}><span className="cl-n">{b.num}</span> <Parts parts={b.parts} admin={admin} /></p>;
  if (b.kind === 'bullet') return <p className="bl">• <Parts parts={b.parts} admin={admin} /></p>;
  if (b.kind === 'table') return (
    <div className="table-wrap"><table className="table cdoc-table"><tbody>
      {b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => (i === 0 ? <th key={j}><Parts parts={c} admin={admin} /></th> : <td key={j}><Parts parts={c} admin={admin} /></td>))}</tr>)}
    </tbody></table></div>
  );
  if (b.kind === 'signatures') {
    const sg = docSignature(doc, config, data);
    const Side = ({ x }) => (
      <div className="sig">
        <b>{x.label}</b>
        <div className="sig-line">Sign: ____________________</div>
        <div>Name: {x.name || <mark className="ph missing">[Signatory name]</mark>}</div>
        <div>Title: {x.title || <mark className="ph missing">[Signatory designation]</mark>}</div>
        <div>Address: {x.address || <mark className="ph missing">[Address]</mark>}</div>
      </div>
    );
    return <div className="sig-grid"><Side x={sg.left} /><Side x={sg.right} /></div>;
  }
  return <p><Parts parts={b.parts} admin={admin} /></p>;
}
