import { createMemoryStore, useStore } from "./local-store";

/**
 * Open state of the host-schedule dock shown above every game. Kept in memory
 * so it survives client-side navigation between games but not a reload.
 */
const dockStore = createMemoryStore(() => ({ open: false }));

export const useHostDock = () => useStore(dockStore);

export function setHostDockOpen(open: boolean) {
  dockStore.set({ open });
}
