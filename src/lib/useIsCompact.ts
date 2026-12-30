import { useSyncExternalStore } from "react";

export const COMPACT_QUERY = "(max-width: 1023px)";

function subscribe(notify: () => void) {
  const query = window.matchMedia(COMPACT_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/** True untuk HP dan tablet: memakai tata letak kanvas penuh dengan panel bawah. */
export function useIsCompact(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false
  );
}
