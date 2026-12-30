import { CLASS_TREE } from '../data/classes';
import { ITEM_DEFINITIONS } from '../data/items';
import { computePassiveStatBonuses } from '../data/skills';
import type {
  AttributeStats,
  CharacterState,
  ClassNodeId,
  CombatStats,
  EquipSlot,
} from '../models/types';

export const STAT_HARD_CAPS = {
  attackSpeedMin: 0.5,
  attackSpeedMax: 2.5,
  attackSpeedBonusMax: 0.85,
  moveSpeedBonusMax: 65,
  evasionMax: 0.45,
  critChanceMax: 0.65,
  cooldownReductionMax: 0.4,
  knockbackResistMax: 0.4,
} as const;

export type AttackArchetypeKey = 'warrior' | 'scout' | 'mage';

export interface ClassAttackScalingConfig {
  primary: keyof AttributeStats;
  primaryCoeff: number;
  secondary?: keyof AttributeStats;
  secondaryCoeff?: number;
}

export const CLASS_ATTACK_SCALING: Record<
  AttackArchetypeKey,
  ClassAttackScalingConfig
> = {
  warrior: {
    primary: 'strength',
    primaryCoeff: 1.0,
    secondary: 'vitality',
    secondaryCoeff: 0.35,
  },
  scout: {
    primary: 'agility',
    primaryCoeff: 0.85,
    secondary: 'luck',
    secondaryCoeff: 0.45,
  },
  mage: {
    primary: 'wisdom',
    primaryCoeff: 1.35,
  },
};

export function resolveAttackArchetype(
  classNodeId: ClassNodeId
): AttackArchetypeKey {
  let curr: ClassNodeId | null = classNodeId;
  while (curr) {
    if (curr === 'warrior' || curr === 'scout' || curr === 'mage') {
      return curr;
    }
    curr = CLASS_TREE[curr]?.parentId ?? null;
  }
  return 'warrior'; // Novice falls back to Warrior baseline
}

export function getClassAttackScaling(
  classNodeId: ClassNodeId
): ClassAttackScalingConfig {
  return CLASS_ATTACK_SCALING[resolveAttackArchetype(classNodeId)];
}

export function getAttributeRoleLabel(
  classNodeId: ClassNodeId,
  attr: keyof AttributeStats
): 'Primary ATK' | 'Secondary ATK' | null {
  const scaling = getClassAttackScaling(classNodeId);
  if (scaling.primary === attr) return 'Primary ATK';
  if (scaling.secondary === attr) return 'Secondary ATK';
  return null;
}

export function computeAttackPower(
  classNodeId: ClassNodeId,
  level: number,
  breakdown: AttributeBreakdown,
  bonusAttack: number = 0
): number {
  const base = CLASS_TREE[classNodeId].baseStats;
  const scaling = getClassAttackScaling(classNodeId);
  const primaryVal = breakdown[scaling.primary].total;
  const secondaryVal = scaling.secondary
    ? breakdown[scaling.secondary].total
    : 0;
  const attrAttack = Math.floor(
    primaryVal * scaling.primaryCoeff +
      secondaryVal * (scaling.secondaryCoeff ?? 0)
  );
  return (
    base.baseAttack +
    Math.floor((level - 1) * 1.8) +
    attrAttack +
    bonusAttack
  );
}

export function xpForNextLevel(level: number): number {
  return Math.floor(40 + level * 25 + level * level * 3);
}

export interface AttributeBreakdownEntry {
  base: number;
  skill: number;
  gear: number;
  buff: number;
  total: number;
}

export type AttributeBreakdown = Record<
  keyof AttributeStats,
  AttributeBreakdownEntry
>;

const ATTRIBUTE_KEYS: ReadonlyArray<keyof AttributeStats> = [
  'strength',
  'agility',
  'luck',
  'vitality',
  'wisdom',
];

