import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import StatusBadge, { Avatar } from '../components/StatusBadge.jsx';

export default function Dashboard() {
  const [bots, setBots] = useState(null);
  useEffect(() => { const l = () => api('GET', '/bots').then((d) => setBots(d.bots)).catch(() => {}); l(); const t = setInterval(l, 5000); return () => clearInterval(t); }, []);
  return (<div className="space-y-5">
    <div className="flex items-center justify-between"><h2 className="text-2xl font-extrabold">بوتاتي</h2><Link to="/new" className="btn-primary">+ إضافة بوت</Link></div>
    {bots === null ? <p className="text-slate-400">جاري التحميل...</p> : bots.length === 0 ? (
      <div className="glass p-10 text-center space-y-3"><p className="text-slate-300">ما عندك بوتات لسه.</p><Link to="/new" className="btn-primary">ابدأ بأول بوت</Link></div>
    ) : <div className="grid gap-4 sm:grid-cols-2">{bots.map((b) => (
      <Link key={b.id} to={`/bots/${b.id}`} className="glass p-4 flex items-center gap-4 hover:border-violet-500/50 transition">
        <Avatar bot={b} /><div className="flex-1 min-w-0"><div className="font-bold truncate">{b.name}</div><div className="text-xs text-slate-400">{b.runtime === 'python' ? 'Python' : 'JavaScript'}</div></div>
        <StatusBadge status={b.status} />
      </Link>))}</div>}
  </div>);
}
