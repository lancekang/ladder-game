import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { DiceGame } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";

const item = contentBySlug("dice");
export const metadata: Metadata = { title: item.title, description: item.summary };

export default function Page() {
  return (
    <>
      <PageIntro slug="dice" />
      <DiceGame />
    </>
  );
}
