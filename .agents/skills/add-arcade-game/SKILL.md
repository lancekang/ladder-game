---
name: add-arcade-game
description: >-
  콘텐츠 레지스트리(src/lib/content.ts), GameLayout, ActionBar, 랭킹 모드, 정적 Export 규칙에 따라
  DFLUID ARCADE에 새로운 파티·스코어 미니게임(또는 게임 모드)을 추가하는 방법을 안내합니다.
  src/app/games/ 아래에 새 라우트를 만들거나 신규 게임을 등록할 때 사용합니다.
---

# 아케이드 게임 추가 (Add Arcade Game)

DFLUID ARCADE에 새 미니게임을 추가할 때 따르는 단계별 체크리스트입니다.

## 추가 절차

1. **콘텐츠 메타데이터 등록** (`src/lib/content.ts`):
   - 고유 `slug`, `href: "/games/<slug>"`, `emoji`, 한국어 `title`/`summary`, `category`(`"party"` 또는 `"score"`), 스코어 게임인 경우 `ranked: true`로 `ContentItem` 항목을 추가합니다.
   - 다른 에이전트가 `src/lib/content.ts`를 수정 중이라면 먼저 담당 범위를 조율합니다.

2. **라우트 및 게임 컴포넌트 생성**:
   - 라우트: `src/app/games/<slug>/page.tsx` (서버 전용 API 없이 정적 Export 호환 유지).
   - 컴포넌트: `src/components/games/<slug>-game.tsx` (`GameLayout`, 옵션이 있는 경우 `onReset`을 전달한 `Panel`, `Stage`, `StageHeader`, `ActionBar` 사용).
   - 단계 전환 시 `ActionBar` 슬롯 개수를 일정하게 유지하고, 연타 오동작을 막기 위해 `lockKey`를 갱신합니다.
   - 모든 내부 링크에는 `<Link prefetch={false}>`를 지정합니다.

3. **스코어 게임 연동** (`ranked: true`인 경우에만 해당):
   - **공식 개인 모드(`official`, 기본)**: 로그인된 `@dfluid.kr` 계정 기준, 접이식 `RankingDock`이 있는 2컬럼 레이아웃을 지원합니다.
   - **함께 하기 모드(`together`)**: 로컬 플레이용 우측 `300px` `LiveBoard`가 있는 3컬럼 레이아웃을 지원합니다.
   - `src/lib/scores.ts`, `src/lib/personal-ranking.ts`, `/cup`(미니 올림픽), 일일 카드 팩 미션과의 연동 지점을 점검합니다.

4. **디자인 및 접근성 규칙 준수**:
   - `src/components/AGENTS.md` 및 `docs/DESIGN_SYSTEM.md`를 확인합니다.
   - 역할 토큰(`--arena*`, `--primary`, `--warn-soft` 등)과 숫자 정렬용 `tabular-nums`를 사용합니다.
   - 최소 터치 타깃 `44×44px`, 상태 변화당 단일 `aria-live` 영역, `prefers-reduced-motion` 분기, SVG `<defs>` `useId()` 생성을 지킵니다.

5. **검증**:
   - `npm run lint`를 실행합니다.
   - `NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build`를 실행한 뒤 `out/games/<slug>/index.html` 생성 여부를 확인합니다.
     ```bash
     node .agents/skills/static-release-check/scripts/check-static.mjs --check-out
     ```
   - 모바일 접이식 `Panel`과 6개 테마(`lavender`, `soda`, `night`, `neon`, `sakura`, `midnight`)를 점검합니다.
