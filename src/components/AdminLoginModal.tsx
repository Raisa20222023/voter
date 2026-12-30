import { useState } from 'react';
import { Loader2, Lock, ShieldCheck, X } from 'lucide-react';

interface AdminLoginModalProps {
  onSuccess: (token: string) => void;
  onClose: () => void;
}

export function AdminLoginModal({ onSuccess, onClose }: AdminLoginModalProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('অ্যাডমিন নাম ও পাসওয়ার্ড লিখুন।');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error || 'ভুল অ্যাডমিন নাম বা পাসওয়ার্ড।');
        return;
      }
      onSuccess(data.token);
    } catch {
      setError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাডমিন লগইন"
      onClick={onClose}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#061f25]/70 backdrop-blur-xs p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sm-modal-pop w-full max-w-[380px] rounded-[24px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.45)] border border-[#dce8e3] overflow-hidden"
      >
        <div
          className="relative px-5 py-4 text-white"
          style={{ background: 'linear-gradient(135deg, #0b3b44, #0f172a)' }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute right-3.5 top-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5 pr-8">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#fde047]" />
            </div>
            <div>
              <h2 className="text-[17px] font-extrabold leading-tight">অ্যাডমিন লগইন</h2>
              <p className="text-[11.5px] text-white/75">
                কমান্ড সেন্টারে প্রবেশ করতে পাসওয়ার্ড দিন
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-extrabold text-[#334e68] mb-1">Admin</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] font-mono text-sm font-bold text-[#0f172a] focus:border-[#0e7a5f] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold text-[#334e68] mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="পাসওয়ার্ড লিখুন"
                autoComplete="current-password"
                autoFocus
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] font-mono text-sm font-bold text-[#0f172a] focus:border-[#0e7a5f] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-[12px] font-bold text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2 text-center">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#1e293b] text-xs font-extrabold"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold disabled:opacity-60"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? 'যাচাই হচ্ছে...' : 'প্রবেশ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
