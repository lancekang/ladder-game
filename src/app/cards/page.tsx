import type { Metadata } from "next";
import { DeckArena } from "@/components/games/loaders";

export const metadata: Metadata = {
  title: "올스타 덱 아레나",
  description: "사내 전용 1,050장 캐릭터 수집형 5:5 턴제 덱 배틀 아레나",
};

export default function CardsPage() {
  return <DeckArena />;
}
