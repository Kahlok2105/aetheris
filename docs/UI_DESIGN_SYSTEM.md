# UI Design System (v0.2) — Load On Demand
- **Role:** Preact HUD/menus/touch controls over Phaser. Never duplicate `src/core/` formulas or use a single Combat Power score.
- **Action bridge:** Typed intents only (`activateSkill`, `equipItem`, `allocateAttribute`, `assignIdleTask`).
- **Tokens:** Single source of truth in `src/ui/styles/tokens.css` (no raw hex/spacing in components; WCAG AA contrast; non-color status cues).
- **Layout:** Game-first; tabular numerals; `env(safe-area-inset-*)`; >=44px touch targets; verify desktop, `375x667`, and landscape.
- **Milestones:** M0 tokens/contracts -> M1 HP/MP/XP/2 skills/touch toggle/basic inspect -> M2 4->11 slots, bank, keystones -> M3 roster & capped offline report -> M4+ quests/polish.
- **Acceptance:** `tsc --noEmit`, UI tests, build, state/viewport check; mark missing visual/device runs as incomplete.