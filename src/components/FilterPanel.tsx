import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Filter,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { DirectoryData } from '../data/areas';
import type { SearchFilters, SeatOptions, VoterGender } from '../types';
import { toBnDigits } from '../utils/bengali';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

interface FilterPanelProps {
  directory: DirectoryData;
  filters: SearchFilters;
  options: SeatOptions;
  optionsLoading: boolean;
  searching: boolean;
  onDivisionSelect: (division: string) => void;
  onDistrictSelect: (district: string) => void;
  onSeatSelect: (seatId: string) => void;
  onFiltersChange: (next: SearchFilters) => void;
  onSubmitSearch: () => void;
  onResetFilters: () => void;
  onToast: (msg: string) => void;
}

const SELECT_CLS =
  'w-full px-3.5 py-2.5 bg-white text-[14.5px] font-bold text-[#102a43] focus:outline-none focus:bg-[#f8fbff] disabled:bg-[#f4f7fb] disabled:text-[#829ab1] cursor-pointer';

const INPUT_CLS =
  'w-full px-3.5 py-2.5 rounded-[12px] border-[1.5px] border-[#d3dfed] bg-white text-[14px] font-semibold text-[#102a43] placeholder:text-[#8aa0b8] focus:border-[#4f46e5] focus:ring-[3px] focus:ring-[rgba(99,102,241,0.14)] focus:outline-none transition-all';

const GENDER_OPTIONS: Array<{ value: '' | VoterGender; label: string }> = [
  { value: '', label: 'সব' },
  { value: 'Male', label: 'পুরুষ' },
  { value: 'Female', label: 'মহিলা' },
  { value: 'Hijra', label: 'হিজড়া' },
];

