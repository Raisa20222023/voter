import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Lock,
  Megaphone,
  RefreshCw,
  Search,
  Timer,
  UserCircle2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BANGLADESH_DIRECTORY } from './data/areas';
import {
  findFamilyMembers,
  findHouseMembers,
  getCascadingOptions,
  invalidateVoterCaches,
  searchVotersAsync,
} from './data/voterDatabase';
import {
  getTotalUploadedVotersCount,
  getUploadedSeatIds,
  hydrateIdbStore,
} from './data/idbStore';
import {
  syncVoterDataFromCloud,
  type CloudSyncProgress,
} from './data/cloudStore';
import { AccessUnlockModal } from './components/AccessUnlockModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminModal, type AdminTab } from './components/AdminModal';
import { BulkDownloadModal } from './components/BulkDownloadModal';
import { DataLoadBanner, SearchScanLoader } from './components/DataLoadBanner';
import type { SavedLocationTarget } from './components/PdfConverterPanel';
import { FilterPanel } from './components/FilterPanel';
import { FamilyModal } from './components/FamilyModal';
import { LiveClock } from './components/LiveClock';
import { ProcessingOverlay } from './components/ProcessingOverlay';
import { ProfileModal } from './components/ProfileModal';
import { SlipPrintSheet } from './components/SlipPrintSheet';
import { SplashScreen } from './components/SplashScreen';
import { VoterCard } from './components/VoterCard';
import { VoterDetailsModal } from './components/VoterDetailsModal';
import { VoterSlipModal } from './components/VoterSlipModal';
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SLIP_PROFILE,
  EMPTY_FILTERS,
  type SearchFilters,
  type SearchResultItem,
  type SeatOptions,
  type SiteSettings,
  type SlipProfile,
  type VoterRecord,
} from './types';
import { formatCountdownBn, formatVoterCopyText, toBnDigits } from './utils/bengali';
import { downloadSlipPng, downloadSlipsZip } from './utils/exporters';
import {
  ACCESS_STATE_KEY,
  cacheOfflinePublicKey,
  clearPersistedAccessState,
  DEFAULT_ACCESS_STATE,
  getAllExpiredKeys,
  isKeyBlacklistedSync,
  isOfflineTokenFormat,
  markKeyExpired,
  ONLINE_CHECK_INTERVAL_MS,
  persistAccessState,
  verifyOfflineAccessToken,
  type AccessState,
} from './utils/offlineAccess';

const SLIP_PROFILE_KEY = 'sm_voter_slip_profile_v1';
const DEVICE_CODE_KEY = 'sm_voter_device_code_v1';
const SEARCH_COUNT_KEY = 'sm_voter_search_count_v1';
const SITE_SETTINGS_KEY = 'sm_voter_site_settings_v1';
const PAGE_SIZE = 12;
const CLOCK_ROLLBACK_TOLERANCE_MS = 2 * 60 * 1000;

const LEGACY_DEMO_CODES = new Set(['SM-DEMO-2026', 'SM-7DAY-FREE']);
const LEGACY_PHONE_NUMBERS = new Set(['01872335361', '01997966529']);

function getOrCreateDeviceCode(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_CODE_KEY);
    if (existing) return existing;
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    const code = `SM-${rand}-${String(Date.now()).slice(-4)}`;
    window.localStorage.setItem(DEVICE_CODE_KEY, code);
    return code;
  } catch {
    return 'SM-DEV-0001';
  }
}

