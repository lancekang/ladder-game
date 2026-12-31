# DFLUID ARCADE · 디자인 시스템 & 컨벤션

이 문서는 **DFLUID ARCADE**의 모든 게임·도구 화면이 공유하는 시각 언어, 역할 토큰, 컴포넌트 규칙, 접근성·모션 컨벤션을 정의합니다. 라이브 미리보기와 실시간 테마 전환 확인은 앱의 **`/design/`** 페이지에서 볼 수 있습니다.

- **핵심 콘셉트:** *Glass Chrome + Deep Arcade Arena*
  - 바깥 셸·설정 패널·랭킹·하단 액션 바는 각 테마의 밝은/어두운 유리 표면(`--stage`, `--card`, `--well`)을 사용합니다.
  - 실제 승부가 벌어지는 중심 무대(주사위 테이블, 폭탄 턴 배너, 반응속도 패드, 표적 경기장, 타이밍 크로노미터, 사다리 시상식)는 각 테마의 hue에서 파생된 **깊은 아케이드 톤(`--arena*`)**으로 집중도와 대비를 높입니다.
- **단일 진실 공급원(SSOT):** [globals.css](../src/app/globals.css) · [theme.ts](../src/lib/theme.ts) · [game-layout.tsx](../src/components/game-layout.tsx)

---

## 1. 색상 역할 토큰 (`ROLE` only)

컴포넌트와 CSS 모듈에서는 **raw hex나 raw Tailwind 색(`amber-*`, `indigo-*` 등)을 직접 쓰지 않습니다.** 예외는 고유 일러스트 아트워크(예: 악어 늪지대 `swamp.svg`/`croc.module.css`, 주사위 상아 면, 신호등의 의미 고정 색 red/yellow/green)뿐입니다.

### 1.1 기본 역할 토큰

| 그룹 | 토큰 | 용도 |
|---|---|---|
| Neutrals | `--background`, `--foreground`, `--card`, `--stage`, `--field`, `--well`, `--border`, `--ink`, `--ink-shadow`, `--muted`, `--muted-foreground` | 배경, 카드/무대 표면, 입력 필드, 안쪽 우물 영역, 구분선, 보조 텍스트 |
| Primary | `--primary`, `--primary-foreground`, `--secondary`, `--secondary-foreground`, `--primary-line` | 선택된 항목, 활성 탭, 진행률 바, 배지 |
| Accent / Hot | `--accent`, `--accent-foreground`, `--accent-soft`, `--accent-line`, `--hot`, `--hot-foreground` | 화면당 1개의 주요 실행 버튼(`cta`), 진행 중 강조(정지·2차 굴리기) |
| Control | `--control`, `--ring` | 누를 수 있는 요소의 테두리(표면 대비 3:1 이상), `:focus-visible` 포커스 링 |
| Status | `--success`/`-foreground`/`-soft`/`-line`, `--danger`/`-foreground`/`-soft`/`-line`, `--warn`/`-foreground`/`-soft`/`-line`/`-ink`, `--info`/`-foreground`, `--destructive` | 안전/성공, 폭발/오류/초기화, 1위/당첨/주의. 솔리드 상태 배경(`bg-danger`, `bg-success`, `bg-info`, `bg-warn`) 위 텍스트에는 반드시 대응 `*-foreground` 토큰을 사용해 라이트/다크 6개 테마 모두 4.5:1 이상 대비를 보장 |

### 1.2 아케이드 무대 토큰 (`--arena*`)

| 토큰 | 용도 |
|---|---|
| `--arena` | 아케이드 무대 본체 배경(하단/베이스) |
| `--arena-top` | 무대 상단 그라데이션 · 보조 버튼 면 |
| `--arena-well` | 이중 베벨 안쪽 테두리 · 결과 박스 반투명 베이스 · 모달 backdrop |
| `--arena-line` | 무대 외곽 테두리(1~2px) |
| `--arena-glow` | 중심부 방사형 조명(`color-mix`로 투명도 제어) |
| `--arena-ink` | 무대 위 기본 텍스트·아이콘(항상 고대비) |
| `--arena-muted` | 무대 위 보조 라벨·힌트 |
| `--arena-gold` | 점수, 확률, 당첨자, 1위 강조 |
| `--arena-gold-ink` | `--arena-gold` 버튼/배지 위 어두운 텍스트 |

### 1.3 6개 테마 `--arena*` 매트릭스

