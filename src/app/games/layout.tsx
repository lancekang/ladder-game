import { HostDock } from "@/components/games/loaders";

/** Every game page shares the collapsible host schedule at the top. */
export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <HostDock />
      {children}
    </>
  );
}
