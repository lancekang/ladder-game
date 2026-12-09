import { createMemoryStore, useStore } from "./local-store";

/**
 * Open state of the host-schedule dock shown above every game. Kept in memory
 * so it survives client-side navigation between games but not a reload.
 */
const dockStore = createMemoryStore(() => ({ open: false, pulse: 0 }));

export const useHostDock = () => useStore(dockStore);

export function setHostDockOpen(open: boolean) {
  dockStore.update((s) => ({ ...s, open }));
}

/** Opens the dock and asks it to scroll into view and flash (after an assignment). */
export function revealHostDock() {
  dockStore.update((s) => ({ open: true, pulse: s.pulse + 1 }));
}
