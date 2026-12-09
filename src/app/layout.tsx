import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/site-header";
import { HolidaySync } from "@/components/holiday-sync";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "한 칸의 운 · 파티 & 스코어 미니게임",
    template: "%s · 한 칸의 운",
  },
  description: "사다리게임, 동물 경주, 표적 터치 등 파티 & 스코어 미니게임과 오피스 호스트 당번표",
};

export const viewport: Viewport = {
  themeColor: "#153c35",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pt-6 pb-14 md:px-7">{children}</main>
        <footer className="pb-8 text-center text-xs text-[#958b97]">
          입력한 이름, 결과 및 스코어 랭킹은 이 브라우저 안에서만 저장됩니다.
        </footer>
        <HolidaySync />
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
