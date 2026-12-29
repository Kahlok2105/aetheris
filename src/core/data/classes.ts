import type { ClassNodeId, CombatStats } from '../models/types';

export type { ClassNodeId };

export interface ClassBaseStats {
  baseHp: number;
  baseMp: number;
  baseAttack: number;
  baseDefense: number;
  attackSpeed: number;
  moveSpeed: number;
  jumpForce: number;
  attackRange: number;
}

export interface ClassTreeNode {
  id: ClassNodeId;
  name: string;
  tier: 0 | 1 | 2 | 3;
  requiredLevel: number;
  parentId: ClassNodeId | null;
  primaryStats: Array<keyof import('../models/types').AttributeStats>;
  allowedWeaponTags: string[];
  allowedOffhandTags: string[];
  baseStats: ClassBaseStats;
  bonuses?: Partial<CombatStats>;
  passiveId?: string;
  implemented: boolean;
}

const NOVICE_BASE_STATS: ClassBaseStats = {
  baseHp: 140,
  baseMp: 50,
  baseAttack: 14,
  baseDefense: 10,
  attackSpeed: 1.15,
  moveSpeed: 185,
  jumpForce: 450,
  attackRange: 64,
};

const SCOUT_BASE_STATS: ClassBaseStats = {
  baseHp: 105,
  baseMp: 65,
  baseAttack: 13,
  baseDefense: 6,
  attackSpeed: 1.35,
  moveSpeed: 215,
  jumpForce: 475,
  attackRange: 250,
};

const MAGE_BASE_STATS: ClassBaseStats = {
  baseHp: 95,
  baseMp: 100,
  baseAttack: 15,
  baseDefense: 5,
  attackSpeed: 1.1,
  moveSpeed: 195,
  jumpForce: 455,
  attackRange: 210,
};

