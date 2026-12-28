---
name: rpg-ui-qa
description: Independently verify RPG HUD, Preact menus, touch controls and visual regressions against the UI design system. Use for UI QA, milestone acceptance, accessibility checks and screenshot reviews.
---

# RPG UI verification

1. Read `docs/UI_DESIGN_SYSTEM.md`, the relevant milestone acceptance criteria and changed-file diff.
2. Verify that changes are scoped to UI; flag unexpected edits to combat, progression, persistence or core formulas.
3. Run available TypeScript, UI and build checks. Record exact commands, pass/fail and environment.
4. Exercise key states: default, focused, disabled, loading, error, cooldown, empty inventory, tooltip and modal close, as applicable.
5. Inspect desktop, 375x667 and landscape mobile layouts. Check clipping, readable text, touch target size, safe-area edges, scroll traps, z-index overlap, and combat visibility. Test keyboard and touch parity.
6. Check that equipment and skills expose meaningful trade-offs and idle screens disclose the reward cap rather than a misleading CP summary.
7. Produce a verification report with **Pass / Fail / Not Tested** for each criterion, reproduction steps for failures, screenshots or preview evidence when available, and severity. Do not claim screenshots or device testing occurred if unavailable.
8. Do not rewrite gameplay or make unrelated fixes. Return defects to the responsible agent; only make test-only changes unless explicitly authorized.
