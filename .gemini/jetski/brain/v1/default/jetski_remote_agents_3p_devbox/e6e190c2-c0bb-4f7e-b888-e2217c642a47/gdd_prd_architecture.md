# Cross-Platform 2D Idle RPG — Revised Design & Technical Architecture (v2)

> [!NOTE]
> **Status:** Revised Proposal Awaiting Approval — **No new implementation code will be written until approved.**  
> **Target Stack:** TypeScript · Phaser 3 · Vite · Preact (DOM UI) · Capacitor (Android / iOS)

---

## Table of Contents
1. [Game Design Document (GDD)](#1-game-design-document-gdd)
2. [Product Requirements Document (PRD)](#2-product-requirements-document-prd)
3. [Technical Architecture & Cloud-Ready Interfaces](#3-technical-architecture--cloud-ready-interfaces)
4. [Provisional Class Concepts](#4-provisional-class-concepts)
5. [Expanded Combat System Specification](#5-expanded-combat-system-specification)
6. [Redesigned Multi-Build Character Progression](#6-redesigned-multi-build-character-progression)
7. [Idle Activity Specification (Separated Gathering vs. Combat)](#7-idle-activity-specification)
8. [Development Roadmap & Measurable Acceptance Criteria](#8-development-roadmap--measurable-acceptance-criteria)
9. [Milestone 1 (M1): First Playable Scope](#9-milestone-1-m1-first-playable-scope)
10. [Classification: Confirmed vs. Recommended vs. Provisional vs. Unresolved](#10-requirements-and-decision-classification)
11. [Technical Risks & Dependencies](#11-technical-risks--dependencies)

---

## 1. Game Design Document (GDD)

### 1.1 Vision & Design Pillars
Inspired by the platforming exploration, job identity, and world charm of classic *MapleStory*, combined with the low-friction convenience of modern idle RPGs.

| Pillar | Design Commitment |
| :--- | :--- |
| **Meaningful Character Development** | Attributes, branching skills, and gear create genuinely different playstyles—even within the same class. |
| **Distinct Class Identities** | Classes differ in engagement range, mobility, attack cadence, and build synergies. |
| **Bounded, Understandable Scaling** | Linear/piecewise-linear numbers (`10–2,000` damage, no `1e40` exponential inflation). Every upgrade is legible. |
| **No Single "Combat Power" Gate** | Success is determined by build synergy, positioning, dodging telegraphs, and survivability—not a single composite number. |
| **Respect for Players' Time** | Repetitive gathering/farming is automated with time-capped offline progression; active play is reserved for exploration, bosses, and build decisions. |

### 1.2 Core Gameplay Loop

```mermaid
flowchart LR
    A["Active Play<br/>(Manual Move/Jump + Auto Basic Attack + 2–4 Manual Skills)"] --> B["Earn XP, Gear, Gold & Unlock Zones"]
    B --> C["Build Decisions<br/>(Multi-Build Attributes, Skill Mutators, Job Tiers)"]
    C --> D["Idle Assignment<br/>(Separated Gathering vs. Combat Farming)"]
    D --> E["Time-Capped Offline Catch-Up"]
    E --> A
```

---

## 2. Product Requirements Document (PRD)

### 2.1 Target Platforms
- **Web Browsers:** Desktop (Chrome, Firefox, Safari, Edge) and Mobile Web.
- **Android & iOS:** Packaged via Capacitor wrapping the Vite production build.

### 2.2 Core Functional Requirements
1. **Multiple Playable Characters & Independent Progression:** Separate levels, attributes, skills, jobs, and equipment per character.
2. **Classes & Traditional Job Advancement:** Distinct starter classes advancing through Job Tiers. *(All class names, specializations, and resource mechanics are currently `[PROVISIONAL]`.)*
3. **Multi-Build Attribute & Skill Progression:** Attributes and skill trees support multiple distinct builds within each class.
4. **Hybrid Side-Scrolling Combat:** Manual movement, jumping, and platforming + automatic basic attacks + manually activated special abilities.
5. **Equipment & Account Bank:** Weapon + **10 armor/accessory slots** (`Head`, `Top`, `Bottoms`, `Gloves`, `Shoes`, `Cape`, `Earrings`, `Necklace`, `Ring 1`, `Ring 2`) with `tradable: boolean` gating transfers to the Shared Account Bank.
6. **Separated Idle Activities:** Gathering (`Mining`, `Herbalism`) and Combat (`Currency Farming`, `Monster-Drop Collection`) with independent efficiency formulas and time-capped offline progression.

### 2.3 Non-Functional Requirements
- **Performance:** 60 FPS on mid-tier mobile devices; < 5 MB initial web payload.
- **Architecture:** Strict separation of pure TypeScript simulation (`src/core/`) from Phaser rendering (`src/game/`) and Preact DOM UI (`src/ui/`).
- **Persistence:** Local-first storage in V1, designed behind cloud-sync-ready interfaces.

---

## 3. Technical Architecture & Cloud-Ready Interfaces

### 3.1 Layered Architecture

```mermaid
flowchart TB
    subgraph UI["Presentation Layer"]
        Phaser["Phaser 3 (Scenes, Arcade Physics, Sprites, Camera)"]
        Preact["Preact DOM Overlay (HUD, Menus, Touch Pad)"]
        Input["Unified Input Adapter (Keyboard + Touch)"]
    end

    subgraph Core["Pure TypeScript Core (Headless, Deterministic)"]
        Combat["Combat & State Machine Engine"]
        Prog["Multi-Build Progression & Stats"]
        Idle["Separated Gathering & Combat Idle Engine"]
        Interfaces["Cloud-Ready Interfaces:<br/>ISaveRepository · ITimeProvider · IInventoryService"]
    end

    subgraph Platform["Platform Adapters (V1 Local / Future Cloud)"]
        LocalSave["LocalStorage / IndexedDB Adapter"]
        LocalTime["System Clock + Monotonic Clamp"]
        CloudFuture["Future: REST/Sync Adapter & Server Time"]
    end

    Input --> Phaser
    Phaser <--> Core
    Preact <--> Core
    Interfaces --> LocalSave
    Interfaces --> LocalTime
    Interfaces -.-> CloudFuture
```

### 3.2 Cloud-Ready Interfaces (Save, Time, Inventory)

To support future cloud synchronization without refactoring gameplay logic, V1 implements these interfaces locally:

1. **Save & Sync Interface (`ISaveRepository` + `SaveEnvelope`):**
   ```ts
   interface SaveEnvelope {
     schemaVersion: number;
     accountId: string;        // Local UUID in V1; auth user ID in future cloud
     revision: number;         // Monotonically incremented on every save
     updatedAtUtcMs: number;   // Timestamp from ITimeProvider
     checksum: string;         // Integrity hash of serialized payload
     payload: AccountState;
   }

   interface ISaveRepository {
     load(): Promise<SaveEnvelope | null>;
     save(envelope: SaveEnvelope): Promise<{ ok: boolean; conflict?: boolean }>;
     exportJson(): string;
     importJson(raw: string): Promise<SaveEnvelope | null>;
   }
   ```
   - *Future Cloud Path:* A `CloudSyncRepository` can wrap `LocalSaveRepository` and compare `revision` + `updatedAtUtcMs` to resolve offline/online conflicts.

2. **Time Provider Interface (`ITimeProvider`):**
   ```ts
   interface ITimeProvider {
     nowMs(): number;
     isTrustedServerTime(): boolean;
     getElapsedSince(lastTimestampMs: number, maxCapSeconds: number): {
       rawSeconds: number;
       cappedSeconds: number;
       wasCapped: boolean;
     };
   }
   ```
   - *V1 Implementation:* `LocalTimeProvider` clamps negative clock deltas (`max(0, now - last)`) and enforces the offline cap.
   - *Future Cloud Path:* `ServerTimeProvider` fetches authoritative UTC time on session start/resume to prevent client clock tampering.

3. **Inventory & Bank Transaction Interface (`IInventoryService`):**
   ```ts
   interface InventoryTransaction {
     transactionId: string;    // Idempotency key (UUID)
     timestampMs: number;
     characterId: string;
     action: 'equip' | 'unequip' | 'deposit_bank' | 'withdraw_bank' | 'sell' | 'loot';
     itemUid: string;
   }

   interface IInventoryService {
     equip(char: CharacterState, itemUid: string, slot?: EquipSlot): ActionResult;
     depositToBank(account: AccountState, char: CharacterState, itemUid: string): ActionResult;
     withdrawFromBank(account: AccountState, char: CharacterState, itemUid: string): ActionResult;
   }
   ```
   - Every `ItemInstance` carries a globally unique `uid`, `defId`, `tradable: boolean`, and `updatedAtMs` so server-side deduplication and `tradable` validation can be enforced cleanly later.

---

## 4. Provisional Class Concepts

> [!IMPORTANT]
> **All class names, job advancement titles, and resource mechanics below are `[PROVISIONAL]`** and serve as working archetypes for design validation.

| Archetype `[Provisional]` | Combat Role & Range | Provisional Resource | Potential Build Directions |
| :--- | :--- | :--- | :--- |
| **Vanguard** *(Melee)* | Close-range cleave, high poise, platform slam. | *Rage / Stamina* `[Provisional]` | **Juggernaut** (Vitality/Mitigation) · **Blitz Bruiser** (Agility/Attack Speed) · **Warlord** (Focus/Skill Cooldowns) |
| **Marksman** *(Ranged)* | Long-range projectiles, kiting, traps/volleys. | *Focus / Ammo* `[Provisional]` | **Crit Sniper** (Might/Crit) · **Rapid Skirmisher** (Agility/Move & Attack Speed) · **Tactician** (Focus/Status & Traps) |
| **Arcanist** *(Caster)* | Mid-range spells, area control, blink. | *Mana* `[Provisional]` | **Burst Evoker** (Might/Spell Power) · **Tempo Weaver** (Agility/Cast Haste) · **Control Sage** (Focus/DoTs & Slows) |

---

## 5. Expanded Combat System Specification

### 5.1 Target Selection (For Automatic Basic Attacks)
- **Eligibility:** Living, non-invulnerable enemies within the character's `attackRange` (horizontal + vertical tolerance, e.g., `±56px` Y-band so enemies on far-above platforms aren't hit through floors).
- **Priority Order:**
  1. Nearest eligible enemy **in front** of the player's current facing direction.
  2. If none in front, nearest eligible enemy **behind** within close overlap (`<= 48px`), automatically flipping the player to face them.
  3. If no enemy is in range, no basic attack triggers (zero wasted swings).

### 5.2 Attack Timing & Cadence
Every basic attack and manual skill follows a 4-phase cycle:
1. **Wind-up (Anticipation):** Brief telegraph/swing start (`~80–150ms` for basic attacks; `150–400ms` for heavy manual skills).
2. **Active Hit Frame:** Hitbox check or projectile spawn occurs at the exact end of wind-up.
3. **Recovery:** Brief follow-through (`~100–200ms`) before returning to `Idle`/`Run`.
4. **Cooldown Interval:** Basic attack interval = `1 / attackSpeed` seconds.

### 5.3 Skill Interruption & Input Buffering
- **Manual Skill vs. Basic Attack:** Activating a manual skill **cleanly cancels** an in-progress basic attack wind-up or recovery (making manual skills feel snappy and responsive).
- **Hard Crowd Control (Stun/Knockback):** Interrupts both basic attack and manual skill wind-ups. If interrupted *before* the active hit frame, the skill's MP is refunded and cooldown is reduced/reset (or a brief `0.5s` fizzle lockout).
- **Input Buffer:** Pressing Jump or a Manual Skill up to `120ms` before recovery ends queues it to execute on the first legal frame.

### 5.4 Character Animation & Action States
```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Run: MoveX != 0
    Run --> Idle: MoveX == 0
    Idle --> JumpFall: Jump / Off Ground
    Run --> JumpFall: Jump / Off Ground
    JumpFall --> Idle: Landed
    Idle --> Climb: Overlap Ladder + Up/Down
    Climb --> JumpFall: Jump or Exit Ladder
    Idle --> BasicAttack: Enemy in Range & CD Ready
    Run --> BasicAttack: Enemy in Range & CD Ready
    BasicAttack --> Idle: Recovery Complete
    Idle --> SkillCast: Manual Skill Pressed
    Run --> SkillCast: Manual Skill Pressed
    BasicAttack --> SkillCast: Cancel into Skill
    SkillCast --> Idle: Cast Complete
    Idle --> Hitstun: Heavy Hit / Knockback
    Hitstun --> Idle: Recover
```

### 5.5 Cooldown Handling
- **Independent Skill Cooldowns:** Each manual skill tracks `remainingCooldownSec`.
- **Short Global Animation Lock (GCD):** `0.25s` lock between manual skill casts so two skills cannot overlap on the exact same frame.
- **Cooldown Reduction (CDR):** Derived from **Wisdom** attribute and gear, **hard-capped at 40%** (`effectiveCd = baseCd * (1 - min(0.40, cdr))`).

### 5.6 Movement During Attacks
- **Automatic Basic Attacks:** Players retain **full or near-full movement** (e.g., `85%` move speed during melee swing, `100%` during ranged/caster basic shot with brief upper-body animation) so platforming and dodging never feel sticky.
- **Manual Skills:** Light/utility skills allow full movement (or impart momentum, like a Dash/Backstep); heavy slam/channel skills briefly anchor horizontal movement during wind-up (`~200ms`) while allowing airborne casting.

### 5.7 Enemy Behavior
- **State Machine:** `Patrol` (walks between spawn bounds) → `Aggro/Chase` (when player enters aggro radius on same/adjacent platform) → `Windup/Telegraph` (visual indicator, e.g., `0.7s–1.0s` red arc/ground ring) → `Attack` → `Cooldown` → `Hitstun` (brief knockback on heavy hits) → `Dead/Respawn`.
- **Platform & Leash Rules:** Enemies respect platform edges (do not walk blindly off cliffs unless leaping variants) and reset to spawn if pulled beyond leash distance.

---

## 6. Redesigned Multi-Build Character Progression

### 6.1 Universal 5-Attribute System (No Single-Stat Trap)
Every class benefits from **all 5 attributes**, enabling distinct builds within the same class:

| Attribute | Mechanical Effects (Universal) | Build Archetype Enabled |
| :--- | :--- | :--- |
| **Strength** | +Weapon/Skill Base Damage, +Armor Penetration, +Knockback/Poise | **Heavy Burst / Breaker Build** |
| **Agility** | +Attack Speed, +Move Speed, +Evasion | **High-Tempo Skirmisher Build** |
| **Luck** | +Crit Chance, +Crit Multiplier, +Drop/Gathering Bonus | **Crit Assassin / Treasure Hunter Build** |
| **Vitality** | +Max HP, +Defense, +Healing/Regen, +Combat Idle Survivability | **Bruiser / Sustain Tank Build** |
| **Wisdom** | +Cooldown Reduction (up to 40% cap), +Max Resource & Regen, +Status Potency | **Skill-Spam / Status Tactician Build** |

### 6.2 Build-Defining Skill Trees
- Each class has:
  - **Core Active Skills** (e.g., Skill 1: Bread-and-butter AoE/Projectile; Skill 2: Heavy Finisher/Control/Utility).
  - **Mutually Exclusive Build Keystones / Mutators:** Passive or modifier nodes that **alter mechanics and stat scaling**, not just `+2% damage`. Examples:
    - *Example (Melee):* **Bulwark Stance** (*"Gain +15% Defense; Skill 1 scales with Vitality"*) **VS.** **Relentless Tempo** (*"Basic attacks reduce Skill 2 cooldown by 0.4s; gain Attack Speed on crit"*).
    - *Example (Ranged):* **Heavy Draw** (*"Convert 30% Attack Speed above base into Crit Multiplier"*) **VS.** **Suppressive Volley** (*"Basic attacks fire an extra bolt at 55% damage when moving"*).
- **Respec:** Available in Town for a moderate currency cost so players can test builds freely.

---

## 7. Idle Activity Specification

### 7.1 Separated Efficiency Models
Gathering and Combat Farming are **decoupled** so non-DPS or utility builds remain valuable for gathering:

| Category | Activities | Primary Efficiency Drivers | NOT Driven By |
| :--- | :--- | :--- | :--- |
| **Idle Gathering** | **Mining**, **Herbalism** | Gathering Tool Tier + Gathering Mastery + Utility Attributes (**Vitality** for Mining stamina, **Wisdom/Luck** for Herbalism yield) + Zone Node Tier | Combat DPS |
| **Idle Combat Farming** | **Currency Farming**, **Monster-Drop Collection** | Effective DPS vs. Monster HP + Survivability (**Defense, HP, Evasion**) vs. Monster Attack + **Luck**/Drop Modifiers | Gathering Tool Tier |

### 7.2 Time-Capped Offline Progression
- **Base Offline Cap:** `8 hours` `[PROVISIONAL]` (expandable modestly to `12 hours` `[PROVISIONAL]`).
- **Deterministic Catch-Up:** Uses `ITimeProvider.getElapsedSince(...)` to compute `cappedSeconds`, evaluates the assigned character's Gathering or Combat Efficiency (`0.25–1.0`), and awards discrete materials, currency, moderate XP, and bounded item drops.

---

## 8. Development Roadmap & Measurable Acceptance Criteria

| Milestone | Scope | Measurable Acceptance Criteria |
| :--- | :--- | :--- |
| **M0: Foundation & Interfaces** | Repo setup, `src/core/`, `ISaveRepository`, `ITimeProvider`, `IInventoryService`, Vitest. | 1) `tsc --noEmit` passes with 0 errors.<br>2) Unit tests pass for stats, damage, `tradable` bank rules, and `ITimeProvider` cap clamping.<br>3) Zero Phaser/DOM imports inside `src/core/`. |
| **M1: First Playable Slice** | **1 character, 1 map, manual move/jump, auto basic attack, 2 manual skills, 2 enemy types, keyboard + mobile controls.** | 1) Stable 60 FPS in browser on desktop & mobile viewport.<br>2) Player can move, jump, drop-through platforms, and use both manual skills via keyboard AND touch pad.<br>3) Auto basic attacks engage nearest valid target in range.<br>4) Both enemy types patrol, aggro, attack, die, and respawn.<br>5) 0 uncaught JS errors during 5-min playtest. |
| **M2: Multi-Build Progression** | Multi-build attributes, mutually exclusive skill keystones, 11-slot equipment + `tradable` bank, Town + 2nd map + mini-boss. | 1) Two distinct builds on the same class produce measurably different combat profiles (e.g., Tempo vs. Focus CDR) in unit tests.<br>2) Equipping all 11 slots updates stats deterministically.<br>3) Untradable items are blocked from Account Bank transfers. |
| **M3: Roster & Separated Idle** | Multi-character roster, separated Gathering vs. Combat idle formulas, 8h capped offline report. | 1) Changing a character's Mining Tool increases Mining yield without changing Combat DPS.<br>2) Offline catch-up caps strictly at `offlineCapSeconds` and persists across reload. |
| **M4: Content & Mobile Packaging** | Additional classes/jobs, boss encounters, Capacitor Android/iOS builds. | 1) Android/iOS WebView builds boot cleanly and handle app `pause`/`resume` offline timestamps.<br>2) Touch controls pass ergonomic playtest on 375×667 viewport. |
| **M5: Polish & Balance** | VFX/audio juice, economy audit, accessibility, release prep. | 1) Automated Lv 1–60 simulation confirms bounded numbers (no exponential runaway). |

