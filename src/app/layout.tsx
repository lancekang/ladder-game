import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { HolidaySync } from "@/components/holiday-sync";
import { TeamSync } from "@/components/team-sync";
import { SquadSync } from "@/components/squad-sync";
import { Toaster } from "@/components/ui/sonner";
import { ConfirmHost } from "@/components/confirm-dialog";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/theme";
import { teamRankingEnabled } from "@/lib/supabase-rpc";
// Pretendard (OFL): the dynamic-subset build only downloads the glyph ranges a page uses.
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "DFLUID ARCADE · 파티 & 스코어 미니게임",
    template: "%s · DFLUID ARCADE",
  },
  description: "사다리게임, 동물 경주, 표적 터치 등 파티 & 스코어 미니게임과 오피스 호스트 당번표",
};

export const viewport: Viewport = {
  themeColor: "#f0edff",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The inline script may change data-theme / class before hydration.
    <html lang="ko" data-theme={DEFAULT_THEME} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pt-6 pb-14 md:px-7">{children}</main>
        <footer className="px-4 pb-8 text-center text-xs text-subtle">
          <p>
            {teamRankingEnabled
              ? "입력한 이름, 결과 및 스코어 랭킹은 이 브라우저에 저장됩니다. 팀에 참여하면 스코어 게임 기록이 팀 랭킹 서버에도 올라갑니다."
              : "입력한 이름, 결과 및 스코어 랭킹은 이 브라우저 안에서만 저장됩니다."}
          </p>
          <p className="mt-2">
            <Link href="/design/" prefetch={false} className="inline-flex min-h-8 items-center underline underline-offset-4 hover:text-foreground">
              디자인 시스템
            </Link>
          </p>
        </footer>
        <HolidaySync />
        <SquadSync />
        <TeamSync />
        <ConfirmHost />
        <Toaster position="bottom-center" offset={{ bottom: 92 }} mobileOffset={{ bottom: 92 }} />
      </body>
    </html>
  );
}
