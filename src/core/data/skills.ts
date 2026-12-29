import type { AttributeStats, ClassId } from '../models/types';
import type { ClassNodeId } from './classes';

export type ClassSkillKind = 'active' | 'buff' | 'mobility';

export interface ClassSkillDef {
  id: string;
  name: string;
  classNodeId: ClassNodeId;
  kind: ClassSkillKind;
  type: ClassSkillKind;
  maxRank: number;
  mpCost: number;
  cooldownSec: number;
  scalingStat: keyof AttributeStats;
  damageMultiplier: number;
  rangePx: number;
  knockbackPx: number;
  isTutorialSkill?: boolean;
  requiresOffhandTag?: string;
  prerequisiteSkillId?: string;
  mutuallyExclusiveWith?: string;
  maxTargets?: number;
  hits?: number;
  piercing?: boolean;
  defScalingFactor?: number;
  stunSec?: number;
  durationSec?: number;
  damageReduction?: number;
  knockbackResist?: boolean;
  slowPercent?: number;
  slowDurationSec?: number;
  dashDistancePx?: number;
  passThroughMobs?: boolean;
  description: string;
}

export interface PassiveSkillBonuses {
  strength?: number;
  agility?: number;
  luck?: number;
  vitality?: number;
  wisdom?: number;
  maxHp?: number;
  maxMp?: number;
}

export interface PassiveSkillDef {
  id: string;
  name: string;
  classNodeId: ClassNodeId;
  kind: 'passive';
  type: 'passive';
  maxRank: number;
  prerequisiteSkillId?: string;
  mutuallyExclusiveWith?: string;
  perLevelBonuses: PassiveSkillBonuses;
  description: string;
}

export type AnyClassSkillDef = ClassSkillDef | PassiveSkillDef;

/**
 * Active, buff, and mobility skills for Novice (Tier 0) and Tier 1 classes.
 * Basic attack is auto-triggered by proximity/facing and intentionally omitted here.
 */
