import React from 'react';
export default function StatusBadge({ status }) {
  const m = { running: ['يعمل', 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'], restarting: ['يعيد التشغيل', 'bg-amber-500/15 text-amber-300 border-amber-500/30'], stopped: ['متوقف', 'bg-slate-500/15 text-slate-300 border-slate-500/30'] }[status] || ['؟', ''];
  return <span className={`px-2.5 py-0.5 rounded-full text-xs border ${m[1]}`}><span className="inline-block w-1.5 h-1.5 rounded-full bg-current ml-1.5" />{m[0]}</span>;
}
export const Avatar = ({ bot, size = 48 }) => bot.hasAvatar
  ? <img src={`/api/bots/${bot.id}/avatar`} width={size} height={size} className="rounded-full object-cover bg-black/40" style={{ width: size, height: size }} alt="" />
  : <div className="rounded-full bg-gradient-to-br from-violet-600 to-blue-600 grid place-items-center font-bold" style={{ width: size, height: size }}>{bot.name[0]?.toUpperCase()}</div>;
