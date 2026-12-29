import { QUEST_CHAIN_ORDER, QUEST_DEFINITIONS } from '../data/quests';
import type {
  AccountState,
  ActionResult,
  CharacterState,
  ClassNodeId,
  QuestDefinition,
  QuestObjectiveType,
} from '../models/types';
import { addItemToBag, createItemInstance } from './inventory';
import {
  advanceJob,
  getAvailableJobAdvancements,
  grantCharacterXp,
} from './progression';

function ensureQuestProgress(char: CharacterState) {
  if (!char.questProgress) {
    char.questProgress = {};
  }
  return char.questProgress;
}

export function isQuestPrerequisitesMet(
  char: CharacterState,
  questId: string
): boolean {
  const def = QUEST_DEFINITIONS[questId];
  if (!def) return false;
  if (def.requiredLevel && char.level < def.requiredLevel) return false;
  if (def.requiredClassNodeId && char.classNodeId !== def.requiredClassNodeId) {
    return false;
  }
  const prereqId =
    def.prerequisiteQuestId === undefined
      ? QUEST_CHAIN_ORDER[QUEST_CHAIN_ORDER.indexOf(questId) - 1]
      : def.prerequisiteQuestId;
  if (!prereqId) return true;
  return ensureQuestProgress(char)[prereqId]?.status === 'completed';
}

export function isQuestComplete(
  char: CharacterState,
  questId: string
): boolean {
  const def = QUEST_DEFINITIONS[questId];
  if (!def) return false;
  const entry = char.questProgress?.[questId];
  if (!entry || entry.status !== 'active') return false;
  return def.objectives.every(
    (obj) => (entry.counts[obj.id] ?? 0) >= obj.requiredCount
  );
}

export function getAvailableQuestsForNpc(
  char: CharacterState,
  npcId: string
): QuestDefinition[] {
  const progress = ensureQuestProgress(char);
  return QUEST_CHAIN_ORDER.map((id) => QUEST_DEFINITIONS[id])
    .filter((q): q is QuestDefinition => Boolean(q))
    .filter(
      (q) =>
        q.giverNpcId === npcId &&
        !progress[q.id] &&
        isQuestPrerequisitesMet(char, q.id)
    );
}

export function getActiveQuests(char: CharacterState): QuestDefinition[] {
  const progress = ensureQuestProgress(char);
  return QUEST_CHAIN_ORDER.map((id) => QUEST_DEFINITIONS[id])
    .filter((q): q is QuestDefinition => Boolean(q))
    .filter((q) => progress[q.id]?.status === 'active');
}

export function getTurnInQuestsForNpc(
  char: CharacterState,
  npcId: string
): QuestDefinition[] {
  return getActiveQuests(char).filter(
    (q) => q.turnInNpcId === npcId && isQuestComplete(char, q.id)
  );
}

export function acceptQuest(
  char: CharacterState,
  questId: string
): ActionResult {
  const def = QUEST_DEFINITIONS[questId];
  if (!def) return { ok: false, reason: 'Unknown quest.' };
  const progress = ensureQuestProgress(char);
  if (progress[questId]) {
    return { ok: false, reason: 'Quest already accepted or completed.' };
  }
  if (!isQuestPrerequisitesMet(char, questId)) {
    return { ok: false, reason: 'Complete the previous quest first.' };
  }
  const counts: Record<string, number> = {};
  for (const obj of def.objectives) {
    counts[obj.id] = 0;
  }
  progress[questId] = { status: 'active', counts };
  return { ok: true };
}

function recordObjectiveProgress(
  char: CharacterState,
  type: QuestObjectiveType,
  targetId: string,
  amount: number = 1
): string[] {
  const updatedTitles: string[] = [];
  const progress = ensureQuestProgress(char);

  for (const quest of getActiveQuests(char)) {
    const entry = progress[quest.id];
    if (!entry) continue;
    let changed = false;
    for (const obj of quest.objectives) {
      if (obj.type === type && obj.targetId === targetId) {
        const curr = entry.counts[obj.id] ?? 0;
        if (curr < obj.requiredCount) {
          entry.counts[obj.id] = Math.min(obj.requiredCount, curr + amount);
          changed = true;
        }
      }
    }
    if (changed) {
      updatedTitles.push(quest.title);
    }
  }
  return updatedTitles;
}

export function recordNpcTalk(char: CharacterState, npcId: string): string[] {
  return recordObjectiveProgress(char, 'talk_npc', npcId, 1);
}

export function recordItemPurchase(
  char: CharacterState,
  itemId: string,
  quantity: number = 1
): string[] {
  return recordObjectiveProgress(char, 'buy_item', itemId, quantity);
}

export function recordMonsterKill(
  char: CharacterState,
  monsterId: string
): string[] {
  return recordObjectiveProgress(char, 'kill_monster', monsterId, 1);
}

export function turnInQuest(
  account: AccountState,
  char: CharacterState,
  questId: string,
  targetClassNodeId?: ClassNodeId
): ActionResult {
  const def = QUEST_DEFINITIONS[questId];
  if (!def) return { ok: false, reason: 'Unknown quest.' };
  if (!isQuestComplete(char, questId)) {
    return { ok: false, reason: 'Quest objectives are not complete yet.' };
  }

  let advanceTargetId: ClassNodeId | null = null;
  if (def.advanceJobOnTurnIn) {
    const options = getAvailableJobAdvancements(char);
    const match = options.find((node) => node.id === targetClassNodeId);
    if (!match) {
      return { ok: false, reason: 'Choose Warrior, Scout, or Mage to advance.' };
    }
    advanceTargetId = match.id;
  }

  const progress = ensureQuestProgress(char);
  progress[questId].status = 'completed';

  account.gold += def.rewards.gold;
  grantCharacterXp(char, def.rewards.xp);
  if (def.rewards.itemIds) {
    for (const itemId of def.rewards.itemIds) {
      addItemToBag(char, createItemInstance(itemId));
    }
  }
  if (advanceTargetId) {
    advanceJob(char, advanceTargetId);
  }
  return { ok: true };
}