export const ACTIVE_CLASS_SKILLS: Record<string, ClassSkillDef> = {
  // === NOVICE (Tier 0) ===
  power_strike: {
    id: 'power_strike',
    name: 'Power Strike',
    classNodeId: 'novice',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 6,
    cooldownSec: 3.0,
    scalingStat: 'strength',
    damageMultiplier: 1.5,
    rangePx: 80,
    knockbackPx: 70,
    maxTargets: 1,
    description: 'Focused strike dealing heavy single-target damage.',
  },
  quick_step: {
    id: 'quick_step',
    name: 'Quick Step',
    classNodeId: 'novice',
    kind: 'mobility',
    type: 'mobility',
    maxRank: 3,
    mpCost: 5,
    cooldownSec: 5.0,
    scalingStat: 'agility',
    damageMultiplier: 0,
    rangePx: 110,
    knockbackPx: 0,
    dashDistancePx: 110,
    description: 'Short nimble dash in your facing direction.',
  },

  // === WARRIOR (Tier 1) ===
  cleave: {
    id: 'cleave',
    name: 'Cleave',
    classNodeId: 'warrior',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 8,
    cooldownSec: 3.5,
    scalingStat: 'strength',
    damageMultiplier: 1.75,
    rangePx: 105,
    knockbackPx: 90,
    maxTargets: 3,
    description: 'Wide horizontal arc hitting up to 3 mobs with light knockback.',
  },
  shield_bash: {
    id: 'shield_bash',
    name: 'Shield Bash',
    classNodeId: 'warrior',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 10,
    cooldownSec: 7.0,
    scalingStat: 'vitality',
    damageMultiplier: 1.35,
    rangePx: 110,
    knockbackPx: 110,
    requiresOffhandTag: 'shield',
    defScalingFactor: 0.5,
    stunSec: 0.9,
    dashDistancePx: 80,
    maxTargets: 2,
    description:
      'Short forward lunge that briefly stuns targets and scales partly with Defense.',
  },
  iron_guard: {
    id: 'iron_guard',
    name: 'Iron Guard',
    classNodeId: 'warrior',
    kind: 'buff',
    type: 'buff',
    maxRank: 5,
    mpCost: 12,
    cooldownSec: 16.0,
    scalingStat: 'vitality',
    damageMultiplier: 0,
    rangePx: 0,
    knockbackPx: 0,
    durationSec: 4.0,
    damageReduction: 0.3,
    knockbackResist: true,
    description:
      '4s defensive stance reducing incoming damage by 30% and granting knockback resistance.',
  },

  // === SCOUT (Tier 1) ===
  double_shot: {
    id: 'double_shot',
    name: 'Double Shot',
    classNodeId: 'scout',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 7,
    cooldownSec: 3.0,
    scalingStat: 'agility',
    damageMultiplier: 0.95,
    rangePx: 260,
    knockbackPx: 30,
    hits: 2,
    description:
      'Fires two fast horizontal projectiles with a bow, or two quick lunging stabs with a dagger.',
  },
  pinning_arrow: {
    id: 'pinning_arrow',
    name: 'Pinning Arrow',
    classNodeId: 'scout',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 11,
    cooldownSec: 8.0,
    scalingStat: 'agility',
    damageMultiplier: 1.65,
    rangePx: 300,
    knockbackPx: 40,
    piercing: true,
    slowPercent: 0.35,
    slowDurationSec: 2.5,
    description: 'Piercing straight-line shot that slows hit mobs for 2.5s.',
  },
  backflip: {
    id: 'backflip',
    name: 'Backflip',
    classNodeId: 'scout',
    kind: 'mobility',
    type: 'mobility',
    maxRank: 3,
    mpCost: 8,
    cooldownSec: 7.0,
    scalingStat: 'agility',
    damageMultiplier: 0,
    rangePx: 130,
    knockbackPx: 0,
    dashDistancePx: -130,
    description: 'Quick hop backward while staying facing the target.',
  },

  // === MAGE (Tier 1) ===
  arcane_bolt: {
    id: 'arcane_bolt',
    name: 'Arcane Bolt',
    classNodeId: 'mage',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 6,
    cooldownSec: 2.5,
    scalingStat: 'wisdom',
    damageMultiplier: 1.65,
    rangePx: 340,
    knockbackPx: 45,
    maxTargets: 1,
    description: 'Fast single-target arcane orb travelling straight across the lane.',
  },
  frost_ring: {
    id: 'frost_ring',
    name: 'Frost Ring',
    classNodeId: 'mage',
    kind: 'active',
    type: 'active',
    maxRank: 5,
    mpCost: 14,
    cooldownSec: 9.0,
    scalingStat: 'wisdom',
    damageMultiplier: 1.55,
    rangePx: 120,
    knockbackPx: 50,
    slowPercent: 0.35,
    slowDurationSec: 2.0,
    description: 'Small AoE pulse centered on the caster that briefly slows nearby mobs.',
  },
  blink: {
    id: 'blink',
    name: 'Blink',
    classNodeId: 'mage',
    kind: 'mobility',
    type: 'mobility',
    maxRank: 3,
    mpCost: 10,
    cooldownSec: 8.0,
    scalingStat: 'wisdom',
    damageMultiplier: 0,
    rangePx: 160,
    knockbackPx: 0,
    dashDistancePx: 160,
    passThroughMobs: true,
    description: 'Instant short horizontal teleport in facing direction, passing through mobs.',
  },

  // === TUTORIAL SANDBOX SKILL ===
  tutorial_world_ender: {
    id: 'tutorial_world_ender',
    name: 'World Ender',
    classNodeId: 'novice',
    kind: 'active',
    type: 'active',
    isTutorialSkill: true,
    maxRank: 1,
    mpCost: 10,
    cooldownSec: 4.0,
    scalingStat: 'strength',
    damageMultiplier: 999,
    rangePx: 9999,
    knockbackPx: 220,
    description:
      'Tutorial Skill: Unleash an apocalyptic shockwave hitting every monster on the map.',
  },
};

