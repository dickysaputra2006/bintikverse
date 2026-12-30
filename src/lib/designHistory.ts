import type { CanvasObjectItem, ViewSide } from "@/types/bintik";

export interface StudioSnapshot {
  templateId: string;
  selectedSize: string;
  frontItems: CanvasObjectItem[];
  backItems: CanvasObjectItem[];
}

export interface DesignHistory {
  past: StudioSnapshot[];
  present: StudioSnapshot;
  future: StudioSnapshot[];
  coalesceKey: string | null;
  coalesceAt: number;
}

const HISTORY_LIMIT = 40;
const COALESCE_MS = 900;

export function createHistory(present: StudioSnapshot): DesignHistory {
  return { past: [], present, future: [], coalesceKey: null, coalesceAt: 0 };
}

/**
 * Menyimpan keadaan baru. Perubahan beruntun dengan `coalesceKey` yang sama (menggeser
 * slider, memilih warna) digabung menjadi satu langkah Undo.
 */
export function pushHistory(
  history: DesignHistory,
  next: StudioSnapshot,
  coalesceKey: string | null = null,
  now = Date.now()
): DesignHistory {
  if (next === history.present) return history;
  const merge =
    coalesceKey !== null &&
    coalesceKey === history.coalesceKey &&
    now - history.coalesceAt < COALESCE_MS;
  return {
    past: merge ? history.past : [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    coalesceKey,
    coalesceAt: now,
  };
}

export function undoHistory(history: DesignHistory): DesignHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    coalesceKey: null,
    coalesceAt: 0,
  };
}

export function redoHistory(history: DesignHistory): DesignHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
    coalesceKey: null,
    coalesceAt: 0,
  };
}

/** Mengubah motif pada satu sisi saja; sisi lain tidak pernah tersentuh. */
export function updateSide(
  snapshot: StudioSnapshot,
  side: ViewSide,
  mutate: (items: CanvasObjectItem[]) => CanvasObjectItem[]
): StudioSnapshot {
  const key = side === "tampak_depan" ? "frontItems" : "backItems";
  const nextItems = mutate(snapshot[key]);
  return nextItems === snapshot[key] ? snapshot : { ...snapshot, [key]: nextItems };
}
