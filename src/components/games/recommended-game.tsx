"use client";

import Link from "next/link";
import { useState } from "react";
import { GAMES } from "@/lib/content";
import { randomInt } from "@/lib/random";

export default function RecommendedGame() {
  const [game] = useState(() => GAMES[randomInt(GAMES.length)]);
  return (
    <Link
      className="ink-box flex min-h-11 shrink-0 flex-col items-center justify-center rounded-lg min-[530px]:flex-row min-[530px]:gap-1 bg-primary px-3 py-2 text-center text-xs sm:px-5 sm:py-3 sm:text-sm font-bold text-primary-foreground"
      href={game.href}
      prefetch={false}
    >
      {game.emoji} {game.title} <span className="block min-[530px]:inline">시작 →</span>
    </Link>
  );
}
