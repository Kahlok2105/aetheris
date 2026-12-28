import { JOB_DEFINITIONS, SKILL_DEFINITIONS } from '../data/classes';
import type {
  AttributeStats,
  CharacterState,
  JobDefinition,
} from '../models/types';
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
  const skill = SKILL_DEFINITIONS[skillId];
  if (!skill) return { ok: false, reason: 'Unknown skill' };
  if (skill.classId !== char.classId) {
    return { ok: false, reason: 'Wrong class' };
  }
  if (char.jobTier < skill.requiredJobTier) {
    return { ok: false, reason: `Requires Job Tier ${skill.requiredJobTier}` };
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
      const prereq = SKILL_DEFINITIONS[skill.prerequisiteSkillId];
      return { ok: false, reason: `Requires ${prereq?.name ?? 'prerequisite'}` };
    }
  }
  if (skill.mutuallyExclusiveWith) {
    const otherRank = char.skillRanks[skill.mutuallyExclusiveWith] ?? 0;
    if (otherRank > 0) {
      const other = SKILL_DEFINITIONS[skill.mutuallyExclusiveWith];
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
): JobDefinition[] {
  return Object.values(JOB_DEFINITIONS).filter(
    (job) =>
      job.classId === char.classId &&
      job.parentJobId === char.jobId &&
      char.level >= job.requiredLevel
  );
}

export function advanceJob(char: CharacterState, targetJobId: string): boolean {
  const available = getAvailableJobAdvancements(char);
  const match = available.find((j) => j.id === targetJobId);
  if (!match) return false;
  char.jobId = match.id;
  char.jobTier = match.tier;
  char.unspentSkillPoints += 2;
  const stats = computeCharacterStats(char);
  char.hp = stats.maxHp;
  char.mp = stats.maxMp;
  return true;
}

export function resetFromTutorial(char: CharacterState): void {
  char.level = 1;
  char.xp = 0;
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