---

## 9. Milestone 1 (M1): First Playable Scope

Strictly scoped to validate **movement feel, combat responsiveness, and input parity** before scaling content:
- **Characters:** **1** playable character (provisional melee archetype).
- **Maps:** **1** multi-platform side-scrolling map (solid ground, one-way platforms, 1 ladder).
- **Movement & Controls:** Manual left/right, jump, drop-through (`Down + Jump`), ladder climb; full **Keyboard** + **Mobile Touch** controls.
- **Combat:**
  - **Automatic basic attacks** (with target selection, wind-up/recovery timing, and movement-during-attack rules).
  - **2 manually activated skills** (Skill 1: offensive active cleave; Skill 2: mobility dash/rush, with independent cooldowns, `0.25s` GCD, `120ms` input buffering, and skill interruption).
- **Enemies:** **2** distinct enemy types (a basic patroller and a heavier telegraphed enemy).
- **Equipment:** Extensible 11-slot architecture, with **4 active slots** (`Weapon`, `Head`, `Top`, `Shoes`) in M1.
- **Visuals:** Simple placeholder 2D sprites.
- **UI:** Minimal HUD (HP, MP, XP, 2-skill hotbar, Touch Pad toggle, basic Character/Equip inspection).

---

## 10. Requirements and Decision Classification

