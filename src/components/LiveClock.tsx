import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { toBnDigits } from '../utils/bengali';

const BN_DAYS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const BN_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

function formatBnDateTime(d: Date) {
  const hrs24 = d.getHours();
  const period =
    hrs24 < 5 ? 'রাত' : hrs24 < 12 ? 'সকাল' : hrs24 < 15 ? 'দুপুর' : hrs24 < 18 ? 'বিকেল' : hrs24 < 20 ? 'সন্ধ্যা' : 'রাত';
  const hrs12 = hrs24 % 12 || 12;
  const hh = toBnDigits(String(hrs12).padStart(2, '0'));
  const mm = toBnDigits(String(d.getMinutes()).padStart(2, '0'));
  const ss = toBnDigits(String(d.getSeconds()).padStart(2, '0'));
  const dayName = BN_DAYS[d.getDay()];
  const dateNum = toBnDigits(String(d.getDate()));
  const monthName = BN_MONTHS[d.getMonth()];
  const yearNum = toBnDigits(String(d.getFullYear()));
  return { hh, mm, ss, period, dateLine: `${dayName}, ${dateNum} ${monthName} ${yearNum}` };
}

export function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const info = formatBnDateTime(now);

  return (
    <div
      aria-label="বর্তমান সময় ও তারিখ"
      className="relative inline-flex max-w-full flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-3 gap-y-1 mx-auto mb-2.5 px-3 sm:px-3.5 py-1.5 rounded-2xl bg-[#04262d]/45 border border-white/25 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.22)]"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="relative flex w-2 h-2">
          <span className="sm-live-ping absolute inline-flex h-full w-full rounded-full bg-[#34d399] opacity-75" />
          <span className="relative inline-flex rounded-full w-2 h-2 bg-[#6ee7b7]" />
        </span>
        <Clock className="w-3.5 h-3.5 text-[#a7f3d0] shrink-0" />
        <span className="inline-flex items-baseline gap-0.5 font-mono text-[14.5px] sm:text-[15.5px] font-bold tracking-wider text-white tabular-nums drop-shadow-[0_1px_6px_rgba(110,231,183,0.45)]">
          <span>{info.hh}</span>
          <span className="sm-clock-colon text-[#6ee7b7]">:</span>
          <span>{info.mm}</span>
          <span className="sm-clock-colon text-[#6ee7b7]">:</span>
          <span>{info.ss}</span>
        </span>
        <span className="text-[11px] font-bold text-[#a7f3d0]">{info.period}</span>
      </span>
      <span aria-hidden="true" className="hidden sm:inline-block w-px h-3.5 bg-white/25" />
      <span className="text-[12px] font-semibold text-white/90">{info.dateLine}</span>
    </div>
  );
}
