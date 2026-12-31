---
name: static-release-check
description: >-
  PR 생성, main 병합, GitHub Pages 배포 문제 디버깅 전에 DFLUID ARCADE의 정적 Export 준비 상태를
  검증합니다. lint, 정적 빌드 출력(out/), Link prefetch={false}, 금지된 서버 API, 임시 파일,
  deploy-pages.yml 환경변수를 점검할 때 사용합니다.
---

# 정적 배포 점검 (Static Release Check)

Next.js 정적 Export(`output: "export"`, `trailingSlash: true`) 및 GitHub Pages 배포 준비 상태를 확인하는 실행 절차입니다.

## 점검 절차

1. 정적 정책 검사 스크립트를 실행합니다.
   ```bash
   node .agents/skills/static-release-check/scripts/check-static.mjs
   ```
   `<Link prefetch={false}>` 누락, `window.confirm`/`window.alert` 호출, 정적 Export에서 금지된 서버 전용 API(`src/app/api`, `middleware.ts`, `proxy.ts`, `next/headers`), 저장소 루트의 임시 파일(`*.dat`, `*.tmp`, `*.bak`)을 확인합니다.

2. ESLint를 실행합니다.
   ```bash
   npm run lint
   ```

3. GitHub Pages 프로젝트 사이트 경로 접두사로 정적 Export 빌드를 실행합니다.
   ```bash
   NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build
   ```
   `src/lib/content.ts`에 등록된 모든 라우트가 `out/` 아래 `index.html`로 생성되었는지 확인합니다.
   ```bash
   node .agents/skills/static-release-check/scripts/check-static.mjs --check-out
   ```

4. 작업 트리 상태를 확인합니다.
   ```bash
   git status --short
   ```
   임시 파일(`*.dat`, `*.log`, `*.tmp`, `.env.local`)이 스테이징되거나 커밋 대상에 포함되지 않았는지 확인합니다.

5. `.github/workflows/deploy-pages.yml`의 환경변수(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`)와 새로 추가된 `process.env.NEXT_PUBLIC_*` 참조가 일치하는지 대조합니다. `service_role` 키는 절대 추가하지 않습니다. 최근 GitHub Pages 배포가 실패한 경우 `gh` CLI로 로그를 확인합니다.

## 완료 기준

- `check-static.mjs --check-out` 결과 오류가 `0`건입니다.
- `npm run lint` 및 `NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build`가 종료 코드 `0`으로 통과합니다.
- 모든 예상 라우트(`/`, `/cup`, `/cards`, `/rankings`, `/squads`, `/design`, `/games/*`)가 `out/`에 존재합니다.
