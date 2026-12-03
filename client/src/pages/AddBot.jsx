import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function AddBot() {
  const nav = useNavigate();
  const [f, setF] = useState({ token: '', name: '', runtime: 'node', entryFile: '', code: '' });
  const [mode, setMode] = useState('zip'); const [zip, setZip] = useState(null); const [avatar, setAvatar] = useState(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (mode === 'zip' && !zip) return setErr('اختر ملف ZIP');
    setBusy(true);
    try {
      const d = new FormData();
      ['token', 'name', 'runtime'].forEach((k) => d.set(k, f[k]));
      if (f.entryFile.trim()) d.set('entryFile', f.entryFile.trim());
      if (mode === 'zip') d.set('zip', zip); else d.set('code', f.code);
      if (avatar) d.set('avatar', avatar);
      const r = await api('POST', '/bots', d);
      nav(`/bots/${r.bot.id}`, { state: { warning: r.warning } });
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const Step = ({ n, t }) => <div className="flex items-center gap-2 font-bold"><span className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-600 to-blue-600 grid place-items-center text-sm">{n}</span>{t}</div>;
  return (
    <form onSubmit={submit} className="space-y-5 max-w-2xl mx-auto">
      <h2 className="text-2xl font-extrabold">إضافة بوت جديد</h2>
      <section className="glass p-5 space-y-3"><Step n="1" t="لغة البوت والكود" />
        <div className="grid grid-cols-2 gap-3">{[['node', 'JavaScript'], ['python', 'Python']].map(([v, l]) => (
          <button type="button" key={v} onClick={() => setF({ ...f, runtime: v })} className={`btn ${f.runtime === v ? 'bg-violet-600/30 border border-violet-500' : 'btn-ghost'}`}>{l}</button>))}</div>
        <div className="grid grid-cols-2 gap-3">{[['zip', 'رفع ZIP'], ['paste', 'لصق الكود']].map(([v, l]) => (
          <button type="button" key={v} onClick={() => setMode(v)} className={`btn ${mode === v ? 'bg-blue-600/30 border border-blue-500' : 'btn-ghost'}`}>{l}</button>))}</div>
        {mode === 'zip'
          ? <input type="file" accept=".zip" className="input" onChange={(e) => setZip(e.target.files[0])} />
          : <textarea className="input code min-h-48" placeholder={f.runtime === 'python' ? '# main.py' : '// index.js'} value={f.code} onChange={set('code')} spellCheck={false} />}
        <div><label className="label">الملف الرئيسي (اختياري، الافتراضي {f.runtime === 'python' ? 'main.py' : 'index.js'})</label><input className="input code" value={f.entryFile} onChange={set('entryFile')} placeholder={f.runtime === 'python' ? 'main.py' : 'index.js'} /></div>
        <p className="text-xs text-slate-400">التوكن يوصل للبوت كمتغير بيئة <code className="code">DISCORD_TOKEN</code>. المكتبات تتثبت تلقائيا من package.json أو requirements.txt.</p>
      </section>
      <section className="glass p-5 space-y-3"><Step n="2" t="توكن البوت" />
        <input className="input code" type="password" autoComplete="off" required value={f.token} onChange={set('token')} placeholder="Bot Token" />
        <p className="text-xs text-slate-400">من Discord Developer Portal ثم Bot ثم Reset Token. يتشفّر ولا يظهر مرة ثانية.</p></section>
      <section className="glass p-5 space-y-3"><Step n="3" t="الاسم والصورة" />
        <input className="input" required maxLength={32} value={f.name} onChange={set('name')} placeholder="اسم البوت" />
        <input type="file" accept="image/png,image/jpeg,image/gif" className="input" onChange={(e) => setAvatar(e.target.files[0])} />
        <p className="text-xs text-slate-400">الاسم والصورة يتطبقوا على ديسكورد عبر الـ API (ديسكورد يحدد تغيير الاسم بمرتين في الساعة تقريبا).</p></section>
      {err && <p className="text-red-400">{err}</p>}
      <button className="btn-primary w-full text-lg" disabled={busy}>{busy ? 'جاري الإنشاء...' : 'إنشاء البوت'}</button>
    </form>
  );
}
