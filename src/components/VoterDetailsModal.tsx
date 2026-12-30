import { Copy, FileText, Home, Share2, Users, X } from 'lucide-react';
import { resolveVoterPostOffice } from '../data/bdGeo';
import type { VoterRecord } from '../types';
import { calculateAge, formatGenderBn, toBnDigits } from '../utils/bengali';

interface VoterDetailsModalProps {
  voter: VoterRecord;
  onClose: () => void;
  onCopy: (voter: VoterRecord) => void;
  onShare: (voter: VoterRecord) => void;
  onOpenSlip: (voter: VoterRecord) => void;
  onOpenFamily: (voter: VoterRecord) => void;
  onOpenHouse?: (voter: VoterRecord) => void;
}

export function VoterDetailsModal({
  voter,
  onClose,
  onCopy,
  onShare,
  onOpenSlip,
  onOpenFamily,
  onOpenHouse,
}: VoterDetailsModalProps) {
  const age = calculateAge(voter.dob);
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'পূর্ণ নাম', value: voter.name },
    { label: 'ক্রমিক নং', value: toBnDigits(voter.serial), mono: true },
    { label: 'ভোটার নম্বর', value: voter.voterNo, mono: true },
    { label: 'পিতার নাম', value: voter.father },
    { label: 'মাতার নাম', value: voter.mother },
    {
      label: 'জন্ম তারিখ',
      value: age !== null ? `${voter.dob} (বয়স ${toBnDigits(age)} বছর)` : voter.dob,
      mono: true,
    },
    { label: 'লিঙ্গ', value: formatGenderBn(voter) },
    { label: 'পেশা', value: voter.profession },
    { label: 'বিভাগ ও জেলা', value: `${voter.division}, ${voter.district}` },
    { label: 'উপজেলা ও ইউনিয়ন', value: `${voter.upazila}, ${voter.union}` },
    { label: 'ওয়ার্ড ও এলাকা', value: `ওয়ার্ড ${toBnDigits(voter.ward)} · ${voter.area}` },
    { label: 'ঠিকানা', value: voter.address },
    { label: 'ভোটকেন্দ্র', value: voter.pollingCenter },
    { label: 'বুথ / কক্ষ', value: voter.booth || 'নির্ধারিত হয়নি' },
    { label: 'ডাকঘর', value: resolveVoterPostOffice(voter) || '—' },
    { label: 'পোস্টকোড', value: toBnDigits(voter.postcode), mono: true },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ভোটারের বিস্তারিত তথ্য"
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#061f25]/60 backdrop-blur-xs p-3"
    >
      <div className="sm-modal-pop w-full max-w-[560px] rounded-[22px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.4)] border border-[#dce8e3] overflow-hidden">
        <div
          className="flex items-center justify-between gap-2 px-5 py-3.5 text-white"
          style={{ background: 'linear-gradient(135deg, #083f4a, #0e7a5f)' }}
        >
          <div className="min-w-0">
            <h3 className="text-[16.5px] font-extrabold truncate">ভোটারের বিস্তারিত তথ্য</h3>
            <p className="text-[12.5px] text-white/90 font-mono tracking-[0.02em] truncate tabular-nums">
              ভোটার নম্বর {voter.voterNo} · ক্রমিক {toBnDigits(voter.serial)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 max-h-[64vh] overflow-y-auto divide-y divide-[#eef3f7]">
          {rows.map((r) => (
            <div key={r.label} className="py-2 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="font-bold text-[#64748b] shrink-0">{r.label}</span>
              <span
                className={`font-bold text-[#0f172a] text-right break-words ${
                  r.mono ? 'font-mono tabular-nums tracking-[0.02em]' : ''
                }`}
              >
                {r.value}
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3.5 bg-[#f6faf8] border-t border-[#e2ece7]">
          <button
            type="button"
            onClick={() => onCopy(voter)}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-[10px] bg-[#059669] text-white text-[12px] font-extrabold whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" /> কপি
          </button>
          <button
            type="button"
            onClick={() => onShare(voter)}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-[10px] bg-[#0f766e] text-white text-[12px] font-extrabold whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" /> শেয়ার
          </button>
          <button
            type="button"
            onClick={() => onOpenFamily(voter)}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-[10px] bg-[#7c3aed] text-white text-[12px] font-extrabold whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 shrink-0" /> পরিবার
          </button>
          {onOpenHouse && (
            <button
              type="button"
              onClick={() => onOpenHouse(voter)}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-[10px] bg-[#0d9488] text-white text-[12px] font-extrabold whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 shrink-0" /> বাড়ি/গুষ্টি
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenSlip(voter)}
            className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-[10px] bg-[#0b4a56] text-white text-[12px] font-extrabold whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" /> স্লিপ
          </button>
        </div>
      </div>
    </div>
  );
}
