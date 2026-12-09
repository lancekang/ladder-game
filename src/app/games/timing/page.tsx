import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { TimingGame } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("timing");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function Page() {
  return (
    <>
      <PageIntro slug="timing" />
      <TimingGame />
    </>
  );
}
