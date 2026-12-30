import { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Timer,
  UserCircle2,
  Wallet,
  Wifi,
  X,
} from 'lucide-react';
import { formatCountdownBn, toBnDigits } from '../utils/bengali';

interface ProfileModalProps {
  deviceCode: string;
  searchCount: number;
  unlocked: boolean;
  savedCode: string;
  expiresAt: number | null;
  remainingMs: number | null;
  nextOnlineVerifyMs: number | null;
  durationLabel: string;
  activatedAt: number | null;
  bkashNumber: string;
  nagadNumber: string;
  whatsappNumber: string;
  onActivate: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function ProfileModal({
  deviceCode,
  searchCount,
  unlocked,
  savedCode,
  expiresAt,
  remainingMs,
  nextOnlineVerifyMs,
  durationLabel,
  activatedAt,
  bkashNumber,
  nagadNumber,
  whatsappNumber,
  onActivate,
  onClose,
  onToast,
}: ProfileModalProps) {
  const [copiedId, setCopiedId] = useState<'dev' | 'key' | 'wa' | 'pay' | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  const handleCopy = async (text: string, id: 'dev' | 'key' | 'wa' | 'pay', msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedId(id);
    onToast(msg);
    window.setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 2000);
  };

  const handleKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = keyInput.trim();
    const cleaned = raw.toUpperCase().startsWith('SMOFF.') ? raw : raw.toUpperCase();
    if (!cleaned) {
      setKeyError('অনুগ্রহ করে এক্সেস কি লিখুন।');
      return;
    }
    setActivating(true);
    setKeyError(null);
    const res = await onActivate(cleaned);
    setActivating(false);
    if (res.ok) {
      setKeyInput('');
      setKeyError(null);
      onToast('সফলভাবে এই ডিভাইসে আনলক হয়েছে!');
    } else {
      setKeyError(res.error || 'এক্সেস কি সঠিক নয়।');
    }
  };

  const waMessage = `আসসালামু আলাইকুম, আমি SM ভোটার সার্চ-এর এক্সেস কি নিতে চাই। আমার ডিভাইস আইডি: ${deviceCode}`;
  const startDateStr = activatedAt ? new Date(activatedAt).toLocaleDateString('bn-BD') : 'আজ';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ডিভাইস প্রোফাইল"
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#061f25]/60 backdrop-blur-xs p-3 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sm-modal-pop w-full max-w-[440px] my-auto rounded-[24px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.42)] border border-[#dce8e3] overflow-hidden"
      >
        {/* Header */}
        <div
          className="relative px-5 py-4 text-white"
          style={{ background: 'linear-gradient(135deg, #083f4a, #0e7a5f 65%, #12996f)' }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute right-3.5 top-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3 pr-8">
            <div className="w-13 h-13 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
              {unlocked ? (
                <ShieldCheck className="w-7 h-7 text-[#a7f3d0]" />
              ) : (
                <UserCircle2 className="w-7 h-7 text-[#fde68a]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[18px] font-extrabold leading-tight">আমার ডিভাইস প্রোফাইল</h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    unlocked ? 'bg-[#a7f3d0] text-[#064e3b]' : 'bg-[#fef3c7] text-[#92400e]'
                  }`}
                >
                  {unlocked ? 'সক্রিয় ✓' : 'লকড'}
                </span>
              </div>
              <p className="text-xs text-white/85 mt-0.5 truncate">
                এই ডিভাইস · SM ভোটার সার্চ
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
          {/* 2-col stats grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#f3faf7] border border-[#d7ebe2] p-3">
              <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-[#4a6b61]">
                <span className="inline-flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-[#0e7a5f]" />
                  ডিভাইস আইডি
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(deviceCode, 'dev', 'ডিভাইস আইডি কপি হয়েছে')}
                  aria-label="ডিভাইস আইডি কপি"
                  className="p-1 rounded bg-white border border-[#cde3da] text-[#0b5563] hover:bg-[#e5f3ed]"
                >
                  {copiedId === 'dev' ? (
                    <Check className="w-3 h-3 text-[#059669]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>
              <div className="mt-1 font-mono text-[13px] font-extrabold text-[#0b3e47] truncate">
                {deviceCode}
              </div>
            </div>

            <div className="rounded-2xl bg-[#f4f7ff] border border-[#dce6fb] p-3">
              <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#475d8c]">
                <Search className="w-3.5 h-3.5 text-[#2563eb]" />
                মোট অনুসন্ধান
              </div>
              <div className="mt-1 text-[16px] font-extrabold text-[#1e3a8a] tabular-nums">
                {toBnDigits(searchCount)} বার
              </div>
            </div>
          </div>

          {/* Access & Expiry Card */}
          {unlocked ? (
            <div className="rounded-2xl border border-[#b7e8d2] bg-[#f0fdf7] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#065f46]">
                  <KeyRound className="w-4 h-4 text-[#059669]" />
                  এক্সেস ও মেয়াদের তথ্য
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-[#a7f3d0] text-[10.5px] font-extrabold text-[#047857]">
                  {durationLabel || 'সক্রিয় প্ল্যান'}
                </span>
              </div>
              {savedCode && (
                <div className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-[#d1fae5]">
                  <span className="font-mono text-xs font-extrabold text-[#0b3e47] tracking-wider truncate">
                    {savedCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(savedCode, 'key', 'এক্সেস কি কপি হয়েছে')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#047857] text-[11px] font-bold shrink-0"
                  >
                    {copiedId === 'key' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === 'key' ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#d1fae5]">
                  <div className="text-[#4a6b61] font-semibold">চালুর তারিখ</div>
                  <div className="font-extrabold text-[#0b3e47]">{startDateStr}</div>
                </div>
                <div
                  className={`rounded-xl px-2.5 py-1.5 border ${
                    expiresAt !== null && remainingMs !== null && remainingMs <= 5 * 60 * 1000
                      ? 'bg-[#fef2f2] border-[#fecaca]'
                      : 'bg-white/80 border-[#d1fae5]'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1 font-semibold ${
                      expiresAt !== null && remainingMs !== null && remainingMs <= 5 * 60 * 1000
                        ? 'text-[#b91c1c]'
                        : 'text-[#4a6b61]'
                    }`}
                  >
                    <Timer className="w-3 h-3 shrink-0" />
                    অটো রিস্টার্ট বাকি
                  </div>
                  <div
                    className={`font-mono font-extrabold tabular-nums ${
                      expiresAt !== null && remainingMs !== null && remainingMs <= 5 * 60 * 1000
                        ? 'text-[#dc2626]'
                        : 'text-[#047857]'
                    }`}
                  >
                    {expiresAt === null ? 'লাইফটাইম' : formatCountdownBn(remainingMs)}
                  </div>
                </div>
              </div>
              {nextOnlineVerifyMs !== null && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 border text-[11px] font-bold ${
                    nextOnlineVerifyMs <= 0
                      ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
                      : 'bg-white/80 border-[#d1fae5] text-[#065f46]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Wifi className="w-3 h-3 shrink-0" />
                    পরবর্তী ইন্টারনেট যাচাই
                  </span>
                  <span className="font-mono tabular-nums">
                    {nextOnlineVerifyMs <= 0 ? 'এখনই প্রয়োজন' : formatCountdownBn(nextOnlineVerifyMs)}
                  </span>
                </div>
              )}
              {expiresAt !== null && (
                <p className="text-[10.5px] font-semibold text-[#065f46]/85 leading-snug">
                  সময় শেষ হলে বা অ্যাডমিন কি বাতিল করলে অ্যাপ নিজেই রিস্টার্ট হবে। এছাড়া প্রতি ১২ ঘণ্টায় একবার ইন্টারনেট যাচাই বাধ্যতামূলক।
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3.5 space-y-1">
              <div className="text-xs font-extrabold text-[#92400e]">
                এখনো এক্সেস কি সেট করা হয়নি
              </div>
              <p className="text-[11.5px] text-[#78350f] leading-relaxed">
                ভোটার নম্বর, ক্রমিক, জন্ম তারিখ ও গ্রামের নাম আনলক করতে নিচে এক্সেস কি দিন বা অ্যাডমিনের সাথে যোগাযোগ করুন।
              </p>
            </div>
          )}

          {/* Set / Change Access Key Form */}
          <form onSubmit={(e) => void handleKeySubmit(e)} className="space-y-1.5">
            <label className="block text-[11.5px] font-extrabold text-[#334e68]">
              {unlocked ? 'নতুন এক্সেস কি পরিবর্তন করুন' : 'এক্সেস কি সেট করুন'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={keyInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setKeyInput(val.trim().toUpperCase().startsWith('SMOFF.') ? val : val.toUpperCase());
                  if (keyError) setKeyError(null);
                }}
                placeholder="এক্সেস কি লিখুন (অনলাইন / অফলাইন)"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] font-mono text-xs font-bold tracking-wider focus:border-[#0e7a5f] focus:bg-white focus:outline-none placeholder:font-sans placeholder:tracking-normal"
              />
              <button
                type="submit"
                disabled={activating}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0e7a5f] hover:bg-[#0b5563] text-white text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {activating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {activating ? 'যাচাই...' : 'সেট করুন'}
              </button>
            </div>
            {keyError && <p className="text-[11.5px] font-bold text-[#b91c1c]">{keyError}</p>}
          </form>

          {/* Admin WhatsApp Support Card */}
          <div className="rounded-2xl p-3 border border-[#bbf7d0] bg-[#f0fdf4]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#15803d]">
                <MessageCircle className="w-4 h-4" />
                WhatsApp (অ্যাডমিন সাপোর্ট)
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-[#dcfce7]">
              <span className="font-mono text-[15px] sm:text-[16px] font-extrabold tracking-wide text-[#14532d] tabular-nums">
                {whatsappNumber}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(whatsappNumber, 'wa', 'WhatsApp নম্বর কপি হয়েছে')
                  }
                  aria-label="WhatsApp কপি"
                  className="p-1.5 rounded-lg border border-[#bbf7d0] text-[#15803d] hover:bg-[#dcfce7]"
                >
                  {copiedId === 'wa' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
                <a
                  href={`https://wa.me/88${whatsappNumber}?text=${encodeURIComponent(waMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold whitespace-nowrap"
                >
                  মেসেজ দিন
                </a>
              </div>
            </div>
          </div>

          {/* bKash / Nagad Card */}
          <div
            className="rounded-2xl p-3 border border-[#f5d0e3]"
            style={{ background: 'linear-gradient(135deg, #fff5fa, #fff8f0)' }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold text-white bg-[#e2136e]">
                  বিকাশ
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold text-white bg-[#f26522]">
                  নগদ
                </span>
                <span className="text-[10.5px] font-bold text-[#6a4f5e]">(Send Money)</span>
              </div>
              <Wallet className="w-3.5 h-3.5 text-[#e2136e]" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-[#f0dce6]">
              <span className="font-mono text-[15px] sm:text-[16px] font-extrabold tracking-wide text-[#1a2234] tabular-nums">
                {bkashNumber}
              </span>
              <button
                type="button"
                onClick={() =>
                  void handleCopy(bkashNumber, 'pay', 'বিকাশ/নগদ নম্বর কপি হয়েছে')
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#e2136e] hover:bg-[#c80f60] text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                {copiedId === 'pay' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'pay' ? 'কপি হয়েছে' : 'কপি'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-center text-[#607a71] font-semibold leading-relaxed">
            একাধিক ডিভাইসে আলাদা আলাদা কি দিয়ে একসাথে ব্যবহার করা যাবে (১টি কি = ১টি ডিভাইস)।
          </p>
        </div>
      </div>
    </div>
  );
}
