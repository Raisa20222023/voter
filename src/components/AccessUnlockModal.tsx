import { useState } from 'react';
import { Check, Copy, KeyRound, Lock, MessageCircle, ShieldCheck, Timer } from 'lucide-react';
import { formatCountdownBn } from '../utils/bengali';

interface AccessUnlockModalProps {
  unlocked: boolean;
  savedCode: string;
  targetName?: string;
  expiresAt: number | null;
  remainingMs: number | null;
  durationLabel: string;
  bkashNumber: string;
  nagadNumber: string;
  whatsappNumber: string;
  onActivate: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function AccessUnlockModal({
  unlocked,
  savedCode,
  targetName,
  expiresAt,
  remainingMs,
  durationLabel,
  bkashNumber,
  nagadNumber,
  whatsappNumber,
  onActivate,
  onClose,
  onToast,
}: AccessUnlockModalProps) {
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<'bkash' | 'nagad' | null>(null);
  const [checking, setChecking] = useState(false);

  const handleCopy = async (num: string, id: 'bkash' | 'nagad', label: string) => {
    try {
      await navigator.clipboard.writeText(num);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = num;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedId(id);
    onToast(`${label} নম্বর কপি হয়েছে`);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = codeInput.trim();
    const cleaned = raw.toUpperCase().startsWith('SMOFF.') ? raw : raw.toUpperCase();
    if (!cleaned) {
      setError('অনুগ্রহ করে এক্সেস কি লিখুন।');
      return;
    }
    setChecking(true);
    setError(null);
    const res = await onActivate(cleaned);
    setChecking(false);
    if (res.ok) {
      onToast('সফলভাবে এই ডিভাইসে আনলক হয়েছে!');
      onClose();
    } else {
      setError(res.error || 'এক্সেস কি সঠিক নয়।');
    }
  };

  const waMessage = targetName
    ? `আসসালামু আলাইকুম, আমি SM ভোটার সার্চ-এর এক্সেস কি নিতে চাই (${targetName})।`
    : 'আসসালামু আলাইকুম, আমি SM ভোটার সার্চ-এর এক্সেস কি নিতে চাই।';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0b1f2e]/60 backdrop-blur-[2px] p-2.5 sm:p-4 overflow-hidden overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="কার্ড আনলক করুন"
      onClick={onClose}
    >
      <div
        className="sm-modal-pop w-full max-w-[390px] max-h-[92dvh] overflow-y-auto overscroll-contain rounded-[28px] bg-white px-4 pt-4 pb-3.5 sm:px-5 sm:pt-5 sm:pb-4 shadow-[0_24px_64px_rgba(4,24,42,0.45)] border border-[#e5edf5]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center">
          <div className="mx-auto mb-1.5 w-11 h-11 rounded-2xl bg-[#fff8e1] border border-[#fde68a] flex items-center justify-center shadow-[0_4px_12px_rgba(245,158,11,0.2)]">
            {unlocked ? (
              <ShieldCheck className="w-6 h-6 text-[#059669]" />
            ) : (
              <Lock className="w-6 h-6 text-[#d97706]" />
            )}
          </div>
          <h2 className="text-[20px] font-extrabold leading-tight text-[#5b3cc4]">
            {unlocked ? 'এক্সেস সক্রিয় আছে' : 'কার্ড আনলক করুন'}
          </h2>
          {targetName && !unlocked && (
            <p className="mt-1 text-[15px] font-extrabold text-[#111827] truncate">{targetName}</p>
          )}
          {unlocked && (
            <p
              className={`mt-1 inline-flex items-center justify-center gap-1.5 text-[12px] font-bold tabular-nums ${
                expiresAt !== null && remainingMs !== null && remainingMs <= 5 * 60 * 1000
                  ? 'text-[#dc2626]'
                  : 'text-[#059669]'
              }`}
            >
              {expiresAt !== null && <Timer className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {durationLabel || 'সক্রিয় কি'} ·{' '}
                {expiresAt === null
                  ? 'লাইফটাইম'
                  : `অটো রিস্টার্ট ${formatCountdownBn(remainingMs)}`}
              </span>
            </p>
          )}
        </div>

        <div className="mt-2.5 space-y-2.5">
          {unlocked && savedCode ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] px-3 py-2 text-xs">
              <span className="font-bold text-[#047857] inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                এই ডিভাইসে সেভ আছে
              </span>
              <span className="font-mono font-extrabold text-[#065f46]">{savedCode}</span>
            </div>
          ) : (
            <div className="rounded-[14px] bg-[#f4f7fb] border border-[#e3eaf3] border-l-[3.5px] border-l-[#3b82f6] px-3 py-2 text-[12.5px] leading-snug font-semibold text-[#1e293b]">
              ভোটার নম্বর, জন্ম তারিখ, ক্রমিক ও ঠিকানা দেখতে এবং কপি / শেয়ার / ডাউনলোড / Voter Slip করতে এক্সেস কি দিয়ে আনলক করুন।
            </div>
          )}

