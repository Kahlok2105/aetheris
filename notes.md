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

---

# Stat Bonus Wiring & 17-Weapon Catalog — Implementation and QA Report

## What Changed

- `src/core/models/types.ts`
  - Added `hpOnHit?: number` to `CombatStats` (new canonical key).
  - Added `twoHanded?: boolean` to `ItemDefinition`.
- `src/core/systems/stats.ts`
  - `applyStatBonuses` now adds `hpRegen`, `mpRegen`, `hpOnHit`, and `knockbackResist`.
  - `computeCharacterStats` clamps these values to zero or the hard cap. It also skips the offhand item when a two-handed weapon is equipped.
  - Added `getPassiveMpRegen` (falls back to 3/s if `mpRegen` is 0), `applyRegenTick`, and `rollEvasion` (clamped to `[0, STAT_HARD_CAPS.evasionMax]` = 0.45).
  - `critChanceMax` was found set to `1` in the working tree. The types comment and the existing test say `0.65`. It was restored to `0.65`.
- `src/game/scenes/WorldScene.ts`
  - The 1-second regen tick now adds `stats.hpRegen` and uses `stats.mpRegen` (or the 3/s fallback).
  - `applyPlayerDamage` rolls `stats.evasion`. A dodge gives 0.6s invulnerability and shows "EVADED!".
  - `damageMonster` heals by `stats.hpOnHit` on each landed hit.
- `src/core/systems/inventory.ts` and `src/core/store/gameStore.ts`
  - Equipping a two-handed weapon moves the equipped offhand back to the bag.
  - Equipping an offhand while a two-handed weapon is equipped is rejected with "Two-handed weapon equipped".
  - Loading an old save with a two-handed weapon and an offhand moves the offhand to the bag.
- `src/core/data/items.ts`
  - Added the missing catalog weapons: `wpn_steel_rapier`, `wpn_serrated_sword`, `wpn_woodcutter_hatchet`, `wpn_butchers_axe`, `wpn_timber_broadaxe`, `wpn_training_bow`, `wpn_briar_composite`, `wpn_kitchen_knife`, `wpn_dew_dirk`, `wpn_amber_stiletto`, `wpn_nightfall_fang`, `wpn_training_wand`, `wpn_oak_staff`, `wpn_emerald_hands`.
  - Added `twoHanded: true` to `wpn_moss_greatsword`, `wpn_oak_longbow`, and `wpn_gale_recurve`.
  - Kept the existing `wpn_iron_broadsword`, `wpn_ash_staff`, and `wpn_gale_recurve` definitions.
- `src/ui/components/ItemGrid.tsx` and `src/ui/components/Modals.tsx`
  - Item bonus text now prints attack speed, crit, evasion, jump, HP/s, MP/s, HP on hit, knockback resist, and cooldown reduction.
  - Item comparison deltas include these stats and scale percent values correctly.
- Tests: added coverage in `src/core/__tests__/core.test.ts` and `src/game/__tests__/animations.test.ts`.

## Reconciliation Notes

- `pendingHooks.hpOnHit: 5` on Serrated Sword became `statBonuses.hpOnHit: 5`. It is typed and wired.
- `pendingHooks.mpRegen: 2` on Emerald Hands became `statBonuses.mpRegen: 2`. The existing key was used.
- No `manaRegen` or `attspeed` style aliases were added. Canonical keys are used.
- `greatsword` and `greataxe` map to the existing `sword` and `axe` `WeaponKind`s. No new swing profiles were added.
- Bow policy: all bows are `twoHanded: true`, so the offhand slot is blocked.
- Existing items kept their established balance: Rusty Sword, Oak Longbow (Lv.1 scout starter), Gale Recurve, and Moss Greatsword (Lv.8 boss drop). The suggested JSON values for those were not applied.
- `knockbackResist` is now added, clamped, and displayed. It is not used for movement because the player has no knockback effect.
- The blacksmith stock list and drop tables were not changed. New weapons with `buyValue` are not sold or dropped yet.
- The UI was not viewed in a browser, so the new bonus labels and the "EVADED!" text are not visually checked.

## Verification

Command: `npx tsc --noEmit && npm run test -- --run && npm run build`

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `vitest run --run` | 6 files, 74 tests passed |
| `vite build` | Pass (only the existing large-chunk warning for Phaser) |
