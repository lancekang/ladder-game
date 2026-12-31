---
name: supabase-migration-verify
description: >-
  DFLUID ARCADE의 Supabase SQL 마이그레이션, RLS 정책, SECURITY DEFINER 함수, FK 인덱스,
  RPC 계약 정합성을 감사합니다. supabase/migrations/ 파일을 추가·수정하거나 인증(auth), 스쿼드(squad),
  랭킹(ranking), 올스타 덱 아레나(deck arena) 데이터베이스 로직을 변경할 때 사용합니다.
---

# Supabase 마이그레이션 검증 (Supabase Migration Verify)

`@dfluid.kr` 사내 전용 Supabase 마이그레이션, Zero-Anon RLS 규칙, 클라이언트 RPC 정합성을 검증하는 실행 절차입니다.

## 사전 준비

SQL을 작성하거나 변경하기 전에 설치된 `supabase` 및 `supabase-postgres-best-practices` 스킬을 먼저 읽습니다.

## 점검 절차

1. 마이그레이션 정적 검사 스크립트를 실행합니다.
   ```bash
   node .agents/skills/supabase-migration-verify/scripts/check-migrations.mjs
   ```
   파일명 타임스탬프 정렬(`YYYYMMDDHHMMSS_name.sql`), `SECURITY DEFINER` + `set search_path` 선언, 테이블별 `enable row level security`, 공개 노출 가능 정책(`to anon`, `using (true)`), `README.md` 마이그레이션 목록 동기화 여부를 점검합니다.

2. RLS에서 `private.*` 헬퍼 함수를 호출할 때마다 `private` 스키마 권한 부여 여부를 확인합니다.
   - `grant usage on schema private to authenticated;`
   - `grant execute on function private.<fn>(...) to authenticated;`

3. `supabase_mcp`가 대상 프로젝트에 연결되어 있다면 보안·성능 어드바이저(`get_advisors`)를 모두 실행해 미인덱스 FK(린터 `0001`), mutable `search_path`, 노출된 RLS 정책을 확인합니다.

4. `src/lib/auth.ts`, `src/lib/personal-ranking.ts`, `src/lib/deck-arena.ts`의 클라이언트 RPC 호출을 SQL 함수명, 파라미터 타입, 반환 페이로드와 교차 대조합니다.

5. `README.md`에 신규 마이그레이션이 실행 순서대로 기재되어 있는지, 클라이언트 `migrationMissing` 폴백 처리가 최신 상태인지 확인합니다.

## 완료 기준

- `check-migrations.mjs` 결과 오류가 `0`건입니다(경고 항목은 모두 명시적으로 검토합니다).
- 모든 `SECURITY DEFINER` 함수가 `set search_path`를 선언합니다.
- 모든 신규 테이블에 RLS가 활성화되어 있고 Zero-Anon `@dfluid.kr` 정책이 적용되어 있습니다.
