import { ITEM_DEFINITIONS } from '../data/items';
import type { ClassSkillDef } from '../data/skills';
import type { CharacterState, CombatStats } from '../models/types';

/** Extra damage per rank above 1 for any active/buff skill. */
export const SKILL_RANK_DAMAGE_STEP = 0.12;
/** Half-width of the front hit lane for directional, target-capped skills. */
export const SKILL_FRONT_HALF_WIDTH_PX = 56;
/** Half-width of the straight-line lane for piercing skills. */
export const SKILL_PIERCE_HALF_WIDTH_PX = 40;

export interface SkillTarget {
  id: string;
  x: number;
  y: number;
  dead: boolean;
}

export interface SkillTargetQuery {
  skill: Pick<ClassSkillDef, 'rangePx'> & {
    maxTargets?: number;
    piercing?: boolean;
  };
  casterX: number;
  casterY: number;
  facing: number;
  targets: SkillTarget[];
}

export function getSkillRankMultiplier(rank: number): number {
  const safeRank = Math.max(1, Math.floor(rank || 1));
  return 1 + (safeRank - 1) * SKILL_RANK_DAMAGE_STEP;
}

/** Skill damage multiplier after rank scaling (rank 1 = base). */
export function getSkillDamageMultiplierAtRank(
  skill: { damageMultiplier: number },
  rank: number
): number {
  return skill.damageMultiplier * getSkillRankMultiplier(rank);
}

/**
 * True when the character has an offhand item with the given tag equipped.
 * A two-handed weapon disables the offhand, the same rule used by stats.
 */
export function hasEquippedOffhandTag(
  char: CharacterState,
  tag: string
): boolean {
  const offhand = char.equipment.offhand;
  if (!offhand) return false;
  const weaponDef = char.equipment.weapon
    ? ITEM_DEFINITIONS[char.equipment.weapon.defId]
    : undefined;
  if (weaponDef?.twoHanded === true) return false;
  return ITEM_DEFINITIONS[offhand.defId]?.offhandTag === tag;
}

/** Returns a player-facing reason when the skill cannot be used, else null. */
export function getSkillRequirementReason(
  char: CharacterState,
  skill: { requiresOffhandTag?: string }
): string | null {
  const tag = skill.requiresOffhandTag;
  if (!tag) return null;
  if (hasEquippedOffhandTag(char, tag)) return null;
  const label = tag === 'shield' ? 'Shield' : tag;
  return `Requires ${label} in Offhand`;
}

/** Attack power for a skill, adding Defense scaling when the skill has it. */
export function getSkillAttackPower(
  stats: Pick<CombatStats, 'attack' | 'defense'>,
  skill: { defScalingFactor?: number }
): number {
  return stats.attack + Math.max(0, skill.defScalingFactor ?? 0) * stats.defense;
}

/**
 * Picks the mobs a skill impact hits.
 * - Piercing: every living mob in the straight forward lane, nearest first.
 * - Target-capped (maxTargets): nearest living mobs in the front lane, up to the cap.
 * - No cap: every living mob inside the radius (radial pulse).
 */
export function selectSkillTargets(query: SkillTargetQuery): SkillTarget[] {
  const { skill, casterX, casterY, facing, targets } = query;
  const distTo = (t: SkillTarget) =>
    Math.hypot(t.x - casterX, t.y - casterY);
  const inRange = targets
    .filter((t) => !t.dead && distTo(t) <= skill.rangePx)
    .sort((a, b) => distTo(a) - distTo(b));

  if (skill.piercing) {
    return inRange
      .filter(
        (t) =>
          (t.x - casterX) * facing >= 0 &&
          Math.abs(t.y - casterY) <= SKILL_PIERCE_HALF_WIDTH_PX
      )
      .sort(
        (a, b) => Math.abs(a.x - casterX) - Math.abs(b.x - casterX)
      );
  }

  const cap = skill.maxTargets ?? 0;
  if (cap > 0) {
    return inRange
      .filter(
        (t) =>
          (t.x - casterX) * facing >= -16 &&
          Math.abs(t.y - casterY) <= SKILL_FRONT_HALF_WIDTH_PX
      )
      .slice(0, cap);
  }

  return inRange;
}
