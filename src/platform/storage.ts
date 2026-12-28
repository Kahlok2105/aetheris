import type {
  ActionResult,
  ISaveRepository,
  ITimeProvider,
  SaveEnvelope,
} from '../core/models/types';
import {
  createInitialAccount,
  deserializeAccount,
  GameStore,
  SAVE_SCHEMA_VERSION,
  serializeAccount,
} from '../core/store/gameStore';

const STORAGE_KEY = 'aetheris_rpg_save_v2';

export class LocalTimeProvider implements ITimeProvider {
  nowMs(): number {
    return Date.now();
  }

  isTrustedServerTime(): boolean {
    return false;
  }

  getElapsedSince(lastTimestampMs: number, maxCapSeconds: number) {
    const rawSeconds = Math.max(
      0,
      Math.floor((this.nowMs() - lastTimestampMs) / 1000)
    );
    const cappedSeconds = Math.min(rawSeconds, maxCapSeconds);
    return {
      rawSeconds,
      cappedSeconds,
      wasCapped: rawSeconds > maxCapSeconds,
    };
  }
}

export class LocalSaveRepository implements ISaveRepository {
  load(): SaveEnvelope | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const env = JSON.parse(raw) as SaveEnvelope;
      if (!env || typeof env !== 'object' || !env.payload) return null;
      const valid = deserializeAccount(JSON.stringify(env.payload));
      if (!valid) return null;
      return { ...env, payload: valid };
    } catch {
      return null;
    }
  }

  save(envelope: SaveEnvelope): ActionResult {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: String(err) };
    }
  }

  exportJson(): string {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  }

  importJson(raw: string): SaveEnvelope | null {
    try {
      const env = JSON.parse(raw) as SaveEnvelope;
      if (!env?.payload) return null;
      const valid = deserializeAccount(JSON.stringify(env.payload));
      if (!valid) return null;
      return { ...env, payload: valid };
    } catch {
      return null;
    }
  }
}

const timeProvider = new LocalTimeProvider();
const saveRepo = new LocalSaveRepository();

export function loadAccountFromStorage(): GameStore {
  const existing = saveRepo.load();
  if (existing) {
    const store = new GameStore(existing.payload);
    store.processOfflineCatchUp(timeProvider.nowMs());
    return store;
  }
  const fresh = new GameStore(createInitialAccount(timeProvider.nowMs()));
  saveAccountToStorage(fresh);
  return fresh;
}

export function saveAccountToStorage(store: GameStore): void {
  const state = store.getState();
  state.lastSavedAt = timeProvider.nowMs();
  state.revision += 1;
  saveRepo.save({
    schemaVersion: SAVE_SCHEMA_VERSION,
    accountId: state.accountId,
    revision: state.revision,
    updatedAtUtcMs: state.lastSavedAt,
    payload: JSON.parse(serializeAccount(state)),
  });
}

export function setupAutoSave(store: GameStore): () => void {
  const intervalId = window.setInterval(() => {
    saveAccountToStorage(store);
  }, 15000);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      saveAccountToStorage(store);
    } else if (document.visibilityState === 'visible') {
      store.processOfflineCatchUp(timeProvider.nowMs());
    }
  };

  const onBeforeUnload = () => {
    saveAccountToStorage(store);
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('beforeunload', onBeforeUnload);

  return () => {
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
}
