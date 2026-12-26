import React, { useEffect, useState } from 'react';

export default function Students({ api }) {
  const [list, setList] = useState(null), [classes, setClasses] = useState([]);
  const [q, setQ] = useState(''), [page, setPage] = useState(1), [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState(null), [error, setError] = useState(''), [version, setVersion] = useState(0), [busy, setBusy] = useState(false);

  useEffect(() => { api('/classes').then(setClasses).catch(e => setError(e.message)); }, [version]);
  useEffect(() => {
    let current = true; // ignore slow responses to older searches
    api(`/students?${new URLSearchParams({ q, page, archived })}`)
      .then(d => { if (!current) return; if (page > d.pages) setPage(d.pages); setList(d); })
      .catch(e => current && setError(e.message));
    return () => { current = false; };
  }, [q, page, archived, version]);

  async function send(path, method, body) {
    setError(''); setBusy(true);
    try { await api(path, { method, body: JSON.stringify(body) }); setVersion(v => v + 1); return true; }
    catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }
  async function saveStudent(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    data.classId ||= null;
    if (await send(editing.id ? `/students/${editing.id}` : '/students', editing.id ? 'PATCH' : 'POST', data)) setEditing(null);
  }
  async function addClass(e) {
    e.preventDefault();
    const form = e.target;
    if (await send('/classes', 'POST', Object.fromEntries(new FormData(form)))) form.reset();
  }
  const label = c => `${c.name} ${c.stream}`.trim();

  return <div className="page-content">
    <div className="page-heading"><div><h1>Students</h1><p>{list ? `${list.total} ${archived ? 'archived' : 'active'} records` : 'Loading…'}</p></div>
      <button className="primary-button" onClick={() => setEditing({})}>Add student</button></div>
    {error && <p role="alert" className="form-error">{error}</p>}

    {editing && <form key={editing.id || 'new'} className="panel toolbar" onSubmit={saveStudent}>
      <input className="field" name="admissionNo" aria-label="Admission number" placeholder="Admission number" defaultValue={editing.admissionNo} maxLength={30} required />
      <input className="field" name="fullName" aria-label="Full name" placeholder="Full name" defaultValue={editing.fullName} maxLength={120} required />
      <select className="field" name="classId" aria-label="Class" defaultValue={editing.classId || ''}>
        <option value="">No class yet</option>{classes.map(c => <option key={c.id} value={c.id}>{label(c)}</option>)}
      </select>
      <button className="primary-button" disabled={busy}>Save student</button>
      <button type="button" className="text-button" onClick={() => setEditing(null)}>Cancel</button>
    </form>}

    <section className="panel">
      <div className="toolbar">
        <input className="field" aria-label="Search students" placeholder="Search name or admission number" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
        <button className="text-button" onClick={() => { setArchived(!archived); setPage(1); setEditing(null); }}>{archived ? 'Show active' : 'Show archived'}</button>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Admission no.</th><th>Name</th><th>Class</th><th>Actions</th></tr></thead>
        <tbody>{list?.items.map(s => <tr key={s.id}>
          <td>{s.admissionNo}</td><td>{s.fullName}</td><td>{s.class ? label(s.class) : 'Unassigned'}</td>
          <td><button className="text-button" onClick={() => setEditing(s)}>Edit</button>{' '}
            <button className="text-button" disabled={busy} onClick={() => send(`/students/${s.id}`, 'PATCH', { archived: !s.archived })}>{s.archived ? 'Restore' : 'Archive'}</button></td>
        </tr>)}</tbody>
      </table></div>
      {list && !list.items.length && <p>{q ? 'No students match that search.' : archived ? 'Nothing archived.' : 'No students yet. Add your first student above.'}</p>}
      {list && <div className="pager"><button className="text-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {list.page} of {list.pages}</span>
        <button className="text-button" disabled={page >= list.pages} onClick={() => setPage(page + 1)}>Next</button></div>}
    </section>

    <form className="panel toolbar" onSubmit={addClass}>
      <input className="field" name="name" aria-label="Class name" placeholder="Class name, e.g. Grade 7" maxLength={40} required />
      <input className="field" name="stream" aria-label="Stream" placeholder="Stream (optional)" maxLength={40} />
      <button className="primary-button" disabled={busy}>Add class</button>
    </form>
  </div>;
}