| 테마 | 모드 | `--arena` | `--arena-top` | `--arena-gold` | 느낌 |
|---|---|---|---|---|---|
| `lavender` (기본) | Light | `#1c1738` | `#4b3d86` | `#ffdc81` | 딥 인디고 아케이드 |
| `soda` | Light | `#0c2b38` | `#1a586e` | `#ffcf7a` | 딥 오션 틸 |
| `night` | Dark | `#19152b` | `#3e3369` | `#ffe07d` | 딥 오로라 인디고 |
| `neon` | Dark | `#091224` | `#163354` | `#ffde6a` | 딥 사이버 네이비 |
| `sakura` | Light | `#2c162b` | `#632f58` | `#ffd982` | 딥 플럼 버건디 |
| `midnight` | Dark | `#0a1428` | `#1d3664` | `#ffda72` | 딥 로열 네이비 |

---

## 2. 타이포그래피 & 수치 규칙

- **글꼴:** `Pretendard Variable` (dynamic subset, `--font-sans`)
- **단위 & OS 배율 연동 (WCAG 1.4.4 / 1.4.12):** 글자 크기는 고정 `px`(`text-[10px]`, `text-[11px]`) 대신 `rem` 단위 유틸리티(`text-xs`=`0.75rem`, `text-[0.8125rem]`, `text-sm`=`0.875rem`, `text-base`=`1rem`)를 사용하고 `<meta name="text-scale" content="scale" />`로 OS/브라우저 텍스트 확대(최대 200%)를 존중합니다(`:root`/`html` 고정 `font-size` 지정 금지).
- **가독성 최소 하한선:** 한글 자소 뭉개짐 방지를 위해 소형 배지·캡션도 최소 **`0.75rem` (`12px`, `text-xs`)** 이상을 유지합니다(`12px` 미만 금지; 텍스트 컨테이너는 고정 `height` 대신 `min-h-*` 우선).
- **한글 줄바꿈:** `word-break: keep-all; overflow-wrap: anywhere;` (`body` 기본 적용)
- **숫자 정렬:** 점수·타이머·확률·시간·순위표는 반드시 `tabular-nums` (`font-variant-numeric: tabular-nums`)
- **계층 스케일:**
  - 페이지 제목(`h1`): `text-base font-black md:text-2xl` (홈 히어로 `clamp(17px,5vw,24px) md:text-3xl`)
  - 섹션/스테이지 제목(`h2`): `text-base font-bold md:text-lg`
  - 단계 라벨(`StepLabel`): `11px`, `font-extrabold`, `tracking-[1px]`, `text-subtle` (영문·단계 캡션 예외; 일반 본문·칩·설명에 소형 `px` 금지)
  - 본문·스킬/규칙 설명: `14px~16px` (`text-sm`~`text-base`), 필터 칩·보조 메타: `13px~14px` (`text-[0.8125rem]`~`text-sm`), 모바일 입력창: `16px` (`text-base md:text-sm`), 배지/캡션 하한선: `12px` (`text-xs`)
  - 대형 점수/크로노미터: `clamp(32px, 8vw, 64px)`, `font-black`

---

## 3. 반경(Radius) · 테두리 · 표면

허용 반경은 **3단계(`6px · 8px · 12px`)**로 고정합니다(원형 배지·아바타 `rounded-full` 제외).

- **`6px` (`--radius-sm`)**: 배지(`PhaseBadge`), 소형 태그
- **`8px` (`--radius` / `--radius-md` / `--radius-lg` / `--radius-xl`)**: 버튼, 입력 필드, `ActionBar` 버튼, 리스트 행(`.entry`), 타일
- **`12px` (`--panel-radius` / `--radius-2xl`~`4xl`)**: 카드(`Panel`, `Stage`), 아케이드 무대 패널(`.table`, `.arena`, `.panel`, `.modal`, `.timer-screen`)
- **표면 유틸리티:**
  - `.ink-box` / `.ink-box-sm`: 반투명 유리 카드(`--stage` 78% + `--glass-edge` 1px + `--glint`/`--shade` 그림자)
  - `.dot-grid`: 16px 점 격자(`--dot`) — 사다리 등 밝은 보드 우물
  - `.timer-screen`: `--arena*` 이중 베벨 크로노미터 계기판
  - **성능 주의:** 넓은 배경 `backdrop-filter` 사용 금지. 흐림 효과는 고정 76px `.action-bar`와 모달 `::backdrop`에만 제한합니다.

---

## 4. 레이아웃 & 하단 액션 바

- **공통 그리드 (`.play-grid`):**
  - 모바일(`< 768px`): 1열 (`Panel`은 요약 바 접이식)
  - 태블릿(`768px~1179px`): `280px minmax(0,1fr)` (랭킹은 하단 전폭)
  - 데스크톱(`>= 1180px`, 랭킹 포함 게임): `280px minmax(0,1fr) 300px`
  - 단, `pass-stage`(악어·반응속도)처럼 좌측 패널 내용이 짧은 화면은 `.play-grid:has(.pass-stage) > section:first-child { align-self: start; }`로 불필요한 빈 세로 여백을 막습니다.
