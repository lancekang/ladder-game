# DFLUID ARCADE · 파티 & 스코어 미니게임

브라우저에서 즐기는 한국어 파티·스코어 미니게임 모음과 사내 공식 랭킹 시스템, 오피스 호스트 당번표입니다.
Next.js(App Router) 정적 export로 빌드되어 GitHub Pages 같은 정적 호스팅에 올릴 수 있습니다.

## 기술 스택

- Next.js 16 (App Router, `output: "export"`) · React 19 · TypeScript
- Tailwind CSS v4 · shadcn/ui (Radix, `src/components/ui`)
- 기본(비로그인): 익명 기본 참가자 명단, 연습 점수, 당번표는 브라우저 `localStorage`에 저장
- 사내 로그인(`@dfluid.kr`, Supabase Auth): 사내 스쿼드 명단 동기화, 담당 스쿼드 리더/마스터 권한 관리, 스코어 게임 **공식 개인 랭킹 & 스쿼드 대항전** 연동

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
| `/` | 콘텐츠 허브 (이달의 공식 랭킹 요약 위젯 + 카테고리별 카드) |
| `/games/ladder` | 🪜 사다리게임: 꽝·당첨 / 이달 호스트 날짜 / 직접 입력 |
| `/games/race` | 🏁 동물 경주: 10종 동물, 실시간 순위 중계 |
| `/games/bomb` | 💣 복불복 폭탄: 차례대로 칸을 눌러 폭탄 피하기 |
| `/games/croc` | 🐊 악어의 한입: 물리기 직전에 손 떼기 |
| `/games/reaction` | 🚦 반응속도 대결: 초록불에 빠르게 탭 |
| `/games/target` | 🎯 표적 터치: 25초 콤보 점수 (공식 랭킹 · 최대 100 GP) |
| `/games/timing` | ⏱️ 정밀 타이밍: 숫자가 가려진 채 목표 시간 맞추기 (공식 랭킹 · 최대 100 GP) |
| `/games/dice` | 🎲 주사위 2번: 합계 2~12로 순위 (공식 랭킹 · 최대 50 GP) |
| `/cup` | 🏆 미니 올림픽: 다종목 종합 대회 |
| `/rankings` | 🏆 공식 랭킹 시스템: 개인 종합 GP(250점 만점) · 종목별 · 스쿼드 대항전 · 내 전적 (`@dfluid.kr` 로그인 필요) |
| `/host` | 🏢 오피스 호스트 당번표: 매달 1~10일 싱크 · 11~20일 플로우 · 21~30일 코어 (월~목, 스쿼드별 탭 필터 · KR 공휴일 API 연동) |
| `/squads` | 👥 스쿼드 · 멤버 관리: 담당 스쿼드 리더 및 마스터 전용 |

## 사내 로그인 · 권한 · 공식 랭킹 설정 (Supabase + Mailplug)

1. **SQL 마이그레이션 실행**
   Supabase 프로젝트의 **SQL Editor**에서 아래 파일을 실행합니다.
   - [`supabase/migrations/20261230000000_auth_squads_and_personal_ranking.sql`](supabase/migrations/20261230000000_auth_squads_and_personal_ranking.sql)

2. **마스터 계정 1회 등록**
   SQL Editor에서 본인 사내 이메일을 마스터로 등록합니다. (`app_masters` 테이블은 클라이언트 API에서 접근할 수 없도록 잠겨 있습니다.)
   ```sql
   insert into public.app_masters (email)
   values ('본인아이디@dfluid.kr')
   on conflict do nothing;
   ```

3. **`@dfluid.kr` 도메인 전용 가입 차단 Hook 등록**
   Supabase Dashboard → **Authentication → Auth Hooks**에서 **Before User Created** 훅을 추가하고, Postgres Function `public.hook_restrict_dfluid_domain`을 선택합니다.

4. **메일플러그(Mailplug) SMTP 및 6자리 OTP 템플릿 설정**
   - Supabase Dashboard → **Authentication → SMTP Settings**에서 Custom SMTP를 켜고 메일플러그 발송 정보를 입력합니다.
     - Host: `smtp.mailplug.co.kr` · Port: `465`(SSL) 또는 `587`(TLS)
     - Sender email: 발송용 `@dfluid.kr` 계정
   - **Authentication → Email Templates**에서 **Magic Link** 및 **Confirm signup** 템플릿 본문에 `{{ .Token }}`(6자리 숫자 인증코드)이 표시되도록 설정합니다.
     ```html
     <h2>DFLUID ARCADE 로그인 인증코드</h2>
     <p>아래 6자리 인증코드를 로그인 창에 입력해 주세요.</p>
     <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">{{ .Token }}</p>
     ```

5. **환경 변수 설정**
   `.env.example`을 `.env.local`로 복사하고 Project Settings → API의 URL과 **anon(publishable)** 키를 넣습니다. (`service_role` 키는 절대 넣지 마세요.)

### 권한 및 랭킹 동작 요약

- **비로그인(`guest`)**: 익명 기본 참가자 명단으로 파티 게임과 로컬 연습 모드를 이용할 수 있으며, 사내 실명·공식 랭킹은 노출되지 않습니다.
- **권한 분리(`master` / `leader` / `member`)**:
  - **마스터**: 새 스쿼드 생성·삭제, 전체 멤버 관리·**스쿼드 간 이동**, 스쿼드별 리더 지정·해제 가능(미가입 이메일 사전 지정 지원).
  - **스쿼드 리더**: 본인이 담당하는 스쿼드의 한 줄 소개 및 멤버 추가·수정·삭제만 가능(스쿼드 간 이동 불가).
  - **일반 구성원**: 사내 스쿼드 명단 연동, 스코어 게임 **공식 개인 도전** 기록 및 `/rankings` 열람 가능.
- **스코어 게임 레이아웃 (방안 B)**:
  - **🏅 공식 개인 모드(기본)**: 로그인한 본인 계정으로 고정되어 서버에 기록되며, 우측 컬럼이 접혀 넓은 2컬럼 게임 보드로 플레이합니다. 공식 랭킹은 상단 당번표 아래 접이식 **🏆 공식 랭킹 도크**에서 바로 확인할 수 있습니다.
  - **👥 함께 하기 모드**: 한 기기에서 여러 명이 돌아가며 플레이할 때 사용하며(서버 미반영), 우측 `300px` 로컬 순위판과 기록 초기화 버튼이 열립니다.
- **집계 공식**:
  - **개인 종합 랭킹 (만점 250 GP)**: 기간별 개인 최고 기록 순위에 따라 표적(최대 100 GP) + 타이밍(최대 100 GP) + 주사위(최대 50 GP) 합산.
  - **스쿼드 대항전 (만점 270.0점)**: 인원수 유불리를 없앤 `상위 K명 에이스 평균 GP` + 전원 참여를 독려하는 `참여율 × 20점 단합 보너스`.

## 배포 (GitHub Pages)

`main`에 push하면 `.github/workflows/deploy-pages.yml`이 정적 빌드(`out/`)를 GitHub Pages에 배포합니다.
저장소 Settings → Secrets and variables → Actions → **Variables**에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 설정합니다.
