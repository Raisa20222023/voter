import { useMemo, useRef, useState } from 'react';
import { Check, FileDown, Layers, Printer, Users, X } from 'lucide-react';
import { isSameGeoName } from '../data/bdGeo';
import { getVotersForSeat } from '../data/voterDatabase';
import type { SearchFilters, SlipProfile, VoterRecord } from '../types';
import { downloadA4EightSlipsPdf } from '../utils/exporters';
import { resolveVoterGender, toBnDigits } from '../utils/bengali';

interface BulkDownloadModalProps {
  currentResults: VoterRecord[];
  filters: SearchFilters;
  profile: SlipProfile;
  onClose: () => void;
  onPrintVoters: (voters: VoterRecord[]) => void;
  onToast: (msg: string) => void;
}

function parseWardNum(raw: string): number {
  const en = (raw || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/[^\d]/g, '');
  const n = Number(en);
  return Number.isFinite(n) && n > 0 ? n : 9999;
}

function sortByWardAndSerial(list: VoterRecord[]): VoterRecord[] {
  return [...list].sort((a, b) => {
    const wa = parseWardNum(a.ward);
    const wb = parseWardNum(b.ward);
    if (wa !== wb) return wa - wb;
    if (a.ward !== b.ward) return (a.ward || '').localeCompare(b.ward || '', 'bn');
    return (a.serial || 0) - (b.serial || 0);
  });
}

function sanitizePart(raw: string): string {
  return (raw || 'union').replace(/[^\w\u0980-\u09FF-]+/g, '_').slice(0, 32);
}

