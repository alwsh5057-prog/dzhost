import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge, { Avatar } from '../components/StatusBadge.jsx';
import Console from '../components/Console.jsx';
import Files from '../components/Files.jsx';
import AiPanel from '../components/AiPanel.jsx';

const fmtUp = (s) => { const d = Math.floor(s / 86400), p = (n) => String(n).padStart(2, '0'); return `${d ? d + 'd ' : ''}${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`; };
const mb = (n) => (n / 1048576).toFixed(0);

export default function BotPage() {
  const { id } = useParams(); const nav = useNavigate(); const loc = useLocation();
  const [bot, setBot] = useState(null); const [stats, setStats] = useState(null); const [tab, setTab] = useState('console');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(loc.state?.warning || '');
  const [name, setName] = useState(''); const [av, setAv] = useState(null);
  const refresh = useCallback(async () => {
    try { const b = (await api('GET', `/bots/${id}`)).bot; setBot(b); setStats(await api('GET', `/bots/${id}/stats`)); } catch (e) { if (e.status === 404) nav('/'); }
  }, [id, nav]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 3000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => { if (bot && !name) setName(bot.name); }, [bot]); // eslint-disable-line
  if (!bot) return <p className="text-slate-400">جاري التحميل...</p>;
  const act = async (a) => { setBusy(true); setMsg(''); try { await api('POST', `/bots/${id}/${a}`); await refresh(); } catch (e) { setMsg(e.message); } finally { setBusy(false); } };
  const running = bot.status !== 'stopped';
  const saveProfile = async (e) => {
    e.preventDefault(); const d = new FormData(); d.set('name', name); if (av) d.set('avatar', av);
    try { await api('PATCH', `/bots/${id}`, d); setMsg('تم التحديث على ديسكورد'); setAv(null); refresh(); } catch (x) { setMsg(x.message); }
  };
  const invite = async () => window.open((await api('GET', `/bots/${id}/invite`)).url, '_blank', 'noopener');
  const T = ({ k, children }) => <button onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl text-sm font-semibold ${tab === k ? 'bg-violet-600/30 border border-violet-500' : 'bg-white/5 border border-white/10'}`}>{children}</button>;
  return (<div className="space-y-5">
    <Link to="/" className="text-sm text-slate-400">← كل البوتات</Link>
    <div className="glass p-5 flex flex-wrap items-center gap-4">
      <Avatar bot={bot} size={64} />
      <div className="flex-1 min-w-40"><h2 className="text-xl font-extrabold">{bot.name}</h2><div className="flex items-center gap-2 mt-1"><StatusBadge status={bot.status} /><span className="text-xs text-slate-400">{bot.runtime === 'python' ? 'Python' : 'JavaScript'}</span></div></div>
      <div className="flex gap-2 flex-wrap">
        {!running && <button className="btn-primary" disabled={busy} onClick={() => act('start')}>▶ تشغيل</button>}
        {running && <button className="btn-danger" disabled={busy} onClick={() => act('stop')}>■ إيقاف</button>}
        <button className="btn-ghost" disabled={busy} onClick={() => act('restart')}>↻ إعادة تشغيل</button>
        <button className="btn-ghost" onClick={invite}>＋ أضف لسيرفر</button>
      </div>
    </div>
    {msg && <p className="glass p-3 text-sm text-amber-200">{msg}</p>}
    {stats?.oomKilled && <p className="glass p-3 text-sm text-red-300">البوت توقف لتجاوز حد الذاكرة.</p>}
    <div className="grid grid-cols-3 gap-3 text-center">
      {[['المعالج', `${(stats?.cpuPercent ?? 0).toFixed(1)}%`], ['الذاكرة', `${mb(stats?.memUsed || 0)} / ${mb(stats?.memLimit || 0)} MB`], ['مدة التشغيل', running ? fmtUp(stats?.uptimeSeconds || 0) : '—']].map(([k, v]) => (
        <div key={k} className="glass p-3"><div className="text-xs text-slate-400">{k}</div><div className="font-bold code text-sm sm:text-base" dir="ltr">{v}</div></div>))}
    </div>
    <div className="flex gap-2 flex-wrap"><T k="console">الكونسول</T><T k="ai">✨ AI</T><T k="files">الملفات</T><T k="settings">الإعدادات</T></div>
    {tab === 'console' && <Console botId={id} status={bot.status} />}
    {tab === 'ai' && <AiPanel botId={id} runtime={bot.runtime} file={bot.entryFile} />}
    {tab === 'files' && <Files botId={id} />}
    {tab === 'settings' && (<div className="space-y-4">
      <form onSubmit={saveProfile} className="glass p-5 space-y-3"><h3 className="font-bold">الاسم والصورة على ديسكورد</h3>
        <input className="input" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} />
        <input type="file" accept="image/png,image/jpeg,image/gif" className="input" onChange={(e) => setAv(e.target.files[0])} />
        <button className="btn-primary">تحديث</button></form>
      <div className="glass p-5 space-y-2"><h3 className="font-bold text-red-300">منطقة الخطر</h3>
        <button className="btn-danger" onClick={async () => { if (confirm('حذف البوت وملفاته نهائيا؟')) { await api('DELETE', `/bots/${id}`); nav('/'); } }}>حذف البوت</button></div>
    </div>)}
  </div>);
}
