import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { LadderGame } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("ladder");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function Page() {
  return (
    <>
      <PageIntro slug="ladder" />
      <LadderGame />
    </>
  );
}