export function computeAttributeBreakdown(
  char: CharacterState
): AttributeBreakdown {
  const passiveBonuses = computePassiveStatBonuses(char.skillRanks);
  const gearBonuses: AttributeStats = {
    strength: 0,
    agility: 0,
    luck: 0,
    vitality: 0,
    wisdom: 0,
  };

  for (const slot of Object.keys(char.equipment) as EquipSlot[]) {
    const item = char.equipment[slot];
    if (!item) continue;
    const def = ITEM_DEFINITIONS[item.defId];
    if (!def?.attrBonuses) continue;
    for (const key of ATTRIBUTE_KEYS) {
      gearBonuses[key] += def.attrBonuses[key] ?? 0;
    }
  }

  const breakdown = {} as AttributeBreakdown;
  for (const key of ATTRIBUTE_KEYS) {
    const base = char.attributes[key] ?? 0;
    const skill = passiveBonuses[key] ?? 0;
    const gear = gearBonuses[key];
    const buff = 0;
    breakdown[key] = {
      base,
      skill,
      gear,
      buff,
      total: base + skill + gear + buff,
    };
  }
  return breakdown;
}

export function computeCharacterStats(char: CharacterState): CombatStats {
  const cls = CLASS_TREE[char.classNodeId];
  const base = cls.baseStats;
  const breakdown = computeAttributeBreakdown(char);
  const passiveBonuses = computePassiveStatBonuses(char.skillRanks);

  const str = breakdown.strength.total;
  const agi = breakdown.agility.total;
  const luk = breakdown.luck.total;
  const vit = breakdown.vitality.total;
  const wis = breakdown.wisdom.total;

  const stats: CombatStats = {
    maxHp:
      base.baseHp +
      (char.level - 1) * 14 +
      vit * 9 +
      passiveBonuses.maxHp,
    maxMp:
      base.baseMp +
      (char.level - 1) * 6 +
      wis * 6 +
      passiveBonuses.maxMp,
    attack: computeAttackPower(char.classNodeId, char.level, breakdown),
    defense:
      base.baseDefense +
      Math.floor((char.level - 1) * 0.9) +
      Math.floor(vit * 0.75 + str * 0.25),
    attackSpeed:
      base.attackSpeed +
      Math.min(STAT_HARD_CAPS.attackSpeedBonusMax, agi * 0.015),
    moveSpeed:
      base.moveSpeed +
      Math.min(STAT_HARD_CAPS.moveSpeedBonusMax, agi * 0.75),
    jumpForce: base.jumpForce,
    critChance: Math.min(STAT_HARD_CAPS.critChanceMax, 0.05 + luk * 0.008),
    critMultiplier: 1.5 + Math.min(0.5, luk * 0.005),
    evasion: Math.min(STAT_HARD_CAPS.evasionMax, 0.02 + agi * 0.005),
    cooldownReduction: Math.min(
      STAT_HARD_CAPS.cooldownReductionMax,
      wis * 0.004
    ),
    attackRange: base.attackRange,
    hpRegen: Number((vit * 0.25).toFixed(2)),
    mpRegen: Number((3 + wis * 0.25).toFixed(2)),
    knockbackResist: Math.min(STAT_HARD_CAPS.knockbackResistMax, str * 0.005),
  };

  if (cls.bonuses) {
    applyStatBonuses(stats, cls.bonuses);
  }

  const weaponDef = char.equipment.weapon
    ? ITEM_DEFINITIONS[char.equipment.weapon.defId]
    : undefined;
  const weaponIsTwoHanded = weaponDef?.twoHanded === true;

  for (const slot of Object.keys(char.equipment) as EquipSlot[]) {
    if (slot === 'offhand' && weaponIsTwoHanded) continue;
    const item = char.equipment[slot];
    if (!item) continue;
    const def = ITEM_DEFINITIONS[item.defId];
    if (def?.statBonuses) {
      applyStatBonuses(stats, def.statBonuses);
    }
    if (item.bonusStats) {
      applyStatBonuses(stats, item.bonusStats);
    }
  }

  // Enforce bounded hard caps
  stats.critChance = Math.min(
    STAT_HARD_CAPS.critChanceMax,
    Math.max(0, stats.critChance)
  );
  stats.evasion = Math.min(
    STAT_HARD_CAPS.evasionMax,
    Math.max(0, stats.evasion)
  );
  stats.cooldownReduction = Math.min(
    STAT_HARD_CAPS.cooldownReductionMax,
    Math.max(0, stats.cooldownReduction)
  );
  stats.attackSpeed = Math.min(
    STAT_HARD_CAPS.attackSpeedMax,
    Math.max(STAT_HARD_CAPS.attackSpeedMin, stats.attackSpeed)
  );
  stats.knockbackResist = Math.min(
    STAT_HARD_CAPS.knockbackResistMax,
    Math.max(0, stats.knockbackResist ?? 0)
  );
  stats.hpRegen = Math.max(0, stats.hpRegen ?? 0);
  stats.mpRegen = Math.max(0, stats.mpRegen ?? 0);
  stats.hpOnHit = Math.max(0, stats.hpOnHit ?? 0);

  return stats;
}