### A. Confirmed Requirements
- Stack: Phaser 3 + TypeScript + Vite + Preact DOM UI + local-first persistence.
- Refactor and preserve existing `src/` architecture where practical; strict separation of pure game logic (`src/core/`) and rendering/UI (`src/game/`, `src/ui/`).
- M1 scope: 1 provisional melee character, 1 map, manual move/jump, auto basic attacks, 2 manual skills, 2 enemy types, keyboard & mobile controls, placeholder 2D sprites.
- Attributes: **Strength, Agility, Luck, Vitality, Wisdom**.
- Equipment: Architecture extensible to 11 slots (`Weapon` + `Head`, `Top`, `Bottoms`, `Gloves`, `Shoes`, `Cape`, `Earrings`, `Necklace`, `Ring 1`, `Ring 2`), with **4 slots** (`Weapon`, `Head`, `Top`, `Shoes`) active in M1; `tradable` flag controls Account Bank transfers.
- Lightweight cloud-sync interfaces (`ISaveRepository`, `ITimeProvider`, `IInventoryService`) with local-only persistence in V1.
- Multi-build support within the same class; separated gathering vs. combat idle efficiency.
- Bounded progression, no single Combat Power gate, time-capped offline progression.

### B. Recommended Design Decisions
- **Global Animation Lock (GCD):** `0.25s` between manual skill casts to prevent double-casting glitches.
- **Input Buffering:** `120ms` buffer for Jump and Manual Skills during recovery frames.
- **Movement During Auto-Attack:** `85%–100%` movement speed retained so platforming never feels locked.
- **Soft-Retreat on Death:** Returning to map spawn with full HP rather than harsh XP loss.

