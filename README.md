# 한 칸의 운 · 파티 & 스코어 미니게임

브라우저에서 즐기는 한국어 파티·스코어 미니게임 모음과 오피스 호스트 당번표입니다.
Next.js(App Router) 정적 export로 빌드되어 GitHub Pages 같은 정적 호스팅에 올릴 수 있습니다.

## 기술 스택

- Next.js 16 (App Router, `output: "export"`) · React 19 · TypeScript
- Tailwind CSS v4 · shadcn/ui (Radix, `src/components/ui`)
- 기본은 서버·DB 없음: 명단, 랭킹, 당번표는 브라우저 `localStorage`에 저장
- 선택: Supabase를 연결하면 스코어 게임의 **팀 랭킹**(팀 코드로 여러 기기 기록 공유)이 켜짐

## 실행

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build    # 정적 파일이 out/ 에 생성됨
```

GitHub Pages 프로젝트 사이트(`https://<user>.github.io/<repo>/`)로 배포할 때는 경로 접두사를 지정해서 빌드합니다.

```bash
NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build
```

## 라우트

| 경로 | 내용 |
|---|---|
| `/` | 콘텐츠 허브 (카테고리별 카드) |
| `/games/ladder` | 🪜 사다리게임: 꽝·당첨 / 이달 호스트 날짜 / 직접 입력 |
| `/games/race` | 🏁 동물 경주: 10종 동물, 실시간 순위 중계 |
| `/games/bomb` | 💣 복불복 폭탄: 차례대로 칸을 눌러 폭탄 피하기 |
| `/games/target` | 🎯 표적 터치: 25초 콤보 점수 (랭킹) |
| `/games/timing` | ⏱️ 정밀 타이밍: 숫자가 가려진 채 목표 시간 맞추기 (랭킹) |
| `/games/dice` | 🎲 주사위 2번: 합계 2~12로 순위 (랭킹) |
| `/host` | 🏢 오피스 호스트 당번표: 기본 11~20일 월~목, 달마다 날짜·빠지는 사람 조정 (KR 공휴일 API 연동) |

당번표는 달마다 상황이 달라서 사람이 직접 정합니다. 달력에서 호스트 날짜를 넣고 빼고, 이번 달 빠지는 사람을 체크한 뒤, 날짜별로 호스트를 고릅니다. 게임 결과가 당번표에 자동으로 들어가지는 않습니다.

### 오피스 호스트 스케줄에 붙여넣기

오피스 호스트 스케줄 사이트는 자기 화면에서만 저장을 받기 때문에 이 사이트가 직접 등록하지 않습니다. 대신 `/host` 아래의 **🔖 오피스 호스트 붙여넣기** 북마크릿(`src/lib/office-host-paste.ts`)을 북마크바에 끌어다 두고,

1. `/host`에서 **📋 당번표 복사**
2. 오피스 호스트 스케줄 화면을 열고 북마크 클릭 → 붙여 넣은 내용 미리보기 확인 → **등록**

하면 날짜마다 그 화면의 "날짜 직접 선택" 입력칸을 채우고 저장 버튼을 눌러 줍니다. 미배정 날짜는 건너뜁니다. 그 화면 구조가 바뀌면 북마크릿을 고쳐야 합니다.

## 구조

```
src/
  app/                    라우트 (페이지는 서버 컴포넌트, 메타데이터 담당)
  components/
    games/                게임별 클라이언트 컴포넌트 + loaders.tsx(클라이언트 전용 로딩)
    host/                 호스트 당번표
    ui/                   shadcn/ui 컴포넌트
    roster-box.tsx 등     게임 공용 UI (명단, 플레이어 선택, 랭킹 보드, 레이아웃)
  lib/
    content.ts            콘텐츠 레지스트리 (홈 허브와 상단 내비게이션의 원천)
    local-store.ts        localStorage ↔ useSyncExternalStore 스토어
    roster.ts / scores.ts / host.ts   명단 · 점수 · 당번표 상태와 로직
```

### 새 콘텐츠 추가하기

