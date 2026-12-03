import React, { useEffect, useRef, useState } from 'react';
const ansi = /\x1b\[[0-9;]*m/g; // eslint-disable-line
export default function Console({ botId, status }) {
  const [lines, setLines] = useState([]); const box = useRef(null); const stick = useRef(true);
  useEffect(() => {
    setLines([]);
    const es = new EventSource(`/api/bots/${botId}/logs`);
    es.onmessage = (e) => setLines((l) => [...l.slice(-999), JSON.parse(e.data).replace(ansi, '')]);
    es.addEventListener('end', () => es.close());
    return () => es.close();
  }, [botId, status]); // reconnect when the bot is started/stopped
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines]);
  return (
    <div ref={box} onScroll={(e) => { const t = e.target; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 40; }}
      className="code glass !rounded-xl bg-black/60 p-3 h-96 overflow-auto text-xs leading-relaxed whitespace-pre-wrap break-all">
      {lines.length === 0 && <span className="text-slate-500">لا توجد سجلات بعد. شغّل البوت.</span>}
      {lines.map((l, i) => <div key={i} className={/error|traceback|exception/i.test(l) ? 'text-red-400' : 'text-slate-300'}>{l.replace(/^\S+Z /, (m) => m.slice(11, 19) + ' ')}</div>)}
    </div>
  );
}
