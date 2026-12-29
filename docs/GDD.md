# Aetheris (Maple Idle RPG) — Living Game Design & Architecture Document (v3)

> **Status:** Living GDD/PRD synced against [gdd_prd_architecture.pdf](file:///workspaces/aetheris/gdd_prd_architecture.pdf) (v2 Blueprint) and the current codebase (`M0–M1` complete, `M2` in progress).
> **Companion Specs:** [UI_DESIGN_SYSTEM.md](file:///workspaces/aetheris/docs/UI_DESIGN_SYSTEM.md) · [gdd_prd_architecture.pdf](file:///workspaces/aetheris/gdd_prd_architecture.pdf)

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

**Core Loop:** Active Play (Manual Move/Jump + Auto Basic Attack + 2–4 Manual Skills) -> Earn XP, Gear, Gold & Unlock Zones -> Build Decisions (5 Attributes, Skills, Job Tiers) -> Idle Assignment (Gathering vs. Combat) -> Time-Capped Offline Catch-Up.

---

## 2. Product Requirements & Technical Architecture

### 2.1 Target Platforms & Non-Functional Targets
- **Platforms:** Desktop & Mobile Web (`375×667` portrait, mobile landscape, desktop), plus Android & iOS via **Capacitor** wrapping the Vite production build (`M4`).
- **Performance:** 60 FPS on mid-tier mobile devices; `< 5 MB` initial web payload.
- **Strict Layer Separation:**
  - `src/core/` — Pure deterministic TypeScript simulation (zero DOM/Phaser imports).
  - `src/game/` — Phaser 3 presentation (`PhaserGame.ts`, `WorldScene.ts`, `InputManager.ts`, `equipmentVisuals.ts`, `renderScale.ts`).
  - `src/ui/` — Preact DOM overlay (`App.tsx`, `GameModals`, `NpcModals`, `ItemGrid`, `Minimap`, `QuestTracker`, `TouchControls`, `gameBridge.ts`, `styles/tokens.css`).
  - `src/platform/` — Local persistence (`storage.ts`).

### 2.2 Cloud-Ready Interfaces (`src/core/models/types.ts`)
- `ISaveRepository` + `SaveEnvelope` (`schemaVersion: 2`, `accountId`, `revision`, `updatedAtUtcMs`, `payload`).
- `ITimeProvider` (`nowMs()`, `isTrustedServerTime()`, `getElapsedSince(lastTimestampMs, maxCapSeconds)`).
- `IInventoryService` + `InventoryTransaction` (`equip`, `unequip`, `depositToBank`, `withdrawFromBank` gated by `tradable: boolean`, every `ItemInstance` carrying a unique `uid`).

---

## 3. Art Direction (Resolved from Blueprint §10.D)
- **Decision:** **Retro 2D Pixel Art** (replacing the "pixel art vs. vector/rigged" open question in `gdd_prd_architecture.pdf` §10.D).
- **Phaser Config (`src/game/PhaserGame.ts`):** `pixelArt: true`, `roundPixels: true`, `antialias: false`.
- **Sprite Standard (`public/assets/`):** `64×64` crisp pixel art, `#231f1a` 1px dark-espresso outline, `~1.8–2` heads tall chibi proportions (`player_base_64x64.png`, Town NPCs, and standalone equipment icons under `public/assets/items/equips/`).
- **Town Backdrop:** `maple_grove_bg.png` (`480×270`) rendered as a resize-aware `TileSprite` with subtle `0.2x` horizontal parallax.
- **UI Aesthetic:** Retro 2015 White & Orange (`#faf7f2` / `#f06e1e` / `#231f1a`) centralized in `src/ui/styles/tokens.css`.

---

## 4. Universal 5-Attribute System & Derived Stats (`src/core/systems/stats.ts`)
Every class benefits from all 5 attributes (no single-stat trap):

| Attribute | Mechanical Effects | Build Archetype Enabled |
| --- | --- | --- |
| **Strength (`strength`)** | `+1.2 Attack` per point | Heavy Burst / Breaker |
| **Agility (`agility`)** | `+Attack Speed` (cap `+0.85`), `+Move Speed` (cap `+65`), `+Evasion` (cap `45%`) | High-Tempo Skirmisher |
| **Luck (`luck`)** | `+Crit Chance` (cap `65%`), `+Crit Multiplier` (base `1.5x`, cap `+0.5x`) | Crit Assassin / Treasure Hunter |
| **Vitality (`vitality`)** | `+9 Max HP`, `+0.75 Defense` per point | Bruiser / Sustain Tank |
| **Wisdom (`wisdom`)** | `+6 Max MP`, `+0.35 Attack`, `+CDR` (cap `40%`) | Skill-Spam / Status Tactician |

**Scaling Formulas:** `xpForNextLevel(lv) = floor(40 + lv*25 + lv²*3)`; `damage = max(1, round(atk * mult * (100 / (100 + def)) * crit))`.

---

## 5. 16-Node Class Tree & Tier 1 Skills (`src/core/data/classes.ts`, `skills.ts`)
Supersedes the provisional 3-archetype names (`Vanguard`, `Marksman`, `Arcanist`) in `gdd_prd_architecture.pdf` §4 with a tag-driven 16-node tree (`CLASS_TREE`). Legacy `CLASS_CONFIGS`, `JOB_DEFINITIONS`, and `SKILL_DEFINITIONS` remain as `TODO(M3)` read-only compatibility shims until M3 migrates saves/combat.

```mermaid
flowchart TD
  novice["Novice (T0 · Implemented)"] --> warrior["Warrior (T1 · Implemented)"]
  novice --> scout["Scout (T1)"]
  novice --> mage["Mage (T1)"]
  warrior --> templar["Templar (T2)"] --> seraph["Seraph (T3)"]
  warrior --> berserker["Berserker (T2)"] --> juggernaut["Juggernaut (T3)"]
  scout --> ranger["Ranger (T2)"] --> marksman["Marksman (T3)"]
  scout --> assassin["Assassin (T2)"] --> phantom["Phantom (T3)"]
  mage --> sorcerer["Sorcerer (T2)"] --> archmage["Archmage (T3)"]
  mage --> naturalist["Naturalist (T2)"] --> druid["Druid (T3)"]
```

- **Auto Basic Attack:** Proximity/facing-triggered (no manual Z-attack skill).
- **Starter & Tier 1 Active / Buff / Mobility / Passive Registry (`src/core/data/skills.ts`):**
  - **Novice (T0):** `Power Strike` (Active, 3.0s CD), `Quick Step` (Mobility, 5.0s CD).
  - **Warrior (T1):** `Cleave` (3.5s CD, up to 3 mobs), `Shield Bash` (7.0s CD, `requiresOffhandTag: 'shield'`, `defScalingFactor: 0.5`, 0.9s stun), `Iron Guard` (16.0s CD, 4s `-30%` incoming damage + KB resist), passive **Tenacity** (`+1 strength`, `+1 vitality`, `+50 maxHp` per rank `1..5`).
  - **Scout (T1):** `Double Shot` (3.0s CD, 2-hit bow/dagger), `Pinning Arrow` (8.0s CD, piercing + 2.5s slow), `Backflip` (7.0s CD), passive **Dexterity** (`+1 agility`, `+2 luck` per rank `1..5`).
  - **Mage (T1):** `Arcane Bolt` (2.5s CD, 340px), `Frost Ring` (9.0s CD, AoE + 2.0s slow), `Blink` (8.0s CD, 160px pass-through), passive **Mental Fortitude** (`+2 wisdom`, `+50 maxMp` per rank `1..5`).

---

## 6. Combat System & Enemy AI (`src/core/systems/combatLogic.ts`, `enemyAi.ts`)
- **Target Selection:** Eligible living enemies within `attackRange` and `±56px` Y-band; prioritizes nearest in front, else nearest behind within `48px` (auto-flipping).
- **4-Phase Cycle:** `Wind-up` (`90ms` basic) -> `Active Hit Frame` -> `Recovery` (`110ms` basic) -> `Idle`/`Run`. Manual skills cancel basic wind-up/recovery; `0.25s` GCD; `120ms` input buffer; `100ms` coyote time; `Hitstun` interrupts wind-ups cleanly.
- **Enemy FSM:** `Patrol` -> `Aggro/Chase` -> `Windup/Telegraph` -> `Attack` -> `Cooldown` -> `Hitstun` -> `Dead/Respawn`. Includes `rusher` (Meadow Slime, Bark Stump, Hollow Sentinel) and `telegraph` (Crag Boar, Ancient Moss Golem boss with jump-dodgeable Ground Slam).

---

## 7. World, NPCs, Equipment & Account Bank
- **Maps (`src/core/data/maps.ts`):** `m1_training_meadow` (Lv. 100 sandbox -> resets to Lv. 1 on entering town), `town_maple_grove` (safe zone), `field_green_meadow` (Lv 1–6), `field_mossy_cliff` (Lv 7–12 + boss), `field_shattered_hollow` (Lv 10).
- **Maple Grove Town NPCs & Quests (`quests.ts`):**
  - **Elder Rowan:** 4-quest Town Guide chain (`q1_meet_town` -> `q2_stock_up` -> `q3_slime_cull` -> `q4_moss_golem`).
  - **Merchant Lyra:** Consumables shop & buyback.
  - **Blacksmith Kael:** Equipment shop, buyback, and scroll upgrade forge (placeholder).
  - **Keeper Mira:** Shared **Account Bank** (`account.bankItems` <-> `char.bag`, tradable items only).
- **Equipment & UI:** 11 core `EquipSlot`s (`weapon`, `head`, `top`, `bottoms`, `gloves`, `shoes`, `cape`, `earrings`, `necklace`, `ring1`, `ring2`; `M1_ACTIVE_EQUIP_SLOTS` currently gates 4 slots in `gameBridge.ts`). UI renders a 12-slot classic cross paper-doll (with `Offhand` as an `M2+` locked cue) and a reusable square `ItemGrid` for Bag (`X/40`) and Account Storage (`X/80`).
- **Asset Sync Note:** Equipment sprites (`wpn_rusty_sword_64x64.png`, `eq_sweaty_headband_64x64.png`, `eq_leather_guards_64x64.png`, `eq_oak_buckler_64x64.png`) currently reside in `public/assets/items/equips/`; [equipmentVisuals.ts](file:///workspaces/aetheris/src/game/equipmentVisuals.ts) should be updated from `assets/items/...` to `assets/items/equips/...` when Phaser paper-doll rendering is wired.

---

## 8. Idle Activity Specification & Roadmap (`gdd_prd_architecture.pdf` §7–8)

### 8.1 Separated Idle Efficiency (Target Design vs. Current)
- **Target (`gdd_prd_architecture.pdf` §7):** Decouple **Idle Gathering** (Mining/Herbalism driven by Gathering Tool Tier, Gathering Mastery, Vitality/Wisdom/Luck, and Node Tier—NOT Combat DPS) from **Idle Combat Farming** (driven by Effective DPS, Survivability, and Luck).
- **Current (`src/core/systems/idleSimulator.ts`):** `8h` (`28,800s`) offline cap implemented across 4 `IDLE_ZONES`, but `computeIdleEfficiency` still uses a single combined DPS + Defense formula—splitting Gathering vs. Combat formulas is queued for M3.

### 8.2 Milestone Status & Acceptance
| Milestone | Scope | Current Status |
| --- | --- | --- |
| **M0: Foundation** | `src/core/`, cloud-ready interfaces, Vitest | **Complete** |
| **M1: First Playable** | Movement/combat FSM, keyboard+touch, HUD, 5 maps, 4 NPCs, quests | **Complete** |
| **M2: Multi-Build & Bank** | Pixel-art sprites & parallax, 12-slot cross paper-doll, square Bag grid, Keeper Mira Account Bank, 16-node `CLASS_TREE` & Tier 1 `skills.ts` | **In Progress** (remaining: unlock all 11 slots, keystones/respec) |
| **M3: Roster & Separated Idle** | Migrate off `Vanguard`/`Squire` shims, multi-character roster, separated Gathering vs. Combat idle math, 8h offline report modal, Skills modal | **Planned** |
| **M4: Content & Mobile** | Phaser equipment paper-doll layers, additional classes/bosses, Capacitor Android/iOS builds, `375×667` ergonomic QA | **Planned** |
| **M5: Polish & Balance** | VFX/audio juice, Lv 1–60 simulation audit, accessibility & release prep | **Planned** |
