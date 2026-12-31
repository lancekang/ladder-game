# Supabase 스키마 · 마이그레이션 · RLS 규칙

사내 `@dfluid.kr` 전용 백엔드 보안 및 스키마 가드레일. SQL 작성/수정 전 설치된 `supabase` 및 `supabase-postgres-best-practices` 스킬과 `.agents/skills/supabase-migration-verify/` 절차를 따른다.

## Zero-Anon RLS

- 모든 사내 테이블과 Storage 버킷(`card-art` 등)에는 `enable row level security`를 반드시 적용한다.
- 정책 조건식은 `private.is_authenticated_dfluid()`를 기반으로 하여 `anon` 접근을 원천 차단한다.
- `to anon`, `using (true)` 같은 공개 노출 정책을 추가하지 않는다(의도된 예외는 사유를 주석으로 명확히 기록).

## `SECURITY DEFINER` 및 권한 체크

- 모든 `SECURITY DEFINER` 함수에는 `set search_path`를 명시한다(mutable `search_path` 금지).
- RLS 조건식에서 `private` 스키마 헬퍼(`private.is_authenticated_dfluid`, `private.is_master`, `private.can_manage_squad` 등)를 호출할 경우, `authenticated` 역할에 아래 권한이 부여되어 있어야 한다.
  - `grant usage on schema private to authenticated;`
  - `grant execute on function private.<fn>(...) to authenticated;`
- 클라이언트 API에서 접근하면 안 되는 테이블(`public.app_masters` 등)은 RLS/권한으로 잠근다.

## 성능 · 정합성

- 외래키(FK) 컬럼에는 커버 인덱스를 생성한다(Supabase Database Linter `0001` 방지).
- 일일 한도·월간 집계·출석 기준 타임존은 항상 **`Asia/Seoul` (KST)**로 통일한다.
- `public.deck_cards` upsert 시 마스터가 업로드한 커스텀 Storage `image_path`를 덮어쓰지 않도록 보존한다(`case when ...`).

## 문서 · 클라이언트 동기화

- 신규 마이그레이션 파일은 `YYYYMMDDHHMMSS_name.sql` 타임스탬프 순서를 지킨다.
- 마이그레이션 추가 시 `README.md`의 SQL 실행 순서 목록과 클라이언트의 `migrationMissing` 폴백 처리를 함께 확인한다.
- 클라이언트(`.rpc(...)`)에서 호출하는 함수명·파라미터·반환 스키마를 SQL 정의와 일치시킨다.
