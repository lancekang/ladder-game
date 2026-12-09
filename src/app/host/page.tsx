import type { Metadata } from "next";
import { HostScheduler } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("host");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function Page() {
  return <HostScheduler />;
}