1. `src/lib/content.ts`의 `CONTENT`에 항목을 추가합니다. 홈 카드와 상단 메뉴에 자동으로 노출됩니다.
2. `src/app/<경로>/page.tsx`를 만들고, 브라우저 저장소나 난수를 쓰는 화면이면 `components/games/loaders.tsx`처럼 `ssr: false`로 불러옵니다.

## 데이터 저장

localStorage 키는 기존 단일 HTML 버전과 같아서(`lucky-playground-*-v1`), 같은 주소에서 쓰던 브라우저라면 명단·랭킹·당번표가 그대로 이어집니다. 팀 랭킹을 켜지 않으면 서버로는 아무 데이터도 전송하지 않습니다. 외부 호출은 공휴일 조회(`date.nager.at`)뿐입니다.

## 팀 랭킹 (Supabase, 선택)

스코어 게임(표적 터치·정밀 타이밍·주사위)의 기록을 팀 코드로 모읍니다. 로그인 없이 팀 코드를 아는 사람이 같은 랭킹에 기록합니다.

1. Supabase 프로젝트를 만들고 SQL Editor에서 아래 두 파일을 순서대로 실행합니다. 이미 첫 번째 파일을 실행한 프로젝트라면 두 번째 파일만 실행하면 됩니다.
   - [`supabase/migrations/20261209000000_team_ranking.sql`](supabase/migrations/20261209000000_team_ranking.sql)
   - [`supabase/migrations/20261216000000_team_ranking_hardening.sql`](supabase/migrations/20261216000000_team_ranking_hardening.sql): 재전송 중복 방지, 플레이 시각 기록, 이름을 바꿔도 우회되지 않는 제출 제한, 팀 생성 제한
2. `.env.example`을 `.env.local`로 복사하고 Project Settings → API의 URL과 **anon** 키를 넣습니다. (`service_role` 키는 절대 넣지 마세요.)
3. `npm run dev`를 다시 시작하면 스코어 게임 랭킹 위에 "팀 참여 · 만들기"가 나타납니다.

동작 방식
- 테이블(`teams`, `score_runs`)은 anon에게 닫혀 있고, 검증이 들어간 함수 4개(`create_team`, `join_team`, `submit_score`, `get_leaderboard`)로만 접근합니다. 점수 범위, 주사위 눈 합계, 분당 제출 횟수(사람·게임별 20회, 팀·게임별 120회), 시간당 팀 생성 수를 서버에서 검사합니다.
- 점수는 먼저 이 브라우저에 저장되고, 팀 업로드는 대기열에 넣어 보냅니다. 오프라인이거나 제출 제한에 걸리면 다시 연결될 때(또는 1분마다) 재전송합니다. 여러 탭이 열려 있어도 한 탭만 보내고, 같은 기록은 서버에 한 번만 저장됩니다.
- "팀 이번 달"은 업로드 시각이 아니라 게임한 시각을 기준으로 셉니다. (두 번째 마이그레이션 적용 후)
- 서버에 두 번째 마이그레이션이 아직 없으면 앱이 이전 방식으로 보내므로 업로드는 그대로 됩니다.
- 랭킹은 "이 브라우저 / 팀 전체 / 팀 이번 달"로 볼 수 있습니다.
- 팀에 참여한 뒤 기록한 점수부터 올라갑니다. 기존 브라우저 기록은 업로드되지 않습니다.
- 환경 변수가 없으면 팀 기능은 화면에 나타나지 않습니다.

## 배포 (GitHub Pages)

`main`에 push하면 `.github/workflows/deploy-pages.yml`이 정적 빌드(`out/`)를 GitHub Pages에 배포합니다. 저장소 Settings → Pages의 Source는 **GitHub Actions**여야 합니다.

- `NEXT_PUBLIC_BASE_PATH`는 워크플로가 `/<저장소 이름>`으로 넣습니다.
- 팀 랭킹을 켜려면 저장소 Settings → Secrets and variables → Actions → **Variables**에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 넣습니다. 비워 두면 팀 기능 없이 배포됩니다.

