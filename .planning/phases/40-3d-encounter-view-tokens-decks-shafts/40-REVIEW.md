---
phase: 40-3d-encounter-view-tokens-decks-shafts
reviewed: 2026-12-15T00:00:00Z
depth: quick
files_reviewed: 14
files_reviewed_list:
  - src/components/domain/encounter/renderer/ShaftLayer.tsx
  - src/components/domain/encounter/renderer/mapColors.ts
  - src/components/domain/ship3d/EncounterHologram.tsx
  - src/components/domain/ship3d/scene/DeckFadeDriver.tsx
  - src/components/domain/ship3d/scene/ShaftStubLayer.tsx
  - src/components/domain/ship3d/scene/fadeMaterials.ts
  - src/components/domain/ship3d/scene/overlayContent.ts
  - src/components/domain/ship3d/scene/shaftAnchors.ts
  - src/components/domain/ship3d/scene/shaftInput.ts
  - src/components/domain/ship3d/scene/shaftStubContent.ts
  - src/components/domain/ship3d/scene/shaftStubs.ts
  - src/components/domain/ship3d/ui/ScenePicker.tsx
  - src/components/domain/ship3d/ui/TokenCard.tsx
  - src/components/gm/views/EncounterView.tsx
findings:
  critical: 0
  warning: 0
  info: 1
  total: 1
status: issues_found
---

# Phase 40: Code Review Report

**Reviewed:** 2026-12-15T00:00:00Z
**Depth:** quick
**Files Reviewed:** 14
**Status:** issues_found

## Summary

Quick-depth pattern scan only. No file contents were read in full and no logic was traced.

Patterns checked on all 14 files:
- hardcoded secrets
- `eval`, `innerHTML`, `dangerouslySetInnerHTML`, `exec(`
- `console.log`, `debugger`, TODO/FIXME/XXX/HACK
- empty catch blocks
- commented-out code
- `as any` and `: any`
- loose `==` and `!=`
- `@ts-ignore` and `@ts-expect-error`
- `window.open` and `localStorage`

None matched. The CI/CD checks do not apply, since no workflow files are in scope.

The only hit was suppressed `react-hooks/exhaustive-deps` lint rules (IN-01).

Quick depth does not assess necessity, so no `necessity:` count is emitted.

## Info

### IN-01: Repeated suppression of `react-hooks/exhaustive-deps`

**File:** `src/components/domain/ship3d/EncounterHologram.tsx:502,849,854,862,877,904,924`; `src/components/domain/ship3d/scene/ShaftStubLayer.tsx:45`; `src/components/domain/ship3d/ui/TokenCard.tsx:126`
**Issue:** There are nine `eslint-disable-next-line react-hooks/exhaustive-deps` suppressions, seven of them in `EncounterHologram.tsx`. Some are likely deliberate. The file's header notes a memoisation rule that avoids rebuilding the bloom pass. A suppression that omits a real dependency can still leave a stale closure. Quick depth could not confirm that each omitted dependency is safe.
**Fix:** Each suppression should carry a one-line comment naming the omitted dependency and why it is safe. Where possible, move the value into a ref instead of suppressing the rule.

---

_Reviewed: 2026-12-15T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: quick_
