export type ClassNodeId =
  | 'novice'
  | 'warrior'
  | 'templar'
  | 'seraph'
  | 'berserker'
  | 'juggernaut'
  | 'scout'
  | 'ranger'
  | 'marksman'
  | 'assassin'
  | 'phantom'
  | 'mage'
  | 'sorcerer'
  | 'archmage'
  | 'naturalist'
  | 'druid';

export type JobTier = 0 | 1 | 2 | 3;

/**
 * 12-slot equipment architecture:
 * Weapon, Offhand, and 10 armor/accessory slots
 * (Head, Top, Bottoms, Gloves, Shoes, Cape, Earrings, Necklace, Ring 1, Ring 2).
 */
export type EquipSlot =
  | 'weapon'
  | 'offhand'
  | 'head'
  | 'top'
  | 'bottoms'
  | 'gloves'
  | 'shoes'
  | 'cape'
  | 'earrings'
  | 'necklace'
  | 'ring1'
  | 'ring2';

export const ARMOR_ACCESSORY_SLOTS: readonly EquipSlot[] = [
  'offhand',
  'head',
  'top',
  'bottoms',
  'gloves',
  'shoes',
  'cape',
  'earrings',
  'necklace',
  'ring1',
  'ring2',
] as const;

export const ALL_EQUIP_SLOTS: readonly EquipSlot[] = [
  'weapon',
  ...ARMOR_ACCESSORY_SLOTS,
] as const;

/**
 * M1 active subset (4 of 12 slots): Weapon, Head, Top, Shoes.
 */
export const M1_ACTIVE_EQUIP_SLOTS: readonly EquipSlot[] = [
  'weapon',
  'head',
  'top',
  'shoes',
] as const;

export type ItemCategory = 'equipment' | 'material' | 'consumable';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';

/**
 * Universal 5-Attribute System:
 * Strength, Agility, Luck, Vitality, Wisdom.
 */
export interface AttributeStats {
  strength: number;
  agility: number;
  luck: number;
  vitality: number;
  wisdom: number;
}

export interface CombatStats {
  maxHp: number;
  maxMp: number;
  attack: number;
  defense: number;
  attackSpeed: number; // attacks per second
  moveSpeed: number; // pixels per second
  jumpForce: number; // vertical impulse
  critChance: number; // 0..0.65
  critMultiplier: number;
  evasion: number; // 0..0.45
  cooldownReduction: number; // 0..0.40
  attackRange: number; // pixels
  hpRegen?: number; // per second
  mpRegen?: number; // per second
  hpOnHit?: number; // flat HP restored per landed hit
  knockbackResist?: number; // 0..0.40
}

export type ConsumableSubtype = 'potion' | 'scroll';

/** Visual swing family for weapons; drives attack motion timing and VFX. */
export type WeaponKind =
  | 'sword'
  | 'greatsword'
  | 'axe'
  | 'greataxe'
  | 'dagger'
  | 'spear'
  | 'bow'
  | 'staff';

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  slot?: EquipSlot;
  /** Offhand tag used by skill requirements (for example 'shield'). */
  offhandTag?: string;
  visualKey?: string;
  weaponKind?: WeaponKind;
  /** Two-handed weapons block the offhand slot while equipped. */
  twoHanded?: boolean;
  requiredClass?: ClassNodeId[];
  requiredLevel?: number;
  tradable: boolean;
  description: string;
  statBonuses?: Partial<CombatStats>;
  attrBonuses?: Partial<AttributeStats>;
  sellValue: number;
  buyValue?: number;
  consumableSubtype?: ConsumableSubtype;
  restoreEffect?: {
    hp?: number;
    mp?: number;
  };
}

export interface ItemInstance {
  uid: string;
  defId: string;
  tradable: boolean;
  updatedAtMs: number;
  quantity?: number;
  bonusStats?: Partial<CombatStats>;
}

export type HotbarEntry =
  | { kind: 'skill'; id: string }
  | { kind: 'consumable'; defId: string }
  | null;

export type QuestObjectiveType = 'talk_npc' | 'buy_item' | 'kill_monster';

export interface QuestObjectiveDef {
  id: string;
  type: QuestObjectiveType;
  targetId: string;
  label: string;
  requiredCount: number;
}

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  giverNpcId: string;
  turnInNpcId: string;
  nextQuestId?: string;
  prerequisiteQuestId?: string | null;
  requiredLevel?: number;
  requiredClassNodeId?: ClassNodeId;
  advanceJobOnTurnIn?: boolean;
  objectives: QuestObjectiveDef[];
  rewards: {
    xp: number;
    gold: number;
    itemIds?: string[];
  };
}

