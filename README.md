# 한 칸의 운 · 파티 & 스코어 미니게임

브라우저에서 즐기는 한국어 파티·스코어 미니게임 모음과 오피스 호스트 당번표입니다.
Next.js(App Router) 정적 export로 빌드되어 GitHub Pages 같은 정적 호스팅에 올릴 수 있습니다.

## 기술 스택

- Next.js 16 (App Router, `output: "export"`) · React 19 · TypeScript
- Tailwind CSS v4 · shadcn/ui (Radix, `src/components/ui`)
- 서버·DB 없음: 명단, 랭킹, 당번표는 브라우저 `localStorage`에 저장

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
| `/host` | 🏢 매달 11~20일 월~목 오피스 호스트 당번표 (KR 공휴일 API 연동) |

각 게임 아래의 "호스트 배정" 버튼으로 결과를 당번표에 반영할 수 있고, 당번표 페이지에서는 스코어 랭킹으로 바로 배정할 수 있습니다.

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

localStorage 키는 기존 단일 HTML 버전과 같아서(`lucky-playground-*-v1`), 같은 주소에서 쓰던 브라우저라면 명단·랭킹·당번표가 그대로 이어집니다. 서버로는 아무 데이터도 전송하지 않습니다. 외부 호출은 공휴일 조회(`date.nager.at`)뿐입니다.
