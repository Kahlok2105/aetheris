# UI Design System: Side-Scrolling Idle RPG

**Status:** Proposed UI baseline for M0/M1. **Owner:** UI/UX Developer. **Version:** 0.1.

## 1. Product and visual principles

The game combines active 2D side-scrolling combat with a roster of independently progressing characters and time-capped idle activities. UI must make character identity, tactical choices, and useful progression understandable without reducing everything to Combat Power.

- **Game-first, not dashboard-first:** A warm, readable fantasy-adventure interface with restrained ornamentation. Do not copy MapleStory or other games' proprietary art, icons, or screen layouts.
- **Play space first:** Keep the Phaser world visible; collapse or fade secondary UI during movement, bosses, and platforming.
- **Decisions over numbers:** Explain skill trade-offs, equipment effects, and attribute consequences; never use an aggregate CP score as the primary decision cue.
- **Cross-device parity:** Keyboard and touch expose the same actions and state, with device-specific layouts.
- **Originality and flexibility:** Use placeholder assets and provisional tokens until visual direction is approved. Do not introduce a purchased UI kit or unapproved library.

## 2. Ownership and architecture

- `src/game/`: Phaser scenes, camera, sprites, hit effects, world-space feedback, and gameplay input capture.
- `src/core/`: Pure TypeScript state, rules, combat math, progression, inventory and idle logic. No Phaser, Preact, or DOM imports.
- `src/ui/`: Preact HUD, menus, responsive touch controls, tooltips and overlays. UI reads view models and dispatches typed intents; it must not mutate core state directly.
- `src/platform/`: Browser/mobile lifecycle and safe-area adapters.

Use a single typed action bridge: UI dispatches `activateSkill(slot)`, `equipItem(uid)`, `allocateAttribute(stat)` or `assignIdleTask(characterId, taskId)`; core/controller validates and publishes updated state. Do not duplicate formulas in UI.

## 3. Design tokens (provisional)

Define all values centrally in `src/ui/styles/tokens.css`. No arbitrary hex colors, spacing or radii inside feature components. These are *starting tokens*, not a locked art palette.

```css
:root {
  --ui-bg: #172431;
  --ui-panel: #233645;
  --ui-panel-raised: #30495a;
  --ui-border: #65808a;
  --ui-text: #f6f0dd;
  --ui-text-muted: #c0cbd0;
  --ui-accent: #f2c46e;
  --ui-accent-ink: #2a241c;
  --ui-success: #81d1a2;
  --ui-danger: #ef8e88;
  --ui-focus: #9cd9ff;
  --ui-hp: #d96469;
  --ui-mp: #6babe6;
  --ui-xp: #e5bf67;
  --ui-space-1: 4px;
  --ui-space-2: 8px;
  --ui-space-3: 12px;
  --ui-space-4: 16px;
  --ui-space-5: 24px;
  --ui-radius-sm: 6px;
  --ui-radius-md: 10px;
  --ui-radius-lg: 14px;
  --ui-shadow: 0 6px 20px rgb(0 0 0 / 0.25);
  --ui-z-hud: 10;
  --ui-z-menu: 30;
  --ui-z-tooltip: 40;
  --ui-z-dialog: 50;
}
```

All text/background pairs must meet WCAG 2.2 AA contrast where practical (4.5:1 normal text, 3:1 large text and essential UI indicators). Do not convey rarity, cooldown, status, or errors by color alone.

## 4. Typography and layout

- Use one licensed, legible UI typeface with system fallback. Keep decorative fonts for short titles only, never numeric stats or tooltips.
- Body text: target 14-16 CSS px on desktop and 16 CSS px on mobile. Critical labels must remain readable at 320px width.
- Hierarchy: screen title > section heading > field label > helper text. Use tabular numerals for HP/MP, cooldowns and inventory quantities.
- Use a 4px spacing scale. Respect `env(safe-area-inset-*)` on mobile.
- Desktop: compact corner HUD, hotbar near bottom center, menus as bounded panels with internal scrolling.
- Mobile landscape: left thumb movement/jump region, right thumb skills, with central gameplay unobstructed. Support configurable control size, position and opacity. Portrait may show a rotate suggestion for active combat, but inventory and idle management should remain usable.
- Keep essential actions reachable without hover; avoid accidental taps near OS gesture edges.

## 5. Components and behavior

