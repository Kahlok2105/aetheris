import { CLASS_TREE, getClassPath } from '../data/classes';
import { ITEM_DEFINITIONS } from '../data/items';
import { getSkillById } from '../data/skills';
import {
  ALL_EQUIP_SLOTS,
  type AccountState,
  type CharacterState,
  type ClassNodeId,
  type EquipSlot,
  type HotbarEntry,
  type IdleActivityType,
  type ItemInstance,
  type OfflineReport,
} from '../models/types';
import { simulateOfflineProgress } from '../systems/idleSimulator';
import {
  createItemInstance,
  normalizeStackableItems,
} from '../systems/inventory';
import { computeCharacterStats } from '../systems/stats';

export const SAVE_SCHEMA_VERSION = 3;
export const DEFAULT_OFFLINE_CAP_SECONDS = 8 * 3600; // 8 hours

export function createCharacter(
  id: string,
  name: string,
  classNodeId: ClassNodeId = 'novice'
): CharacterState {
  const branchNode = getClassPath(classNodeId)[1] ?? 'novice';

  const starterWeaponMap: Record<string, string> = {
    novice: 'wpn_iron_broadsword',
    warrior: 'wpn_iron_broadsword',
    scout: 'wpn_oak_longbow',
    mage: 'wpn_ash_staff',
  };

  // Starts with 2 manually activated skills + tutorial World Ender skill
  const starterSkillsMap: Record<string, Record<string, number>> = {
    novice: { power_strike: 1, quick_step: 1, tutorial_world_ender: 1 },
    warrior: { cleave: 1, quick_step: 1, tutorial_world_ender: 1 },
    scout: { double_shot: 1, backflip: 1, tutorial_world_ender: 1 },
    mage: { arcane_bolt: 1, blink: 1, tutorial_world_ender: 1 },
  };

  const char: CharacterState = {
    id,
    name,
    classNodeId,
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
    skillRanks: { ...starterSkillsMap[branchNode] },
    equipment: {
      weapon: createItemInstance(starterWeaponMap[branchNode]),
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
  const hero1 = createCharacter('char_1', 'Aiden', 'novice');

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

function normalizeSkillId(rawId: string): string | null {
  return getSkillById(rawId) ? rawId : null;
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
    if (Array.isArray(parsed.bankItems)) {
      parsed.bankItems = normalizeStackableItems(parsed.bankItems);
    } else {
      parsed.bankItems = [];
    }
    for (const ch of parsed.characters) {
      if (!ch || typeof ch !== 'object') return null;
      if (!ch.classNodeId || !CLASS_TREE[ch.classNodeId]) return null;
      const normalized: Partial<Record<EquipSlot, ItemInstance>> = {};
      const rawEquipment = ch.equipment;
      if (rawEquipment && typeof rawEquipment === 'object') {
        for (const slot of ALL_EQUIP_SLOTS) {
          const item = rawEquipment[slot];
          if (item) normalized[slot] = item;
        }
      }
      ch.equipment = normalized;
      ch.bag = Array.isArray(ch.bag) ? normalizeStackableItems(ch.bag) : [];

      // Legacy saves may hold an offhand with a two-handed weapon; move it to the bag.
      const weaponInst = normalized.weapon;
      const weaponDef = weaponInst ? ITEM_DEFINITIONS[weaponInst.defId] : undefined;
      if (weaponDef?.twoHanded === true && normalized.offhand) {
        ch.bag.push(normalized.offhand);
        delete normalized.offhand;
      }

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

  createNewCharacter(
    name: string,
    classNodeId: ClassNodeId = 'novice'
  ): CharacterState | null {
    if (this.state.characters.length >= this.state.maxRosterSlots) return null;
    if (!CLASS_TREE[classNodeId]) return null;
    const id = `char_${Date.now().toString(36)}`;
    const char = createCharacter(
      id,
      name.trim() || CLASS_TREE[classNodeId].name,
      classNodeId
    );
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
