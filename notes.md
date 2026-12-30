# Loot System — Implementation and QA Report

## What Changed

**Created**
- `src/core/systems/loot.ts`
  - `rollDropTable(dropTable, rng?)`: pure roll for one entry per table item. No category filter. Skips unknown item IDs. Calls `rng()` once per entry so deterministic order is stable.
  - `rollIdleDropTable(dropTable, minutes, efficiency, rng?)`: offline roll with a 120-step cap, a 0.85 step chance clamp, the efficiency multiplier and entry-major (entry first, steps second) RNG order.
- `src/core/__tests__/loot.test.ts`: 9 tests with an injected RNG. They cover deterministic rolls, all item categories, the cap, the clamp, efficiency, RNG order, unknown IDs and the offline integration path.

**Modified**
- `src/core/systems/idleSimulator.ts`: uses `rollIdleDropTable`. Inline roll math removed.
- `src/game/scenes/WorldScene.ts`:
  - `handleMonsterDeath` calls `rollDropTable` and spawns ground drops. It still skips when `disableRewards` is true.
  - Drops have a pop-up arc, bounce settle, idle bob, 0.4s pickup delay, 35s despawn fade and a 24-drop cap.
  - FIFO eviction removes only the oldest uncollected drop. A `destroyed` flag and `destroyGroundDropVisual` prevent double-destroy.
  - A bag-full pickup leaves the drop in place, bounces the container, shows `Bag Full` and uses a 1.2s cooldown. A failed drop keeps `collected = false`.
  - Each dropped item is its own ground drop, so a multi-item drop fills free slots one at a time.
  - `loadMap` and the scene `SHUTDOWN` event call `clearGroundDrops()`, which kills icon and container tweens before destroying containers.
  - New rarity gem textures are generated for drop icons.

**Untouched**
- `src/core/data/maps.ts`: `hollow_sentinel` and the 3 empty idle zones stay as they are.
- `src/core/systems/inventory.ts`: `dropBagItem` unchanged.
- `CLASS_TREE`, `CLASS_ATTACK_SCALING`, `src/ui/styles/tokens.css`.
- No Preact component or token file changed. New hex color strings sit only in the Phaser scene drop visuals and floating text.

## Follow-ups for Review (not changed)
- `hollow_sentinel` (`maps.ts:202`) has an empty drop table. Suggested: `stone_boar`-style table (`mat_iron_ore` 0.35, `eq_maple_cape` 0.05, `wpn_gale_recurve` 0.03).
- `idle_merchant_road` could add `con_hp_potion_s` at 0.02 per minute. `idle_copper_mine` and `idle_sunleaf_grove` stay empty.

## QA Report

**Environment:** Linux, Node v24.22.2, npm 11.19.1. No browser binary is installed and the project has no Playwright or Puppeteer dependency. Visual and device checks could not run.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | Pass (exit 0) |
| Tests | `npm run test -- --run` | Pass (exit 0): 5 files, 53 tests (19 UI, 11 core, 7 classes/skills, 7 enemy AI, 9 loot) |
| Build | `npm run build` | Pass (exit 0), only the usual chunk-size warning |

**Criteria**
- Pass: typecheck, UI tests, build.
- Pass: `hollow_sentinel`, the 3 empty idle zones, `dropBagItem`, tokens and class formulas are untouched.
- Pass: change scope is gameplay loot, not UI markup.
- Not Tested: ground-drop pickup, despawn, cap eviction, bag-full feedback and `Loot:` text in the running game. This needs a browser or device.
- Not Tested: desktop, 375x667 and landscape layouts, touch targets, safe areas and combat visibility. No UI markup changed, but there is no display to view.
- Not Tested: keyboard and touch parity in the scene.

**Defects:** None found in automated checks. Scene behavior is unverified until it is run in a browser.
