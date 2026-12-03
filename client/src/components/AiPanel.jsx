import React, { useState } from 'react';
import { api } from '../api.js';
export default function AiPanel({ botId, runtime, file }) {
  const [prompt, setPrompt] = useState(''); const [code, setCode] = useState(''); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(''); const [saved, setSaved] = useState(false); const [target, setTarget] = useState(file);
  const gen = async () => {
    setBusy(true); setMsg(''); setSaved(false);
    try { const d = await api('POST', `/bots/${botId}/ai`, { prompt }); setCode(d.code); setTarget(d.file); } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  const save = async () => {
    try { await api('PUT', `/bots/${botId}/file`, { path: target, content: code }); setSaved(true); setMsg(`تم الحفظ في ${target}. افتح تبويب الملفات للتعديل.`); } catch (e) { setMsg(e.message); }
  };
  return (<div className="space-y-3">
    <div className="glass p-5 space-y-3">
      <h3 className="font-bold">✨ اكتب بوتك بالذكاء الاصطناعي</h3>
      <p className="text-sm text-slate-400">اوصف اللي عايز البوت يعمله بالعربي، والموقع يكتبلك الكود ({runtime === 'python' ? 'Python' : 'JavaScript'}).</p>
      <textarea className="input min-h-28" maxLength={800} placeholder="مثال: بوت ترحيب يرحب بالأعضاء الجدد، وأمر !بنج يرد بسرعة الاتصال" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <div className="flex items-center justify-between text-xs text-slate-500"><span>{prompt.length}/800</span></div>
      <button className="btn-primary w-full" disabled={busy || prompt.trim().length < 5} onClick={gen}>{busy ? 'جاري الكتابة... (ممكن تاخد دقيقة)' : '✨ اكتب الكود'}</button>
    </div>
    {msg && <p className={`glass p-3 text-sm ${saved ? 'text-emerald-300' : 'text-amber-200'}`}>{msg}</p>}
    {code && (<div className="space-y-2">
      <div className="flex items-center justify-between gap-2"><span className="code text-sm text-slate-300">{target}</span>
        <button className="btn-primary !py-1.5" onClick={save}>💾 احفظ في البوت</button></div>
      <textarea className="input code min-h-96 text-sm" spellCheck={false} value={code} onChange={(e) => { setCode(e.target.value); setSaved(false); }} />
      <p className="text-xs text-slate-500">الحفظ بيستبدل محتوى {target}. راجع الكود قبل التشغيل.</p>
    </div>)}
  </div>);
}