- **고정 하단 `ActionBar`:**
  - 높이 `calc(76px + env(safe-area-inset-bottom))`, `body:has(.action-bar)`에 동일 `padding-bottom` 예약.
  - 모든 단계에서 슬롯 개수(`left · main · right` 또는 올림픽 `left · main`)를 유지해 버튼 위치가 흔들리지 않게 합니다.
  - 사용할 수 없는 상태는 `disabled`, 누를 수 없는 안내 문구는 `hint: true`(`.bar-hint`)로 표시합니다.
  - 단계 전환 시 `lockKey`를 반드시 바꿔 연타 오동작을 막고, 타이밍 정지처럼 첫 프레임 반응이 필요한 경우에만 `immediate`를 켭니다.

---

## 5. 공통 컴포넌트 사용 규칙

| 컴포넌트 | 규칙 |
|---|---|
| `GameLayout` / `Panel` / `Stage` | 게임별 임의 폭·간격 금지. 옵션이 있는 게임은 `Panel`에 `onReset` 전달. |
| `StageHeader` / `PhaseBadge` | 현재 단계 라벨과 제목을 한 줄 구조로 정렬. |
| `HudGrid` | 3열 고정 요약 카드(점수 · 콤보 · 시간 등), `tabular-nums`. |
| `CopyResult` | 기본 밝은 표면은 `tone="default"`, 어두운 `--arena` 표면 위에서는 **`tone="arena"`** 명시 (CSS 모듈의 비레이어 `button { color: white }` 오버라이드 금지). |
| `StatusLine` | 진행/오류 안내. `role="status" aria-live="polite"` 내장이므로 다른 영역과 중복 낭독하지 않게 배치. |
| `Checkbox` | 네이티브 `<input type="checkbox">` 대신 항상 `@/components/ui/checkbox` 사용. |
| `ScrollStrip` | 가로 스크롤 탭/필터 행은 `@/components/ui/scroll-strip`을 사용해 오버플로 시 양끝 알파 페이드(`mask-image`)와 `40×40px` 좌/우 스크롤 버튼을 제공(윈도우 마우스 휠 접근성 보장). |
| `LiveBoard` | 여러 명이 순서대로 기록을 내는 게임의 실시간 순위판(`점` / `ms`). |
| `Awards` `<dialog>` | `showModal()`로 열고 `closedby="any"` + 미지원 브라우저(Safari 등)용 `getBoundingClientRect()` backdrop 클릭 폴백 포함, 닫기 후 `focus({ preventScroll: true })`로 포커스 복귀. |
| `ConfirmDialog` / `askConfirm` | 브라우저 기본 `window.confirm()` 대신 네이티브 모달 `<dialog>` 사용. `RootLayout`의 `<ConfirmHost />`가 전역 처리하며 `showModal()`, `closedby="any"` + `pointerdown`/`pointerup` 폴백, `overscroll-behavior: contain`, `returnValue` 초기화, 위험 확인 시 취소 버튼 `autoFocus`, 아이콘 없는 상단 텍스트 중앙 정렬, 하단 1:1 수평 정렬 solid 버튼(`secondary` · `primary`/`destructive`) 적용. |
| `SquadSwitcher` · `/squads/` | 플로우·코어·싱크 등 스쿼드 단위 전환(`aria-pressed` + `Check` 비색상 표시, 280px 사이드바에서는 관리 링크를 상단 행으로 분리해 전폭 확보) 및 전용 관리 페이지에서 스쿼드·멤버 CRUD/이동/섞어 뽑기 지원. 멤버 아바타는 `color-mix(in srgb, <palette> 64%, var(--arena-well))` + `--arena-ink`로 6개 테마 WCAG AA 대비를 유지하고, 폼 모달은 `ConfirmDialog`와 동일한 네이티브 `<dialog>` 프레임(`ModalFrame`), 5개 이하 스쿼드는 원탭 라디오 칩(6개 이상 `<select>`), `44×44px` 닫기 버튼을 적용. |
| `<Link prefetch={false}>` | Next 16 정적 export(`output: "export"`, `trailingSlash: true`)에서 RSC 프리페치 404와 aborted `HEAD` 요청을 방지하기 위해 모든 내부 링크에 `prefetch={false}` 지정. |
| 게임별 아케이드 연출 | `bomb` `TileArt` 인라인 SVG(`useId()`), `timing` 크로노미터 눈금 게이지(`rAF` `scaleX` + `EyeOff` 블라인드 + 결과 핀), `target` 크로스헤어·코너 브래킷·`.boss` 배지, `cup` 최종 시상대(`--arena*`). |