export const CLASS_TREE: Record<ClassNodeId, ClassTreeNode> = {
  novice: {
    id: 'novice',
    name: 'Novice',
    tier: 0,
    requiredLevel: 1,
    parentId: null,
    primaryStats: ['strength', 'agility', 'vitality'],
    allowedWeaponTags: ['sword', 'dagger', 'bow', 'staff', 'wand'],
    allowedOffhandTags: ['shield'],
    baseStats: NOVICE_BASE_STATS,
    implemented: true,
  },

  // === WARRIOR BRANCH ===
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    tier: 1,
    requiredLevel: 10,
    parentId: 'novice',
    primaryStats: ['strength', 'vitality'],
    allowedWeaponTags: ['sword', 'greatsword'],
    allowedOffhandTags: ['shield'],
    baseStats: NOVICE_BASE_STATS,
    bonuses: { maxHp: 45, attack: 6, defense: 6 },
    passiveId: 'tenacity',
    implemented: true,
  },
  templar: {
    id: 'templar',
    name: 'Templar',
    tier: 2,
    requiredLevel: 30,
    parentId: 'warrior',
    primaryStats: ['strength', 'vitality', 'wisdom'],
    allowedWeaponTags: ['sword', 'mace'],
    allowedOffhandTags: ['shield'],
    baseStats: NOVICE_BASE_STATS,
    bonuses: { maxHp: 120, defense: 18, attack: 10 },
    implemented: false,
  },
  seraph: {
    id: 'seraph',
    name: 'Seraph',
    tier: 3,
    requiredLevel: 60,
    parentId: 'templar',
    primaryStats: ['strength', 'vitality', 'wisdom'],
    allowedWeaponTags: ['sword', 'mace'],
    allowedOffhandTags: ['shield'],
    baseStats: NOVICE_BASE_STATS,
    implemented: false,
  },
  berserker: {
    id: 'berserker',
    name: 'Berserker',
    tier: 2,
    requiredLevel: 30,
    parentId: 'warrior',
    primaryStats: ['strength', 'luck'],
    allowedWeaponTags: ['greatsword', 'axe'],
    allowedOffhandTags: [],
    baseStats: NOVICE_BASE_STATS,
    bonuses: { maxHp: 60, attack: 22, critChance: 0.08 },
    implemented: false,
  },
  juggernaut: {
    id: 'juggernaut',
    name: 'Juggernaut',
    tier: 3,
    requiredLevel: 60,
    parentId: 'berserker',
    primaryStats: ['strength', 'vitality', 'luck'],
    allowedWeaponTags: ['greatsword', 'axe'],
    allowedOffhandTags: [],
    baseStats: NOVICE_BASE_STATS,
    implemented: false,
  },

  // === SCOUT BRANCH ===
  scout: {
    id: 'scout',
    name: 'Scout',
    tier: 1,
    requiredLevel: 10,
    parentId: 'novice',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'dagger'],
    allowedOffhandTags: ['quiver', 'dagger'],
    baseStats: SCOUT_BASE_STATS,
    bonuses: { maxHp: 25, attack: 7, attackSpeed: 0.15, critChance: 0.05 },
    passiveId: 'dexterity',
    implemented: true,
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    tier: 2,
    requiredLevel: 30,
    parentId: 'scout',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'crossbow'],
    allowedOffhandTags: ['quiver'],
    baseStats: SCOUT_BASE_STATS,
    bonuses: { attackSpeed: 0.3, moveSpeed: 25, evasion: 0.08 },
    implemented: false,
  },
  marksman: {
    id: 'marksman',
    name: 'Marksman',
    tier: 3,
    requiredLevel: 60,
    parentId: 'ranger',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'crossbow'],
    allowedOffhandTags: ['quiver'],
    baseStats: SCOUT_BASE_STATS,
    implemented: false,
  },
  assassin: {
    id: 'assassin',
    name: 'Assassin',
    tier: 2,
    requiredLevel: 30,
    parentId: 'scout',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['dagger'],
    allowedOffhandTags: ['dagger'],
    baseStats: SCOUT_BASE_STATS,
    bonuses: { attack: 20, critMultiplier: 0.25 },
    implemented: false,
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    tier: 3,
    requiredLevel: 60,
    parentId: 'assassin',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['dagger'],
    allowedOffhandTags: ['dagger'],
    baseStats: SCOUT_BASE_STATS,
    implemented: false,
  },

  // === MAGE BRANCH ===
  mage: {
    id: 'mage',
    name: 'Mage',
    tier: 1,
    requiredLevel: 10,
    parentId: 'novice',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    baseStats: MAGE_BASE_STATS,
    bonuses: { maxMp: 40, attack: 8 },
    passiveId: 'mental_fortitude',
    implemented: true,
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Sorcerer',
    tier: 2,
    requiredLevel: 30,
    parentId: 'mage',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    baseStats: MAGE_BASE_STATS,
    bonuses: { attack: 24, critChance: 0.06 },
    implemented: false,
  },
  archmage: {
    id: 'archmage',
    name: 'Archmage',
    tier: 3,
    requiredLevel: 60,
    parentId: 'sorcerer',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    baseStats: MAGE_BASE_STATS,
    implemented: false,
  },
  naturalist: {
    id: 'naturalist',
    name: 'Naturalist',
    tier: 2,
    requiredLevel: 30,
    parentId: 'mage',
    primaryStats: ['wisdom', 'vitality'],
    allowedWeaponTags: ['staff', 'totem'],
    allowedOffhandTags: ['focus'],
    baseStats: MAGE_BASE_STATS,
    bonuses: { maxMp: 60, attackSpeed: 0.22, evasion: 0.06 },
    implemented: false,
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    tier: 3,
    requiredLevel: 60,
    parentId: 'naturalist',
    primaryStats: ['wisdom', 'vitality'],
    allowedWeaponTags: ['staff', 'totem'],
    allowedOffhandTags: ['focus'],
    baseStats: MAGE_BASE_STATS,
    implemented: false,
  },
};

/**
 * Returns true when `nodeId` is `ancestorId` or a descendant of it in the class tree.
 */
export function isNodeInBranch(
  nodeId: ClassNodeId,
  ancestorId: ClassNodeId
): boolean {
  let cursor: ClassNodeId | null = nodeId;
  while (cursor) {
    if (cursor === ancestorId) return true;
    cursor = CLASS_TREE[cursor].parentId;
  }
  return false;
}

/**
 * Returns the class node path from the root down to `nodeId`.
 */
export function getClassPath(nodeId: ClassNodeId): ClassNodeId[] {
  const path: ClassNodeId[] = [];
  let cursor: ClassNodeId | null = nodeId;
  while (cursor) {
    path.unshift(cursor);
    cursor = CLASS_TREE[cursor].parentId;
  }
  return path;
}
