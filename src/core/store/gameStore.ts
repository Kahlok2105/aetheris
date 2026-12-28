import { CLASS_CONFIGS } from '../data/classes';
import type {
  AccountState,
  CharacterState,
  ClassId,
  IdleActivityType,
  OfflineReport,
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

  // M1 starts with 2 manually activated skills for the melee archetype (Cleave + Shield Rush)
  const starterSkillsMap: Record<ClassId, Record<string, number>> = {
    vanguard: { vg_cleave: 1, vg_dash: 1 },
    marksman: { mk_piercing_shot: 1, mk_backstep: 1 },
    arcanist: { ar_arcane_bolt: 1, ar_blink: 1 },
  };

  const char: CharacterState = {
    id,
    name,
    classId,
    jobId: `${classId}_0`,
    jobTier: 0,
    level: 1,
    xp: 0,
    hp: 100,
    mp: 50,
    unspentAttrPoints: 3,
    unspentSkillPoints: 1,
    attributes: {
      strength: classId === 'vanguard' ? 8 : 4,
      agility: classId === 'marksman' ? 8 : 5,
      luck: 5,
      vitality: 6,
      wisdom: classId === 'arcanist' ? 8 : 4,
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
