'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  enqueueOfflineItem,
  listDestinationPacks,
  listSyncQueue,
  removeDestinationPack,
  removeSyncQueueItem,
  saveDestinationPack,
  type OfflineDestinationPack,
  type SyncQueueItem,
} from './indexeddb';

interface OfflineContextValue {
  isOnline: boolean;
  packs: OfflineDestinationPack[];
  queue: SyncQueueItem[];
  syncing: boolean;
  lastSyncNotice: string | null;
  savePackBySlug: (slug: string) => Promise<void>;
  deletePack: (slug: string) => Promise<void>;
  queueDraft: (item: Omit<SyncQueueItem, 'status' | 'attempts' | 'created_at'>) => Promise<void>;
  syncNow: () => Promise<void>;
  refreshOfflineState: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [isOnline, setIsOnline] = useState(true);
  const [packs, setPacks] = useState<OfflineDestinationPack[]>([]);
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncNotice, setLastSyncNotice] = useState<string | null>(null);

  const refreshOfflineState = useCallback(async () => {
    const [p, q] = await Promise.all([listDestinationPacks(), listSyncQueue()]);
    setPacks(p);
    setQueue(q);
  }, []);

  const syncNow = useCallback(async () => {
    const currentQueue = await listSyncQueue();
    const pending = currentQueue.filter(
      (i) => i.status === 'queued' || i.status === 'failed' || i.status === 'failed_auth',
    );
    if (pending.length === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }

    setSyncing(true);
    try {
      const batch = pending.slice(0, 20);
      const res = await fetch('/api/v1/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          items: batch.map((b) => ({
            idempotency_key: b.idempotency_key,
            operation_type: b.operation_type,
            payload: b.payload,
          })),
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          results: Array<{
            idempotency_key: string;
            sync_state: 'synced' | 'withheld_review' | 'failed_auth' | 'conflict' | 'rejected';
            message?: string;
          }>;
        };
        let withheldCount = 0;
        for (const r of data.results) {
          if (r.sync_state === 'synced') {
            await removeSyncQueueItem(r.idempotency_key);
          } else if (r.sync_state === 'withheld_review') {
            // Section 7.4 rule: purge sensitive local draft immediately after server acknowledgment
            withheldCount += 1;
            await removeSyncQueueItem(r.idempotency_key);
          } else {
            const orig = batch.find((b) => b.idempotency_key === r.idempotency_key);
            if (orig) {
              await enqueueOfflineItem({
                ...orig,
                status: r.sync_state === 'failed_auth' ? 'failed_auth' : 'failed',
                attempts: orig.attempts + 1,
                error_message: r.message ?? 'Sync rejected by server',
              });
            }
          }
        }
        if (withheldCount > 0) {
          setLastSyncNotice('post_withheld_after_sync');
        }
      }
    } catch {
      // Remain queued safely for next reconnect
    } finally {
      setSyncing(false);
      await refreshOfflineState();
    }
  }, [refreshOfflineState]);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    void refreshOfflineState();

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onOnline = (): void => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = (): void => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshOfflineState, syncNow]);

  const savePackBySlug = useCallback(
    async (slug: string) => {
      const res = await fetch(`/api/v1/sync/packs/${encodeURIComponent(slug)}`);
      if (!res.ok) throw new Error('Failed to fetch offline pack');
      const data = (await res.json()) as Omit<
        OfflineDestinationPack,
        'byte_size' | 'last_accessed_at'
      >;
      await saveDestinationPack(data);
      await refreshOfflineState();
    },
    [refreshOfflineState],
  );

  const deletePack = useCallback(
    async (slug: string) => {
      await removeDestinationPack(slug);
      await refreshOfflineState();
    },
    [refreshOfflineState],
  );

  const queueDraft = useCallback(
    async (item: Omit<SyncQueueItem, 'status' | 'attempts' | 'created_at'>) => {
      await enqueueOfflineItem({
        ...item,
        status: 'queued',
        attempts: 0,
        created_at: new Date().toISOString(),
      });
      await refreshOfflineState();
    },
    [refreshOfflineState],
  );

  return (
    <OfflineContext.Provider
      value={{
        isOnline,
        packs,
        queue,
        syncing,
        lastSyncNotice,
        savePackBySlug,
        deletePack,
        queueDraft,
        syncNow,
        refreshOfflineState,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    return {
      isOnline: true,
      packs: [],
      queue: [],
      syncing: false,
      lastSyncNotice: null,
      savePackBySlug: async () => {},
      deletePack: async () => {},
      queueDraft: async () => {},
      syncNow: async () => {},
      refreshOfflineState: async () => {},
    };
  }
  return ctx;
}
