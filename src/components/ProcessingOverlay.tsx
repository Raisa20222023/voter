import { useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { toBnDigits } from '../utils/bengali';

interface ProcessingOverlayProps {
  visible: boolean;
  areaLabel?: string;
  title?: string;
}

export function ProcessingOverlay({ visible, areaLabel, title }: ProcessingOverlayProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!visible) {
      setElapsed(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label="ফাইল প্রসেস হচ্ছে"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#061f25]/60 backdrop-blur-xs p-4"
    >
      <div className="sm-modal-pop relative w-full max-w-[390px] overflow-hidden rounded-[24px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.42)] border border-[#d7ece3] text-center">
        <div
          className="h-[5px] w-full"
          style={{ background: 'linear-gradient(90deg, #059669, #0ea5e9, #8b5cf6, #10b981)' }}
        />
        <div className="px-6 pt-6 pb-6">
          <div className="relative mx-auto w-[78px] h-[78px] flex items-center justify-center mb-4">
            <span
              aria-hidden="true"
              className="sm-ring-spin absolute inset-0 rounded-full border-[3px] border-transparent border-t-[#059669] border-r-[#0ea5e9]"
            />
            <span
              aria-hidden="true"
              className="sm-ring-spin-reverse absolute inset-2 rounded-full border-[2.5px] border-transparent border-b-[#8b5cf6] border-l-[#10b981]"
            />
            <div className="w-11 h-11 rounded-2xl bg-[#ecfdf5] flex items-center justify-center text-[#059669] shadow-xs">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
          </div>

          <h3 className="text-[18px] font-extrabold text-[#0b3b44]">
            {title || 'ফাইল প্রসেস হচ্ছে...'}
          </h3>
          {areaLabel && (
            <p className="mt-1 text-[13px] font-bold text-[#0e7a5f]">{areaLabel}</p>
          )}
          <p className="mt-2 text-[12.5px] text-[#536e67] leading-relaxed">
            ফাইল প্রসেস হতে কিছু সময় লাগতে পারে, দয়া করে অপেক্ষা করুন। ধন্যবাদ।
          </p>

          <div className="mt-4 w-full h-2 rounded-full bg-[#e6f3ee] overflow-hidden relative">
            <div
              className="sm-indeterminate-bar absolute top-0 left-0 bottom-0 w-2/5 rounded-full"
              style={{ background: 'linear-gradient(90deg, #059669, #0ea5e9, #8b5cf6)' }}
            />
          </div>
          <p className="mt-2.5 text-[11.5px] font-bold text-[#7c9990] tabular-nums">
            দ্রুত প্রস্তুত করা হচ্ছে · {toBnDigits(elapsed)} সেকেন্ড
          </p>
        </div>
      </div>
    </div>
  );
}