function loadSlipProfile(): SlipProfile {
  try {
    const raw = window.localStorage.getItem(SLIP_PROFILE_KEY);
    if (!raw) return DEFAULT_SLIP_PROFILE;
    return { ...DEFAULT_SLIP_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SLIP_PROFILE;
  }
}

function loadSiteSettings(): SiteSettings {
  try {
    const raw = window.localStorage.getItem(SITE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    const parsed = JSON.parse(raw);
    const bkash =
      parsed.bkashNumber && !LEGACY_PHONE_NUMBERS.has(String(parsed.bkashNumber).trim())
        ? String(parsed.bkashNumber).trim()
        : DEFAULT_SITE_SETTINGS.bkashNumber;
    const nagad =
      parsed.nagadNumber && !LEGACY_PHONE_NUMBERS.has(String(parsed.nagadNumber).trim())
        ? String(parsed.nagadNumber).trim()
        : DEFAULT_SITE_SETTINGS.nagadNumber;
    const wa =
      parsed.whatsappNumber && !LEGACY_PHONE_NUMBERS.has(String(parsed.whatsappNumber).trim())
        ? String(parsed.whatsappNumber).trim()
        : DEFAULT_SITE_SETTINGS.whatsappNumber;
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
      bkashNumber: bkash,
      nagadNumber: nagad,
      whatsappNumber: wa,
      notice: { ...DEFAULT_SITE_SETTINGS.notice, ...(parsed.notice || {}) },
      accessKeys: Array.isArray(parsed.accessKeys)
        ? parsed.accessKeys.filter(
            (k: { code?: string }) => !LEGACY_DEMO_CODES.has(String(k?.code || '').toUpperCase())
          )
        : [],
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

function loadAccessState(): AccessState {
  try {
    const raw = window.localStorage.getItem(ACCESS_STATE_KEY);
    if (!raw) return DEFAULT_ACCESS_STATE;
    const parsed = JSON.parse(raw) as Partial<AccessState>;
    const code = String(parsed.savedCode || '').trim().toUpperCase();
    // Strip removed demo/default keys or already-expired blacklisted keys immediately
    if (!code || LEGACY_DEMO_CODES.has(code) || isKeyBlacklistedSync(code)) {
      clearPersistedAccessState();
      return DEFAULT_ACCESS_STATE;
    }

    const now = Date.now();
    const lastSeen =
      typeof parsed.lastSeenWallTs === 'number' && Number.isFinite(parsed.lastSeenWallTs)
        ? parsed.lastSeenWallTs
        : 0;
    const durationMs =
      parsed.durationMs === null
        ? null
        : typeof parsed.durationMs === 'number' && Number.isFinite(parsed.durationMs)
        ? parsed.durationMs
        : parsed.expiresAt && parsed.activatedAt
        ? Math.max(0, parsed.expiresAt - parsed.activatedAt)
        : null;
    const elapsedMs =
      typeof parsed.elapsedMs === 'number' && Number.isFinite(parsed.elapsedMs) && parsed.elapsedMs >= 0
        ? parsed.elapsedMs
        : 0;
    const expiresAt =
      parsed.expiresAt === null || parsed.expiresAt === undefined
        ? null
        : Number.isFinite(parsed.expiresAt)
        ? parsed.expiresAt
        : null;

    // Detect device clock rolled backward significantly while offline/closed
    if (lastSeen > 0 && now + CLOCK_ROLLBACK_TOLERANCE_MS < lastSeen) {
      clearPersistedAccessState();
      return DEFAULT_ACCESS_STATE;
    }

    const effectiveNow = Math.max(now, lastSeen);
    // Expired by wall clock OR by cumulative monotonic runtime
    if (
      (expiresAt !== null && effectiveNow >= expiresAt) ||
      (durationMs !== null && elapsedMs >= durationMs)
    ) {
      markKeyExpired(code);
      clearPersistedAccessState();
      return DEFAULT_ACCESS_STATE;
    }

    const lastOnlineVerifyTs =
      typeof parsed.lastOnlineVerifyTs === 'number' &&
      Number.isFinite(parsed.lastOnlineVerifyTs) &&
      parsed.lastOnlineVerifyTs > 0
        ? parsed.lastOnlineVerifyTs
        : typeof parsed.activatedAt === 'number' && Number.isFinite(parsed.activatedAt)
        ? parsed.activatedAt
        : Math.max(now, lastSeen);
    const elapsedSinceVerifyMs =
      typeof parsed.elapsedSinceVerifyMs === 'number' &&
      Number.isFinite(parsed.elapsedSinceVerifyMs) &&
      parsed.elapsedSinceVerifyMs >= 0
        ? parsed.elapsedSinceVerifyMs
        : 0;

    return {
      unlocked: Boolean(parsed.unlocked),
      savedCode: code,
      durationLabel: typeof parsed.durationLabel === 'string' ? parsed.durationLabel : '',
      durationMs,
      expiresAt,
      activatedAt:
        typeof parsed.activatedAt === 'number' && Number.isFinite(parsed.activatedAt)
          ? parsed.activatedAt
          : null,
      elapsedMs,
      lastSeenWallTs: Math.max(now, lastSeen),
      lastOnlineVerifyTs,
      elapsedSinceVerifyMs,
      isOfflineToken: Boolean(parsed.isOfflineToken),
    };
  } catch {
    return DEFAULT_ACCESS_STATE;
  }
}

function loadSearchCount(): number {
  try {
    return Number(window.localStorage.getItem(SEARCH_COUNT_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

function getInitialFilters(): SearchFilters {
  const defaultSeat =
    BANGLADESH_DIRECTORY.seats.find((s) => s.district === 'ঢাকা') ||
    BANGLADESH_DIRECTORY.seats[0];
  if (!defaultSeat) return EMPTY_FILTERS;
  return {
    ...EMPTY_FILTERS,
    division: defaultSeat.division,
    district: defaultSeat.district,
    seatId: defaultSeat.id,
  };
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [filters, setFilters] = useState<SearchFilters>(() => getInitialFilters());
  const [options, setOptions] = useState<SeatOptions>({
    upazilas: [],
    unions: [],
    wards: [],
    areas: [],
  });
  const [optionsLoading, setOptionsLoading] = useState(false);

  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isPartial, setIsPartial] = useState(false);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [hydratingLocal, setHydratingLocal] = useState(true);
  const [cloudProgress, setCloudProgress] = useState<CloudSyncProgress | null>(null);

  const [slipProfile, setSlipProfile] = useState<SlipProfile>(() => loadSlipProfile());
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => loadSiteSettings());
  const [accessState, setAccessState] = useState<AccessState>(() => loadAccessState());
  const [deviceCode] = useState<string>(() => getOrCreateDeviceCode());
  const [searchCount, setSearchCount] = useState<number>(() => loadSearchCount());
  const [customCount, setCustomCount] = useState<number>(0);

  const effectiveDirectory = useMemo(() => {
    const uploadedSeatIds = getUploadedSeatIds();
    if (uploadedSeatIds.length === 0) return BANGLADESH_DIRECTORY;
    return {
      ...BANGLADESH_DIRECTORY,
      readyIds: [...new Set([...BANGLADESH_DIRECTORY.readyIds, ...uploadedSeatIds])],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customCount]);

  const [profileOpen, setProfileOpen] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockTargetName, setUnlockTargetName] = useState<string | undefined>(undefined);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminToken, setAdminToken] = useState('');
  const [adminTab, setAdminTab] = useState<AdminTab>('upload');
  const [restartingMsg, setRestartingMsg] = useState('');

  const [familyTarget, setFamilyTarget] = useState<VoterRecord | null>(null);
  const [familyMode, setFamilyMode] = useState<'family' | 'house'>('family');
  const [detailsVoter, setDetailsVoter] = useState<VoterRecord | null>(null);
  const [slipVoter, setSlipVoter] = useState<VoterRecord | null>(null);
  const [printVoters, setPrintVoters] = useState<VoterRecord[] | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [batchBusy, setBatchBusy] = useState<'zip' | null>(null);

  const [toast, setToast] = useState('');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [remainingMs, setRemainingMs] = useState<number | null>(() => {
    if (!accessState.unlocked || accessState.expiresAt === null) return null;
    const wallRem = accessState.expiresAt - Math.max(Date.now(), accessState.lastSeenWallTs || 0);
    const durRem =
      accessState.durationMs !== null
        ? accessState.durationMs - (accessState.elapsedMs || 0)
        : wallRem;
    return Math.max(0, Math.min(wallRem, durRem));
  });
  const toastTimerRef = useRef<number | null>(null);
  const adminTapRef = useRef<{ count: number; lastTs: number }>({ count: 0, lastTs: 0 });
  const restartingRef = useRef(false);
  const serverOffsetRef = useRef<number>(0);
  const expiryMonoRef = useRef<number | null>(
    accessState.unlocked && accessState.expiresAt !== null
      ? performance.now() +
          Math.max(
            0,
            Math.min(
              accessState.expiresAt - Math.max(Date.now(), accessState.lastSeenWallTs || 0),
              accessState.durationMs !== null
                ? accessState.durationMs - (accessState.elapsedMs || 0)
                : Number.POSITIVE_INFINITY
            )
          )
      : null
  );
  const lastTickMonoRef = useRef<number>(performance.now());
  const elapsedRef = useRef<number>(accessState.elapsedMs || 0);
  const lastSeenWallRef = useRef<number>(accessState.lastSeenWallTs || Date.now());
  const lastOnlineVerifyRef = useRef<number>(
    accessState.lastOnlineVerifyTs || accessState.activatedAt || Date.now()
  );
  const elapsedSinceVerifyRef = useRef<number>(accessState.elapsedSinceVerifyMs || 0);
  const persistCounterRef = useRef<number>(0);
  const verifyInFlightRef = useRef(false);
  const lastVerifyTsRef = useRef(0);
  const activeCodeRef = useRef<string>(accessState.unlocked ? accessState.savedCode : '');
  const manualVerifyFnRef = useRef<(() => Promise<boolean>) | null>(null);
  const searchSeqRef = useRef<number>(0);
  const searchTimerRef = useRef<number | null>(null);

  const [nextOnlineVerifyMs, setNextOnlineVerifyMs] = useState<number | null>(() => {
    if (!accessState.unlocked) return null;
    const base = accessState.lastOnlineVerifyTs || accessState.activatedAt || Date.now();
    const wallLeft = ONLINE_CHECK_INTERVAL_MS - Math.max(0, Math.max(Date.now(), accessState.lastSeenWallTs || 0) - base);
    const monoLeft = ONLINE_CHECK_INTERVAL_MS - (accessState.elapsedSinceVerifyMs || 0);
    return Math.max(0, Math.min(wallLeft, monoLeft));
  });
  const [onlineGateChecking, setOnlineGateChecking] = useState(false);
  const [onlineGateError, setOnlineGateError] = useState('');

  const isLocked = !accessState.unlocked;
  const needsOnlineCheck =
    accessState.unlocked && nextOnlineVerifyMs !== null && nextOnlineVerifyMs <= 0;
  const isExpiringSoon =
    accessState.unlocked &&
    accessState.expiresAt !== null &&
    remainingMs !== null &&
    remainingMs <= 5 * 60 * 1000;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const syncServerAnchor = useCallback(
    (
      serverTime: number | undefined,
      expiresAt: number | null,
      durationMs?: number | null,
      elapsedMsOverride?: number
    ) => {
      if (typeof serverTime === 'number' && Number.isFinite(serverTime)) {
        serverOffsetRef.current = serverTime - Date.now();
        lastSeenWallRef.current = Math.max(lastSeenWallRef.current, serverTime);
      }
      if (typeof elapsedMsOverride === 'number' && Number.isFinite(elapsedMsOverride)) {
        elapsedRef.current = Math.max(0, elapsedMsOverride);
      }
      lastTickMonoRef.current = performance.now();
      if (expiresAt === null) {
        expiryMonoRef.current = null;
        setRemainingMs(null);
        return;
      }
      const serverNow = Math.max(Date.now() + serverOffsetRef.current, lastSeenWallRef.current);
      const wallRem = Math.max(0, expiresAt - serverNow);
      const durRem =
        durationMs !== undefined && durationMs !== null
          ? Math.max(0, durationMs - elapsedRef.current)
          : wallRem;
      const rem = Math.min(wallRem, durRem);
      expiryMonoRef.current = performance.now() + rem;
      setRemainingMs(rem);
    },
    []
  );

  const computeRemainingMs = useCallback(
    (expiresAt: number | null, durationMs: number | null, monoNow: number, wallNow: number): number | null => {
      if (expiresAt === null) return null;
      const effectiveWall = Math.max(wallNow, lastSeenWallRef.current);
      const wallRem = expiresAt - effectiveWall;
      const monoRem = expiryMonoRef.current !== null ? expiryMonoRef.current - monoNow : wallRem;
      const durRem = durationMs !== null ? durationMs - elapsedRef.current : wallRem;
      return Math.max(0, Math.min(wallRem, monoRem, durRem));
    },
    []
  );

  const triggerAutoRestart = useCallback(
    (reasonMsg: string, blacklistCode?: string) => {
      if (restartingRef.current) return;
      restartingRef.current = true;
      activeCodeRef.current = '';
      expiryMonoRef.current = null;
      setRemainingMs(0);
      if (blacklistCode) {
        markKeyExpired(blacklistCode);
      }
      clearPersistedAccessState();
      setAccessState(DEFAULT_ACCESS_STATE);
      setRestartingMsg(reasonMsg);
      window.setTimeout(() => {
        window.location.reload();
      }, 1200);
    },
    []
  );

  const handleHeaderBadgeTap = () => {
    const now = Date.now();
    if (now - adminTapRef.current.lastTs > 2200) {
      adminTapRef.current = { count: 1, lastTs: now };
    } else {
      adminTapRef.current = { count: adminTapRef.current.count + 1, lastTs: now };
    }
    if (adminTapRef.current.count >= 5) {
      adminTapRef.current = { count: 0, lastTs: 0 };
      setAdminTab('upload');
      setAdminLoginOpen(true);
    }
  };

  // Hydrate persistent IndexedDB uploaded voters and check expired key blacklist
  useEffect(() => {
    let active = true;
    void hydrateIdbStore()
      .then(async () => {
        if (!active) return;
        invalidateVoterCaches();
        startTransition(() => {
          setCustomCount(getTotalUploadedVotersCount());
        });
        setHydratingLocal(false);
        if (accessState.unlocked && accessState.savedCode) {
          const expiredSet = await getAllExpiredKeys();
          if (expiredSet.has(accessState.savedCode.toUpperCase())) {
            triggerAutoRestart(
              'এই এক্সেস কি-টির মেয়াদ শেষ হয়ে গেছে। অটো লগআউট ও রিস্টার্ট হচ্ছে — নতুন কি দিয়ে প্রবেশ করুন।',
              accessState.savedCode
            );
            return;
          }
        }
      })
      .catch(() => {
        if (active) setHydratingLocal(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Download voter batches only for an unlocked device or a logged-in admin (the server enforces this too)
  useEffect(() => {
    if (hydratingLocal || (!accessState.unlocked && !adminToken)) return;
    let active = true;
    const runCloudVoterSync = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const res = await syncVoterDataFromCloud({
          access: accessState.unlocked
            ? { code: accessState.savedCode, deviceCode }
            : undefined,
          adminToken,
          onProgress: (p) => {
            if (!active) return;
            setCloudProgress(p);
          },
          onBatchReady: () => {
            if (!active) return;
            invalidateVoterCaches();
            startTransition(() => {
              setCustomCount(getTotalUploadedVotersCount());
            });
          },
        });
        if (!active) return;
        if (res.downloadedBatches > 0 || res.removedBatches > 0 || res.geoAdded > 0) {
          invalidateVoterCaches();
          startTransition(() => {
            setCustomCount(getTotalUploadedVotersCount());
          });
        }
      } catch {
        // Offline or unreachable Firestore keeps local IndexedDB cache intact
      } finally {
        if (active) {
          window.setTimeout(() => {
            if (active) setCloudProgress(null);
          }, 260);
        }
      }
    };

    void runCloudVoterSync();
    const handleReconnectSync = () => {
      void runCloudVoterSync();
    };
    window.addEventListener('online', handleReconnectSync);
    return () => {
      active = false;
      setCloudProgress(null);
      window.removeEventListener('online', handleReconnectSync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydratingLocal, accessState.unlocked, accessState.savedCode, adminToken]);

  // Track online/offline connectivity status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch public site settings (notice, bKash, Nagad, WhatsApp, offlinePublicKey, serverTime) from server + Firestore fallback
  useEffect(() => {
    let active = true;

    const applySettingsPatch = (patch: {
      notice?: { enabled: boolean; text: string };
      bkashNumber?: string;
      nagadNumber?: string;
      whatsappNumber?: string;
    }) => {
      setSiteSettings((prev) => {
        const next: SiteSettings = {
          ...prev,
          notice: patch.notice || prev.notice,
          bkashNumber: patch.bkashNumber || prev.bkashNumber,
          nagadNumber: patch.nagadNumber || prev.nagadNumber,
          whatsappNumber: patch.whatsappNumber || prev.whatsappNumber,
        };
        try {
          window.localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    };

    void fetch('/api/public/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            notice?: { enabled: boolean; text: string };
            bkashNumber?: string;
            nagadNumber?: string;
            whatsappNumber?: string;
            offlinePublicKey?: JsonWebKey | null;
            offlinePublicKeys?: JsonWebKey[];
            serverTime?: number;
          } | null
        ) => {
          if (!active || !data) return;
          if (data.offlinePublicKey) {
            cacheOfflinePublicKey(data.offlinePublicKey);
          }
          if (Array.isArray(data.offlinePublicKeys)) {
            for (const k of data.offlinePublicKeys) {
              if (k && k.kty) cacheOfflinePublicKey(k);
            }
          }
          if (typeof data.serverTime === 'number' && Number.isFinite(data.serverTime)) {
            syncServerAnchor(
              data.serverTime,
              accessState.unlocked ? accessState.expiresAt : null,
              accessState.unlocked ? accessState.durationMs : null
            );
          }
          applySettingsPatch(data);
        }
      )
      .catch(() => {
        // Offline fallback keeps cached settings and cached offline public key
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live 1-second offline+online countdown timer, 12-hour mandatory internet check, clock-rollback guard & auto-logout
  useEffect(() => {
    if (!accessState.unlocked) {
      setRemainingMs(null);
      setNextOnlineVerifyMs(null);
      return;
    }
    const expiresAt = accessState.expiresAt;
    const durationMs = accessState.durationMs;
    const activeCode = accessState.savedCode;
    activeCodeRef.current = activeCode;
    lastTickMonoRef.current = performance.now();

    const persistSnapshot = () => {
      if (restartingRef.current || activeCodeRef.current !== activeCode) return;
      persistAccessState({
        ...accessState,
        elapsedMs: Math.round(elapsedRef.current),
        lastSeenWallTs: lastSeenWallRef.current,
        lastOnlineVerifyTs: lastOnlineVerifyRef.current,
        elapsedSinceVerifyMs: Math.round(elapsedSinceVerifyRef.current),
      });
    };

    const tick = () => {
      const monoNow = performance.now();
      const deltaMono = Math.max(0, monoNow - lastTickMonoRef.current);
      lastTickMonoRef.current = monoNow;
      elapsedRef.current += deltaMono;
      elapsedSinceVerifyRef.current += deltaMono;

      const wallNow = Date.now() + serverOffsetRef.current;
      // If device clock is rolled back > 2 minutes while offline or online, force auto-logout immediately
      if (lastSeenWallRef.current > 0 && wallNow + CLOCK_ROLLBACK_TOLERANCE_MS < lastSeenWallRef.current) {
        triggerAutoRestart(
          'ডিভাইসের ঘড়ির সময় পরিবর্তন করা হয়েছে। নিরাপত্তা কারণে অটো লগআউট ও রিস্টার্ট হচ্ছে — নতুন কি দিয়ে প্রবেশ করুন।'
        );
        return;
      }
      lastSeenWallRef.current = Math.max(lastSeenWallRef.current, wallNow);

      // Update mandatory 12-hour internet check countdown (applies to both timed & lifetime keys)
      const wallSinceVerify = Math.max(0, lastSeenWallRef.current - lastOnlineVerifyRef.current);
      const nextVerifyRem = Math.max(
        0,
        Math.min(
          ONLINE_CHECK_INTERVAL_MS - wallSinceVerify,
          ONLINE_CHECK_INTERVAL_MS - elapsedSinceVerifyRef.current
        )
      );
      setNextOnlineVerifyMs(nextVerifyRem);

      if (expiresAt !== null) {
        const rem = computeRemainingMs(expiresAt, durationMs, monoNow, wallNow);
        setRemainingMs(rem);
        if (rem !== null && rem <= 0) {
          triggerAutoRestart(
            'আপনার এক্সেস কি-এর মেয়াদ শেষ হয়েছে। অটো লগআউট ও রিস্টার্ট হচ্ছে — পরবর্তীতে ব্যবহার করতে নতুন কি দিন।',
            activeCode
          );
          return;
        }
      } else {
        setRemainingMs(null);
      }

      persistCounterRef.current += 1;
      if (persistCounterRef.current % 5 === 0) {
        persistSnapshot();
      }
    };

    if (expiresAt !== null && expiryMonoRef.current === null) {
      const wallNow = Math.max(Date.now() + serverOffsetRef.current, lastSeenWallRef.current);
      const initialRem = computeRemainingMs(expiresAt, durationMs, performance.now(), wallNow) ?? 0;
      expiryMonoRef.current = performance.now() + initialRem;
    }

    tick();
    const initialRem =
      expiresAt !== null
        ? computeRemainingMs(expiresAt, durationMs, performance.now(), Date.now() + serverOffsetRef.current) ?? 0
        : null;
    const timeoutId =
      initialRem !== null && initialRem <= 2147483647
        ? window.setTimeout(tick, initialRem + 150)
        : null;
    const intervalId = window.setInterval(tick, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') persistSnapshot();
      else tick();
    };
    window.addEventListener('focus', tick);
    window.addEventListener('pagehide', persistSnapshot);
    window.addEventListener('beforeunload', persistSnapshot);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      persistSnapshot();
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', tick);
      window.removeEventListener('pagehide', persistSnapshot);
      window.removeEventListener('beforeunload', persistSnapshot);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [accessState, computeRemainingMs, triggerAutoRestart]);

  // Real-time SSE stream for instant restart when admin deletes/revokes a key + 30s fallback verify
  useEffect(() => {
    if (!accessState.unlocked || !accessState.savedCode) {
      manualVerifyFnRef.current = null;
      return;
    }

    const activeCode = accessState.savedCode;
    let disposed = false;
    let es: EventSource | null = null;

    const verifyNow = async (force = false): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
      if (verifyInFlightRef.current) return false;
      const now = Date.now();
      if (!force && now - lastVerifyTsRef.current < 8000) return false;
      verifyInFlightRef.current = true;
      lastVerifyTsRef.current = now;

      try {
        const r = await fetch('/api/access/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: activeCode, deviceCode }),
        });
        if (!r.ok) return false;
        const data = (await r.json().catch(() => null)) as {
          valid?: boolean;
          reason?: string;
          expiresAt?: number | null;
          durationLabel?: string;
          durationMs?: number | null;
          activatedAt?: number | null;
          serverTime?: number;
        } | null;
        if (disposed || !data) return false;
        if (!data.valid) {
          const msg =
            data.reason === 'expired'
              ? 'আপনার এক্সেস কি-এর মেয়াদ শেষ হয়েছে। অটো লগআউট ও রিস্টার্ট হচ্ছে — পরবর্তীতে ব্যবহার করতে নতুন কি দিন।'
              : 'অ্যাডমিন আপনার এক্সেস কি বাতিল বা মুছে ফেলেছেন। অ্যাপ রিস্টার্ট হচ্ছে — নতুন কি দিয়ে প্রবেশ করুন।';
          triggerAutoRestart(msg, activeCode);
          return false;
        }

        // Successful online verification resets the 12-hour mandatory internet check timer!
        const verifiedNow = data.serverTime || Date.now();
        lastOnlineVerifyRef.current = verifiedNow;
        elapsedSinceVerifyRef.current = 0;
        setNextOnlineVerifyMs(ONLINE_CHECK_INTERVAL_MS);
        setOnlineGateError('');

        const serverHasExpiry = data.expiresAt !== undefined && data.expiresAt !== null;
        const nextExpires = serverHasExpiry ? data.expiresAt! : accessState.expiresAt;
        const nextDurationMs =
          data.durationMs !== undefined ? data.durationMs : accessState.durationMs;
        syncServerAnchor(verifiedNow, nextExpires, nextDurationMs);

        const next: AccessState = {
          ...accessState,
          expiresAt: nextExpires,
          durationMs: nextDurationMs,
          durationLabel: data.durationLabel || accessState.durationLabel,
          activatedAt: data.activatedAt ?? accessState.activatedAt,
          elapsedMs: Math.round(elapsedRef.current),
          lastSeenWallTs: Math.max(lastSeenWallRef.current, verifiedNow),
          lastOnlineVerifyTs: verifiedNow,
          elapsedSinceVerifyMs: 0,
        };
        persistAccessState(next);
        if (
          nextExpires !== accessState.expiresAt ||
          nextDurationMs !== accessState.durationMs ||
          (data.durationLabel && data.durationLabel !== accessState.durationLabel) ||
          (data.activatedAt !== null &&
            data.activatedAt !== undefined &&
            data.activatedAt !== accessState.activatedAt)
        ) {
          setAccessState(next);
        }
        return true;
      } catch {
        return false;
      } finally {
        verifyInFlightRef.current = false;
      }
    };

    manualVerifyFnRef.current = () => verifyNow(true);

    const openEventStream = () => {
      if (disposed || typeof EventSource === 'undefined') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (es) {
        es.close();
        es = null;
      }
      const qs = `code=${encodeURIComponent(activeCode)}&deviceCode=${encodeURIComponent(deviceCode)}`;
      es = new EventSource(`/api/access/events?${qs}`);
      es.onmessage = (evt) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(evt.data) as { type?: string; reason?: string; serverTime?: number };
          if (msg.type === 'revoked') {
            const text =
              msg.reason === 'expired'
                ? 'আপনার এক্সেস কি-এর মেয়াদ শেষ হয়েছে। অটো লগআউট ও রিস্টার্ট হচ্ছে — পরবর্তীতে ব্যবহার করতে নতুন কি দিন।'
                : 'অ্যাডমিন আপনার এক্সেস কি বাতিল বা মুছে ফেলেছেন। অ্যাপ সাথে সাথে রিস্টার্ট হচ্ছে — নতুন কি দিয়ে প্রবেশ করুন।';
            triggerAutoRestart(text, activeCode);
          } else if (msg.type === 'ok' && msg.serverTime) {
            lastOnlineVerifyRef.current = msg.serverTime;
            elapsedSinceVerifyRef.current = 0;
            setNextOnlineVerifyMs(ONLINE_CHECK_INTERVAL_MS);
            setOnlineGateError('');
          }
        } catch {
          // ignore malformed SSE packet
        }
      };
    };

    const handleOnlineVerify = () => {
      void verifyNow(true);
      openEventStream();
    };
    const handleFocusVerify = () => void verifyNow(false);
    const handleVisibilityVerify = () => {
      if (document.visibilityState === 'visible') {
        void verifyNow(false);
        if (!es || es.readyState === EventSource.CLOSED) openEventStream();
      }
    };

    void verifyNow(true);
    openEventStream();
    const intervalId = window.setInterval(() => void verifyNow(true), 30000);
    window.addEventListener('online', handleOnlineVerify);
    window.addEventListener('focus', handleFocusVerify);
    document.addEventListener('visibilitychange', handleVisibilityVerify);

    return () => {
      disposed = true;
      manualVerifyFnRef.current = null;
      if (es) es.close();
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnlineVerify);
      window.removeEventListener('focus', handleFocusVerify);
      document.removeEventListener('visibilitychange', handleVisibilityVerify);
    };
  }, [accessState, deviceCode, syncServerAnchor, triggerAutoRestart]);

  const handleProfileChange = useCallback((next: SlipProfile) => {
    setSlipProfile(next);
    try {
      window.localStorage.setItem(SLIP_PROFILE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const handleSaveSiteSettings = useCallback((next: SiteSettings) => {
    setSiteSettings(next);
    try {
      window.localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const saveAccessState = useCallback((next: AccessState) => {
    activeCodeRef.current = next.unlocked ? next.savedCode : '';
    setAccessState(next);
    persistAccessState(next);
  }, []);

  const handleActivateKey = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = rawCode.trim();
      if (!trimmed) {
        return { ok: false, error: 'অনুগ্রহ করে এক্সেস কি লিখুন।' };
      }

      // 1) Signed offline+online device-locked token (SMOFF.<payload>.<sig>)
      if (isOfflineTokenFormat(trimmed)) {
        const verified = await verifyOfflineAccessToken(trimmed, deviceCode);
        if (!verified.ok) {
          return { ok: false, error: verified.error };
        }
        const { c: code, m: durationMs, l: durationLabel } = verified.payload;
        const now = Date.now() + serverOffsetRef.current;
        const expiresAt = durationMs !== null ? now + durationMs : null;
        elapsedRef.current = 0;
        lastSeenWallRef.current = now;
        lastOnlineVerifyRef.current = now;
        elapsedSinceVerifyRef.current = 0;
        lastTickMonoRef.current = performance.now();
        syncServerAnchor(now, expiresAt, durationMs, 0);
        setNextOnlineVerifyMs(ONLINE_CHECK_INTERVAL_MS);
        setOnlineGateError('');
        lastVerifyTsRef.current = Date.now();
        saveAccessState({
          unlocked: true,
          savedCode: code,
          durationLabel,
          durationMs,
          expiresAt,
          activatedAt: now,
          elapsedMs: 0,
          lastSeenWallTs: now,
          lastOnlineVerifyTs: now,
          elapsedSinceVerifyMs: 0,
          isOfflineToken: true,
        });

        // Best-effort server sync if internet is available so admin dashboard marks the key used
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          void fetch('/api/access/activate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, deviceCode }),
          })
            .then(async (r) => {
              if (r.status === 403 || r.status === 404) {
                triggerAutoRestart(
                  'এই এক্সেস কি আর সক্রিয় নেই বা মেয়াদ শেষ হয়েছে। অটো লগআউট হচ্ছে।',
                  code
                );
                return;
              }
              if (!r.ok) return;
              const data = (await r.json().catch(() => null)) as {
                ok?: boolean;
                expiresAt?: number | null;
                activatedAt?: number;
                serverTime?: number;
              } | null;
              if (data?.ok) {
                syncServerAnchor(data.serverTime, data.expiresAt ?? expiresAt, durationMs, 0);
              }
            })
            .catch(() => {});
        }
        return { ok: true };
      }

      // 2) Standard short single-device key (requires internet on initial activation)
      const normalized = trimmed.toUpperCase();
      const expiredSet = await getAllExpiredKeys();
      if (expiredSet.has(normalized)) {
        return {
          ok: false,
          error: 'এই এক্সেস কি-টির মেয়াদ শেষ হয়ে গেছে। পরবর্তীতে আর ব্যবহার করা যাবে না।',
        };
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error:
            'সাধারণ কি প্রথমবার চালু করতে ইন্টারনেট সংযোগ প্রয়োজন। অথবা অ্যাডমিনের কাছ থেকে এই ডিভাইসের অফলাইন কি (SMOFF...) নিন।',
        };
      }

      try {
        const res = await fetch('/api/access/activate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: normalized, deviceCode }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          durationLabel?: string;
          durationMs?: number | null;
          activatedAt?: number;
          expiresAt?: number | null;
          serverTime?: number;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          if (res.status === 403 && data.error?.includes('মেয়াদ শেষ')) {
            markKeyExpired(normalized);
          }
          return { ok: false, error: data.error || 'এক্সেস কি সঠিক নয়।' };
        }
        const serverNow = data.serverTime || Date.now();
        const nextExpires = data.expiresAt ?? null;
        const nextDurationMs =
          data.durationMs !== undefined
            ? data.durationMs
            : nextExpires !== null && data.activatedAt
            ? Math.max(0, nextExpires - data.activatedAt)
            : nextExpires !== null
            ? Math.max(0, nextExpires - serverNow)
            : null;
        elapsedRef.current = 0;
        lastSeenWallRef.current = serverNow;
        lastOnlineVerifyRef.current = serverNow;
        elapsedSinceVerifyRef.current = 0;
        lastTickMonoRef.current = performance.now();
        syncServerAnchor(serverNow, nextExpires, nextDurationMs, 0);
        setNextOnlineVerifyMs(ONLINE_CHECK_INTERVAL_MS);
        setOnlineGateError('');
        lastVerifyTsRef.current = Date.now();
        saveAccessState({
          unlocked: true,
          savedCode: (data.code || normalized).toUpperCase(),
          durationLabel: data.durationLabel || '',
          durationMs: nextDurationMs,
          expiresAt: nextExpires,
          activatedAt: data.activatedAt || serverNow,
          elapsedMs: 0,
          lastSeenWallTs: serverNow,
          lastOnlineVerifyTs: serverNow,
          elapsedSinceVerifyMs: 0,
          isOfflineToken: false,
        });
        return { ok: true };
      } catch {
        return {
          ok: false,
          error:
            'ইন্টারনেট সংযোগ পাওয়া যায়নি। সাধারণ কি চালু করতে ইন্টারনেট চালু করুন অথবা অফলাইন কি ব্যবহার করুন।',
        };
      }
    },
    [deviceCode, saveAccessState, syncServerAnchor, triggerAutoRestart]
  );

  const handleCloseAdmin = useCallback(() => {
    const tok = adminToken;
    setAdminOpen(false);
    setAdminToken('');
    if (tok) {
      void fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}` },
      }).catch(() => {});
    }
  }, [adminToken]);

  const openUnlockModal = useCallback((voterName?: string) => {
    setUnlockTargetName(voterName);
    setUnlockModalOpen(true);
  }, []);

  const runSearch = useCallback(
    async (targetFilters: SearchFilters, incrementCounter = false) => {
      if (!targetFilters.seatId) {
        showToast('অনুসন্ধানের আগে জেলা ও এলাকা নির্বাচন করুন।');
        return;
      }

      const seq = ++searchSeqRef.current;
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
      searchTimerRef.current = window.setTimeout(() => {
        if (seq === searchSeqRef.current) {
          setSearching(true);
        }
      }, 65);

      try {
        const out = await searchVotersAsync(
          targetFilters,
          () => seq !== searchSeqRef.current
        );
        if (seq !== searchSeqRef.current || out.cancelled) return;

        if (searchTimerRef.current !== null) {
          window.clearTimeout(searchTimerRef.current);
          searchTimerRef.current = null;
        }

        startTransition(() => {
          setResults(out.results);
          setTotal(out.total);
          setIsPartial(out.isPartial);
          setDurationMs(out.durationMs);
          setPage(1);
          setHasSearched(true);
          setSearching(false);
        });

        if (incrementCounter) {
          setSearchCount((prev) => {
            const next = prev + 1;
            try {
              window.localStorage.setItem(SEARCH_COUNT_KEY, String(next));
            } catch {
              // ignore
            }
            return next;
          });
        }
      } catch {
        if (seq === searchSeqRef.current) {
          if (searchTimerRef.current !== null) {
            window.clearTimeout(searchTimerRef.current);
            searchTimerRef.current = null;
          }
          setSearching(false);
        }
      }
    },
    [showToast]
  );

  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!filters.district && !filters.seatId) {
      setOptions({ upazilas: [], unions: [], wards: [], areas: [] });
      return;
    }
    setOptionsLoading(true);
    const nextOpts = getCascadingOptions(
      filters.district,
      filters.seatId,
      filters.upazila,
      filters.union,
      filters.ward
    );
    startTransition(() => {
      setOptions(nextOpts);
      setOptionsLoading(false);
    });
    void runSearch(filters, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filters.district,
    filters.seatId,
    filters.upazila,
    filters.union,
    filters.ward,
    filters.area,
    filters.gender,
    customCount,
  ]);

  const handleDivisionSelect = (division: string) => {
    setFilters({ ...EMPTY_FILTERS, division });
    setResults([]);
    setTotal(0);
    setHasSearched(false);
  };

  const handleDistrictSelect = (district: string) => {
    const seats = BANGLADESH_DIRECTORY.seats.filter((s) => s.district === district);
    const autoSeatId = seats[0]?.id || '';
    setFilters({
      ...EMPTY_FILTERS,
      division: filters.division || seats[0]?.division || '',
      district,
      seatId: autoSeatId,
    });
  };

  const handleSeatSelect = (seatId: string) => {
    setFilters({ ...filters, seatId, upazila: '', union: '', ward: '', area: '' });
  };

  const handleResetFilters = () => {
    const init = getInitialFilters();
    setFilters(init);
    void runSearch(init, false);
    showToast('ফিল্টার রিসেট করা হয়েছে');
  };

  const copyText = useCallback(
    async (text: string, successMsg: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast(successMsg);
      }
    },
    [showToast]
  );

  const handleCopyVoter = useCallback(
    (voter: VoterRecord) => {
      void copyText(formatVoterCopyText(voter), 'ভোটার তথ্য কপি হয়েছে');
    },
    [copyText]
  );

  const handleCopyVoterNo = useCallback(
    (voterNo: string) => {
      void copyText(voterNo, `${voterNo} নম্বর কপি হয়েছে`);
    },
    [copyText]
  );

  const handleShareVoter = useCallback(
    async (voter: VoterRecord) => {
      const text = formatVoterCopyText(voter);
      if (navigator.share) {
        try {
          await navigator.share({ title: voter.name, text });
          return;
        } catch {
          // fallback to copy
        }
      }
      void copyText(text, 'শেয়ারের জন্য কপি হয়েছে');
    },
    [copyText]
  );

  const handleDownloadSinglePng = useCallback(
    async (voter: VoterRecord) => {
      try {
        await downloadSlipPng(voter, slipProfile);
        showToast('ভোটার স্লিপ PNG ডাউনলোড হয়েছে');
      } catch {
        showToast('ডাউনলোড সম্পন্ন করা যায়নি।');
      }
    },
    [slipProfile, showToast]
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pagedResults = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return results.slice(start, start + PAGE_SIZE);
  }, [results, page]);

  const activeSeat = useMemo(
    () => BANGLADESH_DIRECTORY.seats.find((s) => s.id === filters.seatId),
    [filters.seatId]
  );

  const familyMembers = useMemo(
    () => (familyTarget ? findFamilyMembers(familyTarget) : []),
    [familyTarget]
  );

  const houseMembers = useMemo(
    () => (familyTarget ? findHouseMembers(familyTarget) : []),
    [familyTarget]
  );

  useEffect(() => {
    if (!printVoters || printVoters.length === 0) return;
    let cancelled = false;
    let clearTimer: number | null = null;

    const onAfterPrint = () => {
      clearTimer = window.setTimeout(() => {
        if (!cancelled) setPrintVoters(null);
      }, 250);
    };
    window.addEventListener('afterprint', onAfterPrint);

    const trigger = async () => {
      try {
        await document.fonts?.ready;
      } catch {
        // ignore font loading errors
      }
      const root = document.getElementById('sm-a4-print-root');
      if (root) {
        const imgs = Array.from(root.querySelectorAll('img'));
        await Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.addEventListener('load', () => res(), { once: true });
                  img.addEventListener('error', () => res(), { once: true });
                })
          )
        );
      }
      await new Promise((res) =>
        requestAnimationFrame(() => requestAnimationFrame(() => res(undefined)))
      );
      if (!cancelled) {
        window.print();
      }
    };

    void trigger();

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', onAfterPrint);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [printVoters]);

  const handlePrintVoters = useCallback(
    (voters: VoterRecord[]) => {
      if (!voters.length) return;
      if (isLocked) {
        openUnlockModal(voters[0].name);
        return;
      }
      setPrintVoters(voters);
    },
    [isLocked, openUnlockModal]
  );

  const handleBulkZip = async () => {
    if (pagedResults.length === 0) return;
    setBatchBusy('zip');
    try {
      const voters = pagedResults.map((r) => r.voter);
      await downloadSlipsZip(voters, slipProfile);
      showToast(`${toBnDigits(voters.length)}টি স্লিপ ZIP ডাউনলোড হয়েছে`);
    } catch {
      showToast('ZIP তৈরি করা যায়নি।');
    } finally {
      setBatchBusy(null);
    }
  };

  return (
    <div className="sm-app-reveal min-h-screen flex flex-col bg-[#f0f6f4] text-[#102a43]">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      {/* Exact Hero Header */}
      <header
        className="no-print relative overflow-hidden text-white text-center px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(3.25rem,calc(env(safe-area-inset-top)+2.5rem))] sm:pt-5 pb-[48px] shadow-[0_3px_16px_rgba(11,85,99,0.2)]"
        style={{ background: 'linear-gradient(135deg, #083f4a, #0e7a5f 55%, #12996f)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 85% 20%, rgba(255,255,255,0.18), transparent 40%)',
          }}
        />

        {/* Top-left Profile Button */}
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          aria-label="প্রোফাইল ও এক্সেস তথ্য"
          className="absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] sm:left-4 sm:top-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 backdrop-blur-md px-3 py-1.5 min-h-[38px] text-white text-[12px] font-extrabold shadow-[0_4px_14px_rgba(0,0,0,0.16)] active:scale-95 transition-all"
        >
          <span className="relative inline-flex">
            <UserCircle2 className="w-[18px] h-[18px]" />
            <span
              className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#083f4a] ${
                accessState.unlocked ? 'bg-[#34d399]' : 'bg-[#fbbf24]'
              }`}
            />
          </span>
          <span>প্রোফাইল</span>
        </button>

        <div className="relative max-w-[900px] mx-auto flex flex-col items-center">
          {/* App Badge Emblem (5-tap opens Admin Panel just like original Et!) */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2">
          <div
            onClick={handleHeaderBadgeTap}
            className="inline-flex items-center gap-2 bg-white/15 border border-white/30 rounded-full py-[3px] pl-1 pr-3 text-[13px] font-extrabold select-none cursor-default"
          >
            <svg
              viewBox="0 0 512 512"
              className="w-[26px] h-[26px] rounded-[8px] block shrink-0"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="vspGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#0ea5e9" />
                  <stop offset="0.5" stopColor="#6366f1" />
                  <stop offset="1" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <rect width="512" height="512" rx="112" fill="url(#vspGrad)" />
              <rect x="110" y="250" width="292" height="170" rx="26" fill="#fff" />
              <rect x="170" y="285" width="172" height="20" rx="10" fill="#6366f1" />
              <rect x="190" y="110" width="132" height="155" rx="14" fill="#fff" />
              <path
                d="M214 185l32 33 54-68"
                fill="none"
                stroke="#10b981"
                strokeWidth="22"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>ভোটার অনুসন্ধান</span>
          </div>

          {/* Installable Android / Windows downloads, hidden once running as an installed app */}
          {!window.matchMedia('(display-mode: standalone)').matches &&
            [
              { label: 'APK', file: 'sm-voter.apk', title: 'অ্যান্ড্রয়েড অ্যাপ ডাউনলোড' },
              { label: 'EXE', file: 'sm-voter-setup.exe', title: 'উইন্ডোজ অ্যাপ ডাউনলোড' },
            ].map((d) => (
              <a
                key={d.label}
                href={`/downloads/${d.file}`}
                download={d.file}
                title={d.title}
                aria-label={d.title}
                className="inline-flex items-center gap-1 h-[34px] px-3 rounded-full bg-white text-[#083f4a] text-[13px] font-extrabold shadow-sm hover:bg-[#a7f3d0]"
              >
                <span aria-hidden="true">⬇</span>
                {d.label}
              </a>
            ))}
          </div>

          <h1 className="text-[22px] sm:text-[28px] font-extrabold leading-snug tracking-normal">
            সমগ্র <span className="text-[#a7f3d0]">বাংলাদেশের</span> ভোটার তালিকা
          </h1>
          <p className="mt-1 text-[13px] sm:text-[14px] text-white/95 font-medium">
            নাম, পিতা-মাতার নাম, ইউনিয়ন, ওয়ার্ড বা ভোটার নম্বর দিয়ে দ্রুত খুঁজুন (বাংলা বা Banglish)
          </p>

          <div className="mt-3 flex flex-col items-center gap-2">
            <LiveClock />
            {accessState.unlocked && accessState.expiresAt !== null && remainingMs !== null && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="অটো রিস্টার্ট টাইমার ও এক্সেস তথ্য"
                className={`inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-3.5 py-1.5 rounded-2xl border backdrop-blur-md text-[12px] font-extrabold shadow-[0_6px_20px_rgba(0,0,0,0.22)] active:scale-95 transition-all ${
                  isExpiringSoon
                    ? 'bg-[#7f1d1d]/80 border-[#fca5a5]/70 text-[#fee2e2] animate-pulse'
                    : 'bg-[#04262d]/50 border-[#6ee7b7]/45 text-white hover:bg-[#04262d]/65'
                }`}
              >
                <Timer
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isExpiringSoon ? 'text-[#fca5a5]' : 'text-[#6ee7b7]'
                  }`}
                />
                <span className={isExpiringSoon ? 'text-[#fecaca]' : 'text-[#a7f3d0]'}>
                  অটো রিস্টার্ট:
                </span>
                <span className="font-mono text-[13.5px] tracking-wider tabular-nums">
                  {formatCountdownBn(remainingMs)}
                </span>
                {accessState.durationLabel && (
                  <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-white/15">
                    {accessState.durationLabel}
                  </span>
                )}
              </button>
            )}
            {accessState.unlocked && !isOnline && (
              <div className="inline-flex max-w-[95%] items-center justify-center gap-1.5 rounded-xl bg-[#78350f]/80 border border-[#fcd34d]/60 px-3 py-1.5 text-[11.5px] font-bold text-[#fef3c7] shadow-sm">
                <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#fde047]" />
                <span>
                  অফলাইন মোড — টাইমার চালু আছে, মেয়াদ শেষ হলে অটো লগআউট ও রিস্টার্ট হবে
                </span>
              </div>
            )}
          </div>

          <div className="mt-1 hidden sm:flex flex-wrap items-center justify-center gap-2 text-[12px] font-semibold tabular-nums">
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur-xs">
              {toBnDigits(BANGLADESH_DIRECTORY.districts.length)}টি জেলা
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur-xs">
              {toBnDigits(BANGLADESH_DIRECTORY.seats.length)}টি এলাকা
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur-xs">
              উপজেলা • ইউনিয়ন • ওয়ার্ড
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur-xs">
              নাম / পিতা-মাতা / NID সার্চ
            </span>
          </div>

          {/* Exact Golden Notice Banner */}
          {siteSettings.notice.enabled && siteSettings.notice.text.trim() && (
            <div className="mt-3 mb-1 w-full max-w-[680px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#fef3c7]/15 border border-[#fde68a]/50 backdrop-blur-sm px-3.5 py-2 text-[#fef9c3] text-[12.5px] sm:text-[13px] font-bold shadow-[0_4px_16px_rgba(0,0,0,0.14)]">
              <Megaphone className="w-4 h-4 shrink-0 text-[#fde047]" />
              <span className="leading-snug">{siteSettings.notice.text.trim()}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="no-print flex-1 w-full">
        <div className="max-w-[960px] mx-auto px-2.5 sm:px-4 pb-10">
          <FilterPanel
            directory={effectiveDirectory}
            filters={filters}
            options={options}
            optionsLoading={optionsLoading}
            searching={searching}
            onDivisionSelect={handleDivisionSelect}
            onDistrictSelect={handleDistrictSelect}
            onSeatSelect={handleSeatSelect}
            onFiltersChange={setFilters}
            onSubmitSearch={() => void runSearch(filters, true)}
            onResetFilters={handleResetFilters}
            onToast={showToast}
          />

          <DataLoadBanner
            hydratingLocal={hydratingLocal && !showSplash}
            cloudProgress={cloudProgress}
          />

          {!hasSearched && searching && <SearchScanLoader />}

          {/* Results Section */}
          {hasSearched && (
            <section className="mt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 bg-[#e7f4ee] border border-[#cfe7dc] rounded-full px-4 py-1.5 text-[13.5px] font-bold text-[#0b5563] tabular-nums">
                    <span>মোট {toBnDigits(total)} জন ভোটার পাওয়া গেছে</span>
                    {durationMs !== null && (
                      <span className="font-mono text-xs text-[#059669]">({durationMs} ms)</span>
                    )}
                  </div>
                  {isPartial && (
                    <span className="inline-flex items-center gap-1 bg-[#fff7ed] border border-[#fed7aa] text-[#c2410c] rounded-full px-3 py-1 text-[12px] font-extrabold">
                      আংশিক মিল দেখানো হচ্ছে
                    </span>
                  )}
                </div>

                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => openUnlockModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
                    style={{ background: 'linear-gradient(135deg, #f59e0b, #ea580c)' }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    আনলক করুন
                  </button>
                ) : (
                  (pagedResults.length > 0 || Boolean(filters.union || filters.seatId)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowBulkModal(true)}
                        disabled={batchBusy !== null}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-extrabold text-white bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 whitespace-nowrap"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        A4 PDF (ইউনিয়ন/ওয়ার্ড)
                      </button>
                      {pagedResults.length > 0 && (
                        <button
                          type="button"
                          onClick={handleBulkZip}
                          disabled={batchBusy !== null}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11.5px] font-extrabold text-white bg-[#0e7a5f] hover:bg-[#0b5563] disabled:opacity-60 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {batchBusy === 'zip' ? 'ZIP...' : 'সব ZIP'}
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>

              {searching ? (
                <SearchScanLoader />
              ) : pagedResults.length === 0 ? (
                <div className="bg-white border border-[#e2ece7] rounded-2xl px-6 py-10 text-center shadow-xs">
                  <Search className="w-7 h-7 text-[#8aa39a] mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#1f3b31]">কোনো ভোটার তথ্য পাওয়া যায়নি</p>
                  <p className="text-xs text-[#5d7970] mt-1">
                    ভিন্ন বানান বা কম ফিল্টার দিয়ে আবার চেষ্টা করুন।
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {pagedResults.map((item, idx) => (
                      <VoterCard
                        key={item.voter.id}
                        item={item}
                        index={idx}
                        isLocked={isLocked}
                        onUnlockClick={(name) => openUnlockModal(name)}
                        onCopy={handleCopyVoter}
                        onCopyVoterNo={handleCopyVoterNo}
                        onShare={handleShareVoter}
                        onOpenFamily={(v) => {
                          setFamilyMode('family');
                          setFamilyTarget(v);
                        }}
                        onDownloadPng={handleDownloadSinglePng}
                        onOpenSlip={(v) => (isLocked ? openUnlockModal(v.name) : setSlipVoter(v))}
                        onOpenDetails={(v) =>
                          isLocked ? openUnlockModal(v.name) : setDetailsVoter(v)
                        }
                        onGenderClick={(g) =>
                          setFilters((prev) => ({ ...prev, gender: prev.gender === g ? '' : g }))
                        }
                      />
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="mt-6 flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => {
                          setPage((p) => Math.max(1, p - 1));
                          window.scrollTo({ top: 260, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white border border-[#d6e5ef] text-[13px] font-bold text-[#0b4a56] hover:bg-[#eff7f5] disabled:opacity-45 transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        আগের
                      </button>
                      <span className="px-3.5 py-2 rounded-full bg-[#e6f3ee] text-[13px] font-extrabold text-[#0b4a56] tabular-nums">
                        পেজ {toBnDigits(page)} / {toBnDigits(totalPages)}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => {
                          setPage((p) => Math.min(totalPages, p + 1));
                          window.scrollTo({ top: 260, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white border border-[#d6e5ef] text-[13px] font-bold text-[#0b4a56] hover:bg-[#eff7f5] disabled:opacity-45 transition-colors"
                      >
                        পরের
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </main>

      {/* Modals */}
      <ProcessingOverlay
        visible={batchBusy !== null}
        areaLabel={activeSeat?.label || filters.district || ''}
        title="ZIP তৈরি হচ্ছে..."
      />

      {profileOpen && (
        <ProfileModal
          deviceCode={deviceCode}
          searchCount={searchCount}
          unlocked={accessState.unlocked}
          savedCode={accessState.savedCode}
          expiresAt={accessState.expiresAt}
          remainingMs={remainingMs}
          nextOnlineVerifyMs={nextOnlineVerifyMs}
          durationLabel={accessState.durationLabel}
          activatedAt={accessState.activatedAt}
          bkashNumber={siteSettings.bkashNumber}
          nagadNumber={siteSettings.nagadNumber}
          whatsappNumber={siteSettings.whatsappNumber}
          onActivate={handleActivateKey}
          onClose={() => setProfileOpen(false)}
          onToast={showToast}
        />
      )}

      {unlockModalOpen && (
        <AccessUnlockModal
          unlocked={accessState.unlocked}
          savedCode={accessState.savedCode}
          targetName={unlockTargetName}
          expiresAt={accessState.expiresAt}
          remainingMs={remainingMs}
          durationLabel={accessState.durationLabel}
          bkashNumber={siteSettings.bkashNumber}
          nagadNumber={siteSettings.nagadNumber}
          whatsappNumber={siteSettings.whatsappNumber}
          onActivate={handleActivateKey}
          onClose={() => setUnlockModalOpen(false)}
          onToast={showToast}
        />
      )}

      {adminLoginOpen && (
        <AdminLoginModal
          onSuccess={(token) => {
            setAdminToken(token);
            setAdminLoginOpen(false);
            setAdminOpen(true);
          }}
          onClose={() => setAdminLoginOpen(false)}
        />
      )}

      {adminOpen && adminToken && (
        <AdminModal
          initialTab={adminTab}
          adminToken={adminToken}
          dataVersion={customCount}
          settings={siteSettings}
          defaultDivision={filters.division}
          defaultDistrict={filters.district}
          defaultSeatId={filters.seatId}
          defaultUpazila={filters.upazila}
          defaultUnion={filters.union}
          onSaveSettings={handleSaveSiteSettings}
          onDataChanged={(target?: SavedLocationTarget) => {
            invalidateVoterCaches();
            setCustomCount(getTotalUploadedVotersCount());
            if (target && target.seatId) {
              const nextFilters: SearchFilters = {
                ...EMPTY_FILTERS,
                division: target.division || filters.division,
                district: target.district || filters.district,
                seatId: target.seatId,
                upazila: target.upazila || '',
                union: target.union || '',
              };
              setFilters(nextFilters);
              runSearch(nextFilters, false);
            } else {
              runSearch(filters, false);
            }
          }}
          onSessionExpired={() => {
            handleCloseAdmin();
            showToast('অ্যাডমিন সেশন শেষ হয়েছে। আবার লগইন করুন।');
            setAdminLoginOpen(true);
          }}
          onClose={handleCloseAdmin}
          onToast={showToast}
        />
      )}

      {/* Mandatory 12-hour Internet Verification Blocking Gate */}
      {needsOnlineCheck && !restartingMsg && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="ইন্টারনেট সংযোগ প্রয়োজন"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#061f25]/92 backdrop-blur-md p-4"
        >
          <div className="sm-modal-pop w-full max-w-[380px] rounded-[28px] bg-white p-6 text-center shadow-2xl border border-[#fde68a] space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#fef3c7] text-[#b45309] flex items-center justify-center mx-auto shadow-xs">
              <WifiOff className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-extrabold text-[#0f172a]">ইন্টারনেট সংযোগ প্রয়োজন</h3>
              <p className="text-xs font-semibold text-[#475569] leading-relaxed">
                প্রতি ১২ ঘণ্টায় একবার অ্যাপ যাচাইয়ের জন্য ইন্টারনেট সংযোগ দেওয়া বাধ্যতামূলক। ইন্টারনেট চালু করে যাচাই না করা পর্যন্ত অ্যাপ বা ওয়েবসাইট ব্যবহার করা যাবে না।
              </p>
            </div>
            <div className="rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-[11.5px] font-bold text-[#334155]">
              ডিভাইস আইডি: <span className="font-mono text-[#0b4a56]">{deviceCode}</span>
            </div>
            {onlineGateError && (
              <p className="text-[11.5px] font-bold text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2">
                {onlineGateError}
              </p>
            )}
            <button
              type="button"
              disabled={onlineGateChecking}
              onClick={async () => {
                setOnlineGateChecking(true);
                setOnlineGateError('');
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                  setOnlineGateChecking(false);
                  setOnlineGateError(
                    'এখনো ইন্টারনেট সংযোগ পাওয়া যায়নি। অনুগ্রহ করে ইন্টারনেট চালু করে আবার চেষ্টা করুন।'
                  );
                  return;
                }
                const ok = manualVerifyFnRef.current ? await manualVerifyFnRef.current() : false;
                setOnlineGateChecking(false);
                if (!ok && !restartingRef.current) {
                  setOnlineGateError(
                    'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
                  );
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl text-white text-sm font-extrabold shadow-md disabled:opacity-60 active:scale-[0.99] transition-all"
              style={{ background: 'linear-gradient(135deg, #0e7a5f, #059669)' }}
            >
              {onlineGateChecking ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Wifi className="w-4 h-4" />
              )}
              {onlineGateChecking ? 'যাচাই হচ্ছে...' : 'ইন্টারনেট যাচাই করুন'}
            </button>
          </div>
        </div>
      )}

      {restartingMsg && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#061f25]/85 backdrop-blur-sm p-4"
        >
          <div className="sm-modal-pop w-full max-w-[360px] rounded-3xl bg-white p-6 text-center shadow-2xl space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#fef3c7] text-[#b45309] flex items-center justify-center mx-auto">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="text-base font-extrabold text-[#0f172a]">অ্যাপ রিস্টার্ট হচ্ছে...</h3>
            <p className="text-xs font-semibold text-[#475569] leading-relaxed">
              {restartingMsg}
            </p>
          </div>
        </div>
      )}

      {familyTarget && (
        <FamilyModal
          target={familyTarget}
          members={familyMembers}
          houseMembers={houseMembers}
          initialMode={familyMode}
          profile={slipProfile}
          onClose={() => setFamilyTarget(null)}
          onSelectSlip={(v) => {
            setFamilyTarget(null);
            if (isLocked) openUnlockModal(v.name);
            else setSlipVoter(v);
          }}
          onPrintAll={handlePrintVoters}
          onCopyText={(text, msg) => void copyText(text, msg)}
          onToast={showToast}
        />
      )}

      {detailsVoter && (
        <VoterDetailsModal
          voter={detailsVoter}
          onClose={() => setDetailsVoter(null)}
          onCopy={handleCopyVoter}
          onShare={handleShareVoter}
          onOpenSlip={(v) => {
            setDetailsVoter(null);
            setSlipVoter(v);
          }}
          onOpenFamily={(v) => {
            setDetailsVoter(null);
            setFamilyMode('family');
            setFamilyTarget(v);
          }}
          onOpenHouse={(v) => {
            setDetailsVoter(null);
            setFamilyMode('house');
            setFamilyTarget(v);
          }}
        />
      )}

      {slipVoter && (
        <VoterSlipModal
          voter={slipVoter}
          profile={slipProfile}
          onProfileChange={handleProfileChange}
          onPrintVoters={handlePrintVoters}
          onClose={() => setSlipVoter(null)}
          onToast={showToast}
        />
      )}

      {printVoters && printVoters.length > 0 && (
        <SlipPrintSheet voters={printVoters} profile={slipProfile} />
      )}

      {showBulkModal && (
        <BulkDownloadModal
          currentResults={results.map((r) => r.voter)}
          filters={filters}
          profile={slipProfile}
          onClose={() => setShowBulkModal(false)}
          onPrintVoters={handlePrintVoters}
          onToast={showToast}
        />
      )}

      <footer className="no-print max-w-[860px] mx-auto px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))] text-center text-[12px] text-[#5b7a6d] leading-relaxed">
        এটি বাংলাদেশ নির্বাচন কমিশনের অফিসিয়াল ওয়েবসাইট নয়; এটি একটি দ্রুত ভোটার তথ্য অনুসন্ধান ও স্লিপ জেনারেটর সেবা।
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed left-1/2 bottom-[max(1.25rem,env(safe-area-inset-bottom))] -translate-x-1/2 z-[90] max-w-[calc(100vw-24px)] px-5 py-2.5 rounded-full text-white text-[12.5px] font-bold text-center shadow-[0_8px_24px_rgba(0,0,0,0.28)]"
          style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
