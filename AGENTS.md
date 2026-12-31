<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 프로젝트 협업

이 프로젝트에서 Codex는 작업마다 Antigravity와 각자의 강점에 맞춰 역할을 나눈다. 시작할 때 담당 범위와 수정 파일 목록을 알리고, 같은 파일을 동시에 수정하지 않는다. 공용 허브 파일(`src/lib/constants.ts`, `src/lib/content.ts`, `src/app/globals.css`, `README.md`)은 동시 편집을 피하고 담당자를 한 명으로 지정한다. Codex가 결과를 통합하고 검증한다. 직접 편집이 어려우면 코드 제안이나 독립 검토로 협업하고, 실제 참여 범위와 검증 결과를 사용자에게 알린다.

## 배포 및 Next.js 정적 Export 불변 규칙

- 배포 대상은 **Vercel이 아니라 GitHub Pages 정적 Export**다(`next.config.ts`: `output: "export"`, `trailingSlash: true`, `NEXT_PUBLIC_BASE_PATH`, `images: { unoptimized: true }`). Vercel 전용 서버/배포 스킬(`vercel-functions`, `routing-middleware`, `deployments-cicd`)을 이 프로젝트에 오적용하지 않는다.
- Route Handler(`src/app/api/**`), Server Actions, `middleware.ts`/`proxy.ts`, `next/headers`를 사용하지 않는다.
- 모든 내부 `<Link>`에는 `prefetch={false}`를 반드시 지정한다(Next 16 정적 Export RSC 프리페치 404 방지).
- 정적 자산·경로 처리 시 GitHub Pages 프로젝트 사이트의 `NEXT_PUBLIC_BASE_PATH`(예: `/ladder-game`) 환경을 전제로 한다.

## 보안 · 개인정보 · 저작권 경계

- `service_role` 키는 코드, `.env*`, GitHub Actions 변수 어디에도 포함하지 않는다. 클라이언트는 `NEXT_PUBLIC_SUPABASE_ANON_KEY`만 사용한다.
- 비로그인(`guest`) 상태에서 사내 실명, 스쿼드 정보, 공식 랭킹, 올스타 덱 아레나 데이터가 노출되지 않도록 유지한다.
- **`src/` 번들 저작권 불변식**: 외부 저작물 작품명·캐릭터명을 클라이언트 번들(`src/`)에 하드코딩하지 않는다. 전투·시너지 로직은 `skillKey`·`seriesId`·`CardClass` 식별자로만 동작하며, 표시 문자열은 `@dfluid.kr` 인증 DB 행에서 로드한다.

## 브랜딩 · 언어 · 완료 기준

- `DFLUID ARCADE` 로고(`BrandLogo`), 페이지 타이틀, 한국어 UI 톤을 임의로 변경하지 않는다.
- 코드 변경 완료 전 최소 검증:
  1. `npm run lint`
  2. `NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build`
  3. `git status --short`로 임시 파일(`.dat`, `.tmp`, `.bak` 등) 미포함 확인
- 세부 영역 규칙과 반복 워크플로는 아래 문서를 따른다.
  - UI/컴포넌트/테마/접근성: `src/components/AGENTS.md` 및 `docs/DESIGN_SYSTEM.md`
  - Supabase 스키마/마이그레이션/RLS: `supabase/AGENTS.md`
  - 반복 점검 및 확장 절차: `.agents/skills/` 워크스페이스 스킬
