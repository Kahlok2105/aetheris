# Aetheris (Maple Idle RPG) — Living Game Design & Architecture Document (v4)

> **Status:** Living GDD/PRD synced against the current codebase (`M0–M1` complete, `M2` in progress). Companion specs: [UI Design System](UI_DESIGN_SYSTEM.md) · [gdd_prd_architecture.pdf](file:///workspaces/aetheris/gdd_prd_architecture.pdf) (v2 blueprint, historical).
> **Rule:** The code is the source of truth. If this document disagrees with the code, the code wins and this file must be updated.

**Data files (source of truth):**

| File | Exports | Contents |
| --- | --- | --- |
| `src/core/data/classes.ts` | `CLASS_TREE` | 16-node class tree, base stats, bonuses, passives |
| `src/core/data/skills.ts` | `ACTIVE_CLASS_SKILLS`, `PASSIVE_CLASS_SKILLS` | Active, buff, mobility, and passive skills |
| `src/core/data/items.ts` | `ITEM_DEFINITIONS` | 45 items: 22 weapons, 13 armor/accessories, 6 materials, 4 consumables |
| `src/core/data/mobs.ts` | `MonsterDef`, `MONSTER_DEFINITIONS` | 11 mobs: stats, attack, rewards, drop tables |
| `src/core/data/maps.ts` | `MAP_DEFINITIONS`, `IDLE_ZONES` | 6 maps (platforms, portals, spawns, NPCs) and 4 idle zones |
| `src/core/data/quests.ts` | `QUEST_DEFINITIONS`, `QUEST_CHAIN_ORDER` | 5 quests (q1–q5) |

---

## 1. Vision, Pillars & Core Loop
Inspired by the platforming exploration, job identity, and world charm of classic MapleStory, combined with the low-friction convenience of modern idle RPGs.

| Pillar | Design Commitment |
| --- | --- |
| **Meaningful Character Development** | Attributes, branching skills, and gear create distinct playstyles even within the same class. |
| **Distinct Class Identities** | Classes differ in engagement range, mobility, attack cadence, and build synergies. |
| **Bounded, Understandable Scaling** | Linear/piecewise-linear numbers (`10–2,000` damage, no `1e40` exponential inflation). |
| **No Single "Combat Power" Gate** | Success is driven by build synergy, positioning, dodging telegraphs, and survivability—never a single composite score. |
| **Respect for Players' Time** | Repetitive gathering/farming is automated with time-capped offline progression (`8h` base); active play is reserved for exploration, bosses, and build decisions. |

**Core Loop:** Active Play (Manual Move/Jump + Auto Basic Attack + manual Skills on an 8-slot hotbar) -> Earn XP, Gear, Gold & Unlock Zones -> Build Decisions (5 Attributes, Skills, Job Tiers) -> Idle Assignment (Gathering vs. Combat, `IDLE_ZONES` exist; HUD Idle menu is locked for M3) -> Time-Capped Offline Catch-Up.

---

## 2. Product Requirements & Technical Architecture

### 2.1 Target Platforms & Non-Functional Targets
- **Platforms:** Desktop & Mobile Web (`375×667` portrait, mobile landscape, desktop), plus Android & iOS via **Capacitor** wrapping the Vite production build (`M4`; not in the repo yet).
- **Performance:** 60 FPS on mid-tier mobile devices; `< 5 MB` initial web payload.
- **Strict Layer Separation:**
  - `src/core/` — Pure deterministic TypeScript simulation (zero DOM/Phaser imports): `data/` (`classes`, `skills`, `items`, `mobs`, `maps`, `quests`), `models/types.ts`, `store/gameStore.ts`, `systems/` (`stats`, `combatLogic`, `enemyAi`, `idleSimulator`, `inventory`, `loot`, `progression`, `quests`).
  - `src/game/` — Phaser 3 presentation: `PhaserGame.ts`, `scenes/WorldScene.ts`, `input/InputManager.ts`, `equipmentVisuals.ts`, `renderScale.ts`, and `animations/` (`genericSheet.ts`, `npcRoam.ts`, `playerAnimState.ts`, `weaponSwing.ts`).
  - `src/ui/` — Preact DOM overlay: `App.tsx`, `bridge/gameBridge.ts`, `components/` (`Modals`, `NpcModals`, `SkillsModal`, `ItemGrid`, `Minimap`, `QuestTracker`, `TouchControls`, `SkillSlot`, `Modal`, `Toast`, `ProgressBar`, `GameButton`, `GamePanel`, `ComponentDemo`), and `styles/` (`tokens.css`, `styles.css`).
  - `src/platform/` — Local persistence (`storage.ts`: `LocalSaveRepository`, `LocalTimeProvider`, 15s auto-save, save on tab hide/unload, offline catch-up on load and tab visible).

### 2.2 Cloud-Ready Interfaces (`src/core/models/types.ts`)
- `ISaveRepository` + `SaveEnvelope` (`schemaVersion: 3` via `SAVE_SCHEMA_VERSION`, `accountId`, `revision`, `updatedAtUtcMs`, `payload`). Local storage key: `aetheris_rpg_save_v2`.
- `ITimeProvider` (`nowMs()`, `isTrustedServerTime()`, `getElapsedSince(lastTimestampMs, maxCapSeconds)`). `LocalTimeProvider` reports untrusted local time.
- `IInventoryService` + `InventoryTransaction` (`equip`, `unequip`, `depositToBank`, `withdrawFromBank` gated by `tradable: boolean`, every `ItemInstance` carrying a unique `uid`). `LocalInventoryService` is implemented in `src/core/systems/inventory.ts`.
- Offline progression: `DEFAULT_OFFLINE_CAP_SECONDS = 8 * 3600`; catch-up runs when elapsed time is at least 5s.

---

## 3. Art Direction
- **Decision:** **Retro 2D Pixel Art**.
- **Phaser Config (`src/game/PhaserGame.ts`):** `pixelArt: true`, `roundPixels: true`, `antialias: false`. The canvas backing store is scaled by device pixel ratio; the main camera zooms by DPR so the world view stays the same.
- **Sprite standard:** crisp pixel art with `#231f1a`-style dark espresso outlines and chibi proportions, loaded through JSON manifests with exact frame rectangles (not a plain grid `spritesheet` loader). All pivots are bottom-center `{x: 0.5, y: 1}`. Frame bottom padding is measured at runtime so sprites sit on the ground line without moving the entity anchor.
- **Player sheet:** `public/assets/sprites/player/playerbase_sheet.png` + `.json`, `64×64` frames, clips: `Idle`, `Walk`, `Jump`, `Attack`, `Dash`, `Hurt`, `Skill`. Sheet anchors (`head`, `handRight`, `handLeft`) drive equipment placement.
- **NPC sheets:** `public/assets/sprites/npc/npc_*_64x64_sheet.png` + `.json` (`npc_blacksmith_kael`, `npc_elder_rowan`, `npc_keeper_mira`, `npc_merchant_lyra`), `64×64` frames, `Idle` and `Walk`.
- **Mob sheets:** `public/assets/sprites/mobs/<id>_sheet.png` + `.json`: `moss_slime` (16×16 frames, 2x display), `forest_rabbit` (32×32), `spore_mushroom` (32×32), `dew_slime` (32×32), `dandy_puff` (40×40), `pebble_beetle` (40×32), and `moss_slime_king` (4x export, `256×192` frames, displayed at `1.25` = 5x normal size). Mobs use per-def `displayScale`; elites tint green and get a `★` nameplate. No mob sheet has a defeat animation: defeat hides the sprite, and it respawns after 6s. Sheets with a `Hurt` clip (`forest_rabbit`, `spore_mushroom`, `moss_slime`, `moss_slime_king`) play that clip on damage; the three newest sheets (`dew_slime`, `dandy_puff`, `pebble_beetle`) have no `Hurt` clip, so a hit shows only the damage number and knockback.
- **Equipment paper-doll textures:** `public/assets/items/equips/` (`wpn_rusty_sword_64x64.png`, `eq_sweaty_headband_64x64.png`, `eq_leather_guards_64x64.png`, `eq_oak_buckler_64x64.png`), mapped in `src/game/equipmentVisuals.ts` to 4 rig layers (hat, weapon, gloves, offhand).
- **Skill icons:** 14 icons in `public/assets/skills/` (one per active and passive skill of Novice, Warrior, Scout, Mage), rendered by `SkillSlot.tsx`.
- **Town backdrop:** `maple_grove_bg.png` (`480×270`) rendered as a resize-aware `TileSprite` with `0.2x` horizontal parallax.
- **Viewport larger than map:** the camera bounds and the play area stay at the map size. `layoutMapBackdrop()` in `WorldScene.ts` redraws the sky gradient, the silhouettes and the ground past the map edges (plus a small shake margin) so a maximized or full-screen window shows no empty canvas bars. The camera zoom stays at the screen pixel density, so pixel art keeps a 1:1 screen pixel mapping. Resize events in `PhaserGame.ts` are merged to one canvas resize per frame, and the footer height in `App.tsx` dispatches a resize event only when it changes.
- **UI aesthetic:** Retro 2015 White & Orange (`#faf7f2` / `#f06e1e` / `#231f1a`) centralized in `src/ui/styles/tokens.css`.

---

## 4. Universal 5-Attribute System & Derived Stats (`src/core/systems/stats.ts`)
Every class benefits from all 5 attributes. Attack power scales from attributes by class branch (`CLASS_ATTACK_SCALING`); Novice uses the Warrior baseline.

| Attribute | Mechanical Effects (per point) | Attack role |
| --- | --- | --- |
| **Strength** | `+1.0 Attack` (Warrior primary), `+0.25 Defense`, `+0.5% Knockback Resist` (cap `40%`) | Warrior primary; Novice baseline primary |
| **Agility** | `+0.85 Attack` (Scout primary), `+0.015 Attack Speed` (cap `+0.85` bonus; total `0.5–2.5`), `+0.75 Move Speed` (cap `+65`), `+0.5% Evasion` (base `2%`, cap `45%`) | Scout primary |
| **Luck** | `+0.45 Attack` (Scout secondary), `+0.8% Crit Chance` (base `5%`, cap `65%`), `+0.005 Crit Multiplier` (base `1.5x`, cap `2.0x`) | Scout secondary |
| **Vitality** | `+9 Max HP`, `+0.75 Defense`, `+0.35 Attack` (Warrior secondary), `+0.25 HP regen/s` | Warrior secondary |
| **Wisdom** | `+1.35 Attack` (Mage primary), `+6 Max MP`, `+0.4% Cooldown Reduction` (cap `40%`), `+0.25 MP regen/s` (base `3/s`) | Mage primary |

**Level growth (per level above 1):** `+14 Max HP`, `+6 Max MP`, `+floor((level-1) * 1.8) Attack`, `+floor((level-1) * 0.9) Defense`. Each level grants `+4` unspent attribute points and `+1` unspent skill point. Level-up refills HP and MP.

**Scaling formulas:**
- `xpForNextLevel(lv) = floor(40 + lv*25 + lv²*3)`.
- `damage = max(1, round(atk * mult * (100 / (100 + def)) * crit))`, where `crit = critMultiplier` on a crit roll else `1`. Evasion rolls against `evasion` (cap `45%`). Passive HP/MP regeneration ticks once per second (`hpRegen`/`mpRegen`), and `hpOnHit` heals on each landed player hit.
- Skill damage ranks: each skill rank above 1 adds `+12%` damage (`1 + (rank - 1) * 0.12`).
- `knockbackResist` is computed, capped, and shown on gear, but the player currently has no knockback effect, so it has no gameplay effect yet.

---

## 5. 16-Node Class Tree & Tier 1 Skills (`src/core/data/classes.ts`, `skills.ts`)
Uses a tag-driven 16-node class tree (`CLASS_TREE`) for character identity, base stats, advancement, and skills. Characters store their current class node in `classNodeId`. Tier requirements: Tier 1 = Lv. 10, Tier 2 = Lv. 30, Tier 3 = Lv. 60 (Tier 2/3 nodes are defined with bonuses but `implemented: false`).

```mermaid
flowchart TD
  novice["Novice (T0 · Implemented)"] --> warrior["Warrior (T1 · Implemented)"]
  novice --> scout["Scout (T1 · Implemented)"]
  novice --> mage["Mage (T1 · Implemented)"]
  warrior --> templar["Templar (T2)"] --> seraph["Seraph (T3)"]
  warrior --> berserker["Berserker (T2)"] --> juggernaut["Juggernaut (T3)"]
  scout --> ranger["Ranger (T2)"] --> marksman["Marksman (T3)"]
  scout --> assassin["Assassin (T2)"] --> phantom["Phantom (T3)"]
  mage --> sorcerer["Sorcerer (T2)"] --> archmage["Archmage (T3)"]
  mage --> naturalist["Naturalist (T2)"] --> druid["Druid (T3)"]
```

**Class base stats and Tier 1 bonuses:**

| Node | Base HP | Base MP | Base ATK | Base DEF | Atk Speed | Move Speed | Jump | Range | Tier 1 bonuses | Passive |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Novice | 140 | 50 | 14 | 10 | 1.15 | 185 | 450 | 64 | — | — |
| Warrior | 140 | 50 | 14 | 10 | 1.15 | 185 | 450 | 64 | `+45 HP, +6 ATK, +6 DEF` | `tenacity` |
| Scout | 105 | 65 | 13 | 6 | 1.35 | 215 | 475 | 250 | `+25 HP, +7 ATK, +0.15 Atk Speed, +5% Crit` | `dexterity` |
| Mage | 95 | 100 | 15 | 5 | 1.1 | 195 | 455 | 210 | `+40 MP, +8 ATK` | `mental_fortitude` |

Tier 2/3 nodes reuse their branch's base stats. Weapon tags: Novice `sword, dagger, bow, staff, wand`; Warrior `sword, greatsword` (+ shield offhand); Scout `bow, dagger` (+ quiver/dagger offhand); Mage `staff, wand` (+ focus/tome offhand). Two-handed weapons block the offhand slot.

- **Auto Basic Attack:** Proximity/facing-triggered (no manual Z-attack skill).
- **Hotbar:** 8 slots (`HOTBAR_SIZE = 8`); the HUD shows 4 or 8 slots by viewport. New characters start with 2 class skills learned (Novice: `power_strike`, `quick_step`; Warrior: `cleave`, `quick_step`; Scout: `double_shot`, `backflip`; Mage: `arcane_bolt`, `blink`) plus tutorial-only `tutorial_world_ender`. Passive ranks add their bonuses per rank (max 5).

**Starter & Tier 1 Active / Buff / Mobility / Passive Registry (`src/core/data/skills.ts`):**
- **Novice (T0):** `Power Strike` (Active, 6 MP, 3.0s CD, 1.5x Strength, 80px, 70px knockback), `Quick Step` (Mobility, 5 MP, 5.0s CD, 110px dash).
- **Warrior (T1):** `Cleave` (8 MP, 3.5s CD, 1.75x Strength, 105px, up to 3 mobs), `Shield Bash` (10 MP, 7.0s CD, 1.35x Vitality + 0.5x Defense, 110px range, 80px lunge, 110px knockback, 0.9s stun, up to 2 mobs; needs a shield in the Offhand slot to learn and to cast), `Iron Guard` (Buff, 12 MP, 16.0s CD, 4s `-30%` incoming damage), passive **Tenacity** (`+1 strength`, `+1 vitality`, `+50 maxHp` per rank `1..5`).
- **Scout (T1):** `Double Shot` (7 MP, 3.0s CD, 2 hits of 0.95x Agility on the nearest front target, 260px, bow projectiles or dagger stabs), `Pinning Arrow` (11 MP, 8.0s CD, 1.65x Agility, 300px, piercing, 2.5s 35% slow), `Backflip` (Mobility, 8 MP, 7.0s CD, 130px backward hop), passive **Dexterity** (`+1 agility`, `+2 luck` per rank `1..5`).
- **Mage (T1):** `Arcane Bolt` (6 MP, 2.5s CD, 1.65x Wisdom, 340px), `Frost Ring` (14 MP, 9.0s CD, 1.55x Wisdom, 120px AoE + 2.0s 35% slow), `Blink` (Mobility, 10 MP, 8.0s CD, 160px pass-through teleport), passive **Mental Fortitude** (`+2 wisdom`, `+50 maxMp` per rank `1..5`).
- **Tutorial only:** `World Ender` (`tutorial_world_ender`, 10 MP, 4.0s CD, 999x Strength, hits every monster on the map, removed when leaving Tutorial Meadow through `resetFromTutorial`).

**Wired skill effects (current code):** `src/core/systems/skillEffects.ts` holds the shared rules, and `WorldScene.ts` applies them at the impact frame. Rank bonus is `1 + (rank - 1) x 0.12`; `defScalingFactor` adds `Defense x factor` to Attack. Only damage skills scale with rank (`getSkillDamageMultiplierAtRank`); buff and mobility skills currently get no extra rank benefit, and the Skills window says so. The Skills window shows each skill's current effects (damage % and scaling, targets, stun/slow/knockback, buff/mobility values), passive totals, and a next-rank preview line. Target pick: `piercing` skills hit every mob in the forward lane; skills with `maxTargets` hit the nearest mobs in the front lane up to the cap (Power Strike 1, Shield Bash 2, Cleave 3, Double Shot 1, Arcane Bolt 1); skills with no cap hit every mob in the radius (Frost Ring). `hits` repeats the impact after 90 ms per extra hit (Double Shot = 2). `stunSec` roots a mob, cancels its telegraph, and blocks its AI; `slowPercent`/`slowDurationSec` lower its move speed and show a blue tint. `durationSec` + `damageReduction` (Iron Guard) lowers incoming damage for the duration and ends early on player death. A lunge skill (Shield Bash, `dashDistancePx > 0`) measures its hit from the cast spot, so the lunge cannot pass through its target. A piercing projectile visual flies the full `rangePx` lane. `requiresOffhandTag: 'shield'` is checked when learning (`canAllocateSkill`) and when casting; the Offhand item def carries `offhandTag: 'shield'` (Oak Buckler), and a two-handed weapon disables it. `knockbackResist` is still unused: the player has no knockback effect yet.

### 5.1 Job Advancement (Tier 0 -> Tier 1)
- **Unlock:** Once a Novice reaches **Lv. 10**, talking to **Elder Rowan** in Maple Grove Town offers the `q5_job_advance` quest ("Job Advancement"; requires `requiredClassNodeId: 'novice'`, `requiredLevel: 10`; rewards 300 XP / 200 gold).
- **Objective:** Defeat the **Moss Slime King** boss in **Moss Slime King's Grotto** (`field_slime_grotto`). A portal at Green Meadow (`x: 1120`) leads there; the boss uses the telegraph attack AI (circular 80px telegraph, 1.4x damage).
- **Turn-in & choice:** Return to Elder Rowan and turn in the quest. The quest dialog shows three choices: **Become Warrior**, **Become Scout**, or **Become Mage**. The quest does not complete until a class is chosen.
- **Result:** The character's `classNodeId` changes to the chosen Tier 1 class, class bonuses apply immediately, the character gains `+2` unspent skill points, and all spent attribute points are refunded on this first advancement (Tier 1 -> 2+ advancements keep allocations). HP/MP refill. The world scene plays a short gold flash, glow, sparkle ring, and floating "JOB ADVANCED" text above the player.
- **Current Tier 1 support:** Warrior, Scout, and Mage are all marked `implemented: true`. Tier 2 and Tier 3 nodes exist in `CLASS_TREE` but are not yet playable.

---

## 6. Combat System & Enemy AI (`src/core/systems/combatLogic.ts`, `enemyAi.ts`)
- **Target Selection:** Eligible living enemies within `attackRange` and `±56px` Y-band; prioritizes nearest in front, else nearest behind within `48px` (auto-flipping).
- **4-Phase Cycle:** `BasicAttackWindup` -> `Active Hit Frame` -> `BasicAttackRecovery` -> `Idle`/`Run`. Basic timing comes from the equipped weapon kind (`src/game/animations/weaponSwing.ts`, `WEAPON_SWING_PROFILES`): hit/recovery ms are sword `110/110`, greatsword `190/210`, axe `170/170`, greataxe `240/250`, dagger `60/90`, spear `95/120`, bow `190/150`, staff `220/180` (skills use a slower hit/recovery pair per kind). Fallback timing when no profile applies is `90ms/110ms`. Manual skills can cancel basic wind-up/recovery; `0.25s` GCD; `0.12s` skill input buffer; `0.1s` jump coyote time; `Hitstun` (`0.25s` default; player uses `0.2s` on damage) interrupts wind-ups cleanly.
- **Player damage taken:** `applyPlayerDamage` rolls evasion (`stats.evasion`), applies `calculateDamage(atk, 1.0, defense, ...)`, grants `0.6s` invulnerability, `0.2s` hitstun, and resets mobility state. Mobile enemies hit for `attack x 1.0` (rusher), `x 1.4` (default telegraph), `x 1.5` (Elite Spore Mushroom Spore Puff), or `x 1.6` (Ancient Moss Golem Ground Slam).
- **Enemy FSM (`stepEnemyAi`):** states `patrol` -> `chase` -> `overshoot` -> `turnaround` -> `telegraph`. Aggro is sticky: the player entering `210px` or damaging the mob sets `aggroed = true` until death/respawn. Mobs roam the whole walkable floor (no spawn leash), patrol at `0.6x` speed, commit to a facing for `0.25s`, overshoot past the player by up to `52px` / `0.65s` at `1.15x` speed, and pause `0.28s` on turnaround. Rusher melee hits at `38px` with a `1.4s` cooldown. Telegraph mobs use a circular wind-up (default `75px` trigger, `0.75s` duration, `3.2s` cooldown). Mob death hides the sprite and respawns after `6s`.
- **Boss / miniboss patterns in `WorldScene.ts`:**
  - **Ancient Moss Golem (`moss_golem`):** Ground Slam — `145px` trigger, `1.1s` wind-up, `3.6s` cooldown; hits a `300px x 20px` ground zone for `1.6x` attack. The player dodges by being more than `28px` above the ground.
  - **Elite Spore Mushroom (`spore_mushroom_elite`):** Spore Puff — `130px` trigger, `90px` radius, `3/7s` wind-up and recovery, `4.5s` cooldown; hits once per cast for `1.5x` attack; green ring + spore particle telegraph on the ground.
  - **Crag Boar and Moss Slime King:** use the default telegraph: `80px` visual circle at the floor line (hit check within `85px`), `0.75s` wind-up, `3.2s` cooldown, `1.4x` attack.
- **Mob roster (`src/core/data/mobs.ts`, 11 defs):**

| Mob (id) | Lv | HP / ATK / DEF | AI role | Spawns / notes |
| --- | --- | --- | --- | --- |
| Moss Slime (`moss_slime`) | 1 | 38 / 6 / 2 | rusher | Tutorial Meadow, Green Meadow |
| Dew Slime (`dew_slime`) | 2 | 48 / 8 / 2 | rusher | Not spawned yet — sheet + def ready |
| Forest Rabbit (`forest_rabbit`) | 3 | 58 / 9 / 3 | rusher | Tutorial Meadow, Green Meadow |
| Dandy Puff (`dandy_puff`) | 4 | 66 / 10 / 3 | rusher | Not spawned yet — sheet + def ready |
| Spore Mushroom (`spore_mushroom`) | 5 | 72 / 11 / 4 | rusher | Tutorial Meadow, Green Meadow |
| Elite Spore Mushroom (`spore_mushroom_elite`) | 6 | 220 / 14 / 6 | telegraph (miniboss) | Green Meadow; shares `spore_mushroom` sheet at `2.5x` scale |
| Pebble Beetle (`pebble_beetle`) | 6 | 105 / 14 / 8 | rusher | Not spawned yet — sheet + def ready |
| Crag Boar (`stone_boar`) | 7 | 125 / 15 / 8 | telegraph | Tutorial Meadow, Mossy Cliff |
| Ancient Moss Golem (`moss_golem`) | 10 | 460 / 24 / 14 | telegraph (boss) | Mossy Cliff |
| Hollow Sentinel (`hollow_sentinel`) | 10 | 210 / 19 / 11 | rusher | Shattered Hollow (5 spawns); empty drop table |
| Moss Slime King (`moss_slime_king`) | 11 | 520 / 26 / 13 | telegraph (boss) | Moss Slime King's Grotto; 5x display size |

- **Drops and rewards:** mobs grant `xpReward` and `goldReward`; `rollDropTable(m.def.dropTable)` spawns one ground drop per rolled item with a pop-up arc, idle bob, `0.4s` pickup delay, `35s` despawn fade, and a 24-drop cap (oldest uncollected drop evicted first). A full bag leaves the drop in place and shows "Bag Full" (`1.2s` cooldown). Maps with `disableRewards` (Tutorial Meadow) skip XP, gold, and drops. Drop items resolve against `ITEM_DEFINITIONS`.

---

## 7. World, NPCs, Equipment & Account Bank
- **Maps (`src/core/data/maps.ts`, 6 maps):** `m1_training_meadow` — Tutorial Meadow (Sandbox), Lv. 100 test character with 9999 in all attributes, `disableRewards: true`; entering Maple Grove Town resets the character to Lv. 1 (`resetFromTutorial`, stats zeroed, `tutorial_world_ender` removed). `town_maple_grove` — Maple Grove Town (safe zone, 4 NPCs, 1 Sunleaf Patch herb node). `field_green_meadow` — Green Meadow (Lv 1–6; Moss Slimes, Forest Rabbits, Spore Mushrooms, Elite Spore Mushroom; portals to Town, Mossy Cliff, and Moss Slime King's Grotto; Copper Vein). `field_mossy_cliff` — Mossy Cliff & Golem Hollow (Lv 7–12; Crag Boars + Ancient Moss Golem; Iron Vein). `field_slime_grotto` — Moss Slime King's Grotto (Lv 10 Trial; Moss Slime King). `field_shattered_hollow` — Shattered Hollow (Lv 10; five Hollow Sentinels). All maps are side-scrolling with one-way platforms, ladders, and portals.
- **Maple Grove Town NPCs & Quests (`src/core/data/quests.ts`):**
  - **Elder Rowan:** 4-quest Town Guide chain (`q1_meet_town` talk to Lyra and Kael -> `q2_stock_up` buy a Minor HP Potion -> `q3_slime_cull` defeat 5 Moss Slimes, reward includes an enhancement scroll -> `q4_moss_golem` defeat the Ancient Moss Golem), plus `q5_job_advance` (Lv. 10 Novice, defeat the Moss Slime King in Moss Slime King's Grotto, turn in to Elder Rowan and choose Warrior, Scout, or Mage).
  - **Merchant Lyra:** Consumables shop (Minor HP Potion, Minor MP Potion, Weapon Enhancement Scroll, Armor Enhancement Scroll) and buyback for consumables only.
  - **Blacksmith Kael:** Equipment shop (10 stock items: Rusty Sword, Iron Broadsword, Oak Longbow, Ash Staff, Sweaty Headband, Leather Cap, Linen Tunic, Leather Guards, Oak Buckler, Swift Boots), equipment-only buyback, and an "Upgrade with Scrolls" forge tab that is a disabled placeholder.
  - **Keeper Mira:** Shared **Account Bank** (`account.bankItems` <-> `char.bag`, tradable items only; `account.bankMaterials` stores offline gathering materials). Tradable rule is enforced on deposit. Bag capacity is 40 (enforced); the storage UI displays 80 slots. Also reachable from the HUD "Bank" button.
- **Inventory & Equipment:** 45 items — 22 weapons (8 swing kinds: sword, greatsword, axe, greataxe, dagger, spear, bow, staff), 13 armor/accessories across the 12 `EquipSlot`s (`weapon`, `offhand`, `head`, `top`, `bottoms`, `gloves`, `shoes`, `cape`, `earrings`, `necklace`, `ring1`, `ring2`), 6 materials, 4 consumables (2 potions, 2 scrolls). All 12 slots are active in the Equipment paper-doll; `M1_ACTIVE_EQUIP_SLOTS` remains only as a legacy 4-slot constant used by tests and `gameBridge.ts` does not gate slots with it. Two-handed weapons block the offhand slot. The UI renders a 12-slot classic cross paper-doll and a reusable square `ItemGrid` for Bag (`X/40`) and Account Storage (`X/80`). Materials, consumables and scrolls stack up to `MAX_STACK_SIZE = 1000` (overflow spills into a new stack; bag, bank and legacy saves merge stacks); equipment always stays unique. Double-click a bag item to equip it (potions open the hotbar picker) and double-click an equipped paper-doll slot to unequip it (keyboard Enter/Space and touch double-tap also work). Tooltips (`ItemTooltip`) follow a MapleStory/Ragnarok-style card: rarity header, slot/type, requirements, stat rows with green/red deltas against the equipped item, effect line, description, stack/sell/binding meta, and hint/actions.
- **HUD & menus (`src/ui/App.tsx`):** HP/MP/XP bars, level/name/class, 8-slot skill/potion hotbar, and menu buttons: Character (attribute allocation, stats breakdown, Reset Profile), Equipment, Touch Pad toggle, Skills (job tabs, rank-up, hotbar assignment), Bank, and Idle (disabled, "M3"). Top-right Minimap (platforms, ladders, portals, NPCs, player, bosses, safe-zone badge), Quest Tracker, toasts, and touch controls.
- **Paper-doll visuals:** Equipment sprites (`wpn_rusty_sword_64x64.png`, `eq_sweaty_headband_64x64.png`, `eq_leather_guards_64x64.png`, `eq_oak_buckler_64x64.png`) live in `public/assets/items/equips/`. `equipmentVisuals.ts` maps 4 items to the hat, weapon, gloves, and offhand attachment points (`head`, `handRight`, `handLeft` from the player sheet, with fallback points); `WorldScene.ts` renders those layers on the player rig, mirrored for facing. Other equipment has no paper-doll sprite yet.
- **Persistence:** `LocalSaveRepository` saves at `aetheris_rpg_save_v2`; auto-save every `15s`, on tab hide, and on `beforeunload`. Offline catch-up runs on load and when the tab becomes visible.

---

## 8. Idle Activity Specification & Roadmap
### 8.1 Separated Idle Efficiency (Target Design vs. Current)
- **Target (blueprint §7):** Decouple **Idle Gathering** (Mining/Herbalism driven by Gathering Tool Tier, Gathering Mastery, Vitality/Wisdom/Luck, and Node Tier—NOT Combat DPS) from **Idle Combat Farming** (driven by Effective DPS, Survivability, and Luck).
- **Current (`src/core/systems/idleSimulator.ts`):** `8h` (`28,800s`) offline cap implemented across 4 `IDLE_ZONES` (`idle_copper_mine`, `idle_sunleaf_grove`, `idle_merchant_road`, `idle_meadow_hunt`). `computeIdleEfficiency` uses one combined formula: `clamp(0.6 * estDps/targetDps + 0.4 * (defense + 0.05*maxHp)/(targetDefense + 5), 0.25, 1.0)`, where `estDps = attack * attackSpeed * (1 + critChance * (critMultiplier - 1))`. Offline sessions shorter than `5s` do not simulate. Timed drops use `rollIdleDropTable` (max 120 steps, `0.85` per-step chance clamp, efficiency multiplier). Splitting Gathering vs. Combat formulas is queued for M3. The HUD "Idle" button is disabled ("M3") and there is no offline report modal yet; the store keeps `lastOfflineReport`.

### 8.2 Milestone Status & Acceptance
| Milestone | Scope | Current Status |
| --- | --- | --- |
| **M0: Foundation** | `src/core/`, cloud-ready interfaces, Vitest | **Complete** |
| **M1: First Playable** | Movement/combat FSM, keyboard+touch, HUD, 6 maps, 4 NPCs, quests | **Complete** |
| **M2: Multi-Build & Bank** | Pixel-art sheets (player, NPCs, 7 mob sheets) & parallax, 12-slot cross paper-doll + 4 rig layers, square Bag grid, Keeper Mira Account Bank, 16-node `CLASS_TREE`, Tier 1 `skills.ts` for Novice/Warrior/Scout/Mage, Lv.10 Job Advancement quest & Moss Slime King trial map, weapon swing profiles, mob roster split into `mobs.ts` (3 new mob defs/sheets ready for a future area) | **In Progress** (remaining: T2/T3 keystones and skill respec; all 12 equip slots are active) |
| **M3: Roster & Separated Idle** | Multi-character roster UI, separated Gathering vs. Combat idle math, 8h offline report modal, Idle assignment UI | **Planned** (roster store logic `createNewCharacter` / `switchActiveCharacter` exists with no UI yet) |
| **M4: Content & Mobile** | Additional classes/bosses, new map/area for the 3 ready mobs, Capacitor Android/iOS builds, `375×667` ergonomic QA | **Planned** |
| **M5: Polish & Balance** | VFX/audio juice, Lv 1–60 simulation audit, accessibility & release prep | **Planned** |

**Verification at time of writing:** `npx tsc --noEmit` clean; `vitest run` 6 files / 79 tests passing (`core`, `classesAndSkills`, `enemyAi`, `loot`, `animations`, `ui`); `vite build` passes with only the Phaser chunk-size warning.
