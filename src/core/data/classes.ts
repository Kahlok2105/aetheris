import type {
  AttributeStats,
  ClassId,
  JobDefinition,
} from '../models/types';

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

export interface ClassTreeNode {
  id: ClassNodeId;
  name: string;
  tier: 0 | 1 | 2 | 3;
  parentId: ClassNodeId | null;
  primaryStats: Array<keyof AttributeStats>;
  allowedWeaponTags: string[];
  allowedOffhandTags: string[];
  passiveId?: string;
  implemented: boolean;
}

export const CLASS_TREE: Record<ClassNodeId, ClassTreeNode> = {
  novice: {
    id: 'novice',
    name: 'Novice',
    tier: 0,
    parentId: null,
    primaryStats: ['strength', 'agility', 'vitality'],
    allowedWeaponTags: ['sword', 'dagger', 'bow', 'staff', 'wand'],
    allowedOffhandTags: ['shield'],
    implemented: true,
  },

  // === WARRIOR BRANCH ===
  warrior: {
    id: 'warrior',
    name: 'Warrior',
    tier: 1,
    parentId: 'novice',
    primaryStats: ['strength', 'vitality'],
    allowedWeaponTags: ['sword', 'greatsword'],
    allowedOffhandTags: ['shield'],
    passiveId: 'tenacity',
    implemented: true,
  },
  templar: {
    id: 'templar',
    name: 'Templar',
    tier: 2,
    parentId: 'warrior',
    primaryStats: ['strength', 'vitality', 'wisdom'],
    allowedWeaponTags: ['sword', 'mace'],
    allowedOffhandTags: ['shield'],
    implemented: false,
  },
  seraph: {
    id: 'seraph',
    name: 'Seraph',
    tier: 3,
    parentId: 'templar',
    primaryStats: ['strength', 'vitality', 'wisdom'],
    allowedWeaponTags: ['sword', 'mace'],
    allowedOffhandTags: ['shield'],
    implemented: false,
  },
  berserker: {
    id: 'berserker',
    name: 'Berserker',
    tier: 2,
    parentId: 'warrior',
    primaryStats: ['strength', 'luck'],
    allowedWeaponTags: ['greatsword', 'axe'],
    allowedOffhandTags: [],
    implemented: false,
  },
  juggernaut: {
    id: 'juggernaut',
    name: 'Juggernaut',
    tier: 3,
    parentId: 'berserker',
    primaryStats: ['strength', 'vitality', 'luck'],
    allowedWeaponTags: ['greatsword', 'axe'],
    allowedOffhandTags: [],
    implemented: false,
  },

  // === SCOUT BRANCH ===
  scout: {
    id: 'scout',
    name: 'Scout',
    tier: 1,
    parentId: 'novice',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'dagger'],
    allowedOffhandTags: ['quiver', 'dagger'],
    passiveId: 'dexterity',
    implemented: false,
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    tier: 2,
    parentId: 'scout',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'crossbow'],
    allowedOffhandTags: ['quiver'],
    implemented: false,
  },
  marksman: {
    id: 'marksman',
    name: 'Marksman',
    tier: 3,
    parentId: 'ranger',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['bow', 'crossbow'],
    allowedOffhandTags: ['quiver'],
    implemented: false,
  },
  assassin: {
    id: 'assassin',
    name: 'Assassin',
    tier: 2,
    parentId: 'scout',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['dagger'],
    allowedOffhandTags: ['dagger'],
    implemented: false,
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    tier: 3,
    parentId: 'assassin',
    primaryStats: ['agility', 'luck'],
    allowedWeaponTags: ['dagger'],
    allowedOffhandTags: ['dagger'],
    implemented: false,
  },

  // === MAGE BRANCH ===
  mage: {
    id: 'mage',
    name: 'Mage',
    tier: 1,
    parentId: 'novice',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    passiveId: 'mental_fortitude',
    implemented: false,
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Sorcerer',
    tier: 2,
    parentId: 'mage',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    implemented: false,
  },
  archmage: {
    id: 'archmage',
    name: 'Archmage',
    tier: 3,
    parentId: 'sorcerer',
    primaryStats: ['wisdom', 'luck'],
    allowedWeaponTags: ['staff', 'wand'],
    allowedOffhandTags: ['focus', 'tome'],
    implemented: false,
  },
  naturalist: {
    id: 'naturalist',
    name: 'Naturalist',
    tier: 2,
    parentId: 'mage',
    primaryStats: ['wisdom', 'vitality'],
    allowedWeaponTags: ['staff', 'totem'],
    allowedOffhandTags: ['focus'],
    implemented: false,
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    tier: 3,
    parentId: 'naturalist',
    primaryStats: ['wisdom', 'vitality'],
    allowedWeaponTags: ['staff', 'totem'],
    allowedOffhandTags: ['focus'],
    implemented: false,
  },
};

// TODO(M3): Legacy compatibility shims (CLASS_CONFIGS, JOB_DEFINITIONS) —
// treat as read-only until M3 migrates off them to CLASS_TREE and src/core/data/skills.ts.

export interface ClassBaseConfig {
  id: ClassId;
  name: string;
  title: string;
  primaryStat: 'strength' | 'agility' | 'wisdom';
  colorHex: string;
  baseHp: number;
  baseMp: number;
  baseAttack: number;
  baseDefense: number;
  attackSpeed: number;
  moveSpeed: number;
  jumpForce: number;
  attackRange: number;
  description: string;
}