| Component | Contract | Required states |
| --- | --- | --- |
| `GameButton` | Semantic button, label/icon, variant, disabled reason | default, focus, pressed, disabled, loading |
| `GamePanel` | Title, close action, optional tabs and scrolling body | open, closed, narrow layout |
| `ProgressBar` | Accessible label and numeric current/max; color plus text | normal, empty, full |
| `SkillSlot` | Skill icon/name, cooldown, cost, keybind, unavailable reason | ready, cooldown, insufficient resource, disabled |
| `ItemSlot` | Item icon, quantity, rarity text, equipped marker | empty, occupied, selected, disabled |
| `Tooltip` | Source-linked description, numerical effects, trade-offs | focus/tap/hover, pinned, dismissed |
| `Modal` | Focus containment, explicit close, confirmation for destructive action | open, closed, pending |
| `TabNavigation` | Keyboard/touch accessible, remembers valid selection | active, inactive, disabled |
| `Toast` | Brief feedback; never sole carrier of important errors | info, success, warning, error |

Use shared components rather than duplicating button, item-slot, progress-bar or tooltip implementations. All interactive controls need visible focus indicators, labels, and an appropriate hit area. Target at least 44x44 CSS px for primary mobile touch controls; test dense inventory layouts separately.

## 6. Screens and milestone boundaries

**M0:** Create token stylesheet, UI component conventions, a minimal component demo/story page if cheap, and typed UI-to-game action contracts. No full RPG screens.

**M1:** Minimal combat HUD only: HP, MP, XP, two skill slots with cooldown and cost, and touch movement/jump controls. HUD must not block platforming or enemy telegraphs. Verify keyboard and touch parity at 375x667 and a landscape phone viewport. No inventory, bank or skill-tree screen yet.

**M2:** Character sheet, four initial equipment slots (architecture extensible), inventory, skill choices and comparison tooltips. Do not surface all eleven planned slots until the milestone explicitly requires them.

**M3:** Character roster, idle assignment, remaining offline cap, offline reward summary, and clear per-character status.

**M4+:** Quest UI, advanced equipment, accessibility customization, localization readiness and visual polish.

## 7. Game-specific information design

- **Character sheet:** Show attribute allocation, derived effects, and the opportunity cost of a choice before confirming. Make class-specific mechanics explicit.
- **Skills:** Show activation type, resource cost, cooldown, range/target behavior, build interaction and mutually exclusive alternatives.
- **Equipment:** Compare the current and candidate item with *individual* stat/mechanic changes. Never reduce the comparison to a single green/red CP number.
- **Idle assignment:** Show assigned character, activity, estimated yield range or rate, time cap, and last claim time. Differentiate gathering mastery from combat farming efficiency.
- **Offline report:** Show eligible elapsed time versus time away, items gained and why rewards were capped; do not imply unbounded accumulation.
- **Combat:** Cooldown overlays must not hide skill identity; hit feedback and telegraphs must remain distinguishable under visual effects.

## 8. Animation, feedback and performance

- Favor short, purposeful transitions (~120-220ms for menus and state changes, provisional). Respect `prefers-reduced-motion`.
- Do not animate every stat or continuously pulse controls. Combat feedback belongs in Phaser when world-space aligned.
- Avoid expensive blur/filter stacks over the game canvas; cap DOM overlays and re-renders.
- For mobile, test touch latency, tap errors, clipping, overlap, safe areas and orientation changes.
- Do not claim 60 FPS without measuring on representative hardware; log device/browser and observed FPS.

## 9. UI acceptance checklist

For each UI change, the UI Developer must:
1. Identify the approved requirement and affected components.
2. Reuse tokens and components; document any new token or component.
3. Keep core gameplay formulas unchanged and use typed state/actions.
4. Test keyboard focus, tap interaction, empty/loading/error states and 320px narrow layouts where relevant.
5. Inspect desktop and mobile screenshots for clipping, overlays, contrast and obstructed combat.
6. Run `tsc --noEmit`, UI tests, and production build using the project's actual scripts.
7. Report what was tested, screenshots or preview links, known issues, and files changed. Never state visual testing passed if it was not performed.

## 10. Asset and reference policy

- Keep approved inspiration links, licenses and attribution in `docs/UI_REFERENCES.md` when references are selected.
- Prefer original or properly licensed art/icons. Do not copy third-party UI code or assets without checking license, maintenance and compatibility.
- External UI kits and GitHub repositories are *references*, not automatic dependencies. Any proposed import must include license, reason, bundle impact and approval request.
- Do not invent visual assets or claim reference approval. For M0/M1, placeholders are acceptable and must be labeled as such in implementation notes.

## 11. Change control

This document is a baseline, not permission to redesign gameplay. Proposed changes to core UI principles, token palette, component APIs or dependencies require Lead Developer review; changes affecting game mechanics or milestone scope require user approval. Record approved changes in Git.
