import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useUser } from '../main.jsx';

export default function Auth({ mode }) {
  const { setUser } = useUser();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const reg = mode === 'register';
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { setUser((await api('POST', reg ? '/auth/register' : '/auth/login', f)).user); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen grid place-items-center p-4">
      <form onSubmit={submit} className="glass w-full max-w-sm p-7 space-y-4">
        <h1 className="text-3xl font-extrabold text-center bg-gradient-to-l from-violet-400 to-blue-400 bg-clip-text text-transparent">DZ HOST</h1>
        <p className="text-center text-slate-400 text-sm">{reg ? 'أنشئ حسابك وشغّل بوتك في دقائق' : 'سجّل الدخول لإدارة بوتاتك'}</p>
        <div><label className="label">البريد الإلكتروني</label><input className="input code" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label">كلمة المرور {reg && '(8 أحرف على الأقل)'}</label><input className="input code" type="password" required minLength={reg ? 8 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? '...' : reg ? 'إنشاء حساب' : 'دخول'}</button>
        <p className="text-center text-sm text-slate-400">{reg ? <>عندك حساب؟ <Link className="text-violet-400" to="/login">سجّل الدخول</Link></> : <>جديد هنا؟ <Link className="text-violet-400" to="/register">أنشئ حساب</Link></>}</p>
      </form>
    </div>
  );
}