export interface QuestProgress {
  status: 'active' | 'completed';
  counts: Record<string, number>;
}

export type SkillType = 'active' | 'buff' | 'mobility' | 'passive';

export interface SkillDefinition {
  id: string;
  name: string;
  classNodeId?: ClassNodeId;
  requiredJobTier?: JobTier;
  type: SkillType;
  kind?: 'active' | 'buff' | 'mobility' | 'passive';
  maxRank: number;
  prerequisiteSkillId?: string;
  mutuallyExclusiveWith?: string;
  mpCost: number;
  cooldownSec: number;
  damageMultiplier: number;
  rangePx: number;
  knockbackPx: number;
  requiresOffhandTag?: string;
  maxTargets?: number;
  hits?: number;
  piercing?: boolean;
  defScalingFactor?: number;
  stunSec?: number;
  durationSec?: number;
  damageReduction?: number;
  slowPercent?: number;
  slowDurationSec?: number;
  dashDistancePx?: number;
  passThroughMobs?: boolean;
  description: string;
  passiveEffect?: {
    statKey: keyof CombatStats;
    perRank: number;
  };
}

export type IdleActivityType =
  | 'mining'
  | 'herbalism'
  | 'currency'
  | 'monster_drops';

export interface IdleAssignment {
  activity: IdleActivityType;
  zoneId: string;
  startedAt: number;
}

export interface CharacterState {
  id: string;
  name: string;
  classNodeId: ClassNodeId;
  level: number;
  xp: number;
  hp: number;
  mp: number;
  unspentAttrPoints: number;
  unspentSkillPoints: number;
  attributes: AttributeStats;
  skillRanks: Record<string, number>;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  bag: ItemInstance[];
  hotbar?: HotbarEntry[];
  questProgress?: Record<string, QuestProgress>;
  currentMapId: string;
  idleAssignment: IdleAssignment | null;
}

export interface AccountState {
  version: number;
  accountId: string;
  revision: number;
  gold: number;
  bankMaterials: Record<string, number>;
  bankItems: ItemInstance[]; // Only items with tradable === true
  maxRosterSlots: number;
  activeCharacterId: string;
  characters: CharacterState[];
  offlineCapSeconds: number;
  lastSavedAt: number;
}

export interface OfflineReport {
  elapsedSeconds: number;
  cappedSeconds: number;
  wasCapped: boolean;
  results: Array<{
    characterId: string;
    characterName: string;
    activity: IdleActivityType;
    zoneId: string;
    efficiency: number;
    xpGained: number;
    goldGained: number;
    materialsGained: Record<string, number>;
    itemsGained: ItemInstance[];
    leveledUpTo?: number;
  }>;
}

// === Lightweight Cloud-Ready Interfaces ===

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

export interface SaveEnvelope {
  schemaVersion: number;
  accountId: string;
  revision: number;
  updatedAtUtcMs: number;
  payload: AccountState;
}

export interface ISaveRepository {
  load(): SaveEnvelope | null;
  save(envelope: SaveEnvelope): ActionResult;
  exportJson(): string;
  importJson(raw: string): SaveEnvelope | null;
}

export interface ITimeProvider {
  nowMs(): number;
  isTrustedServerTime(): boolean;
  getElapsedSince(
    lastTimestampMs: number,
    maxCapSeconds: number
  ): {
    rawSeconds: number;
    cappedSeconds: number;
    wasCapped: boolean;
  };
}

export interface InventoryTransaction {
  transactionId: string;
  timestampMs: number;
  characterId: string;
  action: 'equip' | 'unequip' | 'deposit_bank' | 'withdraw_bank' | 'sell';
  itemUid: string;
}

export interface IInventoryService {
  equip(
    char: CharacterState,
    itemUid: string,
    allowedSlots?: readonly EquipSlot[]
  ): ActionResult;
  unequip(char: CharacterState, slot: EquipSlot): ActionResult;
  depositToBank(
    account: AccountState,
    char: CharacterState,
    itemUid: string
  ): ActionResult;
  withdrawFromBank(
    account: AccountState,
    char: CharacterState,
    itemUid: string
  ): ActionResult;
}
