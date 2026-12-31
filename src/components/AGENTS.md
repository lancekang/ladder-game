# UI · 컴포넌트 · 디자인 시스템 규칙

단일 진실 공급원(SSOT): [DESIGN_SYSTEM.md](../../docs/DESIGN_SYSTEM.md) · [globals.css](../app/globals.css) · [theme.ts](../lib/theme.ts) · [game-layout.tsx](./game-layout.tsx)

## 색상 토큰 & 반경

- raw hex 및 raw Tailwind 색상(`bg-amber-*`, `text-indigo-*` 등)을 사용하지 않는다. 예외는 고유 일러스트 아트워크(예: `swamp.svg`/`croc.module.css`, 주사위 상아 면, 신호등 의미 고정 색)뿐이다.
- CSS 모듈에서는 `:root` 실정의 변수(`--arena*`, `--muted`, `--secondary-foreground` 등)만 참조한다. Tailwind `@theme` 전용 별칭을 CSS 모듈에서 직접 참조하지 않는다.
- 허용 반경은 **`6px` · `8px` · `12px`** 3단계(원형 배지·아바타 `rounded-full` 제외)로 고정한다.
- 넓은 배경에 `backdrop-filter`를 쓰지 않는다. 흐림 효과는 고정 `.action-bar`와 모달 `::backdrop`에만 제한한다.

## 공통 컴포넌트 관례

- 브라우저 기본 `window.confirm()` / `window.alert()` 대신 `askConfirm()` (`ConfirmDialog`) 네이티브 모달 `<dialog>`를 사용한다.
- 네이티브 `<input type="checkbox">` 대신 `@/components/ui/checkbox`를 사용한다.
- 어두운 `--arena` 표면 위의 `<CopyResult>`는 `tone="arena"`를 명시한다(CSS 모듈 비레이어 `button` 스타일로 덮어쓰기 금지).
- 헤더 `DropdownMenu`는 스크롤 락 방지를 위해 `modal={false}`를 유지한다.
- 모든 내부 `<Link>`에 `prefetch={false}`를 지정한다.
- 게임 화면은 `GameLayout` / `Panel`(`onReset` 전달) / `Stage` / `ActionBar`(슬롯 개수 유지 및 `lockKey` 전환)를 사용한다.

## 접근성 · 모션 · 테마

- 상호작용 버튼·모달 닫기(`×`)는 최소 **`44×44px`**, 보조 컴팩트 컨트롤은 `40px` 이상을 유지한다.
- 상태 변화당 `aria-live="polite"` / `role="status"`는 **1곳**만 갱신한다(확률 바·목록 전체를 감싸지 않는다).
- 애니메이션/트랜지션은 `prefers-reduced-motion: no-preference` 또는 `motion-safe:` 안에 두고, JS 연출 호출 전 `prefersReducedMotion()`을 확인한다.
- SVG `<defs>` ID는 `useId()`로 생성해 다중 마운트 충돌을 방지한다.
- UI 변경 시 6개 테마(`lavender`, `soda`, `night`, `neon`, `sakura`, `midnight`) 대비를 확인한다.