          {!unlocked && (
            <div className="px-0.5">
              <div className="text-[12.5px] font-extrabold text-[#111827] mb-1">কী করবেন?</div>
              <ol className="text-[12px] text-[#334155] space-y-0.5 leading-snug font-medium">
                <li>১. নিচের নম্বরে <b>Send Money</b> করুন।</li>
                <li>২. স্ক্রিনশট/TrxID <b>WhatsApp</b>-এ পাঠান।</li>
                <li>৩. অ্যাডমিন থেকে আপনার <b>এক্সেস কি</b> নিন।</li>
                <li>৪. নিচে কি বসিয়ে <b>আনলক</b> চাপুন।</li>
              </ol>
            </div>
          )}

          {/* bKash Pink 3D Card */}
          <div
            className="flex items-center justify-between gap-2.5 rounded-[16px] px-3 py-2.5 text-white shadow-[0_5px_0_#be185d,0_8px_18px_rgba(236,72,153,0.28)]"
            style={{ background: 'linear-gradient(135deg, #f43f8e, #db2777)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                <span className="text-[11px] font-extrabold text-[#e2136e] leading-none">বিকাশ</span>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white/95 leading-tight">বিকাশ</div>
                <div className="font-mono text-[16px] font-extrabold tracking-wide leading-tight tabular-nums">
                  {bkashNumber}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(bkashNumber, 'bkash', 'বিকাশ')}
              className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 min-h-[36px] text-[12.5px] font-extrabold text-[#5b3cc4] shadow-xs active:scale-95 transition-transform shrink-0"
            >
              {copiedId === 'bkash' ? (
                <Check className="w-3.5 h-3.5 text-[#059669]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedId === 'bkash' ? 'হয়েছে' : 'কপি'}
            </button>
          </div>

          {/* Nagad Orange 3D Card */}
          <div
            className="flex items-center justify-between gap-2.5 rounded-[16px] px-3 py-2.5 text-white shadow-[0_5px_0_#c2410c,0_8px_18px_rgba(234,88,12,0.28)]"
            style={{ background: 'linear-gradient(135deg, #fb923c, #ea580c)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                <span className="text-[11px] font-extrabold text-[#ea580c] leading-none">নগদ</span>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white/95 leading-tight">নগদ</div>
                <div className="font-mono text-[16px] font-extrabold tracking-wide leading-tight tabular-nums">
                  {nagadNumber}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(nagadNumber, 'nagad', 'নগদ')}
              className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 min-h-[36px] text-[12.5px] font-extrabold text-[#9a3412] shadow-xs active:scale-95 transition-transform shrink-0"
            >
              {copiedId === 'nagad' ? (
                <Check className="w-3.5 h-3.5 text-[#059669]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedId === 'nagad' ? 'হয়েছে' : 'কপি'}
            </button>
          </div>

          {/* Access Key Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="pt-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <KeyRound className="w-4 h-4 text-[#0e7a5f] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="access_code_inp"
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCodeInput(val.trim().toUpperCase().startsWith('SMOFF.') ? val : val.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="এক্সেস কি লিখুন (অনলাইন / অফলাইন)"
                  autoComplete="off"
                  className="w-full pl-9 pr-3 py-2.5 min-h-[42px] rounded-xl border-2 border-[#cce2d9] bg-[#f7fbf9] font-mono text-sm font-bold tracking-wider text-[#0b4a56] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#7c9990] focus:border-[#0e7a5f] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={checking}
                className="px-4 py-2.5 min-h-[42px] rounded-xl text-white text-[13.5px] font-extrabold shadow-[0_3px_0_#047857] active:translate-y-[1px] disabled:opacity-60 whitespace-nowrap shrink-0"
                style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}
              >
                {checking ? 'যাচাই...' : 'আনলক'}
              </button>
            </div>
            {error && (
              <p className="text-[11.5px] font-bold text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-2.5 py-1.5 text-center">
                {error}
              </p>
            )}
          </form>

          {/* WhatsApp & Cancel */}
          <div className="space-y-2 pt-0.5">
            <a
              href={`https://wa.me/88${whatsappNumber}?text=${encodeURIComponent(waMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[42px] rounded-[13px] text-white text-[13.5px] font-extrabold shadow-[0_4px_0_#047857] active:translate-y-[1px] transition-all"
              style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp ({whatsappNumber})</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 min-h-[42px] rounded-[13px] bg-[#1e293b] hover:bg-[#0f172a] text-white text-[13.5px] font-extrabold active:scale-[0.99] transition-all"
            >
              বাতিল
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
