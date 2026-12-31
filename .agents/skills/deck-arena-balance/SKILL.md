---
name: deck-arena-balance
description: >-
  /cards 올스타 덱 아레나의 계약 정합성, 시너지·스킬 커버리지, 코스트·희귀도 밸런스, 저작권 번들 경계를
  검증합니다. deck_series, deck_cards, 팩/제작(pack/craft) RPC, src/lib/card-battle.ts,
  src/lib/deck-arena.ts를 수정할 때 사용합니다.
---

# 올스타 덱 아레나 밸런스 및 계약 점검 (Deck Arena Balance & Contract Check)

인증된 Supabase 카드 DB 마이그레이션과 클라이언트 전투 엔진(`src/lib/card-battle.ts`, `src/lib/deck-arena.ts`) 사이의 일관성을 검증하는 절차입니다.

## 점검 절차

1. 덱 아레나 계약 검사 스크립트를 실행합니다.
   ```bash
   node .agents/skills/deck-arena-balance/scripts/check-deck-arena.mjs
   ```
   SQL 마이그레이션(`deck_series`, `deck_cards`, `public.*` RPC)과 클라이언트 참조를 아래 항목별로 비교합니다.
   - `src/lib/card-battle.ts`의 `series_id` 시너지 처리 여부
   - `src/lib/card-battle.ts`의 `skill_key` 분기 처리 여부
   - 희귀도(`UR`/`SSR`/`SR`/`R`/`N`) 및 코스트(1~6)와 `MAX_DECK_COST`(15), `CRAFT_SHARD_COST`의 일관성
   - `src/lib/deck-arena.ts`의 `.rpc(...)` 호출과 SQL 함수 정의의 일치 여부
   - `src/` 클라이언트 번들에 `deck_series.name`이 하드코딩되었는지 여부(저작권 불변식)

2. 팩 확률이나 보상을 수정한 경우 밸런스 수치를 수동으로 점검합니다.
   - SQL의 희귀도 드롭률 합계가 `100%`인지 확인합니다.
   - `CRAFT_SHARD_COST` 및 `RARITY_ORDER`가 현재 희귀도 피라미드와 일치하는지 확인합니다.
   - 카드 upsert 시 마스터가 업로드한 커스텀 Storage `image_path` 값이 보존되는지 확인합니다.

3. `npm run lint` 및 `NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build`를 실행합니다.

4. 데스크톱·모바일 뷰포트와 6개 테마 전체에서 `/cards` UI를 점검합니다(raw hex 누출이나 대비 깨짐 확인).

## 완료 기준

- `check-deck-arena.mjs` 결과 오류가 `0`건입니다(저작권 유출이나 누락된 RPC는 반드시 수정하거나 보고합니다).
- `npm run lint` 및 정적 빌드가 오류 없이 통과합니다.
