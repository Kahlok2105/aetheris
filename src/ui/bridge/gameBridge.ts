import { CLASS_CONFIGS, JOB_DEFINITIONS, SKILL_DEFINITIONS } from '../../core/data/classes';
import { MAP_DEFINITIONS } from '../../core/data/maps';
import {
  M1_ACTIVE_EQUIP_SLOTS,
  type AccountState,
  type ActionResult,
  type AttributeStats,
  type CharacterState,
  type CombatStats,
  type EquipSlot,
  type SkillDefinition,
} from '../../core/models/types';
import type { GameStore } from '../../core/store/gameStore';
import {
  equipItemFromBag,
  sellBagItem,
  unequipSlotToBag,
} from '../../core/systems/inventory';
import { allocateAttribute } from '../../core/systems/progression';
import { computeCharacterStats, xpForNextLevel } from '../../core/systems/stats';
import type { PhaserAppHandle } from '../../game/PhaserGame';
import { sharedInput } from '../../game/input/InputManager';

export interface UiSnapshot {
  account: AccountState;
  character: CharacterState;
  stats: CombatStats;
  className: string;
  jobName: string;
  xpNeeded: number;
  mapName: string;
  hotbarSkills: SkillDefinition[];
  cooldowns: Record<string, number>;
}

export interface UiBridge {
  subscribe(listener: () => void): () => void;
  getSnapshot(): UiSnapshot;
  activateSkill(skillId: string): ActionResult;
  equipItem(uid: string): ActionResult;
  unequipSlot(slot: EquipSlot): ActionResult;
  sellItem(uid: string): ActionResult;
  allocateAttribute(stat: keyof AttributeStats, amount?: number): ActionResult;
  setTouchDirection(dir: 'left' | 'right' | 'up' | 'down', active: boolean): void;
  triggerJump(): void;
  setInputPaused(paused: boolean): void;
}

export function createGameBridge(
  store: GameStore,
  phaserHandle: PhaserAppHandle
): UiBridge {
  const getFallbackSkills = (char: CharacterState): SkillDefinition[] => {
    return Object.keys(char.skillRanks)
      .slice(0, 2)
      .map((id) => SKILL_DEFINITIONS[id])
      .filter((sk): sk is SkillDefinition => Boolean(sk));
  };

  return {
    subscribe(listener: () => void): () => void {
      return store.subscribe(listener);
    },

    getSnapshot(): UiSnapshot {
      const account = store.getState();
      const character = store.getActiveCharacter();
      const stats = computeCharacterStats(character);
      const job = JOB_DEFINITIONS[character.jobId];
      const classConfig = CLASS_CONFIGS[character.classId];
      const xpNeeded = xpForNextLevel(character.level);
      const worldScene = phaserHandle.getWorldScene();
      const mapName =
        worldScene?.getMapName() ||
        MAP_DEFINITIONS[character.currentMapId]?.name ||
        '';
      const hotbarSkills = worldScene
        ? worldScene.getHotbarSkills()
        : getFallbackSkills(character);
      const cooldowns = worldScene ? worldScene.getSkillCooldowns() : {};

      return {
        account,
        character,
        stats,
        className: classConfig?.name ?? character.classId,
        jobName: job?.name ?? character.jobId,
        xpNeeded,
        mapName,
        hotbarSkills,
        cooldowns,
      };
    },

    activateSkill(skillId: string): ActionResult {
      const worldScene = phaserHandle.getWorldScene();
      if (!worldScene) {
        return { ok: false, reason: 'World scene is still loading.' };
      }
      const char = store.getActiveCharacter();
      const sk = SKILL_DEFINITIONS[skillId];
      if (!sk) {
        return { ok: false, reason: 'Unknown skill.' };
      }
      const cd = worldScene.getSkillCooldowns()[skillId] ?? 0;
      if (cd > 0) {
        return { ok: false, reason: `${sk.name} is on cooldown (${cd.toFixed(1)}s).` };
      }
      if (char.mp < sk.mpCost) {
        return { ok: false, reason: `Not enough MP for ${sk.name} (${sk.mpCost} MP).` };
      }
      worldScene.triggerSkillById(skillId);
      return { ok: true };
    },

    equipItem(uid: string): ActionResult {
      const char = store.getActiveCharacter();
      const res = equipItemFromBag(char, uid, undefined, M1_ACTIVE_EQUIP_SLOTS);
      if (res.ok) store.notify();
      return res;
    },

    unequipSlot(slot: EquipSlot): ActionResult {
      const char = store.getActiveCharacter();
      const res = unequipSlotToBag(char, slot);
      if (res.ok) store.notify();
      return res;
    },

    sellItem(uid: string): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const goldEarned = sellBagItem(account, char, uid);
      if (goldEarned <= 0) {
        return { ok: false, reason: 'Could not sell item.' };
      }
      store.notify();
      return { ok: true };
    },

    allocateAttribute(stat: keyof AttributeStats, amount = 1): ActionResult {
      const char = store.getActiveCharacter();
      const ok = allocateAttribute(char, stat, amount);
      if (!ok) {
        return { ok: false, reason: 'No unspent attribute points available.' };
      }
      store.notify();
      return { ok: true };
    },

    setTouchDirection(dir: 'left' | 'right' | 'up' | 'down', active: boolean): void {
      sharedInput.setTouchDirection(dir, active);
    },

    triggerJump(): void {
      sharedInput.triggerTouchJump();
    },

    setInputPaused(paused: boolean): void {
      sharedInput.setInputLocked(paused);
    },
  };
}