export function BulkDownloadModal({
  currentResults,
  filters,
  profile,
  onClose,
  onPrintVoters,
  onToast,
}: BulkDownloadModalProps) {
  const defaultSeatId = filters.seatId || currentResults[0]?.seatId || '';

  // Load full voter pool for the active seat (all uploaded unions & wards)
  const seatPool = useMemo(() => {
    if (defaultSeatId) {
      return getVotersForSeat(defaultSeatId);
    }
    return currentResults;
  }, [defaultSeatId, currentResults]);

  // Available unions sorted alphabetically
  const unionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of seatPool) {
      const name = (v.union || '').trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'bn'));
  }, [seatPool]);

  const initialUnion = useMemo(() => {
    if (filters.union) {
      const hit = unionOptions.find((u) => isSameGeoName(u.name, filters.union));
      if (hit) return hit.name;
    }
    const first = currentResults[0]?.union;
    if (first) {
      const hit = unionOptions.find((u) => isSameGeoName(u.name, first));
      if (hit) return hit.name;
    }
    return unionOptions[0]?.name || '';
  }, [filters.union, currentResults, unionOptions]);

  const [scope, setScope] = useState<'union' | 'current'>(
    unionOptions.length > 0 ? 'union' : 'current'
  );
  const [selectedUnion, setSelectedUnion] = useState<string>(initialUnion);
  const [selectedWards, setSelectedWards] = useState<string[]>(() =>
    filters.ward ? [filters.ward] : []
  );
  const [genderFilter, setGenderFilter] = useState<'all' | 'Male' | 'Female'>('all');
  const [splitMode, setSplitMode] = useState<'single' | 'split60'>('single');

  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // All voters in chosen union
  const unionVoters = useMemo(() => {
    if (!selectedUnion) return seatPool;
    return seatPool.filter((v) => isSameGeoName(v.union, selectedUnion));
  }, [seatPool, selectedUnion]);

  // Ward options inside chosen union
  const wardOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of unionVoters) {
      const w = (v.ward || '').trim();
      if (!w) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([ward, count]) => ({ ward, count }))
      .sort((a, b) => parseWardNum(a.ward) - parseWardNum(b.ward));
  }, [unionVoters]);

  const handleUnionChange = (nextUnion: string) => {
    setSelectedUnion(nextUnion);
    setSelectedWards([]);
  };

  const toggleWard = (ward: string) => {
    setSelectedWards((prev) =>
      prev.includes(ward) ? prev.filter((w) => w !== ward) : [...prev, ward]
    );
  };

  // Final filtered & sorted voter list ready for export
  const selectedVoters = useMemo(() => {
    let base: VoterRecord[];
    if (scope === 'current') {
      base = currentResults;
    } else {
      base =
        selectedWards.length === 0
          ? unionVoters
          : unionVoters.filter((v) => selectedWards.includes((v.ward || '').trim()));
    }
    if (genderFilter !== 'all') {
      base = base.filter((v) => resolveVoterGender(v) === genderFilter);
    }
    return sortByWardAndSerial(base);
  }, [scope, currentResults, unionVoters, selectedWards, genderFilter]);

  const pageCount = Math.ceil(selectedVoters.length / 8);
  const showSplitOption = pageCount > 60;
  const partCount =
    showSplitOption && splitMode === 'split60' ? Math.ceil(pageCount / 60) : 1;
  const busy = progress !== null;

  const handleDownloadPdf = async () => {
    if (selectedVoters.length === 0) {
      onToast('ডাউনলোড করার মতো কোনো ভোটার পাওয়া যায়নি।');
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setProgress({ done: 0, total: pageCount });

    const labelPart =
      scope === 'current'
        ? 'filtered'
        : selectedWards.length === 0
        ? sanitizePart(selectedUnion || 'union')
        : `${sanitizePart(selectedUnion || 'union')}_ward_${selectedWards
            .map((w) => parseWardNum(w))
            .filter((n) => n < 9999)
            .sort((a, b) => a - b)
            .join('-')}`;

    const genderSuffix =
      genderFilter === 'Male' ? '_male' : genderFilter === 'Female' ? '_female' : '';
    const fileName = `voter_slips_A4_8up_${labelPart}${genderSuffix}.pdf`;

    try {
      const res = await downloadA4EightSlipsPdf(selectedVoters, profile, fileName, {
        signal: ctrl.signal,
        pagesPerPart: showSplitOption && splitMode === 'split60' ? 60 : undefined,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      onToast(
        res.parts > 1
          ? `${toBnDigits(selectedVoters.length)}টি স্লিপ ${toBnDigits(res.parts)}টি PDF ফাইলে (${toBnDigits(res.pages)} A4 পেইজ) ডাউনলোড হয়েছে`
          : `${toBnDigits(selectedVoters.length)}টি স্লিপ ${toBnDigits(res.pages)}টি A4 পেইজে PDF ডাউনলোড হয়েছে`
      );
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onToast('PDF ডাউনলোড বাতিল করা হয়েছে।');
      } else {
        onToast('PDF তৈরি করা যায়নি। বড় লিস্ট হলে “পর্ব আকারে” অপশন বেছে নিন।');
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handlePrint = () => {
    if (selectedVoters.length === 0) return;
    if (selectedVoters.length > 240) {
      onToast('বড় তালিকার জন্য প্রিন্টের বদলে A4 PDF ডাউনলোড করুন (দ্রুত ও নিরাপদ)।');
      return;
    }
    onPrintVoters(selectedVoters);
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A4 পেইজে ৮টি করে বাল্ক PDF ডাউনলোড"
      className="fixed inset-0 z-[72] flex items-center justify-center bg-[#061f25]/65 backdrop-blur-xs p-3"
    >
      <div className="sm-modal-pop w-full max-w-[580px] rounded-[22px] bg-white shadow-[0_24px_64px_rgba(6,44,52,0.42)] border border-[#d7ece3] overflow-hidden">
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 px-5 py-3.5 text-white"
          style={{ background: 'linear-gradient(135deg, #1d4ed8, #0f766e)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[16.5px] font-extrabold truncate">
                A4 PDF ডাউনলোড (প্রতি পেইজে ৮টি)
              </h3>
              <p className="text-[11.5px] text-white/85 truncate">
                পুরো ইউনিয়ন, নির্দিষ্ট ওয়ার্ড বা একাধিক ওয়ার্ড একসাথে ডাউনলোড করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={busy ? undefined : onClose}
            disabled={busy}
            aria-label="বন্ধ করুন"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 max-h-[68vh] overflow-y-auto space-y-3.5">
          {/* Scope Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f1f5f9] rounded-xl">
            <button
              type="button"
              disabled={busy}
              onClick={() => setScope('union')}
              className={`py-2 px-2.5 rounded-lg text-[12.5px] font-bold transition-all whitespace-nowrap ${
                scope === 'union'
                  ? 'bg-[#1d4ed8] text-white shadow-xs'
                  : 'text-[#334e68] hover:bg-white'
              }`}
            >
              ইউনিয়ন / ওয়ার্ড অনুযায়ী
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setScope('current')}
              className={`py-2 px-2.5 rounded-lg text-[12.5px] font-bold transition-all whitespace-nowrap ${
                scope === 'current'
                  ? 'bg-[#1d4ed8] text-white shadow-xs'
                  : 'text-[#334e68] hover:bg-white'
              }`}
            >
              বর্তমান ফলাফল ({toBnDigits(currentResults.length)})
            </button>
          </div>

          {scope === 'union' && (
            <div className="space-y-3">
              {/* Union dropdown */}
              <div>
                <label className="block text-[12px] font-bold text-[#334e68] mb-1">
                  ইউনিয়ন নির্বাচন করুন
                </label>
                {unionOptions.length === 0 ? (
                  <p className="text-xs font-semibold text-[#b45309] bg-[#fffbeb] border border-[#fde68a] rounded-xl px-3 py-2">
                    কোনো ইউনিয়ন পাওয়া যায়নি। “বর্তমান ফলাফল” অপশন ব্যবহার করুন।
                  </p>
                ) : (
                  <select
                    value={selectedUnion}
                    disabled={busy}
                    onChange={(e) => handleUnionChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc] text-[13.5px] font-bold text-[#0f172a] focus:border-[#1d4ed8] focus:bg-white focus:outline-none"
                  >
                    {unionOptions.map((u) => (
                      <option key={u.name} value={u.name}>
                        {u.name} — মোট {toBnDigits(u.count)} জন
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Ward multi-select chips */}
              {wardOptions.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[12px] font-bold text-[#334e68]">
                      ওয়ার্ড নির্বাচন (খালি রাখলে পুরো ইউনিয়ন)
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setSelectedWards([])}
                      className="text-[11.5px] font-bold text-[#1d4ed8] hover:underline"
                    >
                      সব ওয়ার্ড ({toBnDigits(unionVoters.length)})
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setSelectedWards([])}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-[12px] font-bold transition-all ${
                        selectedWards.length === 0
                          ? 'bg-[#0f766e] border-[#0f766e] text-white'
                          : 'bg-white border-[#cbd5e1] text-[#334e68] hover:bg-[#f0fdfa]'
                      }`}
                    >
                      {selectedWards.length === 0 && <Check className="w-3.5 h-3.5" />}
                      পুরো ইউনিয়ন
                    </button>
                    {wardOptions.map(({ ward, count }) => {
                      const active = selectedWards.includes(ward);
                      return (
                        <button
                          key={ward}
                          type="button"
                          disabled={busy}
                          onClick={() => toggleWard(ward)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[12px] font-bold tabular-nums transition-all ${
                            active
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'bg-white border-[#cbd5e1] text-[#334e68] hover:bg-[#eff6ff]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          ওয়ার্ড {toBnDigits(ward)}
                          <span className={`text-[11px] ${active ? 'text-white/85' : 'text-[#64748b]'}`}>
                            ({toBnDigits(count)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Gender Filter */}
          <div>
            <span className="block text-[12px] font-bold text-[#334e68] mb-1.5">লিঙ্গ ফিল্টার</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'all', label: 'সবাই' },
                  { id: 'Male', label: 'পুরুষ' },
                  { id: 'Female', label: 'মহিলা' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={busy}
                  onClick={() => setGenderFilter(g.id)}
                  className={`py-2 px-2 rounded-xl border text-[12.5px] font-bold transition-all ${
                    genderFilter === g.id
                      ? 'bg-[#0b4a56] border-[#0b4a56] text-white'
                      : 'bg-white border-[#cbd5e1] text-[#334e68] hover:bg-[#f1f5f9]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Part Splitting Option for large unions */}
          {showSplitOption && (
            <div className="rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-3 space-y-2">
              <div className="text-[12px] font-bold text-[#1e40af]">
                বড় তালিকা ({toBnDigits(pageCount)} A4 পেইজ) — ফাইল ভাগ অপশন
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSplitMode('single')}
                  className={`py-1.5 px-2 rounded-lg border text-[12px] font-bold ${
                    splitMode === 'single'
                      ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                      : 'bg-white border-[#bfdbfe] text-[#1e3a8a]'
                  }`}
                >
                  একটি PDF ({toBnDigits(pageCount)} পেইজ)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSplitMode('split60')}
                  className={`py-1.5 px-2 rounded-lg border text-[12px] font-bold ${
                    splitMode === 'split60'
                      ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                      : 'bg-white border-[#bfdbfe] text-[#1e3a8a]'
                  }`}
                >
                  {toBnDigits(Math.ceil(pageCount / 60))}টি আলাদা PDF (৬০ পেইজ/ফাইল)
                </button>
              </div>
            </div>
          )}

          {/* Summary Box */}
          <div className="rounded-2xl bg-[#f4faf7] border border-[#cde5da] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#0e7a5f]/10 text-[#0e7a5f] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#0f241f] tabular-nums">
                  মোট {toBnDigits(selectedVoters.length)} জন ভোটার
                </div>
                <div className="text-[12px] font-semibold text-[#476b5e] tabular-nums">
                  প্রতি A4 পেইজে ৮টি করে মোট {toBnDigits(pageCount)}টি পেইজ
                  {partCount > 1 ? ` · ${toBnDigits(partCount)}টি PDF ফাইল` : ''}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-bold text-[#0f766e] bg-white border border-[#b8dfd3] px-2.5 py-1 rounded-full shrink-0">
              ওয়ার্ড ও ক্রমিক অনুযায়ী
            </span>
          </div>

          {/* Live Progress Bar */}
          {busy && progress && (
            <div className="rounded-xl border border-[#bfdbfe] bg-[#f0f7ff] p-3 space-y-2">
              <div className="flex items-center justify-between text-[12.5px] font-bold text-[#1e3a8a] tabular-nums">
                <span>
                  PDF তৈরি হচ্ছে: পেইজ {toBnDigits(progress.done)} / {toBnDigits(progress.total)}
                </span>
                <span>{toBnDigits(pct)}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#dbeafe] overflow-hidden">
                <div
                  className="h-full bg-[#2563eb] transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-[#f8fafc] border-t border-[#e2e8f0]">
          {busy ? (
            <button
              type="button"
              onClick={handleCancel}
              className="w-full py-2.5 px-4 rounded-xl bg-[#fee2e2] border border-[#fca5a5] text-[#b91c1c] text-[13.5px] font-bold hover:bg-[#fecaca]"
            >
              বাতিল করুন
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={selectedVoters.length === 0}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-white text-[13px] font-bold bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 whitespace-nowrap tabular-nums"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                A4 PDF ({toBnDigits(selectedVoters.length)} জন)
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={selectedVoters.length === 0}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#e6f3ee] border border-[#b8dfd3] text-[#0b4a56] text-[13px] font-bold hover:bg-[#d1e9df] disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                প্রিন্ট
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