### C. Provisional Balancing Values (`[PROVISIONAL]`)
- All class names (*Vanguard, Marksman, Arcanist*), job titles, and resource names (*Rage, Focus, Mana*).
- Offline cap (`8 hours` base, `12 hours` max).
- Stat caps (`Crit Chance <= 65%`, `Evasion <= 45%`, `CDR <= 40%`).
- Exact XP curve (`40 + Lv*25 + Lv²*3`) and damage mitigation constant (`100 / (100 + Def)`).

### D. Unresolved Questions (Post-M1)
1. **Art Style Direction for Post-M1:** Pixel art vs. clean 2D vector/rigged sprites (to be decided before M4).

---

## 11. Technical Risks & Dependencies

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Input Feel & Mobile Touch Overlap** | Virtual D-pad + Jump + 2 Skill buttons can feel cramped or unresponsive on small screens. | `120ms` input buffering, coyote time (`100ms`), customizable touch button layout, tested at 375×667. |
| **Combat State Desync** | Canceling basic attacks into manual skills can cause stuck animations or missed hitboxes. | Explicit finite state machine in `WorldScene`/combat controller with deterministic phase transitions. |
| **Future Cloud Sync Conflicts** | Local saves diverging from server saves if interfaces aren't designed upfront. | `SaveEnvelope` with monotonic `revision`, `ITimeProvider`, and idempotent `uid`/`transactionId` on items. |
| **Idle Efficiency Exploits** | Players swapping gear right before claiming offline rewards. | Snapshot/evaluate efficiency at assignment or periodic tick, and keep `ITimeProvider` ready for server time. |

---

> [!IMPORTANT]
> **Next Step:** Please review this revised blueprint and confirm your preferences on the **Unresolved Questions** (Section 10.D). **No code will be written until you approve.**
