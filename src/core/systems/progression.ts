import { CLASS_TREE, type ClassTreeNode } from '../data/classes';
import { getSkillById } from '../data/skills';
import type { AttributeStats, CharacterState } from '../models/types';
import { getSkillRequirementReason } from './skillEffects';
import { computeCharacterStats, xpForNextLevel } from './stats';

export function grantCharacterXp(
  char: CharacterState,
  xpGain: number
): { levelsGained: number } {
  if (xpGain <= 0) return { levelsGained: 0 };
  char.xp += xpGain;
  let levelsGained = 0;

  while (char.xp >= xpForNextLevel(char.level)) {
    char.xp -= xpForNextLevel(char.level);
    char.level += 1;
    char.unspentAttrPoints += 4;
    char.unspentSkillPoints += 1;
    levelsGained += 1;
  }

  if (levelsGained > 0) {
    const stats = computeCharacterStats(char);
    char.hp = stats.maxHp;
    char.mp = stats.maxMp;
  }

  return { levelsGained };
}

export function allocateAttribute(
  char: CharacterState,
  stat: keyof AttributeStats,
  amount: number = 1
): boolean {
  if (amount <= 0 || char.unspentAttrPoints < amount) return false;
  char.attributes[stat] += amount;
  char.unspentAttrPoints -= amount;
  const stats = computeCharacterStats(char);
  char.hp = Math.min(char.hp, stats.maxHp);
  char.mp = Math.min(char.mp, stats.maxMp);
  return true;
}

export function canAllocateSkill(
  char: CharacterState,
  skillId: string
): { ok: boolean; reason?: string } {
  const skill = getSkillById(skillId);
  if (!skill) return { ok: false, reason: 'Unknown skill' };
  if (
    skill.classNodeId !== 'novice' &&
    skill.classNodeId !== char.classNodeId
  ) {
    return { ok: false, reason: 'Wrong class' };
  }
  const charTier = CLASS_TREE[char.classNodeId].tier;
  const requiredTier = CLASS_TREE[skill.classNodeId].tier;
  if (charTier < requiredTier) {
    return { ok: false, reason: `Requires Job Tier ${requiredTier}` };
  }
  const requirement = getSkillRequirementReason(
    char,
    'requiresOffhandTag' in skill ? skill : {}
  );
  if (requirement) {
    return { ok: false, reason: requirement };
  }
  if (char.unspentSkillPoints < 1) {
    return { ok: false, reason: 'No unspent skill points' };
  }
  const currentRank = char.skillRanks[skillId] ?? 0;
  if (currentRank >= skill.maxRank) {
    return { ok: false, reason: 'Max rank reached' };
  }
  if (skill.prerequisiteSkillId) {
    const prereqRank = char.skillRanks[skill.prerequisiteSkillId] ?? 0;
    if (prereqRank < 1) {
      const prereq = getSkillById(skill.prerequisiteSkillId);
      return { ok: false, reason: `Requires ${prereq?.name ?? 'prerequisite'}` };
    }
  }
  if (skill.mutuallyExclusiveWith) {
    const otherRank = char.skillRanks[skill.mutuallyExclusiveWith] ?? 0;
    if (otherRank > 0) {
      const other = getSkillById(skill.mutuallyExclusiveWith);
      return {
        ok: false,
        reason: `Locked by ${other?.name ?? 'competing branch'}`,
      };
    }
  }
  return { ok: true };
}

export function allocateSkillPoint(
  char: CharacterState,
  skillId: string
): boolean {
  const check = canAllocateSkill(char, skillId);
  if (!check.ok) return false;
  char.skillRanks[skillId] = (char.skillRanks[skillId] ?? 0) + 1;
  char.unspentSkillPoints -= 1;
  return true;
}

export function getAvailableJobAdvancements(
  char: CharacterState
): ClassTreeNode[] {
  return Object.values(CLASS_TREE).filter(
    (node) =>
      node.parentId === char.classNodeId &&
      char.level >= node.requiredLevel
  );
}

export function resetAllocatedAttributes(char: CharacterState): number {
  const refunded = Object.values(char.attributes).reduce((sum, v) => sum + v, 0);
  if (refunded <= 0) return 0;

  char.attributes = {
    strength: 0,
    agility: 0,
    luck: 0,
    vitality: 0,
    wisdom: 0,
  };
  char.unspentAttrPoints += refunded;

  const stats = computeCharacterStats(char);
  char.hp = Math.min(char.hp, stats.maxHp);
  char.mp = Math.min(char.mp, stats.maxMp);
  return refunded;
}

export function advanceJob(char: CharacterState, targetNodeId: string): boolean {
  const available = getAvailableJobAdvancements(char);
  const match = available.find((node) => node.id === targetNodeId);
  if (!match) return false;

  // First job advancement (Novice Tier 0 → Tier 1 at Level 10): refund all
  // spent attribute points so the player can reallocate for their new class.
  // Subsequent advancements (Tier 1 → 2 → 3) keep attribute allocations permanent.
  if (CLASS_TREE[char.classNodeId].tier === 0) {
    resetAllocatedAttributes(char);
  }

  char.classNodeId = match.id;
  char.unspentSkillPoints += 2;
  const stats = computeCharacterStats(char);
  char.hp = stats.maxHp;
  char.mp = stats.maxMp;
  return true;
}

export function resetFromTutorial(char: CharacterState): void {
  char.level = 1;
  char.xp = 0;
  char.classNodeId = 'novice';
  char.unspentAttrPoints = 0;
  char.unspentSkillPoints = 0;
  char.attributes = {
    strength: 0,
    agility: 0,
    luck: 0,
    vitality: 0,
    wisdom: 0,
  };
  delete char.skillRanks.tutorial_world_ender;

  const stats = computeCharacterStats(char);
  char.hp = stats.maxHp;
  char.mp = stats.maxMp;
}
