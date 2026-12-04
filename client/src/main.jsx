import React, { useEffect, useState, createContext, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import './index.css';
import { api } from './api.js';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import AddBot from './pages/AddBot.jsx';
import BotPage from './pages/BotPage.jsx';
import Admin from './pages/Admin.jsx';

const Ctx = createContext(null);
export const useUser = () => useContext(Ctx);

function Shell({ children }) {
  const { user, setUser } = useUser(); const nav = useNavigate(); const [demo, setDemo] = useState(false);
  useEffect(() => { api('GET', '/health').then((d) => setDemo(!!d.runnerDisabled)).catch(() => {}); }, []);
  return (<>
    <header className="sticky top-0 z-20 backdrop-blur-xl bg-black/30 border-b border-white/10">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link to="/" className="text-xl font-extrabold bg-gradient-to-l from-violet-400 to-blue-400 bg-clip-text text-transparent">DZ HOST</Link>
        <div className="flex items-center gap-3 text-sm">
          {user.isAdmin && <Link to="/admin" className="btn-ghost !py-1.5 !text-violet-300">الأدمن</Link>}
          <span className="hidden sm:block text-slate-400 code">{user.email}</span>
          <button className="btn-ghost !py-1.5" onClick={async () => { await api('POST', '/auth/logout'); setUser(null); nav('/login'); }}>خروج</button>
        </div>
      </div>
    </header>
    {demo && <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-center text-sm py-2 px-3">نسخة تجريبية: التسجيل وإضافة البوتات وتعديل الملفات شغالين، لكن تشغيل البوتات الفعلي يحتاج سيرفر VPS.</div>}
    <main className="max-w-5xl mx-auto px-4 py-6">{children}</main>
  </>);
}

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => { api('GET', '/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
  if (user === undefined) return <div className="p-10 text-center text-slate-400">جاري التحميل...</div>;
  const guard = (el) => (user ? <Shell>{el}</Shell> : <Navigate to="/login" replace />);
  return (
    <Ctx.Provider value={{ user, setUser }}>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" /> : <Auth mode="login" />} />
        <Route path="/register" element={user ? <Navigate to="/" /> : <Auth mode="register" />} />
        <Route path="/" element={guard(<Dashboard />)} />
        <Route path="/new" element={guard(<AddBot />)} />
        <Route path="/bots/:id" element={guard(<BotPage />)} />
        <Route path="/admin" element={guard(<Admin />)} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Ctx.Provider>
  );
}
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
