---
name: design-system-audit
description: >-
  DFLUID ARCADE의 Glass Chrome + Deep Arcade Arena 디자인 시스템을 기준으로 UI 컴포넌트,
  CSS 모듈, 테마, 접근성(a11y)을 감사합니다. 화면을 개편하거나 src/app/globals.css 및 CSS 모듈을
  편집하고, 테마를 추가하거나 접근성·시각 일관성을 검토할 때 사용합니다.
---

# 디자인 시스템 감사 (Design System Audit)

`docs/DESIGN_SYSTEM.md` 및 `src/components/AGENTS.md`를 기준으로 UI 변경 사항을 점검합니다.

## 권장 연계 스킬

HTML/CSS/`<dialog>`/폼 패턴 검토 시 `modern-web-guidance`를, Chrome DevTools에서 실제 대비·포커스·터치 타깃을 검증할 때 `a11y-debugging`을 함께 읽습니다.

## 감사 절차

1. **정적 Do/Don't 점검** (변경된 `.tsx` 및 `.module.css` 대상):
   - 역할 토큰 전용: 문서화된 아트워크 예외 외의 raw hex 또는 raw Tailwind 팔레트 유틸리티(`bg-amber-*`, `text-indigo-*` 등)를 찾아 표시합니다.
   - CSS 모듈 변수: `:root`에 실정의된 변수만 참조하는지 확인합니다(Tailwind `@theme` 전용 별칭 직접 참조 금지).
   - 반경(border-radius): `6px`, `8px`, `12px`(및 원형 아바타·배지용 `rounded-full`)만 허용합니다.
   - 성능: 넓은 영역의 `backdrop-filter`가 없는지 확인합니다(`.action-bar`와 모달 `::backdrop`만 허용).
   - 공통 컴포넌트: `window.confirm()` 대신 `askConfirm()`, 네이티브 체크박스 대신 `@/components/ui/checkbox`, 어두운 `--arena` 표면 위 `<CopyResult tone="arena" />`, 헤더 `DropdownMenu`의 `modal={false}`, `<Link prefetch={false}>` 준수 여부를 확인합니다.
   - 접근성·모션: 상호작용/닫기 버튼 최소 `44×44px`(보조 컴팩트 컨트롤 `40px` 이상), 상태 변화당 단일 `aria-live` 영역, `prefers-reduced-motion` / `prefersReducedMotion()` 가드, SVG `<defs>` `useId()` 생성을 확인합니다.

2. **테마·반응형 교차 점검** (브라우저 도구를 사용할 수 있는 경우):
   - 모바일(`375px`)과 데스크톱(`1280px`) 뷰포트를 모두 점검합니다.
   - 6개 테마(`lavender`, `soda`, `night`, `neon`, `sakura`, `midnight`)의 라이트/다크 대비와 포커스 링 오프셋을 확인합니다.

3. **SSOT 문서 동기화**:
   - 토큰, 반경, 컴포넌트 규칙, 예외 사항이 변경되었다면 `docs/DESIGN_SYSTEM.md`와 `src/components/design-guide.tsx`(`/design`)를 함께 업데이트합니다.

## 완료 기준

- 발견된 위반 항목이 모두 수정되었거나 아트워크 예외로 명시 문서화되어 있습니다.
- `npm run lint` 및 `NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build`가 통과합니다.
