import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileDown,
  Image as ImageIcon,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SlipProfile, VoterRecord } from '../types';
import { downloadA4EightSlipsPdf, downloadSlipPng, downloadSlipsPdf } from '../utils/exporters';
import {
  readFileAsResizedDataUrl,
  renderVoterSlipCanvas,
  SLIP_SYMBOLS,
  SLIP_THEMES,
} from '../utils/slipRenderer';
import { symbolImageUrl } from '../utils/symbols3d';
import { toBnDigits } from '../utils/bengali';

interface VoterSlipModalProps {
  voter: VoterRecord;
  profile: SlipProfile;
  onProfileChange: (next: SlipProfile) => void;
  onPrintVoters: (voters: VoterRecord[]) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function VoterSlipModal({
  voter,
  profile,
  onProfileChange,
  onPrintVoters,
  onClose,
  onToast,
}: VoterSlipModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const symbolInputRef = useRef<HTMLInputElement | null>(null);
  const [showCustomize, setShowCustomize] = useState(true);
  const [repeatEightA4, setRepeatEightA4] = useState(false);
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    void renderVoterSlipCanvas(canvas, voter, profile);
  }, [voter, profile]);

  const update = <K extends keyof SlipProfile>(key: K, value: SlipProfile[K]) => {
    onProfileChange({ ...profile, [key]: value });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, 480);
      update('photoDataUrl', dataUrl);
      onToast('প্রার্থীর ছবি যুক্ত হয়েছে');
    } catch {
      onToast('ছবি পড়া যায়নি, অন্য ছবি চেষ্টা করুন');
    } finally {
      e.target.value = '';
    }
  };

  const handleSymbolUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsResizedDataUrl(file, 320);
      // Keep a name the user typed; drop the built-in symbol's default name.
      const builtInLabel = SLIP_SYMBOLS.find((s) => s.id === profile.symbolId)?.label;
      onProfileChange({
        ...profile,
        symbolId: 'custom',
        symbolLabel: profile.symbolLabel === builtInLabel ? '' : profile.symbolLabel,
        customSymbolDataUrl: dataUrl,
      });
      onToast('নিজস্ব প্রতীক যুক্ত হয়েছে');
    } catch {
      onToast('প্রতীক ছবি পড়া যায়নি');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadPng = async () => {
    setBusy('png');
    try {
      await downloadSlipPng(voter, profile);
      onToast('ভোটার স্লিপ PNG ডাউনলোড হয়েছে');
    } catch {
      onToast('ডাউনলোড সম্পন্ন করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusy('pdf');
    try {
      if (repeatEightA4) {
        await downloadA4EightSlipsPdf(
          Array.from({ length: 8 }, () => voter),
          profile,
          `voter_slip_A4_8copies_${voter.serial}.pdf`
        );
        onToast('A4 পেইজে ৮ কপি PDF ডাউনলোড হয়েছে');
      } else {
        await downloadSlipsPdf([voter], profile);
        onToast('ভোটার স্লিপ PDF ডাউনলোড হয়েছে');
      }
    } catch {
      onToast('PDF তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = () => {
    onPrintVoters(repeatEightA4 ? Array.from({ length: 8 }, () => voter) : [voter]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ভোটার স্লিপ প্রিভিউ"
      className="fixed inset-0 z-[70] flex items-start sm:items-center justify-center bg-[#061f25]/65 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto"
    >
      <div className="sm-modal-pop w-full max-w-[820px] my-auto rounded-[22px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.4)] border border-[#d7ece3] overflow-hidden">
        {/* Top bar */}
        <div
          className="no-print flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-white"
          style={{ background: 'linear-gradient(135deg, #083f4a, #0e7a5f)' }}
        >
          <div className="min-w-0">
            <h3 className="text-[17px] font-extrabold truncate">ভোটার স্লিপ স্টুডিও</h3>
            <p className="text-[12px] text-white/85 truncate tabular-nums">
              {voter.name} · ক্রমিক {toBnDigits(voter.serial)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Live Canvas Preview */}
          <div className="print-only-slip rounded-[16px] bg-[#edf4f1] border border-[#cfe2da] p-2 sm:p-3 overflow-hidden">
            <canvas
              ref={canvasRef}
              className="w-full h-auto block rounded-[10px] shadow-[0_6px_20px_rgba(11,59,68,0.12)]"
            />
          </div>

          {/* Primary Actions */}
          <div className="no-print space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[44px] rounded-[12px] text-white text-[13px] font-extrabold bg-[#0e7a5f] hover:bg-[#0b5563] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                {busy === 'png' ? 'তৈরি...' : 'PNG ডাউনলোড'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[44px] rounded-[12px] text-white text-[13px] font-extrabold bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                {busy === 'pdf' ? 'তৈরি...' : repeatEightA4 ? 'A4 PDF (৮ কপি)' : 'PDF ডাউনলোড'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[44px] rounded-[12px] text-[#0b4a56] text-[13px] font-extrabold bg-[#e6f3ee] hover:bg-[#d1e9df] transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                {repeatEightA4 ? 'প্রিন্ট (৮ কপি)' : 'প্রিন্ট'}
              </button>
            </div>
            <label className="flex items-center justify-center gap-2 text-[12px] font-bold text-[#334e68] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={repeatEightA4}
                onChange={(e) => setRepeatEightA4(e.target.checked)}
                className="w-4 h-4 accent-[#0e7a5f]"
              />
              ১টি A4 পেইজে একই স্লিপ ৮ কপি প্রিন্ট / PDF করুন
            </label>
          </div>

          {/* Customization Accordion */}
          <div className="no-print rounded-[16px] border border-[#dce8e3] bg-[#f8fbfa] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCustomize((p) => !p)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-[13.5px] font-extrabold text-[#0b4a56] hover:bg-[#eff6f3] transition-colors"
            >
              <span>{showCustomize ? 'কাস্টমাইজ লুকান' : 'ছবি / প্রতীক / কাস্টমাইজ'}</span>
              {showCustomize ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showCustomize && (
              <div className="p-4 pt-2 space-y-4 border-t border-[#e2eee9]">
                {/* Color Themes */}
                <div>
                  <span className="block text-[12px] font-bold text-[#334e68] mb-2">রঙের থিম</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SLIP_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => update('themeId', t.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border text-[12.5px] font-bold transition-all ${
                          profile.themeId === t.id
                            ? 'border-[#0b4a56] bg-white shadow-xs text-[#0b4a56]'
                            : 'border-[#dce6e2] bg-white/70 text-[#4e6962] hover:bg-white'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                          style={{ backgroundColor: t.primary }}
                        />
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Text Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#334e68] mb-1">
                      নির্বাচনের শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={profile.electionTitle}
                      onChange={(e) => update('electionTitle', e.target.value)}
                      placeholder="ভোটার তথ্য স্লিপ"
                      className="w-full px-3 py-2 rounded-[10px] border border-[#cbd5e1] bg-white text-[13.5px] font-semibold focus:border-[#0e7a5f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#334e68] mb-1">
                      প্রার্থীর নাম
                    </label>
                    <input
                      type="text"
                      value={profile.candidateName}
                      onChange={(e) => update('candidateName', e.target.value)}
                      placeholder="যেমন: মোঃ করিম উদ্দিন"
                      className="w-full px-3 py-2 rounded-[10px] border border-[#cbd5e1] bg-white text-[13.5px] font-semibold focus:border-[#0e7a5f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#334e68] mb-1">
                      ভোটকেন্দ্র (ঐচ্ছিক পরিবর্তন)
                    </label>
                    <input
                      type="text"
                      value={profile.customCenter}
                      onChange={(e) => update('customCenter', e.target.value)}
                      placeholder={voter.pollingCenter}
                      className="w-full px-3 py-2 rounded-[10px] border border-[#cbd5e1] bg-white text-[13.5px] font-semibold focus:border-[#0e7a5f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#334e68] mb-1">
                      বুথ / কক্ষ নম্বর
                    </label>
                    <input
                      type="text"
                      value={profile.boothInfo}
                      onChange={(e) => update('boothInfo', e.target.value)}
                      placeholder="যেমন: বুথ নং ৩"
                      className="w-full px-3 py-2 rounded-[10px] border border-[#cbd5e1] bg-white text-[13.5px] font-semibold focus:border-[#0e7a5f] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Candidate Photo Upload */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[12px] font-bold text-[#334e68]">প্রার্থীর ছবি:</span>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white border border-[#cbd5e1] hover:border-[#0e7a5f] text-[12.5px] font-bold text-[#0b4a56]"
                  >
                    <ImageIcon className="w-4 h-4" />
                    {profile.photoDataUrl ? 'ছবি পরিবর্তন' : 'ছবি আপলোড'}
                  </button>
                  {profile.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => update('photoDataUrl', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] text-[12px] font-bold text-[#b91c1c]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ছবি মুছুন
                    </button>
                  )}
                </div>

                {/* Election Symbols */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[12px] font-bold text-[#334e68]">প্রতীক নির্বাচন</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="text"
                        value={profile.symbolLabel}
                        onChange={(e) => update('symbolLabel', e.target.value)}
                        placeholder="প্রতীকের নাম লিখুন"
                        aria-label="প্রতীকের নাম"
                        maxLength={16}
                        className="min-w-0 w-40 px-2.5 py-1 rounded-[8px] border border-[#cbd5e1] bg-white text-[12.5px] font-semibold focus:border-[#0e7a5f] focus:outline-none"
                      />
                      <input
                        ref={symbolInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleSymbolUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => symbolInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#eff7f5] border border-[#b8d7d0] text-[12px] font-bold text-[#0e7a5f] whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        নিজস্ব আপলোড
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                    {SLIP_SYMBOLS.map((sym) => {
                      const active = profile.symbolId === sym.id;
                      return (
                        <button
                          key={sym.id}
                          type="button"
                          onClick={() =>
                            onProfileChange({
                              ...profile,
                              symbolId: sym.id,
                              symbolLabel: sym.label,
                            })
                          }
                          className={`py-2 px-1 rounded-[10px] border text-[12px] font-bold transition-all ${
                            active
                              ? 'bg-[#0b4a56] border-[#0b4a56] text-white shadow-xs'
                              : 'bg-white border-[#dce6e2] text-[#334e68] hover:border-[#0e7a5f]'
                          }`}
                        >
                          <img src={symbolImageUrl(sym.id)} alt="" className="w-9 h-9 mx-auto mb-1" />
                          {sym.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visibility Toggles */}
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#1e293b] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.showVoterNo}
                      onChange={(e) => update('showVoterNo', e.target.checked)}
                      className="w-4 h-4 accent-[#0e7a5f]"
                    />
                    ভোটার নম্বর দেখান
                  </label>
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#1e293b] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.showDob}
                      onChange={(e) => update('showDob', e.target.checked)}
                      className="w-4 h-4 accent-[#0e7a5f]"
                    />
                    জন্ম তারিখ দেখান
                  </label>
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#1e293b] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.showAddress}
                      onChange={(e) => update('showAddress', e.target.checked)}
                      className="w-4 h-4 accent-[#0e7a5f]"
                    />
                    ঠিকানা দেখান
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
