import { CLASS_CONFIGS } from '../data/classes';
import { getSkillById } from '../data/skills';
import {
  ALL_EQUIP_SLOTS,
  type AccountState,
  type CharacterState,
  type ClassId,
  type EquipSlot,
  type HotbarEntry,
  type IdleActivityType,
  type ItemInstance,
  type OfflineReport,
} from '../models/types';
import { simulateOfflineProgress } from '../systems/idleSimulator';
import { createItemInstance } from '../systems/inventory';
import { computeCharacterStats } from '../systems/stats';

export const SAVE_SCHEMA_VERSION = 2;
export const DEFAULT_OFFLINE_CAP_SECONDS = 8 * 3600; // 8 hours

export function createCharacter(
  id: string,
  name: string,
  classId: ClassId
): CharacterState {
  const starterWeaponMap: Record<ClassId, string> = {
    vanguard: 'wpn_iron_broadsword',
    marksman: 'wpn_oak_longbow',
    arcanist: 'wpn_ash_staff',
  };

  // M1 starts with 2 manually activated skills + tutorial World Ender skill
  const starterSkillsMap: Record<ClassId, Record<string, number>> = {
    vanguard: { cleave: 1, quick_step: 1, tutorial_world_ender: 1 },
    marksman: { double_shot: 1, backflip: 1, tutorial_world_ender: 1 },
    arcanist: { arcane_bolt: 1, blink: 1, tutorial_world_ender: 1 },
  };

  const char: CharacterState = {
    id,
    name,
    classId,
    jobId: `${classId}_0`,
    jobTier: 0,
    level: 100,
    xp: 0,
    hp: 100,
    mp: 50,
    unspentAttrPoints: 0,
    unspentSkillPoints: 0,
    attributes: {
      strength: 9999,
      agility: 9999,
      luck: 9999,
      vitality: 9999,
      wisdom: 9999,
    },
    skillRanks: { ...starterSkillsMap[classId] },
    equipment: {
      weapon: createItemInstance(starterWeaponMap[classId]),
      top: createItemInstance('eq_linen_tunic'),
    },
    bag: [
      createItemInstance('eq_leather_cap'),
      createItemInstance('eq_swift_boots'),
    ],
    currentMapId: 'm1_training_meadow',
    idleAssignment: null,
  };

  const stats = computeCharacterStats(char);
  char.hp = stats.maxHp;
  char.mp = stats.maxMp;
  return char;
}

/**
 * M1 Scope: 1 provisional melee character on 1 side-scrolling map.
 */
export function createInitialAccount(nowMs: number = Date.now()): AccountState {
  const hero1 = createCharacter('char_1', 'Aiden', 'vanguard');

  return {
    version: SAVE_SCHEMA_VERSION,
    accountId: `local_${nowMs.toString(36)}`,
    revision: 1,
    gold: 50,
    bankMaterials: {},
    bankItems: [],
    maxRosterSlots: 4,
    activeCharacterId: hero1.id,
    characters: [hero1],
    offlineCapSeconds: DEFAULT_OFFLINE_CAP_SECONDS,
    lastSavedAt: nowMs,
  };
}

// Read-only save migration map for legacy M1 skill IDs (never exported as a registry)
const LEGACY_SKILL_ID_MAP: Record<string, string> = {
  vg_cleave: 'cleave',
  vg_dash: 'quick_step',
  vg_ground_slam: 'shield_bash',
  vg_branch_iron: 'tenacity',
  vg_branch_frenzy: 'tenacity',
  mk_piercing_shot: 'pinning_arrow',
  mk_backstep: 'backflip',
  mk_arrow_rain: 'double_shot',
  mk_branch_hawk: 'dexterity',
  mk_branch_gale: 'dexterity',
  ar_arcane_bolt: 'arcane_bolt',
  ar_blink: 'blink',
  ar_nova: 'frost_ring',
  ar_branch_ember: 'mental_fortitude',
  ar_branch_ward: 'mental_fortitude',
};

function normalizeSkillId(rawId: string): string | null {
  const mapped = LEGACY_SKILL_ID_MAP[rawId] ?? rawId;
  return getSkillById(mapped) ? mapped : null;
}

export function serializeAccount(account: AccountState): string {
  return JSON.stringify(account);
}