export function FilterPanel({
  directory,
  filters,
  options,
  optionsLoading,
  searching,
  onDivisionSelect,
  onDistrictSelect,
  onSeatSelect,
  onFiltersChange,
  onSubmitSearch,
  onResetFilters,
  onToast,
}: FilterPanelProps) {
  const [showMore, setShowMore] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const filteredDistricts = useMemo(() => {
    const list = filters.division
      ? directory.districts.filter((d) => d.division === filters.division)
      : directory.districts;
    return list.map((d) => d.name).sort((a, b) => a.localeCompare(b, 'bn'));
  }, [directory.districts, filters.division]);

  const filteredSeats = useMemo(() => {
    if (!filters.district) return [];
    return directory.seats.filter((s) => s.district === filters.district);
  }, [directory.seats, filters.district]);

  const readySet = useMemo(() => new Set(directory.readyIds), [directory.readyIds]);
  const showSeatSelect = Boolean(filters.district && filteredSeats.length > 1);

  const updateField = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const toggleVoiceSearch = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      onToast('এই ব্রাউজারে ভয়েস সার্চ সমর্থিত নয়।');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'bn-BD';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          updateField('name', transcript.trim());
          onToast(`শোনা হয়েছে: "${transcript.trim()}"`);
        }
      };
      rec.onerror = () => {
        setListening(false);
        onToast('ভয়েস ইনপুট পড়া যায়নি, আবার চেষ্টা করুন।');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const extraActiveCount = [
    filters.ward,
    filters.area,
    filters.mother,
    filters.dob,
    filters.birthYear,
    filters.voterNo,
    filters.gender,
  ].filter(Boolean).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitSearch();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative -mt-[30px] bg-white rounded-[22px] shadow-[0_14px_40px_rgba(11,85,99,0.16)] overflow-hidden"
    >
      <div
        className="h-[5px] w-full"
        style={{ background: 'linear-gradient(90deg, #2563eb, #10b981, #8b5cf6, #d4a62a)' }}
      />
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-5 h-5 text-[#4f46e5] shrink-0" />
          <h2
            className="text-[18px] sm:text-[20px] font-extrabold bg-clip-text text-transparent"
            style={{ backgroundImage: 'linear-gradient(90deg, #2563eb, #7c3aed)' }}
          >
            অনুসন্ধান ফিল্টার প্যানেল
          </h2>
        </div>

        {/* Step 1: Division (exact full-width stacked card) */}
        <div className="border-[1.5px] border-[#dfe8f3] rounded-[16px] overflow-hidden mb-2.5 bg-white shadow-[0_3px_10px_rgba(31,78,145,0.07)]">
          <label
            htmlFor="f_division"
            className="block text-white font-extrabold text-[14px] px-3 py-2"
            style={{ background: 'linear-gradient(90deg, #4f46e5, #2563eb)' }}
          >
            ধাপ ১ : বিভাগ নির্বাচন
          </label>
          <select
            id="f_division"
            value={filters.division}
            onChange={(e) => onDivisionSelect(e.target.value)}
            className={SELECT_CLS}
          >
            <option value="">বিভাগ বেছে নিন</option>
            {directory.divisions.map((div) => (
              <option key={div} value={div}>
                {div}
              </option>
            ))}
          </select>
        </div>

        {/* Step 2: District */}
        <div className="border-[1.5px] border-[#dfe8f3] rounded-[16px] overflow-hidden mb-2.5 bg-white shadow-[0_3px_10px_rgba(5,150,105,0.07)]">
          <label
            htmlFor="f_district"
            className="block text-white font-extrabold text-[14px] px-3 py-2"
            style={{ background: 'linear-gradient(90deg, #059669, #10b981)' }}
          >
            ধাপ ২ : জেলা নির্বাচন
          </label>
          <select
            id="f_district"
            disabled={filteredDistricts.length === 0}
            value={filters.district}
            onChange={(e) => onDistrictSelect(e.target.value)}
            className={SELECT_CLS}
          >
            <option value="">জেলা বেছে নিন</option>
            {filteredDistricts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
        </div>

        {/* Constituency / Seat Select */}
        {showSeatSelect && (
          <div className="border-[1.5px] border-[#dfe8f3] rounded-[16px] overflow-hidden mb-2.5 bg-white shadow-[0_3px_10px_rgba(124,58,237,0.07)]">
            <label
              htmlFor="f_seat"
              className="flex items-center justify-between text-white font-extrabold text-[14px] px-3 py-2"
              style={{ background: 'linear-gradient(90deg, #6366f1, #8b5cf6)' }}
            >
              <span>এলাকা / আসন নির্বাচন</span>
              <span className="text-[11.5px] font-semibold text-white/90 tabular-nums">
                {toBnDigits(filteredSeats.length)}টি
              </span>
            </label>
            <select
              id="f_seat"
              value={filters.seatId}
              onChange={(e) => onSeatSelect(e.target.value)}
              className={SELECT_CLS}
            >
              <option value="">এলাকা / আসন বেছে নিন</option>
              {filteredSeats.map((s) => (
                <option key={s.id} value={s.id}>
                  {readySet.has(s.id) ? `⚡ ${s.label}` : s.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Step 3: Upazila */}
        <div className="border-[1.5px] border-[#dfe8f3] rounded-[16px] overflow-hidden mb-2.5 bg-white shadow-[0_3px_10px_rgba(124,58,237,0.07)]">
          <label
            htmlFor="f_upazila"
            className="flex items-center justify-between text-white font-extrabold text-[14px] px-3 py-2"
            style={{ background: 'linear-gradient(90deg, #7c3aed, #a855f7)' }}
          >
            <span>ধাপ ৩ : উপজেলা</span>
            {optionsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          </label>
          <select
            id="f_upazila"
            disabled={(!filters.district && !filters.seatId) || (optionsLoading && options.upazilas.length === 0)}
            value={filters.upazila}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                upazila: e.target.value,
                union: '',
                ward: '',
                area: '',
              })
            }
            className={SELECT_CLS}
          >
            <option value="">
              {filters.district || filters.seatId
                ? optionsLoading && options.upazilas.length === 0
                  ? 'প্রস্তুত হচ্ছে...'
                  : 'উপজেলা বেছে নিন (সব)'
                : showSeatSelect
                ? 'প্রথমে আসন বেছে নিন'
                : 'প্রথমে জেলা বেছে নিন'}
            </option>
            {options.upazilas.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        {/* Step 4: Union */}
        <div className="border-[1.5px] border-[#dfe8f3] rounded-[16px] overflow-hidden mb-2.5 bg-white shadow-[0_3px_10px_rgba(15,118,110,0.07)]">
          <label
            htmlFor="f_union"
            className="flex items-center justify-between text-white font-extrabold text-[14px] px-3 py-2"
            style={{ background: 'linear-gradient(90deg, #0f766e, #14b8a6)' }}
          >
            <span>ধাপ ৪ : ইউনিয়ন</span>
            {options.unions.length > 0 && (
              <span className="text-[11.5px] font-semibold text-white/90 tabular-nums">
                {toBnDigits(options.unions.length)}টি
              </span>
            )}
          </label>
          <select
            id="f_union"
            disabled={(!filters.district && !filters.seatId) || (optionsLoading && options.unions.length === 0)}
            value={filters.union}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                union: e.target.value,
                ward: '',
                area: '',
              })
            }
            className={SELECT_CLS}
          >
            <option value="">
              {filters.district || filters.seatId
                ? optionsLoading && options.unions.length === 0
                  ? 'প্রস্তুত হচ্ছে...'
                  : filters.upazila
                  ? `${filters.upazila}-এর ইউনিয়ন বেছে নিন (সব)`
                  : 'ইউনিয়ন বেছে নিন (সব)'
                : 'প্রথমে জেলা/আসন বেছে নিন'}
            </option>
            {options.unions.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        {/* Name & Father inputs */}
        <div className="mt-2.5 space-y-1">
          <div>
            <label
              htmlFor="f_name"
              className="flex items-center justify-between font-extrabold text-[13px] text-[#1f2d3d] mb-1 mt-2"
            >
              <span>নাম</span>
              {listening && (
                <span className="text-[11px] font-bold text-[#dc2626] animate-pulse">
                  শোনা হচ্ছে... বাংলায় নাম বলুন
                </span>
              )}
            </label>
            <div className="relative">
              <input
                id="f_name"
                type="text"
                value={filters.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="নাম লিখুন বা মাইকে বলুন (বাংলা / Banglish)"
                className={`${INPUT_CLS} ${
                  speechSupported ? (filters.name ? 'pr-24' : 'pr-12') : filters.name ? 'pr-12' : ''
                }`}
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceSearch}
                  title={listening ? 'থামান' : 'বাংলায় বলুন'}
                  aria-label="ভয়েস সার্চ"
                  className={`absolute top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-[10px] flex items-center justify-center active:scale-95 transition-all ${
                    filters.name ? 'right-[46px]' : 'right-[7px]'
                  } ${
                    listening
                      ? 'bg-[#dc2626] text-white shadow-[0_0_0_4px_rgba(220,38,38,0.22)] animate-pulse'
                      : 'bg-[#e8f6f0] text-[#0e7a5f] hover:bg-[#d3ede2] shadow-[0_2px_0_#b9dfd0]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              {filters.name && (
                <button
                  type="button"
                  onClick={() => updateField('name', '')}
                  aria-label="মুছুন"
                  className="absolute right-[7px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-[10px] bg-[#fde8e8] text-[#dc2626] flex items-center justify-center shadow-[0_2px_0_#f3c0c0] active:scale-95 transition-transform"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="f_father"
              className="block font-extrabold text-[13px] text-[#1f2d3d] mb-1 mt-2.5"
            >
              পিতার নাম
            </label>
            <div className="relative">
              <input
                id="f_father"
                type="text"
                value={filters.father}
                onChange={(e) => updateField('father', e.target.value)}
                placeholder="পিতার নাম"
                className={`${INPUT_CLS} ${filters.father ? 'pr-12' : ''}`}
              />
              {filters.father && (
                <button
                  type="button"
                  onClick={() => updateField('father', '')}
                  aria-label="পিতার নাম মুছুন"
                  className="absolute right-[7px] top-1/2 -translate-y-1/2 w-[34px] h-[34px] rounded-[10px] bg-[#fde8e8] text-[#dc2626] flex items-center justify-center shadow-[0_2px_0_#f3c0c0] active:scale-95 transition-transform"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Extra Filters */}
        <button
          type="button"
          onClick={() => setShowMore((p) => !p)}
          className="mt-3 w-full flex items-center justify-between px-3.5 py-2.5 rounded-[12px] border border-dashed border-[#c2d4e8] bg-[#f8fbff] hover:bg-[#eff5fd] text-[13px] font-bold text-[#1e3a5f] transition-colors"
        >
          <span className="truncate">
            আরও সার্চ অপশন (ওয়ার্ড, এলাকা, জন্ম তারিখ, ভোটার নম্বর, লিঙ্গ)
            {extraActiveCount > 0 ? ` · ${toBnDigits(extraActiveCount)}টি সক্রিয়` : ''}
          </span>
          {showMore ? (
            <ChevronUp className="w-4 h-4 shrink-0 text-[#4f46e5]" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0 text-[#4f46e5]" />
          )}
        </button>

        {showMore && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-3 rounded-[14px] bg-[#f6f9fc] border border-[#dfe8f3]">
            <div>
              <label htmlFor="f_ward" className="block text-[12px] font-bold text-[#334e68] mb-1">
                ওয়ার্ড {options.wards.length > 0 ? `(${toBnDigits(options.wards.length)}টি)` : ''}
              </label>
              <select
                id="f_ward"
                disabled={!filters.district && !filters.seatId}
                value={filters.ward}
                onChange={(e) =>
                  onFiltersChange({
                    ...filters,
                    ward: e.target.value,
                    area: '',
                  })
                }
                className={`${INPUT_CLS} cursor-pointer`}
              >
                <option value="">সব ওয়ার্ড</option>
                {options.wards.map((w) => (
                  <option key={w} value={w}>
                    ওয়ার্ড {toBnDigits(w)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f_area" className="block text-[12px] font-bold text-[#334e68] mb-1">
                ভোটার এলাকা {options.areas.length > 0 ? `(${toBnDigits(options.areas.length)}টি)` : ''}
              </label>
              <select
                id="f_area"
                disabled={(!filters.district && !filters.seatId) || options.areas.length === 0}
                value={filters.area}
                onChange={(e) => updateField('area', e.target.value)}
                className={`${INPUT_CLS} cursor-pointer`}
              >
                <option value="">
                  {options.areas.length === 0
                    ? 'প্রথমে জেলা/এলাকা নির্বাচন করুন'
                    : filters.ward
                    ? `ওয়ার্ড ${toBnDigits(filters.ward)}-এর সব এলাকা`
                    : 'সব এলাকা'}
                </option>
                {options.areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f_mother" className="block text-[12px] font-bold text-[#334e68] mb-1">
                মাতার নাম
              </label>
              <input
                id="f_mother"
                type="text"
                value={filters.mother}
                onChange={(e) => updateField('mother', e.target.value)}
                placeholder="মাতার নাম"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="f_dob" className="block text-[12px] font-bold text-[#334e68] mb-1">
                জন্ম তারিখ
              </label>
              <input
                id="f_dob"
                type="text"
                value={filters.dob}
                onChange={(e) => updateField('dob', e.target.value)}
                placeholder="যেমন: 04/02/1995"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="f_year" className="block text-[12px] font-bold text-[#334e68] mb-1">
                জন্ম সাল
              </label>
              <input
                id="f_year"
                type="text"
                value={filters.birthYear}
                onChange={(e) => updateField('birthYear', e.target.value)}
                placeholder="যেমন: 1995"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="f_voterno" className="block text-[12px] font-bold text-[#334e68] mb-1">
                ভোটার নম্বর / NID
              </label>
              <input
                id="f_voterno"
                type="text"
                value={filters.voterNo}
                onChange={(e) => updateField('voterNo', e.target.value)}
                placeholder="ভোটার নম্বর লিখুন"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <span className="block text-[12px] font-bold text-[#334e68] mb-1">লিঙ্গ</span>
              <div className="grid grid-cols-4 gap-1.5 bg-[#e6eef6] p-1.5 rounded-[12px]">
                {GENDER_OPTIONS.map((opt) => {
                  const active = filters.gender === opt.value;
                  return (
                    <button
                      key={opt.value || 'all'}
                      type="button"
                      onClick={() =>
                        updateField('gender', active && opt.value !== '' ? '' : opt.value)
                      }
                      className={`py-2 px-2 rounded-[9px] text-[13px] font-extrabold transition-all whitespace-nowrap cursor-pointer active:scale-95 ${
                        active
                          ? 'bg-[#0b4a56] text-white shadow-xs'
                          : 'bg-white/70 text-[#486581] hover:text-[#102a43] hover:bg-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Exact Bottom Action Row: Reset + অনুসন্ধান করুন */}
        <div className="flex items-center gap-2.5 mt-4">
          <button
            type="button"
            onClick={onResetFilters}
            className="flex-none inline-flex items-center justify-center gap-1.5 py-3 px-3.5 sm:px-4 min-h-[46px] rounded-[14px] bg-[#f4f6fa] border-2 border-[#dde5f0] text-[#1f2d3d] text-[14px] sm:text-[15px] font-bold hover:bg-[#e9edf5] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="submit"
            disabled={searching}
            className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 py-3 px-4 sm:px-5 min-h-[46px] rounded-[14px] text-white text-[15px] sm:text-[15.5px] font-extrabold shadow-[0_6px_0_#0a8d63,0_10px_18px_rgba(16,185,129,0.28)] active:translate-y-[2px] active:shadow-[0_4px_0_#0a8d63] disabled:opacity-70 transition-all whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #059669, #10b981)' }}
          >
            {searching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                খোঁজা হচ্ছে...
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                অনুসন্ধান করুন
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
