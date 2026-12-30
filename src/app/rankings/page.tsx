import type { Metadata } from "next";
import { RankingDashboard } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("rankings");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function RankingsPage() {
  return <RankingDashboard />;
}
