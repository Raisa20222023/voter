import { deleteSecurityMeta, getSecurityMeta, setSecurityMeta } from '../data/idbStore';

export const ACCESS_STATE_KEY = 'sm_voter_access_state_v1';
export const ONLINE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // Mandatory online verification every 12 hours
const EXPIRED_KEYS_KEY = 'sm_voter_expired_keys_v1';
const OFFLINE_PUBKEY_KEY = 'sm_voter_offline_pubkey_v1';

export interface AccessState {
  unlocked: boolean;
  savedCode: string;
  durationLabel: string;
  durationMs: number | null;
  expiresAt: number | null;
  activatedAt: number | null;
  elapsedMs: number;
  lastSeenWallTs: number;
  lastOnlineVerifyTs: number;
  elapsedSinceVerifyMs: number;
  isOfflineToken?: boolean;
}

export const DEFAULT_ACCESS_STATE: AccessState = {
  unlocked: false,
  savedCode: '',
  durationLabel: '',
  durationMs: null,
  expiresAt: null,
  activatedAt: null,
  elapsedMs: 0,
  lastSeenWallTs: 0,
  lastOnlineVerifyTs: 0,
  elapsedSinceVerifyMs: 0,
  isOfflineToken: false,
};

export interface OfflineTokenPayload {
  /** Key code */
  c: string;
  /** Bound device ID */
  d: string;
  /** Duration in ms, or null for lifetime */
  m: number | null;
  /** Duration label (Bengali) */
  l: string;
  /** Issued timestamp (ms) */
  i: number;
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + '='.repeat(padLen);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function readLocalJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getLocalExpiredKeys(): Set<string> {
  const list = readLocalJson<string[]>(EXPIRED_KEYS_KEY);
  return new Set(Array.isArray(list) ? list.map((x) => String(x).toUpperCase()) : []);
}

export async function getAllExpiredKeys(): Promise<Set<string>> {
  const local = getLocalExpiredKeys();
  const idbList = await getSecurityMeta<string[]>(EXPIRED_KEYS_KEY);
  if (Array.isArray(idbList)) {
    for (const k of idbList) local.add(String(k).toUpperCase());
  }
  return local;
}

export function markKeyExpired(code: string): void {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return;
  const merged = getLocalExpiredKeys();
  merged.add(normalized);
  // Keep latest 500 expired codes to bound storage cleanly
  const arr = [...merged].slice(-500);
  try {
    window.localStorage.setItem(EXPIRED_KEYS_KEY, JSON.stringify(arr));
  } catch {
    // ignore
  }
  void setSecurityMeta(EXPIRED_KEYS_KEY, arr);
}

export function isKeyBlacklistedSync(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return false;
  return getLocalExpiredKeys().has(normalized);
}

export function persistAccessState(state: AccessState): void {
  try {
    window.localStorage.setItem(ACCESS_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
  void setSecurityMeta(ACCESS_STATE_KEY, state);
}

export function clearPersistedAccessState(): void {
  try {
    window.localStorage.removeItem(ACCESS_STATE_KEY);
  } catch {
    // ignore
  }
  void deleteSecurityMeta(ACCESS_STATE_KEY);
}

export async function readMirrorAccessState(): Promise<AccessState | null> {
  return getSecurityMeta<AccessState>(ACCESS_STATE_KEY);
}

const OFFLINE_PUBKEY_LIST_KEY = 'sm_voter_offline_pubkeys_v1';

export function cacheOfflinePublicKey(jwk: JsonWebKey): void {
  if (!jwk || !jwk.kty) return;
  try {
    window.localStorage.setItem(OFFLINE_PUBKEY_KEY, JSON.stringify(jwk));
    const existingList = readLocalJson<JsonWebKey[]>(OFFLINE_PUBKEY_LIST_KEY) || [];
    const serialized = JSON.stringify(jwk);
    const deduped = [
      jwk,
      ...existingList.filter((item) => item && item.kty && JSON.stringify(item) !== serialized),
    ].slice(0, 6);
    window.localStorage.setItem(OFFLINE_PUBKEY_LIST_KEY, JSON.stringify(deduped));
    void setSecurityMeta(OFFLINE_PUBKEY_LIST_KEY, deduped);
  } catch {
    // ignore
  }
  void setSecurityMeta(OFFLINE_PUBKEY_KEY, jwk);
}

export async function getCachedOfflinePublicKeys(): Promise<JsonWebKey[]> {
  const out: JsonWebKey[] = [];
  const seen = new Set<string>();
  const add = (jwk: JsonWebKey | null | undefined) => {
    if (!jwk || !jwk.kty) return;
    const key = JSON.stringify(jwk);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(jwk);
    }
  };
  add(readLocalJson<JsonWebKey>(OFFLINE_PUBKEY_KEY));
  const localList = readLocalJson<JsonWebKey[]>(OFFLINE_PUBKEY_LIST_KEY);
  if (Array.isArray(localList)) localList.forEach(add);

  add(await getSecurityMeta<JsonWebKey>(OFFLINE_PUBKEY_KEY));
  const idbList = await getSecurityMeta<JsonWebKey[]>(OFFLINE_PUBKEY_LIST_KEY);
  if (Array.isArray(idbList)) idbList.forEach(add);

  return out;
}

export async function getCachedOfflinePublicKey(): Promise<JsonWebKey | null> {
  const keys = await getCachedOfflinePublicKeys();
  return keys[0] || null;
}

export function isOfflineTokenFormat(raw: string): boolean {
  return raw.trim().toUpperCase().startsWith('SMOFF.');
}

/**
 * Verifies an ECDSA P-256 signed offline access token strictly bound to one deviceCode.
 * Works 100% offline using Web Crypto API and the server's cached public key JWK.
 */
export async function verifyOfflineAccessToken(
  rawToken: string,
  deviceCode: string
): Promise<
  | { ok: true; payload: OfflineTokenPayload }
  | { ok: false; error: string }
> {
  const parts = rawToken.trim().split('.');
  if (parts.length !== 3 || parts[0].toUpperCase() !== 'SMOFF') {
    return { ok: false, error: 'অফলাইন এক্সেস কি-এর ফরম্যাট সঠিক নয়।' };
  }

  const pubJwks = await getCachedOfflinePublicKeys();
  if (pubJwks.length === 0) {
    return {
      ok: false,
      error:
        'অফলাইন যাচাইকরণ তথ্য এখনো সংরক্ষিত হয়নি। প্রথমবার ইন্টারনেট চালু করে অ্যাপটি ওপেন করুন।',
    };
  }

  try {
    const enc = new TextEncoder();
    const sigBytes = base64UrlToBytes(parts[2]);
    const sigBuf = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const dataBytes = enc.encode(parts[1]);

    let valid = false;
    for (const jwk of pubJwks) {
      try {
        const cryptoKey = await window.crypto.subtle.importKey(
          'jwk',
          jwk,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify']
        );
        if (await window.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, cryptoKey, sigBuf, dataBytes)) {
          valid = true;
          break;
        }
      } catch {
        // try next key
      }
    }
    if (!valid) {
      return { ok: false, error: 'অফলাইন এক্সেস কি-টি সঠিক নয় বা পরিবর্তিত হয়েছে।' };
    }

    const payloadBytes = base64UrlToBytes(parts[1]);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes)) as OfflineTokenPayload;
    if (!payload || typeof payload.c !== 'string' || typeof payload.d !== 'string') {
      return { ok: false, error: 'অফলাইন এক্সেস কি-এর তথ্য অসম্পূর্ণ।' };
    }

