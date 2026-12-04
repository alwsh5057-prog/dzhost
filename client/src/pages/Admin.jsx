import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const KIND = {
  signup: ['+', 'تسجيل جديد', 'text-sky-300'],
  bot_added: ['B', 'أضاف بوت', 'text-violet-300'],
  bot_deleted: ['×', 'حذف بوت', 'text-rose-300'],
  ai_generate: ['AI', 'ولّد كود بالذكاء', 'text-emerald-300'],
};
const ago = (iso) => {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return 'الآن';
  if (s < 3600) return `منذ ${Math.floor(s / 60)} د`;
  if (s < 86400) return `منذ ${Math.floor(s / 3600)} س`;
  return `منذ ${Math.floor(s / 86400)} يوم`;
};
const when = (iso) => new Date(iso).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });

export default function Admin() {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [tab, setTab] = useState('feed');
  useEffect(() => { const l = () => api('GET', '/admin/overview').then(setD).catch((e) => setErr(e.status === 404 ? '404' : e.message)); l(); const t = setInterval(l, 10000); return () => clearInterval(t); }, []);
  if (err === '404') return <div className="glass p-10 text-center text-slate-400">الصفحة غير موجودة. <Link to="/" className="text-violet-300">الرئيسية</Link></div>;
  if (!d) return <p className="text-slate-400">جاري التحميل...</p>;
  const T = ({ k, children }) => <button onClick={() => setTab(k)} className={`flex-1 px-3 py-2 rounded-xl text-sm font-semibold ${tab === k ? 'bg-violet-600/30 border border-violet-500' : 'bg-white/5 border border-white/10'}`}>{children}</button>;
  const stat = [['المستخدمين', d.stats.users, 'from-sky-500/20'], ['البوتات', d.stats.bots, 'from-violet-500/20'], ['AI آخر 24 س', d.stats.ai24h, 'from-emerald-500/20']];
  return (<div className="space-y-5">
    <div><h2 className="text-2xl font-extrabold bg-gradient-to-l from-violet-400 to-blue-400 bg-clip-text text-transparent">لوحة الأدمن</h2>
      <p className="text-xs text-slate-500 mt-1">تظهر لك أنت بس. التوكنات مش معروضة هنا نهائياً.</p></div>
    <div className="grid grid-cols-3 gap-3 text-center">{stat.map(([k, v, g]) => (
      <div key={k} className={`glass p-3 bg-gradient-to-b ${g} to-transparent`}><div className="text-3xl font-extrabold">{v}</div><div className="text-[11px] text-slate-400 mt-1">{k}</div></div>))}</div>
    <div className="flex gap-2"><T k="feed">النشاط</T><T k="users">المستخدمين</T><T k="bots">البوتات</T></div>
    {tab === 'feed' && (<div className="glass divide-y divide-white/5">{d.feed.length === 0 && <p className="p-6 text-center text-slate-400">ما في نشاط لسه.</p>}
      {d.feed.map((a) => { const [ic, label, col] = KIND[a.kind] || ['•', a.kind, 'text-slate-300']; return (
        <div key={a.id} className="p-3 flex gap-3 items-start">
          <div className={`w-9 h-9 shrink-0 rounded-full bg-white/5 border border-white/10 grid place-items-center text-xs font-bold ${col}`}>{ic}</div>
          <div className="min-w-0 flex-1"><div className="text-sm"><span className={`font-semibold ${col}`}>{label}</span>{a.bot && <span className="text-slate-200"> «{a.bot}»</span>}</div>
            <div className="text-xs text-slate-400 code truncate">{a.email || '—'}{a.detail ? ` · ${a.detail}` : ''}</div></div>
          <div className="text-[11px] text-slate-500 whitespace-nowrap" title={when(a.at)}>{ago(a.at)}</div>
        </div>); })}</div>)}
    {tab === 'users' && (<div className="space-y-2">{d.users.map((u) => (
      <div key={u.id} className="glass p-3 flex items-center gap-3"><div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-600 to-blue-600 grid place-items-center font-bold">{u.email[0].toUpperCase()}</div>
        <div className="min-w-0 flex-1"><div className="code text-sm truncate">{u.email}</div><div className="text-xs text-slate-500">{when(u.createdAt)}</div></div>
        <div className="text-xs bg-white/5 border border-white/10 rounded-full px-2.5 py-1">{u.bots} بوت</div></div>))}</div>)}
    {tab === 'bots' && (<div className="space-y-2">{d.bots.length === 0 && <p className="glass p-6 text-center text-slate-400">ما في بوتات.</p>}{d.bots.map((b) => (
      <div key={b.id} className="glass p-3 space-y-1.5"><div className="flex items-center justify-between gap-2"><div className="font-bold truncate">{b.name}</div><StatusBadge status={b.status} /></div>
        <div className="text-xs text-slate-400 code truncate">{b.owner}</div>
        <div className="text-xs text-slate-500">{b.runtime === 'python' ? 'Python' : 'JavaScript'} · {when(b.createdAt)}</div></div>))}</div>)}
  </div>);
}
