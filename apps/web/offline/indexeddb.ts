/**
 * TrailLink IndexedDB Store (`traillink_offline_v1`) implementing `T-108`, `T-401`–`T-404`.
 * Never deletes unsynced drafts (`sync_queue`) or `anonymous_voting_id` during LRU eviction.
 */

const DB_NAME = 'traillink_offline_v1';
const DB_VERSION = 1;

export const OFFLINE_BUDGET_BYTES = 50 * 1024 * 1024; // 50 MB Android budget (Gate G1)

export interface OfflineDestinationPack {
  pack_version: number;
  destination_id: string;
  slug: string;
  snapshot_generated_at: string;
  last_synced_at: string;
  offline_warning_en: string;
  offline_warning_bn: string;
  route_disclaimer_en: string;
  route_disclaimer_bn: string;
  destination: Record<string, unknown>;
  official_notice: Record<string, unknown>;
  routes: Array<Record<string, unknown>>;
  availability_summary: Array<Record<string, unknown>>;
  recent_posts: Array<Record<string, unknown>>;
  byte_size: number;
  last_accessed_at: string;
}

export interface SyncQueueItem {
  idempotency_key: string;
  operation_type:
    | 'vote_cast'
    | 'post_create'
    | 'availability_update'
    | 'access_notice_alert'
    | 'destination_suggestion';
  payload: Record<string, unknown>;
  label: string;
  status: 'queued' | 'syncing' | 'synced' | 'withheld_review' | 'failed_auth' | 'failed';
  attempts: number;
  error_message?: string;
  created_at: string;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('app_preferences')) {
        db.createObjectStore('app_preferences', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('destination_packs')) {
        db.createObjectStore('destination_packs', { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains('sync_queue')) {
        db.createObjectStore('sync_queue', { keyPath: 'idempotency_key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function toIdbError(err: DOMException | null | undefined, fallback: string): Error {
  return err instanceof Error ? err : new Error(fallback);
}

export async function getOrCreateAnonymousVotingId(): Promise<string> {
  try {
    const db = await openOfflineDb();
    const existing = await new Promise<{ key: string; value: string } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction('app_preferences', 'readonly');
        const req = tx.objectStore('app_preferences').get('anonymous_voting_id');
        req.onsuccess = () => resolve(req.result as { key: string; value: string } | undefined);
        req.onerror = () => reject(toIdbError(req.error, 'IndexedDB read failed'));
      },
    );
    if (existing?.value) return existing.value;

    const fresh = crypto.randomUUID();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('app_preferences', 'readwrite');
      tx.objectStore('app_preferences').put({ key: 'anonymous_voting_id', value: fresh });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(toIdbError(tx.error, 'IndexedDB write failed'));
    });
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

export async function saveDestinationPack(
  pack: Omit<OfflineDestinationPack, 'byte_size' | 'last_accessed_at'>,
): Promise<OfflineDestinationPack> {
  const serialized = JSON.stringify(pack);
  const fullPack: OfflineDestinationPack = {
    ...pack,
    byte_size: new TextEncoder().encode(serialized).byteLength,
    last_accessed_at: new Date().toISOString(),
  };

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('destination_packs', 'readwrite');
    tx.objectStore('destination_packs').put(fullPack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(toIdbError(tx.error, 'IndexedDB save failed'));
  });

  // Enforce 50 MB soft budget via LRU eviction on packs only (never touching sync_queue!)
  const all = await listDestinationPacks();
  let totalBytes = all.reduce((sum, p) => sum + p.byte_size, 0);
  if (totalBytes > OFFLINE_BUDGET_BYTES) {
    const sorted = [...all]
      .filter((p) => p.slug !== fullPack.slug)
      .sort(
        (a, b) => new Date(a.last_accessed_at).getTime() - new Date(b.last_accessed_at).getTime(),
      );
    for (const old of sorted) {
      if (totalBytes <= OFFLINE_BUDGET_BYTES) break;
      await removeDestinationPack(old.slug);
      totalBytes -= old.byte_size;
    }
  }

  return fullPack;
}

export async function getDestinationPack(slug: string): Promise<OfflineDestinationPack | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineDestinationPack | null>((resolve, reject) => {
      const tx = db.transaction('destination_packs', 'readonly');
      const req = tx.objectStore('destination_packs').get(slug);
      req.onsuccess = () => resolve((req.result as OfflineDestinationPack | undefined) ?? null);
      req.onerror = () => reject(toIdbError(req.error, 'IndexedDB read failed'));
    });
  } catch {
    return null;
  }
}

export async function listDestinationPacks(): Promise<OfflineDestinationPack[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineDestinationPack[]>((resolve, reject) => {
      const tx = db.transaction('destination_packs', 'readonly');
      const req = tx.objectStore('destination_packs').getAll();
      req.onsuccess = () => resolve((req.result as OfflineDestinationPack[]) ?? []);
      req.onerror = () => reject(toIdbError(req.error, 'IndexedDB list failed'));
    });
  } catch {
    return [];
  }
}

export async function removeDestinationPack(slug: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('destination_packs', 'readwrite');
    tx.objectStore('destination_packs').delete(slug);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(toIdbError(tx.error, 'IndexedDB delete failed'));
  });
}

export async function enqueueOfflineItem(item: SyncQueueItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(toIdbError(tx.error, 'IndexedDB enqueue failed'));
  });
}

export async function listSyncQueue(): Promise<SyncQueueItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<SyncQueueItem[]>((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readonly');
      const req = tx.objectStore('sync_queue').getAll();
      req.onsuccess = () => resolve((req.result as SyncQueueItem[]) ?? []);
      req.onerror = () => reject(toIdbError(req.error, 'IndexedDB queue list failed'));
    });
  } catch {
    return [];
  }
}

export async function removeSyncQueueItem(idempotencyKey: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').delete(idempotencyKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(toIdbError(tx.error, 'IndexedDB queue delete failed'));
  });
}
