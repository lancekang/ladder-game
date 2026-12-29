import { GameTools } from "@/components/play-tools";

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return <GameTools>{children}</GameTools>;
}