export function deserializeAccount(raw: string): AccountState | null {
  try {
    const parsed = JSON.parse(raw) as AccountState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.characters)) {
      return null;
    }
    if (parsed.characters.length === 0) return null;
    // Reject incompatible v1 saves lacking the 5-attribute schema
    const first = parsed.characters[0];
    if (!first.attributes || typeof first.attributes.strength !== 'number') {
      return null;
    }
    // Normalize older saves: keep known equipment slots (offhand is optional),
    // drop unknown slot keys, migrate legacy skill IDs, and default missing containers.
    for (const ch of parsed.characters) {
      if (!ch || typeof ch !== 'object') return null;
      const normalized: Partial<Record<EquipSlot, ItemInstance>> = {};
      const rawEquipment = ch.equipment;
      if (rawEquipment && typeof rawEquipment === 'object') {
        for (const slot of ALL_EQUIP_SLOTS) {
          const item = rawEquipment[slot];
          if (item) normalized[slot] = item;
        }
      }
      ch.equipment = normalized;
      if (!Array.isArray(ch.bag)) ch.bag = [];

      const normalizedSkills: Record<string, number> = {};
      if (ch.skillRanks && typeof ch.skillRanks === 'object') {
        for (const [rawId, rank] of Object.entries(ch.skillRanks)) {
          if (typeof rank !== 'number' || rank <= 0) continue;
          const nextId = normalizeSkillId(rawId);
          if (nextId) {
            normalizedSkills[nextId] = Math.max(normalizedSkills[nextId] ?? 0, rank);
          }
        }
      }
      ch.skillRanks = normalizedSkills;

      if (Array.isArray(ch.hotbar)) {
        ch.hotbar = ch.hotbar.map((entry): HotbarEntry => {
          if (!entry || typeof entry !== 'object') return null;
          if (entry.kind === 'skill') {
            const nextId = normalizeSkillId(entry.id);
            const def = nextId ? getSkillById(nextId) : undefined;
            if (!nextId || !def || def.kind === 'passive') return null;
            return { kind: 'skill', id: nextId };
          }
          if (entry.kind === 'consumable' && typeof entry.defId === 'string') {
            return entry;
          }
          return null;
        });
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export type StoreListener = () => void;

export class GameStore {
  private state: AccountState;
  private listeners = new Set<StoreListener>();
  public lastOfflineReport: OfflineReport | null = null;

  constructor(initialState?: AccountState) {
    this.state = initialState ?? createInitialAccount();
  }

  getState(): AccountState {
    return this.state;
  }

  getActiveCharacter(): CharacterState {
    return (
      this.state.characters.find((c) => c.id === this.state.activeCharacterId) ??
      this.state.characters[0]
    );
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  switchActiveCharacter(charId: string): boolean {
    const target = this.state.characters.find((c) => c.id === charId);
    if (!target) return false;
    target.idleAssignment = null;
    this.state.activeCharacterId = charId;
    this.notify();
    return true;
  }

  createNewCharacter(name: string, classId: ClassId): CharacterState | null {
    if (this.state.characters.length >= this.state.maxRosterSlots) return null;
    if (!CLASS_CONFIGS[classId]) return null;
    const id = `char_${Date.now().toString(36)}`;
    const char = createCharacter(id, name.trim() || CLASS_CONFIGS[classId].name, classId);
    this.state.characters.push(char);
    this.notify();
    return char;
  }

  assignIdleActivity(
    charId: string,
    activity: IdleActivityType | null,
    zoneId?: string
  ): void {
    const char = this.state.characters.find((c) => c.id === charId);
    if (!char) return;
    if (!activity || !zoneId) {
      char.idleAssignment = null;
    } else {
      char.idleAssignment = {
        activity,
        zoneId,
        startedAt: Date.now(),
      };
    }
    this.notify();
  }

  processOfflineCatchUp(nowMs: number = Date.now()): OfflineReport {
    const report = simulateOfflineProgress(this.state, nowMs);
    if (report.results.length > 0) {
      this.lastOfflineReport = report;
    }
    this.notify();
    return report;
  }

  clearOfflineReport(): void {
    this.lastOfflineReport = null;
    this.notify();
  }

  replaceState(nextState: AccountState): void {
    this.state = nextState;
    this.notify();
  }
}
