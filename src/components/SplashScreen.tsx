import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
}

const PARTICLES = [
  { left: '14%', bottom: '18%', size: 'w-2 h-2', delay: '0s', color: 'bg-[#6ee7b7]' },
  { left: '26%', bottom: '12%', size: 'w-1.5 h-1.5', delay: '0.45s', color: 'bg-[#7dd3fc]' },
  { left: '41%', bottom: '20%', size: 'w-2.5 h-2.5', delay: '0.2s', color: 'bg-[#a7f3d0]' },
  { left: '62%', bottom: '14%', size: 'w-1.5 h-1.5', delay: '0.7s', color: 'bg-[#c4b5fd]' },
  { left: '76%', bottom: '22%', size: 'w-2 h-2', delay: '0.35s', color: 'bg-[#6ee7b7]' },
  { left: '86%', bottom: '16%', size: 'w-2.5 h-2.5', delay: '0.9s', color: 'bg-[#bae6fd]' },
];

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setLeaving(true), 1650);
    const t2 = window.setTimeout(() => onFinish(), 2150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onFinish]);

  return (
    <div
      onClick={() => {
        if (!leaving) {
          setLeaving(true);
          window.setTimeout(onFinish, 300);
        }
      }}
      role="status"
      aria-live="polite"
      aria-label="SM ভোটার সার্চ চালু হচ্ছে"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6 text-white select-none cursor-pointer transition-all duration-500 ease-out ${
        leaving ? 'opacity-0 scale-105 blur-[4px] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background: 'radial-gradient(circle at 50% 35%, #0e6f5c 0%, #073f47 48%, #041f27 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #a7f3d0 1px, transparent 1px), linear-gradient(to bottom, #a7f3d0 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
      />

      <div
        aria-hidden="true"
        className="sm-orb-a pointer-events-none absolute -top-20 -left-16 w-72 h-72 rounded-full bg-[#10b981]/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="sm-orb-b pointer-events-none absolute -bottom-24 -right-20 w-80 h-80 rounded-full bg-[#0ea5e9]/25 blur-3xl"
      />

      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={`sm-particle pointer-events-none absolute rounded-full opacity-0 ${p.size} ${p.color}`}
          style={{ left: p.left, bottom: p.bottom, animationDelay: p.delay }}
        />
      ))}

      <div className="relative flex flex-col items-center text-center">
        <div className="relative w-28 h-28 flex items-center justify-center mb-5 sm-badge-pop">
          <span
            aria-hidden="true"
            className="sm-pulse-ring absolute inset-0 rounded-[32px] border-2 border-[#6ee7b7]/60"
          />
          <span
            aria-hidden="true"
            className="sm-ring-spin absolute -inset-3 rounded-full border border-dashed border-[#a7f3d0]/40"
          />
          <svg
            viewBox="0 0 512 512"
            className="w-24 h-24 rounded-[26px] shadow-[0_18px_48px_rgba(0,0,0,0.42)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#0ea5e9" />
                <stop offset="0.5" stopColor="#6366f1" />
                <stop offset="1" stopColor="#ec4899" />
              </linearGradient>
            </defs>
            <rect width="512" height="512" rx="112" fill="url(#splashGrad)" />
            <rect x="110" y="250" width="292" height="170" rx="26" fill="#fff" />
            <rect x="170" y="285" width="172" height="20" rx="10" fill="#6366f1" />
            <rect x="190" y="110" width="132" height="155" rx="14" fill="#fff" />
            <path
              d="M214 185l32 33 54-68"
              fill="none"
              stroke="#10b981"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <h1
          className="sm-title-reveal sm-text-shimmer text-3xl sm:text-4xl font-extrabold tracking-tight bg-clip-text text-transparent"
          style={{
            backgroundImage: 'linear-gradient(90deg, #ffffff, #a7f3d0, #bae6fd, #ffffff)',
          }}
        >
          SM ভোটার সার্চ
        </h1>
        <p className="sm-subtitle-reveal mt-2 text-sm sm:text-base text-[#d1fae5]/90 font-medium">
          দ্রুত ও স্মার্ট ভোটার তথ্য অনুসন্ধান সেবা
        </p>

        <div className="sm-subtitle-reveal mt-7 w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="sm-progress-fill h-full w-full rounded-full"
            style={{ background: 'linear-gradient(90deg, #34d399, #38bdf8, #a78bfa)' }}
          />
        </div>
      </div>
    </div>
  );
}