export function applyStatBonuses(
  target: CombatStats,
  bonuses: Partial<CombatStats>
): void {
  if (bonuses.maxHp) target.maxHp += bonuses.maxHp;
  if (bonuses.maxMp) target.maxMp += bonuses.maxMp;
  if (bonuses.attack) target.attack += bonuses.attack;
  if (bonuses.defense) target.defense += bonuses.defense;
  if (bonuses.attackSpeed) target.attackSpeed += bonuses.attackSpeed;
  if (bonuses.moveSpeed) target.moveSpeed += bonuses.moveSpeed;
  if (bonuses.jumpForce) target.jumpForce += bonuses.jumpForce;
  if (bonuses.critChance) target.critChance += bonuses.critChance;
  if (bonuses.critMultiplier) target.critMultiplier += bonuses.critMultiplier;
  if (bonuses.evasion) target.evasion += bonuses.evasion;
  if (bonuses.cooldownReduction) target.cooldownReduction += bonuses.cooldownReduction;
  if (bonuses.attackRange) target.attackRange += bonuses.attackRange;
  if (bonuses.hpRegen) target.hpRegen = (target.hpRegen ?? 0) + bonuses.hpRegen;
  if (bonuses.mpRegen) target.mpRegen = (target.mpRegen ?? 0) + bonuses.mpRegen;
  if (bonuses.hpOnHit) target.hpOnHit = (target.hpOnHit ?? 0) + bonuses.hpOnHit;
  if (bonuses.knockbackResist) {
    target.knockbackResist = (target.knockbackResist ?? 0) + bonuses.knockbackResist;
  }
}

/** Base passive MP regeneration floor when the stat is missing or zero. */
export const BASE_MP_REGEN_PER_SEC = 3;

/** Passive MP regen per second; falls back to the base rate when mpRegen is 0. */
export function getPassiveMpRegen(stats: { mpRegen?: number }): number {
  const rate = stats.mpRegen;
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0
    ? rate
    : BASE_MP_REGEN_PER_SEC;
}

/**
 * Rolls player evasion. The chance uses the same hard cap as computeCharacterStats
 * (STAT_HARD_CAPS.evasionMax = 0.45), clamped to [0, cap].
 */
export function rollEvasion(
  evasion: number,
  rngRoll: number = Math.random()
): boolean {
  const chance = Math.min(
    STAT_HARD_CAPS.evasionMax,
    Math.max(0, Number.isFinite(evasion) ? evasion : 0)
  );
  return rngRoll < chance;
}

export interface RegenTickResult {
  hp: number;
  mp: number;
}

/** Applies one regen tick, clamping to max pools and ignoring negative rates. */
export function applyRegenTick(
  hp: number,
  maxHp: number,
  mp: number,
  maxMp: number,
  hpRegenPerSec: number,
  mpRegenPerSec: number
): RegenTickResult {
  return {
    hp: Math.min(maxHp, hp + Math.max(0, hpRegenPerSec)),
    mp: Math.min(maxMp, mp + Math.max(0, mpRegenPerSec)),
  };
}

export interface DamageResult {
  damage: number;
  isCrit: boolean;
}

export function calculateDamage(
  attackerAttack: number,
  skillMultiplier: number,
  targetDefense: number,
  critChance: number,
  critMultiplier: number,
  rngRoll: number = Math.random()
): DamageResult {
  const mitigation = 100 / (100 + Math.max(0, targetDefense));
  const isCrit = rngRoll < critChance;
  const critFactor = isCrit ? critMultiplier : 1;
  const raw = attackerAttack * skillMultiplier * mitigation * critFactor;
  return {
    damage: Math.max(1, Math.round(raw)),
    isCrit,
  };
}

export function getEffectiveCooldown(
  baseCooldownSec: number,
  cooldownReduction: number
): number {
  const clampedCdr = Math.min(
    STAT_HARD_CAPS.cooldownReductionMax,
    Math.max(0, cooldownReduction)
  );
  return Number((baseCooldownSec * (1 - clampedCdr)).toFixed(2));
}
