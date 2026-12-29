import { CLASS_TREE } from '../data/classes';
import { ITEM_DEFINITIONS } from '../data/items';
import { computePassiveStatBonuses } from '../data/skills';
import type {
  AttributeStats,
  CharacterState,
  CombatStats,
  EquipSlot,
} from '../models/types';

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
    attack:
      base.baseAttack +
      Math.floor((char.level - 1) * 1.8) +
      Math.floor(str * 1.2 + wis * 0.35),
    defense:
      base.baseDefense +
      Math.floor((char.level - 1) * 0.9) +
      Math.floor(vit * 0.75),
    attackSpeed: base.attackSpeed + Math.min(0.85, agi * 0.015),
    moveSpeed: base.moveSpeed + Math.min(65, agi * 0.75),
    jumpForce: base.jumpForce,
    critChance: Math.min(0.65, 0.05 + luk * 0.008),
    critMultiplier: 1.5 + Math.min(0.5, luk * 0.005),
    evasion: Math.min(0.45, 0.02 + agi * 0.005),
    cooldownReduction: Math.min(0.4, wis * 0.006),
    attackRange: base.attackRange,
  };

  if (cls.bonuses) {
    applyStatBonuses(stats, cls.bonuses);
  }

  for (const slot of Object.keys(char.equipment) as EquipSlot[]) {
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

  // Enforce bounded caps
  stats.critChance = Math.min(0.65, Math.max(0, stats.critChance));
  stats.evasion = Math.min(0.45, Math.max(0, stats.evasion));
  stats.cooldownReduction = Math.min(0.4, Math.max(0, stats.cooldownReduction));
  stats.attackSpeed = Math.min(3.0, Math.max(0.5, stats.attackSpeed));

  return stats;
}

function applyStatBonuses(target: CombatStats, bonuses: Partial<CombatStats>): void {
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
  const clampedCdr = Math.min(0.4, Math.max(0, cooldownReduction));
  return Number((baseCooldownSec * (1 - clampedCdr)).toFixed(2));
}
