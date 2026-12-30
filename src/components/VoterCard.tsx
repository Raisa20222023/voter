import { useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Lock,
  MapPin,
  Share2,
  User,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { resolveVoterPostOffice } from '../data/bdGeo';
import type { SearchResultItem, VoterGender, VoterRecord } from '../types';
import { calculateAge, formatGenderBn, resolveVoterGender, toBnDigits } from '../utils/bengali';

interface VoterCardProps {
  item: SearchResultItem;
  index: number;
  isLocked: boolean;
  onUnlockClick: (voterName?: string) => void;
  onCopy: (voter: VoterRecord) => void;
  onCopyVoterNo: (voterNo: string) => void;
  onShare: (voter: VoterRecord) => void;
  onOpenFamily: (voter: VoterRecord) => void;
  onDownloadPng: (voter: VoterRecord) => void;
  onOpenSlip: (voter: VoterRecord) => void;
  onOpenDetails: (voter: VoterRecord) => void;
  onGenderClick?: (gender: VoterGender) => void;
}

export function VoterCard({
  item,
  index,
  isLocked,
  onUnlockClick,
  onCopy,
  onCopyVoterNo,
  onShare,
  onOpenFamily,
  onDownloadPng,
  onOpenSlip,
  onOpenDetails,
  onGenderClick,
}: VoterCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { voter, matchedFields, missedFields, partial } = item;

  const effectiveGender = resolveVoterGender(voter);
  const isFemale = effectiveGender === 'Female';
  const isHijra = effectiveGender === 'Hijra';
  const stripeBg = isFemale
    ? 'linear-gradient(180deg, #ec4899, #a855f7)'
    : isHijra
    ? 'linear-gradient(180deg, #8b5cf6, #6366f1)'
    : 'linear-gradient(180deg, #22c55e, #0d9488)';
  const genderClass = isFemale
    ? 'bg-[#fce7f3] text-[#be185d] border-[#fbcfe8]'
    : isHijra
    ? 'bg-[#f3e8ff] text-[#7c3aed] border-[#e9d5ff]'
    : 'bg-[#ede9fe] text-[#4338ca] border-[#ddd6fe]';

  const age = isLocked ? null : calculateAge(voter.dob);
  const hasMatchBar = matchedFields.length > 0 || missedFields.length > 0;

  const detailFields: Array<{
    label: string;
    value: string;
    sensitive?: boolean;
    mono?: boolean;
    full?: boolean;
  }> = [
    { label: 'ক্রমিক (ID)', value: isLocked ? '••••' : toBnDigits(voter.serial), sensitive: true, mono: true },
    { label: 'এলাকা কোড', value: voter.postcode ? toBnDigits(voter.postcode) : '—', mono: true },
    { label: 'লিঙ্গ', value: formatGenderBn(effectiveGender) },
    { label: 'ওয়ার্ড', value: isLocked ? '••' : toBnDigits(voter.ward), sensitive: true, mono: true },
    { label: 'ডাকঘর', value: resolveVoterPostOffice(voter) || '—' },
    { label: 'পোস্টকোড', value: voter.postcode ? toBnDigits(voter.postcode) : '—', mono: true },
    { label: 'নাম', value: voter.name },
    { label: 'ভোটার নম্বর', value: voter.voterNo, sensitive: true, mono: true },
    { label: 'পিতার নাম', value: voter.father },
    { label: 'মাতার নাম', value: voter.mother },
    { label: 'পেশা', value: voter.profession },
    {
      label: 'জন্ম তারিখ',
      value: !isLocked && age !== null ? `${voter.dob} (${toBnDigits(age)} বছর)` : voter.dob,
      sensitive: true,
      mono: true,
    },
    { label: 'ঠিকানা', value: voter.address || voter.area || '—', sensitive: true, full: true },
    { label: 'জেলা', value: voter.district || '—' },
    { label: 'উপজেলা', value: voter.upazila || '—' },
    { label: 'ইউনিয়ন', value: voter.union || '—' },
    { label: 'গ্রাম / ভোটার এলাকা', value: voter.area || '—', sensitive: true },
    { label: 'ভোটকেন্দ্র', value: voter.pollingCenter || '—', sensitive: true, full: true },
  ];

  return (
    <article
      className="sm-card-enter relative overflow-hidden rounded-[22px] bg-white border border-[#e0eaf3] pl-[16px] pr-3.5 pt-3.5 pb-3.5 shadow-[0_6px_22px_rgba(15,42,92,0.08)]"
      style={{ animationDelay: `${Math.min(index * 28, 280)}ms` }}
    >
      {/* Left gender accent bar */}
      <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-[4px]" style={{ background: stripeBg }} />

      {/* Top-right serial corner ribbon */}
      <button
        type="button"
        onClick={isLocked ? () => onUnlockClick(voter.name) : () => onOpenDetails(voter)}
        title={isLocked ? 'ক্রমিক নম্বর দেখতে আনলক করুন' : 'ক্রমিক নম্বর'}
        className={`absolute top-0 right-0 min-w-[50px] h-[32px] px-2.5 flex items-center justify-center rounded-bl-[16px] text-white text-[12.5px] font-bold tracking-wide tabular-nums ${
          isLocked ? 'cursor-pointer' : 'cursor-pointer'
        }`}
        style={{ background: 'linear-gradient(135deg, #f59e0b, #ea580c)' }}
      >
        <span className={isLocked ? 'blur-[4px] select-none' : ''}>
          #{isLocked ? '•••' : toBnDigits(voter.serial)}
        </span>
      </button>

      {/* Top Row: Name + Gender Badge LEFT | ID Pill Button RIGHT */}
      <div className="flex items-start justify-between gap-2 pr-11">
        <div className="min-w-0">
          <h3 className="text-[18px] sm:text-[19px] font-extrabold text-[#102a5c] leading-snug break-words">
            {voter.name}
          </h3>
          <button
            type="button"
            onClick={onGenderClick ? () => onGenderClick(effectiveGender) : undefined}
            title={onGenderClick ? `সব ${formatGenderBn(effectiveGender)} ভোটার দেখতে ট্যাপ করুন` : undefined}
            className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold leading-tight ${genderClass} ${
              onGenderClick ? 'cursor-pointer hover:opacity-85 active:scale-95 transition-transform' : ''
            }`}
          >
            {formatGenderBn(effectiveGender)}
          </button>
        </div>

        <button
          type="button"
          onClick={() => (isLocked ? onUnlockClick(voter.name) : onCopyVoterNo(voter.voterNo))}
          title={isLocked ? 'ভোটার নম্বর দেখতে আনলক করুন' : 'ভোটার নম্বর কপি করুন'}
          className="shrink-0 mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-[#eefaf3] border border-[#c6e8d5] px-2.5 py-1 text-[12px] font-bold text-[#0f5132] tabular-nums hover:bg-[#ddf5e7] transition-colors"
        >
          <span>ID:</span>
          <span className={`font-mono tracking-[0.03em] ${isLocked ? 'blur-[4px] select-none text-[#0f5132]/80' : ''}`}>
            {voter.voterNo}
          </span>
          {isLocked ? (
            <Lock className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
          ) : (
            <Copy className="w-3 h-3 text-[#059669] shrink-0" />
          )}
        </button>
      </div>

      {/* Match status bar with check/cross pills */}
      {hasMatchBar && (
        <div
          className={`mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-extrabold ${
            partial || missedFields.length > 0 ? 'text-[#c2410c]' : 'text-[#15803d]'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <span
              className={`w-4 h-4 rounded-[4px] text-white inline-flex items-center justify-center ${
                partial || missedFields.length > 0 ? 'bg-[#f59e0b]' : 'bg-[#22c55e]'
              }`}
            >
              {partial || missedFields.length > 0 ? (
                '!'
              ) : (
                <Check className="w-3 h-3 stroke-[3]" />
              )}
            </span>
            {partial || missedFields.length > 0 ? 'আংশিক মিল' : 'সব মিলেছে'}
          </span>
          {matchedFields.map((f) => (
            <span
              key={`ok-${f}`}
              className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full bg-[#e6f9ed] text-[#15803d] text-[11px] font-extrabold"
            >
              <Check className="w-3 h-3 stroke-[2.5]" />
              {f}
            </span>
          ))}
          {missedFields.map((f) => (
            <span
              key={`no-${f}`}
              className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full bg-[#fee2e2] text-[#b91c1c] text-[11px] font-extrabold"
            >
              <X className="w-3 h-3 stroke-[2.5]" />
              {f}
            </span>
          ))}
        </div>
      )}

      {/* Exact 2x2 Color-Labeled Info Tiles */}
      <div className="grid grid-cols-2 gap-2 mt-2.5">
        <div className="rounded-[14px] bg-[#f4f7fb] px-3 py-2 min-w-0">
          <div className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#2563eb]">
            <User className="w-3.5 h-3.5 shrink-0" />
            পিতা
          </div>
          <div className="mt-0.5 text-[14px] font-extrabold text-[#0f172a] leading-snug break-words">
            {voter.father}
          </div>
        </div>

        <div className="rounded-[14px] bg-[#f4f7fb] px-3 py-2 min-w-0">
          <div className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#db2777]">
            <User className="w-3.5 h-3.5 shrink-0" />
            মাতা
          </div>
          <div className="mt-0.5 text-[14px] font-extrabold text-[#0f172a] leading-snug break-words">
            {voter.mother}
          </div>
        </div>

        <div className="rounded-[14px] bg-[#f4f7fb] px-3 py-2 min-w-0">
          <div className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#c2410c]">
            <Briefcase className="w-3.5 h-3.5 shrink-0" />
            পেশা
          </div>
          <div className="mt-0.5 text-[14px] font-extrabold text-[#0f172a] leading-snug break-words">
            {voter.profession}
          </div>
        </div>

        <div
          onClick={isLocked ? () => onUnlockClick(voter.name) : undefined}
          className={`rounded-[14px] bg-[#f4f7fb] px-3 py-2 min-w-0 ${isLocked ? 'cursor-pointer' : ''}`}
        >
          <div className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#6d28d9]">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            জন্ম তারিখ
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px] font-bold font-mono tracking-[0.02em] text-[#0f172a] tabular-nums leading-snug">
            <span className={isLocked ? 'blur-[5px] select-none' : ''}>{voter.dob}</span>
            {age !== null && (
              <span className="font-sans text-[11px] font-bold text-[#6d28d9]">
                ({toBnDigits(age)} বছর)
              </span>
            )}
            {isLocked && <Lock className="w-3 h-3 text-[#d97706] shrink-0" />}
          </div>
        </div>
      </div>

      {/* Exact 3-Column Color Location Strip */}
      <div className="grid grid-cols-3 gap-1.5 mt-2">
        <div
          onClick={isLocked ? () => onUnlockClick(voter.name) : undefined}
          className={`flex items-center justify-center gap-1 px-2 py-2 rounded-[12px] bg-[#ecfbf2] border border-[#c6efd8] text-[12.5px] text-[#0e7a45] min-w-0 ${
            isLocked ? 'cursor-pointer' : ''
          }`}
        >
          <Vote className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate font-semibold">ওয়ার্ড</span>
          <b className={`font-bold tabular-nums tracking-wide ${isLocked ? 'blur-[4px] select-none' : ''}`}>
            {isLocked ? '••' : toBnDigits(voter.ward)}
          </b>
          {isLocked && <Lock className="w-3 h-3 text-[#d97706] shrink-0" />}
        </div>

        <div className="flex items-center justify-center gap-1 px-2 py-2 rounded-[12px] bg-[#fff4e8] border border-[#ffe1c2] text-[12.5px] text-[#b45309] min-w-0">
          <span className="font-bold">#</span>
          <span className="truncate font-semibold">কোড</span>
          <b className="font-bold tabular-nums tracking-wide">
            {voter.postcode ? toBnDigits(voter.postcode) : '—'}
          </b>
        </div>

        <div className="flex items-center justify-center gap-1 px-2 py-2 rounded-[12px] bg-[#edf4ff] border border-[#cfe0fb] text-[12px] text-[#1d4ed8] min-w-0">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <b className="font-extrabold truncate">{voter.union || voter.upazila}</b>
        </div>
      </div>

      {/* Warm Amber Address Bar */}
      <div
        onClick={isLocked ? () => onUnlockClick(voter.name) : undefined}
        className={`mt-2 flex items-center gap-1.5 rounded-[12px] bg-[#fff8ec] border border-[#fce7bf] px-3 py-2 text-[12.5px] font-bold text-[#6c4f1d] ${
          isLocked ? 'cursor-pointer' : ''
        }`}
      >
        <MapPin className="w-4 h-4 text-[#d97706] shrink-0" />
        <span className="shrink-0 text-[#4b3818]">ঠিকানা:</span>
        <span className={`truncate min-w-0 ${isLocked ? 'blur-[4.5px] select-none' : ''}`}>
          {voter.address || voter.area}
        </span>
        {isLocked && <Lock className="w-3 h-3 text-[#d97706] shrink-0 ml-auto" />}
      </div>

      {/* Expandable Full 18-Field Grid */}
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="mt-2.5 w-full flex items-center justify-between px-3 py-1.5 rounded-[10px] bg-[#f1f6f9] hover:bg-[#e6eff5] text-[12px] font-bold text-[#0b4a56] transition-colors"
      >
        <span>{expanded ? 'তথ্য লুকান' : 'সম্পূর্ণ তথ্য দেখুন'}</span>
        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {expanded && (
        <div className="mt-2 rounded-[14px] border border-[#d6e5ef] bg-[#f8fbfd] p-2.5">
          <div className="grid grid-cols-2 gap-1.5 text-[12px]">
            {detailFields.map((field) => {
              const masked = Boolean(field.sensitive && isLocked);
              return (
                <div
                  key={field.label}
                  onClick={masked ? () => onUnlockClick(voter.name) : undefined}
                  className={`${field.full ? 'col-span-2' : ''} rounded-[10px] bg-white border border-[#e3edf5] px-2.5 py-1.5 min-w-0 ${
                    masked ? 'cursor-pointer' : ''
                  }`}
                >
                  <div className="text-[11px] font-bold text-[#64748b] leading-tight">
                    {field.label}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 min-w-0">
                    <span
                      className={`text-[13px] font-bold text-[#0f172a] leading-snug break-words min-w-0 ${
                        field.mono ? 'font-mono tabular-nums tracking-[0.02em]' : ''
                      } ${masked ? 'blur-[4.5px] select-none' : ''}`}
                    >
                      {field.value}
                    </span>
                    {masked && <Lock className="w-3 h-3 text-[#d97706] shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Buttons Row 1: সব কপি | শেয়ার | পরিবার */}
      <div className="grid grid-cols-3 gap-2 mt-2.5">
        <button
          type="button"
          onClick={() => (isLocked ? onUnlockClick(voter.name) : onCopy(voter))}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 min-h-[40px] rounded-full text-white text-[12.5px] font-extrabold shadow-[0_4px_0_#047857] active:translate-y-[1px] transition-all whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
        >
          <Copy className="w-3.5 h-3.5 shrink-0" />
          সব কপি
        </button>
        <button
          type="button"
          onClick={() => (isLocked ? onUnlockClick(voter.name) : onShare(voter))}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 min-h-[40px] rounded-full text-white text-[12.5px] font-extrabold shadow-[0_4px_0_#0f766e] active:translate-y-[1px] transition-all whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg, #14b8a6, #059669)' }}
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          শেয়ার
        </button>
        <button
          type="button"
          onClick={() => onOpenFamily(voter)}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 min-h-[40px] rounded-full text-white text-[12.5px] font-extrabold shadow-[0_4px_0_#6d28d9] active:translate-y-[1px] transition-all whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg, #9333ea, #7c3aed)' }}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          পরিবার
        </button>
      </div>

      {/* Action Buttons Row 2: ডাউনলোড | ভোটার স্লিপ / আনলক */}
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button
          type="button"
          onClick={() => (isLocked ? onUnlockClick(voter.name) : onDownloadPng(voter))}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[42px] rounded-full text-white text-[13px] font-extrabold shadow-[0_4px_0_#1d4ed8] active:translate-y-[1px] transition-all whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg, #3b82f6, #2563eb)' }}
        >
          <Download className="w-4 h-4 shrink-0" />
          ডাউনলোড
        </button>

        {isLocked ? (
          <button
            type="button"
            onClick={() => onUnlockClick(voter.name)}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[42px] rounded-full text-white text-[13px] font-extrabold shadow-[0_4px_0_#c2410c] active:translate-y-[1px] transition-all whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #ea580c)' }}
          >
            <Lock className="w-4 h-4 shrink-0" />
            আনলক করুন
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenSlip(voter)}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[42px] rounded-full text-white text-[13px] font-extrabold shadow-[0_4px_0_#0b3b44] active:translate-y-[1px] transition-all whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #0e7a5f, #0b4a56)' }}
          >
            <FileText className="w-4 h-4 shrink-0" />
            ভোটার স্লিপ
          </button>
        )}
      </div>
    </article>
  );
}