export const CLASS_CONFIGS: Record<ClassId, ClassBaseConfig> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    title: 'Ironclad Frontliner (Provisional)',
    primaryStat: 'strength',
    colorHex: '#e05a47',
    baseHp: 140,
    baseMp: 50,
    baseAttack: 14,
    baseDefense: 10,
    attackSpeed: 1.15,
    moveSpeed: 185,
    jumpForce: 450,
    attackRange: 64,
    description: 'Provisional melee archetype with heavy cleaves, high poise, and a forward rush.',
  },
  marksman: {
    id: 'marksman',
    name: 'Marksman',
    title: 'Windborne Archer (Provisional)',
    primaryStat: 'agility',
    colorHex: '#3fa34d',
    baseHp: 105,
    baseMp: 65,
    baseAttack: 13,
    baseDefense: 6,
    attackSpeed: 1.35,
    moveSpeed: 215,
    jumpForce: 475,
    attackRange: 250,
    description: 'Provisional ranged skirmisher with rapid projectiles and evasive leaps.',
  },
  arcanist: {
    id: 'arcanist',
    name: 'Arcanist',
    title: 'Astral Weaver (Provisional)',
    primaryStat: 'wisdom',
    colorHex: '#4f7cac',
    baseHp: 95,
    baseMp: 100,
    baseAttack: 15,
    baseDefense: 5,
    attackSpeed: 1.1,
    moveSpeed: 195,
    jumpForce: 455,
    attackRange: 210,
    description: 'Mid-range spellcaster wielding elemental blasts, area control, and blink.',
  },
};

export const JOB_DEFINITIONS: Record<string, JobDefinition> = {
  // Vanguard path
  vanguard_0: {
    id: 'vanguard_0',
    name: 'Novice',
    classId: 'vanguard',
    tier: 0,
    requiredLevel: 1,
    description: 'Apprentice adventurer learning stance and strike fundamentals.',
    bonuses: {},
  },
  vanguard_1: {
    id: 'vanguard_1',
    name: 'Warrior',
    classId: 'vanguard',
    tier: 1,
    requiredLevel: 10,
    parentJobId: 'vanguard_0',
    description: '1st Job Advancement: Unlocks heavy impact strikes and defensive mastery.',
    bonuses: { maxHp: 45, attack: 6, defense: 6 },
  },
  vanguard_2_bastion: {
    id: 'vanguard_2_bastion',
    name: 'Bastion',
    classId: 'vanguard',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'vanguard_1',
    description: '2nd Job Branch: Unbreakable shield bearer with counter-shockwaves.',
    bonuses: { maxHp: 120, defense: 18, attack: 10 },
  },
  vanguard_2_reaver: {
    id: 'vanguard_2_reaver',
    name: 'Reaver',
    classId: 'vanguard',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'vanguard_1',
    description: '2nd Job Branch: Ferocious two-handed cleaver trading defense for burst.',
    bonuses: { maxHp: 60, attack: 22, critChance: 0.08 },
  },

  // Marksman path
  marksman_0: {
    id: 'marksman_0',
    name: 'Novice',
    classId: 'marksman',
    tier: 0,
    requiredLevel: 1,
    description: 'Nimble apprentice learning spacing and steady aim.',
    bonuses: {},
  },
  marksman_1: {
    id: 'marksman_1',
    name: 'Scout',
    classId: 'marksman',
    tier: 1,
    requiredLevel: 10,
    parentJobId: 'marksman_0',
    description: '1st Job Advancement: Unlocks piercing volleys and agile backsteps.',
    bonuses: { maxHp: 25, attack: 7, attackSpeed: 0.15, critChance: 0.05 },
  },
  marksman_2_strider: {
    id: 'marksman_2_strider',
    name: 'Wind Strider',
    classId: 'marksman',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'marksman_1',
    description: '2nd Job Branch: High-velocity rapid fire and aerial arrow storms.',
    bonuses: { attackSpeed: 0.3, moveSpeed: 25, evasion: 0.08 },
  },
  marksman_2_arbalest: {
    id: 'marksman_2_arbalest',
    name: 'Arbalest',
    classId: 'marksman',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'marksman_1',
    description: '2nd Job Branch: Heavy armor-piercing bolts and tactical traps.',
    bonuses: { attack: 20, critMultiplier: 0.25 },
  },

  // Arcanist path
  arcanist_0: {
    id: 'arcanist_0',
    name: 'Novice',
    classId: 'arcanist',
    tier: 0,
    requiredLevel: 1,
    description: 'Student of the astral arts.',
    bonuses: {},
  },
  arcanist_1: {
    id: 'arcanist_1',
    name: 'Mage',
    classId: 'arcanist',
    tier: 1,
    requiredLevel: 10,
    parentJobId: 'arcanist_0',
    description: '1st Job Advancement: Unlocks elemental nova and phase blink.',
    bonuses: { maxMp: 40, attack: 8 },
  },
  arcanist_2_pyro: {
    id: 'arcanist_2_pyro',
    name: 'Pyromancer',
    classId: 'arcanist',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'arcanist_1',
    description: '2nd Job Branch: Explosive flame bursts and searing burns.',
    bonuses: { attack: 24, critChance: 0.06 },
  },
  arcanist_2_chrono: {
    id: 'arcanist_2_chrono',
    name: 'Chronomancer',
    classId: 'arcanist',
    tier: 2,
    requiredLevel: 30,
    parentJobId: 'arcanist_1',
    description: '2nd Job Branch: Temporal slows and rapid spell cadence.',
    bonuses: { maxMp: 60, attackSpeed: 0.22, evasion: 0.06 },
  },
};
