const LS_KEY = 'kurioz_anonymous_id_v1';
const LS_SECRET_KEY = 'kurioz_device_secret_v1';
const LS_SHARE_CODE_KEY = 'kurioz_share_code_v1';
const IDB_NAME = 'kurioz_identity_db';
const IDB_STORE = 'identity';
const IDB_KEY = 'anonymous_id';
const IDB_SECRET_KEY = 'device_secret';
const IDB_SHARE_CODE_KEY = 'share_code';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHARE_CODE_REGEX = /^sc_[a-zA-Z0-9_-]{8,32}$/;

export const HEADER_ANONYMOUS_ID = 'X-Kurioz-Anonymous-Id';
export const HEADER_DEVICE_SECRET = 'X-Kurioz-Device-Secret';

export interface DeviceIdentity {
  anonymousId: string;
  deviceSecret: string;
  shareCode: string;
}

export function isValidAnonymousUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

export function isValidDeviceSecret(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length >= 32 && val.trim().length <= 160;
}

export function isValidShareCode(val: unknown): val is string {
  return typeof val === 'string' && SHARE_CODE_REGEX.test(val.trim());
}

function openIdentityDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbIdentity(): Promise<Partial<DeviceIdentity>> {
  const db = await openIdentityDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const idReq = store.get(IDB_KEY);
      const secReq = store.get(IDB_SECRET_KEY);
      const scReq = store.get(IDB_SHARE_CODE_KEY);
      tx.oncomplete = () => {
        resolve({
          anonymousId: isValidAnonymousUuid(idReq.result) ? idReq.result : undefined,
          deviceSecret: isValidDeviceSecret(secReq.result) ? secReq.result : undefined,
          shareCode: isValidShareCode(scReq.result) ? scReq.result : undefined,
        });
      };
      tx.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

async function writeIdbIdentity(identity: DeviceIdentity): Promise<void> {
  const db = await openIdentityDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(identity.anonymousId, IDB_KEY);
      store.put(identity.deviceSecret, IDB_SECRET_KEY);
      if (isValidShareCode(identity.shareCode)) {
        store.put(identity.shareCode, IDB_SHARE_CODE_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function deleteIdbIdentity(): Promise<void> {
  const db = await openIdentityDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_KEY);
      store.delete(IDB_SECRET_KEY);
      store.delete(IDB_SHARE_CODE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readLocalIdentity(): DeviceIdentity {
  try {
    const rawId = localStorage.getItem(LS_KEY);
    const rawSecret = localStorage.getItem(LS_SECRET_KEY);
    const rawShareCode = localStorage.getItem(LS_SHARE_CODE_KEY);
    const anonymousId = isValidAnonymousUuid(rawId) ? rawId.trim() : '';
    const deviceSecret = isValidDeviceSecret(rawSecret) ? rawSecret.trim() : '';
    const shareCode = isValidShareCode(rawShareCode) ? rawShareCode.trim() : '';
    if (!anonymousId || !deviceSecret) {
      return { anonymousId: '', deviceSecret: '', shareCode: '' };
    }
    return { anonymousId, deviceSecret, shareCode };
  } catch {
    return { anonymousId: '', deviceSecret: '', shareCode: '' };
  }
}

function persistLocalIdentity(identity: DeviceIdentity): void {
  try {
    localStorage.setItem(LS_KEY, identity.anonymousId);
    localStorage.setItem(LS_SECRET_KEY, identity.deviceSecret);
    if (isValidShareCode(identity.shareCode)) {
      localStorage.setItem(LS_SHARE_CODE_KEY, identity.shareCode);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getDeviceIdentitySync(): DeviceIdentity {
  return readLocalIdentity();
}

export function getAnonymousIdSync(): string {
  return readLocalIdentity().anonymousId;
}

export function updateStoredShareCode(shareCode: string | null | undefined): void {
  if (!isValidShareCode(shareCode)) return;
  const trimmed = shareCode.trim();
  try {
    localStorage.setItem(LS_SHARE_CODE_KEY, trimmed);
  } catch {
    // ignore
  }
  const current = readLocalIdentity();
  if (current.anonymousId && current.deviceSecret) {
    void writeIdbIdentity({ ...current, shareCode: trimmed });
  }
}

export function buildDeviceAuthHeaders(identity?: Partial<DeviceIdentity> | null): Record<string, string> {
  const source = identity && identity.anonymousId && identity.deviceSecret
    ? identity
    : readLocalIdentity();
  if (!isValidAnonymousUuid(source.anonymousId) || !isValidDeviceSecret(source.deviceSecret)) {
    return {};
  }
  return {
    [HEADER_ANONYMOUS_ID]: source.anonymousId.trim(),
    [HEADER_DEVICE_SECRET]: source.deviceSecret.trim(),
  };
}

let inFlightBootstrap: Promise<DeviceIdentity> | null = null;

async function requestFreshDeviceIdentityFromServer(): Promise<DeviceIdentity> {
  const res = await fetch('/api/public/reader/device', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Gagal menerbitkan identitas perangkat dari server.');
  }
  const data = (await res.json()) as {
    anonymousId?: string;
    deviceSecret?: string;
    shareCode?: string;
  };
  if (!isValidAnonymousUuid(data.anonymousId) || !isValidDeviceSecret(data.deviceSecret)) {
    throw new Error('Identitas perangkat dari server tidak valid.');
  }
  const issued: DeviceIdentity = {
    anonymousId: data.anonymousId.trim(),
    deviceSecret: data.deviceSecret.trim(),
    shareCode: isValidShareCode(data.shareCode) ? data.shareCode.trim() : '',
  };
  persistLocalIdentity(issued);
  await writeIdbIdentity(issued);
  return issued;
}

/**
 * Resolves the authoritative server-issued device identity (anonymousId + deviceSecret + shareCode)
 * across localStorage and IndexedDB. If none exists (or forceNew is true), requests a fresh
 * identity with a >=32-byte secret from POST /api/public/reader/device.
 */
export async function ensureDeviceIdentitySynced(forceNew = false): Promise<DeviceIdentity> {
  if (!forceNew) {
    const local = readLocalIdentity();
    if (local.anonymousId && local.deviceSecret) {
      void writeIdbIdentity(local);
      return local;
    }

    const idb = await readIdbIdentity();
    if (idb.anonymousId && idb.deviceSecret) {
      const restored: DeviceIdentity = {
        anonymousId: idb.anonymousId,
        deviceSecret: idb.deviceSecret,
        shareCode: idb.shareCode || '',
      };
      persistLocalIdentity(restored);
      return restored;
    }
  }

  if (inFlightBootstrap && !forceNew) {
    return inFlightBootstrap;
  }

  const promise = requestFreshDeviceIdentityFromServer().finally(() => {
    if (inFlightBootstrap === promise) {
      inFlightBootstrap = null;
    }
  });
  inFlightBootstrap = promise;
  return promise;
}

/**
 * Backwards-compatible helper returning the verified anonymousId string.
 */
export async function ensureAnonymousIdSynced(): Promise<string> {
  const id = await ensureDeviceIdentitySynced(false);
  return id.anonymousId;
}

/**
 * Wipes anonymousId, deviceSecret, and shareCode from both localStorage and IndexedDB.
 */
export async function clearAnonymousIdEverywhere(): Promise<void> {
  try {
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem(LS_SECRET_KEY);
    localStorage.removeItem(LS_SHARE_CODE_KEY);
  } catch {
    // ignore
  }
  await deleteIdbIdentity();
}
