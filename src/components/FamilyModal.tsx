import { useState } from 'react';
import { Copy, Download, FileDown, FileText, Home, Printer, Users, X } from 'lucide-react';
import type { HouseMemberMatch } from '../data/voterDatabase';
import type { SlipProfile, VoterRecord } from '../types';
import { downloadA4EightSlipsPdf, downloadSlipsZip } from '../utils/exporters';
import { formatGenderBn, toBnDigits } from '../utils/bengali';

interface FamilyModalProps {
  target: VoterRecord;
  members: HouseMemberMatch[];
  houseMembers: HouseMemberMatch[];
  initialMode?: 'family' | 'house';
  profile: SlipProfile;
  onClose: () => void;
  onSelectSlip: (voter: VoterRecord) => void;
  onPrintAll: (voters: VoterRecord[]) => void;
  onCopyText: (text: string, successMsg: string) => void;
  onToast: (msg: string) => void;
}

export function FamilyModal({
  target,
  members,
  houseMembers,
  initialMode = 'family',
  profile,
  onClose,
  onSelectSlip,
  onPrintAll,
  onCopyText,
  onToast,
}: FamilyModalProps) {
  const [mode, setMode] = useState<'family' | 'house'>(initialMode);
  const [busy, setBusy] = useState<'zip' | 'pdf' | null>(null);

  const activeItems: HouseMemberMatch[] = mode === 'family' ? members : houseMembers;
  const activeVoters = activeItems.map((x) => x.voter);
  const allVoters = [target, ...activeVoters];
  const a4PageCount = Math.max(1, Math.ceil(allVoters.length / 8));

  const handleCopyAll = () => {
    const all = [target, ...activeVoters];
    const heading =
      mode === 'family'
        ? `পরিবারের সদস্য তালিকা (মাতা-পিতা মিল) — ${target.area}, ${target.union}`
        : `পুরো বাড়ি / গুষ্টি তালিকা — ${target.area}, ${target.union}`;
    const lines = [
      heading,
      `মোট সদস্য: ${toBnDigits(all.length)} জন`,
      '',
      ...all.map(
        (m, i) =>
          `${toBnDigits(i + 1)}. ${m.name} (ক্রমিক ${toBnDigits(m.serial)}, ভোটার নং ${m.voterNo})`
      ),
    ];
    onCopyText(
      lines.join('\n'),
      mode === 'family' ? 'পরিবারের তালিকা কপি হয়েছে' : 'বাড়ি/গুষ্টির তালিকা কপি হয়েছে'
    );
  };

  const handlePrintAll = () => {
    onPrintAll(allVoters);
  };

  const handleDownloadA4Pdf = async () => {
    setBusy('pdf');
    try {
      const fileName =
        mode === 'family'
          ? `family_slips_A4_${target.serial}.pdf`
          : `house_gusti_slips_A4_${target.serial}.pdf`;
      await downloadA4EightSlipsPdf(allVoters, profile, fileName);
      onToast(
        `${toBnDigits(allVoters.length)}টি স্লিপ ${toBnDigits(a4PageCount)}টি A4 পেইজে PDF হয়েছে`
      );
    } catch {
      onToast('PDF তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadAllZip = async () => {
    setBusy('zip');
    try {
      const fileName =
        mode === 'family'
          ? `family_slips_${target.serial}.zip`
          : `house_gusti_slips_${target.serial}.zip`;
      await downloadSlipsZip(allVoters, profile, fileName);
      onToast(`${toBnDigits(allVoters.length)}টি স্লিপ ZIP হিসেবে ডাউনলোড হয়েছে`);
    } catch {
      onToast('ZIP তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'family' ? 'পরিবারের সদস্য' : 'পুরো বাড়ি বা গুষ্টি'}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#061f25]/60 backdrop-blur-xs p-3"
    >
      <div className="sm-modal-pop w-full max-w-[580px] rounded-[22px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.4)] border border-[#dce8e3] overflow-hidden">
        <div
          className="flex items-center justify-between gap-2 px-5 py-3.5 text-white"
          style={{
            background:
              mode === 'family'
                ? 'linear-gradient(135deg, #7c3aed, #6d28d9)'
                : 'linear-gradient(135deg, #0f766e, #0b5563)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'family' ? (
              <Users className="w-5 h-5 shrink-0" />
            ) : (
              <Home className="w-5 h-5 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-[16.5px] font-extrabold truncate">
                {mode === 'family' ? 'পরিবার (মাতা-পিতা মিল)' : 'পুরো বাড়ি / গুষ্টি'}
              </h3>
              <p className="text-[11.5px] text-white/85 truncate">
                {target.area}, {target.union}
              </p>
            </div>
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

        {/* Mode Toggle: পরিবার (Parents Only) vs পুরো বাড়ি / গুষ্টি */}
        <div className="grid grid-cols-2 gap-1.5 p-2.5 bg-[#f4f7f9] border-b border-[#e2e8f0]">
          <button
            type="button"
            onClick={() => setMode('family')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[12.5px] font-extrabold transition-all whitespace-nowrap ${
              mode === 'family'
                ? 'bg-[#6d28d9] text-white shadow-xs'
                : 'bg-white text-[#334e68] border border-[#dbe4ee] hover:bg-[#f5f3ff]'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            পরিবার ({toBnDigits(members.length)})
          </button>
          <button
            type="button"
            onClick={() => setMode('house')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[12.5px] font-extrabold transition-all whitespace-nowrap ${
              mode === 'house'
                ? 'bg-[#0f766e] text-white shadow-xs'
                : 'bg-white text-[#334e68] border border-[#dbe4ee] hover:bg-[#f0fdfa]'
            }`}
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            পুরো বাড়ি / গুষ্টি ({toBnDigits(houseMembers.length)})
          </button>
        </div>

        <div className="p-4 max-h-[65vh] overflow-y-auto space-y-3">
          {/* Primary Target Voter */}
          <div
            className={`rounded-[14px] p-3 border ${
              mode === 'family'
                ? 'bg-[#f5f3ff] border-[#ddd6fe]'
                : 'bg-[#f0fdfa] border-[#99f6e4]'
            }`}
          >
            <div
              className={`text-[11px] font-bold ${
                mode === 'family' ? 'text-[#6d28d9]' : 'text-[#0f766e]'
              }`}
            >
              মূল ভোটার · ক্রমিক {toBnDigits(target.serial)}
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <div className="min-w-0">
                <div className="text-[16px] font-extrabold text-[#0f172a] truncate">
                  {target.name}
                </div>
                <div className="text-[12px] text-[#334e68] truncate">
                  পিতা: {target.father} · মাতা: {target.mother}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectSlip(target)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-white text-[12px] font-bold shrink-0 ${
                  mode === 'family' ? 'bg-[#6d28d9]' : 'bg-[#0f766e]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                স্লিপ তৈরি
              </button>
            </div>
          </div>

          {activeItems.length === 0 ? (
            <div className="py-8 text-center text-[13px] font-semibold text-[#64748b] space-y-2">
              <p>
                {mode === 'family'
                  ? 'একই মাতা ও পিতার নামের আর কোনো সদস্য পাওয়া যায়নি।'
                  : 'এই বাড়ি বা গুষ্টির আর কোনো ভোটার পাওয়া যায়নি।'}
              </p>
              {mode === 'family' && houseMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMode('house')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] text-xs font-extrabold hover:bg-[#ccfbf1]"
                >
                  <Home className="w-3.5 h-3.5" />
                  পুরো বাড়ি / গুষ্টি দেখুন ({toBnDigits(houseMembers.length)})
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {activeItems.map(({ voter: m, reason }) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-[14px] bg-white border border-[#e2e8f0] p-3 hover:border-[#c4b5fd] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14.5px] font-extrabold text-[#0f172a] truncate">
                        {m.name}
                      </span>
                      {mode === 'house' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] text-[10px] font-extrabold shrink-0">
                          {reason}
                        </span>
                      ) : (
                        reason === 'আংশিক মিল' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#fff7ed] border border-[#fed7aa] text-[#c2410c] text-[10px] font-extrabold shrink-0">
                            আংশিক মিল
                          </span>
                        )
                      )}
                    </div>
                    <div className="text-[11.5px] text-[#475569] truncate">
                      পিতা: {m.father} · মাতা: {m.mother}
                    </div>
                    <div className="text-[11.5px] text-[#64748b] tabular-nums">
                      ক্রমিক {toBnDigits(m.serial)} · {formatGenderBn(m)} ·{' '}
                      <span className="font-mono">{m.voterNo}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectSlip(m)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] hover:bg-[#d1fae5] text-[12px] font-bold shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    স্লিপ
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-3.5 bg-[#f8fafc] border-t border-[#e2e8f0] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handlePrintAll}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[12px] text-white text-[13px] font-extrabold shadow-xs hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
              style={{
                background:
                  mode === 'family'
                    ? 'linear-gradient(135deg, #7c3aed, #6d28d9)'
                    : 'linear-gradient(135deg, #0f766e, #0b5563)',
              }}
            >
              <Printer className="w-4 h-4 shrink-0" />
              সবগুলো প্রিন্ট ({toBnDigits(allVoters.length)})
            </button>
            <button
              type="button"
              onClick={handleDownloadA4Pdf}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[12px] text-white text-[13px] font-extrabold bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              {busy === 'pdf'
                ? 'PDF তৈরি...'
                : `A4 PDF (${toBnDigits(a4PageCount)} পেইজ)`}
            </button>
            <button
              type="button"
              onClick={handleCopyAll}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[12px] bg-white border border-[#cbd5e1] text-[#1e293b] text-[12.5px] font-extrabold hover:bg-[#f1f5f9] whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              তালিকা কপি
            </button>
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[12px] bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] text-[12.5px] font-extrabold hover:bg-[#d1fae5] disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {busy === 'zip' ? 'ZIP তৈরি...' : `সবার ZIP (${toBnDigits(allVoters.length)})`}
            </button>
          </div>
          <p className="text-center text-[11px] font-semibold text-[#64748b]">
            প্রতি A4 পেইজে ৮টি করে মোট {toBnDigits(a4PageCount)}টি পেইজে প্রিন্ট হবে
          </p>
        </div>
      </div>
    </div>
  );
}
