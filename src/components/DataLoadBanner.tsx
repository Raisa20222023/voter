import type { CloudSyncProgress } from '../data/cloudStore';
import { toBnDigits } from '../utils/bengali';

interface DataLoadBannerProps {
  hydratingLocal: boolean;
  cloudProgress: CloudSyncProgress | null;
}

export function DataLoadBanner({ hydratingLocal, cloudProgress }: DataLoadBannerProps) {
  const isDownloading =
    cloudProgress &&
    (cloudProgress.phase === 'downloading' || cloudProgress.phase === 'saving') &&
    cloudProgress.totalBatches > 0;
  const isChecking = cloudProgress?.phase === 'checking';

  if (!hydratingLocal && !isDownloading && !isChecking) return null;

  const pct = isDownloading ? Math.max(6, Math.min(100, cloudProgress.percent)) : null;

  const headline = hydratingLocal
    ? 'সংরক্ষিত ভোটার ডাটা প্রস্তুত হচ্ছে...'
    : cloudProgress?.phase === 'saving'
    ? 'ডিভাইসে দ্রুত সার্চের জন্য সেভ হচ্ছে...'
    : isDownloading
    ? 'নতুন ভোটার তালিকা ডাটা লোড হচ্ছে...'
    : 'নতুন ভোটার তালিকা যাচাই হচ্ছে...';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={headline}
      className="mt-4 rounded-[20px] bg-white border border-[#cce3da] shadow-[0_10px_28px_rgba(11,85,99,0.09)] overflow-hidden sm-modal-pop"
    >
      {/* Top animated rail */}
      <div className="relative h-[4px] w-full bg-[#e4f2ec] overflow-hidden">
        {pct !== null ? (
          <div
            className="h-full transition-all duration-300 ease-out"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #083f4a, #0e7a5f, #10b981)',
            }}
          />
        ) : (
          <div
            className="sm-indeterminate-bar absolute inset-y-0 left-0 w-2/5"
            style={{ background: 'linear-gradient(90deg, #083f4a, #0e7a5f, #10b981)' }}
          />
        )}
      </div>

      <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-center gap-4">
        {/* Custom SVG Orbital Voter Card Scanner */}
        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 72 72"
            className="w-16 h-16 overflow-visible"
            aria-hidden="true"
          >
            {/* Outer rotating dashed ring */}
            <g className="sm-ring-spin origin-[36px_36px]">
              <circle
                cx="36"
                cy="36"
                r="32"
                fill="none"
                stroke="#b7dfd0"
                strokeWidth="1.75"
                strokeDasharray="10 7"
                strokeLinecap="round"
              />
            </g>
            {/* Inner counter-rotating arc */}
            <g className="sm-ring-spin-reverse origin-[36px_36px]">
              <circle
                cx="36"
                cy="36"
                r="26.5"
                fill="none"
                stroke="#0e7a5f"
                strokeWidth="2"
                strokeDasharray="24 44"
                strokeLinecap="round"
              />
            </g>

            {/* Voter ID Card Silhouette */}
            <rect
              x="16"
              y="19"
              width="40"
              height="34"
              rx="6"
              fill="#f1faf6"
              stroke="#0e7a5f"
              strokeWidth="1.8"
            />
            <rect x="20" y="24" width="10" height="11" rx="2.5" fill="#0e7a5f" opacity="0.85" />
            <rect x="33" y="24.5" width="18" height="3" rx="1.5" fill="#0b4a56" opacity="0.85" />
            <rect x="33" y="30" width="13" height="2.6" rx="1.3" fill="#648d82" opacity="0.7" />
            <rect x="20" y="39" width="31" height="2.6" rx="1.3" fill="#8bb4a8" opacity="0.65" />
            <rect x="20" y="44.5" width="23" height="2.6" rx="1.3" fill="#8bb4a8" opacity="0.5" />

            {/* Moving Vertical Laser Scan Beam */}
            <g className="sm-scan-beam">
              <line
                x1="14"
                y1="18"
                x2="58"
                y2="18"
                stroke="#10b981"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <rect x="16" y="13" width="40" height="5" fill="#10b981" opacity="0.18" />
            </g>
          </svg>
        </div>

        {/* Live Status & Cascading Ledger Bars */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[14.5px] sm:text-[15.5px] font-extrabold text-[#0b3b44] truncate">
              {headline}
            </h3>
            {pct !== null && (
              <span className="font-mono text-[13.5px] font-extrabold text-[#0e7a5f] tabular-nums shrink-0">
                {toBnDigits(pct)}%
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold text-[#47685e] tabular-nums">
            {isDownloading && cloudProgress ? (
              <>
                {cloudProgress.currentFileName && (
                  <span className="truncate max-w-[230px] text-[#0b4a56] font-bold">
                    {cloudProgress.currentFileName}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  ফাইল {toBnDigits(Math.min(cloudProgress.doneBatches + 1, cloudProgress.totalBatches))}/
                  {toBnDigits(cloudProgress.totalBatches)}
                </span>
                {cloudProgress.loadedVoters > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#059669] font-extrabold">
                      {toBnDigits(cloudProgress.loadedVoters)} জন ভোটার
                    </span>
                  </>
                )}
              </>
            ) : (
              <span>অ্যাপ হ্যাং না করেই ব্যাকগ্রাউন্ডে ডাটা সাজানো হচ্ছে...</span>
            )}
          </div>

          {/* 3 Animated Cascading Ledger Bars */}
          <div className="pt-0.5 grid grid-cols-3 gap-2 max-w-[260px]" aria-hidden="true">
            <div
              className="sm-ledger-wave h-1.5 rounded-full bg-[#0e7a5f]/75"
              style={{ animationDelay: '0s' }}
            />
            <div
              className="sm-ledger-wave h-1.5 rounded-full bg-[#10b981]/75"
              style={{ animationDelay: '0.22s' }}
            />
            <div
              className="sm-ledger-wave h-1.5 rounded-full bg-[#0b5563]/70"
              style={{ animationDelay: '0.44s' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SearchScanLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="ভোটার তালিকা অনুসন্ধান হচ্ছে"
      className="mt-4 space-y-3 sm-modal-pop"
    >
      <div className="flex items-center gap-3 px-4 py-3 rounded-[16px] bg-white border border-[#cce3da] shadow-xs">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <g className="sm-ring-spin origin-[18px_18px]">
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="#0e7a5f"
              strokeWidth="2.5"
              strokeDasharray="24 20"
              strokeLinecap="round"
            />
          </g>
          <circle cx="18" cy="18" r="5" fill="#10b981" opacity="0.85" />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-extrabold text-[#0b3b44]">
            ভোটার তালিকা লোড ও যাচাই হচ্ছে...
          </div>
          <div className="mt-1 h-1.5 w-44 max-w-full rounded-full bg-[#e4f2ec] overflow-hidden relative">
            <div
              className="sm-indeterminate-bar absolute inset-y-0 left-0 w-2/5 rounded-full"
              style={{ background: 'linear-gradient(90deg, #083f4a, #10b981)' }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-[18px] bg-white border border-[#dceae4] p-4 space-y-2.5 overflow-hidden relative"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="sm-ledger-wave h-4 w-40 rounded-md bg-[#dceee6]"
                style={{ animationDelay: `${idx * 0.12}s` }}
              />
              <div
                className="sm-ledger-wave h-4 w-16 rounded-md bg-[#e8f4ef]"
                style={{ animationDelay: `${idx * 0.12 + 0.1}s` }}
              />
            </div>
            <div
              className="sm-ledger-wave h-3 w-56 rounded-md bg-[#edf6f2]"
              style={{ animationDelay: `${idx * 0.12 + 0.18}s` }}
            />
            <div
              className="sm-ledger-wave h-3 w-48 rounded-md bg-[#edf6f2]"
              style={{ animationDelay: `${idx * 0.12 + 0.25}s` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
