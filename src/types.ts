export type VoterGender = 'Male' | 'Female' | 'Hijra';

export interface VoterRecord {
  id: string;
  seatId: string;
  serial: number;
  voterNo: string;
  name: string;
  father: string;
  mother: string;
  spouse?: string;
  dob: string; // DD/MM/YYYY
  gender: VoterGender;
  profession: string;
  address: string;
  area: string;
  ward: string;
  union: string;
  upazila: string;
  district: string;
  division: string;
  pollingCenter: string;
  postOffice?: string;
  postcode: string;
  booth?: string;
  isCustom?: boolean;
}

export interface SearchFilters {
  division: string;
  district: string;
  seatId: string;
  upazila: string;
  union: string;
  ward: string;
  area: string;
  name: string;
  father: string;
  mother: string;
  dob: string;
  birthYear: string;
  voterNo: string;
  gender: '' | VoterGender;
}

export interface SearchResultItem {
  voter: VoterRecord;
  matchedFields: string[];
  missedFields: string[];
  partial: boolean;
  score: number;
}

export interface SeatOptions {
  upazilas: string[];
  unions: string[];
  wards: string[];
  areas: string[];
}

export interface SlipProfile {
  themeId: 'teal' | 'emerald' | 'slate' | 'maroon';
  electionTitle: string;
  candidateName: string;
  symbolId: string;
  symbolLabel: string;
  customSymbolDataUrl: string;
  photoDataUrl: string;
  customCenter: string;
  boothInfo: string;
  showVoterNo: boolean;
  showDob: boolean;
  showAddress: boolean;
}

export interface NoticeConfig {
  enabled: boolean;
  text: string;
}

export interface AccessKeyRecord {
  code: string;
  durationLabel: string;
  durationMs: number | null; // null = lifetime
  createdAt: number;
  revoked?: boolean;
  boundDeviceId?: string;
  activatedAt?: number;
  expiresAt?: number | null;
  offlineToken?: string;
}

export interface SiteSettings {
  notice: NoticeConfig;
  bkashNumber: string;
  nagadNumber: string;
  whatsappNumber: string;
  accessKeys: AccessKeyRecord[];
}

export const EMPTY_FILTERS: SearchFilters = {
  division: '',
  district: '',
  seatId: '',
  upazila: '',
  union: '',
  ward: '',
  area: '',
  name: '',
  father: '',
  mother: '',
  dob: '',
  birthYear: '',
  voterNo: '',
  gender: '',
};

export const DEFAULT_SLIP_PROFILE: SlipProfile = {
  themeId: 'teal',
  electionTitle: 'ভোটার তথ্য স্লিপ',
  candidateName: '',
  symbolId: 'book',
  symbolLabel: 'বই',
  customSymbolDataUrl: '',
  photoDataUrl: '',
  customCenter: '',
  boothInfo: '',
  showVoterNo: true,
  showDob: true,
  showAddress: true,
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  notice: {
    enabled: false,
    text: '',
  },
  bkashNumber: '01660183306',
  nagadNumber: '01660183306',
  whatsappNumber: '01660183306',
  accessKeys: [],
};
