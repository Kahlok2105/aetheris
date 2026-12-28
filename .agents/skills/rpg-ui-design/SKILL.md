---
name: rpg-ui-design
description: Build or modify this RPG's Preact HUD, menus, mobile controls, tooltips, inventory and skill interfaces while enforcing the approved UI design system. Use for any UI implementation or UI styling task.
---

# RPG UI design implementation

1. Read `docs/UI_DESIGN_SYSTEM.md` and the relevant approved GDD/PRD milestone before editing. If the file is missing, stop and report the blocker; do not invent a replacement design system.
2. Inspect existing `src/ui/` components, `src/ui/styles/tokens.css`, the UI-to-core action interface, and relevant tests. Reuse before creating.
3. State the exact files to change and keep edits within approved UI scope. Do not alter `src/core/` formulas or `src/game/` combat behavior to solve a visual problem without explicit authorization.
4. Build responsive Preact components with semantic controls, keyboard focus, touch input and labeled disabled/error states. Use centralized CSS tokens and safe-area insets. Avoid generic dashboard visuals and unauthorized external UI kits.
5. For RPG-specific UI, show individual stats, class mechanics, cooldowns, trade-offs, and idle caps. Do not introduce a single Combat Power score as the main comparison.
6. Verify at minimum a desktop viewport, 375x667, and a landscape mobile viewport when applicable. Inspect for overlapping controls, unreadable text, obstructed combat, and safe-area issues. Test keyboard and touch parity.
7. Run available TypeScript checks, component tests and production build. Report commands and results accurately. If browser screenshots or device tests are unavailable, explicitly mark visual verification as incomplete.
8. Deliver a compact change summary: components reused/created, files changed, viewport results, remaining issues and any design decisions requiring approval.

Do not start a new milestone, change the art direction, install a UI kit, or deploy without approval.
