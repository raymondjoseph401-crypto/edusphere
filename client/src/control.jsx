import React, { useEffect, useState } from 'react';

async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Request failed'), { status: res.status });
  return data;
}
const box = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
const btn = 'rounded-lg bg-[#2450B2] px-4 py-2 font-semibold text-white disabled:opacity-50';

export default function Control() {
  const [schools, setSchools] = useState(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/platform/schools').then((s) => { setSchools(s); setSignedOut(false); })
    .catch((e) => (e.status === 401 ? setSignedOut(true) : setError(e.message)));
  useEffect(() => { load(); }, []);
  const run = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); await load(); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const submit = (path) => (e) => {
    e.preventDefault();
    const form = e.target;
    const body = Object.fromEntries([...new FormData(form)].filter(([, v]) => v));
    run(async () => { await api(path, 'POST', body); form.reset(); });
  };
  const active = schools?.filter((s) => s.active).length;

  return (
    <main className="min-h-screen bg-[#FAF8F2] text-[#0B1F3A]">
      <header className="border-b-2 border-[#C6A96B] bg-[#0B1F3A] px-4 py-4 text-white">EduSphere Control Centre</header>
      <div className="mx-auto max-w-3xl space-y-6 p-4">
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {signedOut ? (
          <form onSubmit={submit('/auth/login')} className="space-y-3">
            <input className={box} name="email" type="email" placeholder="Email" required />
            <input className={box} name="password" type="password" placeholder="Password" required />
            <button className={btn} disabled={busy}>Sign in</button>
          </form>
        ) : !schools ? <p>{error ? '' : 'Loading…'}</p> : (
          <>
            <p>{schools.length} schools · {active} active · {schools.length - active} suspended</p>
            <form onSubmit={submit('/platform/schools')} className="grid gap-3 sm:grid-cols-2">
              <input className={box} name="name" placeholder="School name" required />
              <input className={box} name="slug" placeholder="Subdomain, e.g. greenvalley" pattern="[a-z0-9][a-z0-9\-]*[a-z0-9]" required />
              <input className={box} name="primaryDomain" placeholder="Custom domain (optional)" />
              <button className={btn} disabled={busy}>Register school</button>
            </form>
            {!schools.length && <p>No schools yet. Register the first one.</p>}
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {schools.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0 break-words">
                    <strong>{s.name}</strong>
                    <div className="text-sm text-slate-600">{s.domains.map((d) => d.hostname + (d.verifiedAt ? '' : ' (unverified)')).join(', ')}</div>
                    <div className="text-sm">{s._count.students} students · {s.active ? 'Active' : 'Suspended'}</div>
                  </div>
                  <button className={btn} disabled={busy} onClick={() => run(() => api(`/platform/schools/${s.id}/status`, 'PATCH', { active: !s.active }))}>{s.active ? 'Suspend' : 'Activate'}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}
