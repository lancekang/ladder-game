import type { Metadata } from "next";
import { SquadManager } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("squads");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function SquadsPage() {
  return <SquadManager />;
}
