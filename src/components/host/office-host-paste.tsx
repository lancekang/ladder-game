"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { officeHostBookmarkletHref } from "@/lib/office-host-paste";

/**
 * How to register the copied schedule on the office host schedule page: drag
 * the bookmarklet to the bookmarks bar once, then run it on that page.
 */
export default function OfficeHostPaste() {
  const linkRef = useRef<HTMLAnchorElement>(null);

  // React blocks `javascript:` URLs in href, so the bookmarklet is set on the DOM directly.
  useEffect(() => {
    linkRef.current?.setAttribute("href", officeHostBookmarkletHref());
  }, []);

  return (
    <div className="mt-3.5 rounded-2xl border-[1.5px] border-input bg-field p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-extrabold">📺 오피스 호스트 스케줄에 붙여넣기</span>
        <span className="text-[11px] text-subtle">오피스 호스트 화면의 저장 버튼을 대신 눌러 줘요.</span>
      </div>
      <ol className="mb-3 list-inside list-decimal space-y-1 text-xs leading-relaxed text-foreground">
        <li>
          아래 <b>「오피스 호스트 붙여넣기」</b> 버튼을 브라우저 북마크바로 끌어다 놓아요. (처음 한 번만)
        </li>
        <li>
          이 화면에서 <b>📋 당번표 복사</b>를 눌러요.
        </li>
        <li>
          오피스 호스트 스케줄 화면을 열고 북마크를 눌러요. 붙여 넣은 내용을 확인한 뒤 <b>등록</b>을 누르면 날짜마다
          저장돼요.
        </li>
      </ol>
      <a
        ref={linkRef}
        draggable
        onClick={(e) => {
          e.preventDefault();
          toast.info("클릭이 아니라 북마크바로 끌어다 놓아 주세요. 북마크바는 Ctrl+Shift+B로 열 수 있어요.");
        }}
        className="inline-flex h-10 cursor-grab items-center rounded-lg border-[1.5px] border-ink bg-secondary px-4 text-sm font-bold text-secondary-foreground shadow-[0_3px_0_var(--color-ink-shadow)] active:cursor-grabbing"
        title="북마크바로 끌어다 놓으세요"
      >
        🔖 오피스 호스트 붙여넣기
      </a>
    </div>
  );
}
