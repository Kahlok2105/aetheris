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

export function getEffectiveAttributes(char: CharacterState): AttributeStats {
  const attrs: AttributeStats = { ...char.attributes };
  const passiveBonuses = computePassiveStatBonuses(char.skillRanks);
  attrs.strength += passiveBonuses.strength;
  attrs.agility += passiveBonuses.agility;
  attrs.luck += passiveBonuses.luck;
  attrs.vitality += passiveBonuses.vitality;
  attrs.wisdom += passiveBonuses.wisdom;

  for (const slot of Object.keys(char.equipment) as EquipSlot[]) {
    const item = char.equipment[slot];
    if (!item) continue;
    const def = ITEM_DEFINITIONS[item.defId];
    if (!def?.attrBonuses) continue;
    attrs.strength += def.attrBonuses.strength ?? 0;
    attrs.agility += def.attrBonuses.agility ?? 0;
    attrs.luck += def.attrBonuses.luck ?? 0;
    attrs.vitality += def.attrBonuses.vitality ?? 0;
    attrs.wisdom += def.attrBonuses.wisdom ?? 0;
  }
  return attrs;
}

export function computeCharacterStats(char: CharacterState): CombatStats {
  const cls = CLASS_TREE[char.classNodeId];
  const base = cls.baseStats;
  const attrs = getEffectiveAttributes(char);
  const passiveBonuses = computePassiveStatBonuses(char.skillRanks);

  const stats: CombatStats = {
    maxHp:
      base.baseHp +
      (char.level - 1) * 14 +
      attrs.vitality * 9 +
      passiveBonuses.maxHp,
    maxMp:
      base.baseMp +
      (char.level - 1) * 6 +
      attrs.wisdom * 6 +
      passiveBonuses.maxMp,
    attack:
      base.baseAttack +
      Math.floor((char.level - 1) * 1.8) +
      Math.floor(attrs.strength * 1.2 + attrs.wisdom * 0.35),
    defense:
      base.baseDefense +
      Math.floor((char.level - 1) * 0.9) +
      Math.floor(attrs.vitality * 0.75),
    attackSpeed: base.attackSpeed + Math.min(0.85, attrs.agility * 0.015),
    moveSpeed: base.moveSpeed + Math.min(65, attrs.agility * 0.75),
    jumpForce: base.jumpForce,
    critChance: Math.min(0.65, 0.05 + attrs.luck * 0.008),
    critMultiplier: 1.5 + Math.min(0.5, attrs.luck * 0.005),
    evasion: Math.min(0.45, 0.02 + attrs.agility * 0.005),
    cooldownReduction: Math.min(0.4, attrs.wisdom * 0.006),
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