    const code = payload.c.trim().toUpperCase();
    const expiredSet = await getAllExpiredKeys();
    if (expiredSet.has(code)) {
      return {
        ok: false,
        error: 'এই এক্সেস কি-টির মেয়াদ শেষ হয়ে গেছে। পরবর্তীতে আর ব্যবহার করা যাবে না।',
      };
    }

    if (payload.d.trim().toUpperCase() !== deviceCode.trim().toUpperCase()) {
      return {
        ok: false,
        error:
          'এই অফলাইন এক্সেস কি-টি অন্য একটি ডিভাইসের জন্য তৈরি। একটি কি দিয়ে শুধুমাত্র একটি ডিভাইসই চলবে।',
      };
    }

    return {
      ok: true,
      payload: {
        ...payload,
        c: code,
        d: payload.d.trim().toUpperCase(),
        m:
          payload.m === null
            ? null
            : typeof payload.m === 'number' && Number.isFinite(payload.m) && payload.m > 0
            ? payload.m
            : null,
        l: typeof payload.l === 'string' && payload.l.trim() ? payload.l.trim() : 'সীমিত মেয়াদ',
      },
    };
  } catch {
    return { ok: false, error: 'অফলাইন এক্সেস কি যাচাই করা যায়নি।' };
  }
}

export function extractOfflineTokenCode(rawToken: string): string | null {
  try {
    const parts = rawToken.trim().split('.');
    if (parts.length !== 3 || parts[0].toUpperCase() !== 'SMOFF') return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1]))) as { c?: unknown };
    return typeof payload.c === 'string' ? payload.c.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}