---

## 6. 접근성 · 모션 · 안전장치

- **터치 타깃:** 모든 상호작용 버튼·모달 닫기(`×`) 버튼은 최소 **`44×44px`** (`size-11` / `min-h-11`, 닫기 아이콘 `20px`), 보조 컴팩트 컨트롤은 예외 없이 `40px` 이상(`min-h-10`) 유지.
- **포커스:** 기본 `:focus-visible`은 `3px solid var(--ring); outline-offset: 3px;`. 카드/칸에 `ring-offset-*`을 쓸 때는 반드시 배경에 맞는 색(`ring-offset-well` 등)을 지정합니다.
- **라이브 리전:** 한 상태 변화당 `aria-live="polite"` / `role="status"`는 **1곳**만 갱신되도록 분리합니다(확률 바·목록 전체를 감싸지 않기).
- **이모지/아이콘 접근성:** 장식 이모지는 `aria-hidden="true"`. 역할 없는 `<span>`에 `aria-label`을 달지 말고 `.sr-only` 텍스트를 병기합니다.
- **모션:** 모든 애니메이션/트랜지션은 `@media (prefers-reduced-motion: no-preference)` 또는 `motion-safe:` 안에 두고, JS `celebrate`/`flashScreen` 호출 전 `prefersReducedMotion()`을 확인합니다.
- **SVG & 배열 안전장치:** SVG `<defs>` ID는 `useId()`로 생성해 다중 마운트 충돌을 방지하고, 배경 SVG 비율 왜곡(`preserveAspectRatio="none"` + `100% 100%`)을 금지합니다(`xMidYMid slice` + `cover`). 마스코트 순환은 `mascotAt()`(음수 인덱스 안전 모듈로)을 사용합니다.

---

## 7. Do / Don't 빠른 체크

| 구분 | Do ✅ | Don't ❌ |
|---|---|---|
| 색상 | `var(--arena*)`, `var(--warn-soft)`, `var(--primary)` 역할 토큰 사용 | CSS 모듈·TSX에 `#201b42`, `bg-amber-200`, `text-indigo-200` 직접 작성 |
| CSS 모듈 변수 | `:root` 실정의 변수(`var(--muted)`, `var(--secondary-foreground)`) 또는 `--color-*` 사용 | Tailwind `@theme` 전용 별칭(`var(--primary-soft)`, `var(--primary-ink)`)을 CSS 모듈에서 직접 참조 |
| 정적 링크 | Next 16 정적 export의 모든 내부 `<Link>`에 `prefetch={false}` | 기본 프리페치 방치(`__next.*.__PAGE__.txt` 404 유발) |
| 결과 복사 | 어두운 무대 안에서는 `<CopyResult tone="arena" />` | `.panel button { color: white }`로 Tailwind 유틸리티 덮어쓰기 |
| 포커스 링 | `ring-2 ring-(--player) ring-offset-2 ring-offset-well` | 오프셋 색 없는 `ring-offset-2` (다크 테마 흰 테두리 노출) |
| 배경 이미지 | `preserveAspectRatio="xMidYMid slice"` + `background-size: cover` | `preserveAspectRatio="none"` + `100% 100%` (원형 찌그러짐) |
| 체크박스 | `@/components/ui/checkbox` | 기본 네이티브 `<input type="checkbox">` |
| 모달 닫기 | `<dialog closedby="any">` + backdrop rect 폴백 + `×` 버튼 | ESC/버튼만 허용하거나 포커스 복귀 누락 |
| 확인 대화상자 | `askConfirm()` / `<ConfirmDialog>` 네이티브 모달 `<dialog>` (위험 작업은 취소 `autoFocus`) | 브라우저 기본 `window.confirm()` 호출, `role="dialog"`/`aria-modal` 중복 지정 |
| 상태 낭독 | 변경되는 문구 `<span>`/`<p>`에만 `role="status"` | 확률 바·목록(`<ol>`) 전체를 `aria-live`로 감싸기 |
| 반경 | `6px` · `8px` · `12px` 3단계만 사용 | 임의의 `10px`, `14px`, `18px` 혼용 |
| 솔리드 상태 배지 | `bg-danger text-danger-foreground`, `bg-warn text-warn-foreground` 등 대응 토큰 조합 | `bg-danger text-white`, `bg-warn text-warn-ink` (다크 테마 대비 붕괴) |
| 가로 필터·탭 | `<ScrollStrip>`으로 페이드 + 좌/우 이동 버튼 제공 | 스크롤바 숨김 + 끝단 칩 무표시 잘림 |