export const PASSIVE_CLASS_SKILLS: Record<string, PassiveSkillDef> = {
  tenacity: {
    id: 'tenacity',
    name: 'Tenacity',
    classNodeId: 'warrior',
    kind: 'passive',
    type: 'passive',
    maxRank: 5,
    perLevelBonuses: {
      strength: 1,
      vitality: 1,
      maxHp: 50,
    },
    description: '+1 Strength, +1 Vitality, and +50 Max HP per passive rank.',
  },
  dexterity: {
    id: 'dexterity',
    name: 'Dexterity',
    classNodeId: 'scout',
    kind: 'passive',
    type: 'passive',
    maxRank: 5,
    perLevelBonuses: {
      agility: 1,
      luck: 2,
    },
    description: '+1 Agility and +2 Luck per passive rank.',
  },
  mental_fortitude: {
    id: 'mental_fortitude',
    name: 'Mental Fortitude',
    classNodeId: 'mage',
    kind: 'passive',
    type: 'passive',
    maxRank: 5,
    perLevelBonuses: {
      wisdom: 2,
      maxMp: 50,
    },
    description: '+2 Wisdom and +50 Max MP per passive rank.',
  },
};

export function classIdToNodeId(classId: ClassId): ClassNodeId {
  switch (classId) {
    case 'vanguard':
      return 'warrior';
    case 'marksman':
      return 'scout';
    case 'arcanist':
      return 'mage';
  }
}

export function getActiveSkillById(skillId: string): ClassSkillDef | undefined {
  return ACTIVE_CLASS_SKILLS[skillId];
}

export function getSkillById(skillId: string): AnyClassSkillDef | undefined {
  return ACTIVE_CLASS_SKILLS[skillId] ?? PASSIVE_CLASS_SKILLS[skillId];
}

export function getActiveSkillsForNode(
  nodeId: ClassNodeId,
  includeTutorial = false
): ClassSkillDef[] {
  return Object.values(ACTIVE_CLASS_SKILLS).filter(
    (s) => s.classNodeId === nodeId && (includeTutorial || !s.isTutorialSkill)
  );
}

export function getPassivesForNode(nodeId: ClassNodeId): PassiveSkillDef[] {
  return Object.values(PASSIVE_CLASS_SKILLS).filter(
    (s) => s.classNodeId === nodeId
  );
}

export function getSkillsForClassId(classId: ClassId): AnyClassSkillDef[] {
  const nodeId = classIdToNodeId(classId);
  return [
    ...getActiveSkillsForNode('novice'),
    ...getActiveSkillsForNode(nodeId),
    ...getPassivesForNode(nodeId),
  ];
}

/**
 * Computes total passive attribute/pool bonuses from invested passive skill ranks
 * (clamped to [0, maxRank] so advancing to Tier 1 never spikes from total char.level).
 */
export function computePassiveStatBonuses(
  skillRanks: Record<string, number>
): Required<PassiveSkillBonuses> {
  const totals: Required<PassiveSkillBonuses> = {
    strength: 0,
    agility: 0,
    luck: 0,
    vitality: 0,
    wisdom: 0,
    maxHp: 0,
    maxMp: 0,
  };

  for (const [skillId, rawRank] of Object.entries(skillRanks)) {
    const passive = PASSIVE_CLASS_SKILLS[skillId];
    if (!passive || rawRank <= 0) continue;
    const rank = Math.min(passive.maxRank, Math.floor(rawRank));
    const b = passive.perLevelBonuses;
    totals.strength += (b.strength ?? 0) * rank;
    totals.agility += (b.agility ?? 0) * rank;
    totals.luck += (b.luck ?? 0) * rank;
    totals.vitality += (b.vitality ?? 0) * rank;
    totals.wisdom += (b.wisdom ?? 0) * rank;
    totals.maxHp += (b.maxHp ?? 0) * rank;
    totals.maxMp += (b.maxMp ?? 0) * rank;
  }

  return totals;
}
