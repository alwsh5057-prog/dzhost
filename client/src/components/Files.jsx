import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
export default function Files({ botId }) {
  const [dir, setDir] = useState(''); const [items, setItems] = useState([]); const [open, setOpen] = useState(null);
  const [text, setText] = useState(''); const [msg, setMsg] = useState('');
  const load = useCallback(() => api('GET', `/bots/${botId}/files?path=${encodeURIComponent(dir)}`).then((d) => setItems(d.files)).catch((e) => setMsg(e.message)), [botId, dir]);
  useEffect(() => { load(); }, [load]);
  const openFile = async (p) => { try { setText((await api('GET', `/bots/${botId}/file?path=${encodeURIComponent(p)}`)).content); setOpen(p); setMsg(''); } catch (e) { setMsg(e.message); } };
  const save = async () => { try { await api('PUT', `/bots/${botId}/file`, { path: open, content: text }); setMsg('تم الحفظ. أعد تشغيل البوت لتطبيق التغييرات.'); load(); } catch (e) { setMsg(e.message); } };
  const newFile = async () => { const n = prompt('اسم الملف الجديد'); if (!n) return; const p = dir ? `${dir}/${n}` : n; try { await api('PUT', `/bots/${botId}/file`, { path: p, content: '' }); await load(); openFile(p); } catch (e) { setMsg(e.message); } };
  const del = async (p) => { if (!confirm('حذف ' + p + '؟')) return; try { await api('DELETE', `/bots/${botId}/file?path=${encodeURIComponent(p)}`); if (open === p) setOpen(null); load(); } catch (e) { setMsg(e.message); } };
  const up = async (e) => { const d = new FormData(); d.set('zip', e.target.files[0]); try { await api('POST', `/bots/${botId}/zip`, d); setMsg('تم رفع ZIP وفكه'); load(); } catch (x) { setMsg(x.message); } e.target.value = ''; };
  return (
    <div className="grid md:grid-cols-[16rem_1fr] gap-4">
      <div className="glass p-3 space-y-2 code">
        <div className="flex gap-2 flex-wrap"><button className="btn-ghost !py-1 text-sm" onClick={newFile}>+ ملف</button>
          <label className="btn-ghost !py-1 text-sm cursor-pointer">ZIP<input type="file" accept=".zip" hidden onChange={up} /></label></div>
        {dir && <button className="text-violet-300 text-sm" onClick={() => setDir(dir.split('/').slice(0, -1).join('/'))}>.. {dir}</button>}
        {items.map((i) => (<div key={i.path} className="flex items-center justify-between gap-2 text-sm">
          <button className="truncate hover:text-violet-300" onClick={() => (i.type === 'dir' ? setDir(i.path) : openFile(i.path))}>{i.type === 'dir' ? '📁' : '📄'} {i.name}</button>
          <button className="text-red-400/70 hover:text-red-400" onClick={() => del(i.path)}>×</button></div>))}
      </div>
      <div className="space-y-2">
        {open ? <>
          <div className="flex items-center justify-between"><span className="code text-sm text-slate-300">{open}</span><button className="btn-primary !py-1.5" onClick={save}>حفظ</button></div>
          <textarea className="input code min-h-96 text-sm" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        </> : <div className="glass p-8 text-center text-slate-400">اختر ملفا للتعديل</div>}
        {msg && <p className="text-sm text-slate-300">{msg}</p>}
      </div>
    </div>
  );
}
