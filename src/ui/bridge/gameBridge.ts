import { CLASS_TREE } from '../../core/data/classes';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import { MAP_DEFINITIONS } from '../../core/data/maps';
import { getActiveSkillById } from '../../core/data/skills';
import {
  type AccountState,
  type ActionResult,
  type AttributeStats,
  type CharacterState,
  type ClassNodeId,
  type CombatStats,
  type EquipSlot,
  type ItemDefinition,
  type SkillDefinition,
} from '../../core/models/types';
import {
  createInitialAccount,
  type GameStore,
} from '../../core/store/gameStore';
import { saveAccountToStorage } from '../../platform/storage';
import {
  buyShopItem,
  consumeHotbarPotion,
  ensureCharacterHotbar,
  equipConsumableToHotbar,
  dropBagItem,
  equipItemFromBag,
  equipSkillToHotbar,
  getBagItemCountByDefId,
  sellBagItem,
  transferBagItemToBank,
  unequipSlotToBag,
  withdrawBankItemToBag,
} from '../../core/systems/inventory';
import {
  allocateAttribute,
  allocateSkillPoint,
  canAllocateSkill,
} from '../../core/systems/progression';
import { getSkillRequirementReason } from '../../core/systems/skillEffects';
import {
  acceptQuest,
  recordItemPurchase,
  turnInQuest,
} from '../../core/systems/quests';
import {
  computeAttributeBreakdown,
  computeCharacterStats,
  getAttributeRoleLabel,
  xpForNextLevel,
  type AttributeBreakdown,
} from '../../core/systems/stats';
import type { PhaserAppHandle } from '../../game/PhaserGame';
import { sharedInput } from '../../game/input/InputManager';

export interface MinimapSnapshot {
  mapId: string;
  mapName: string;
  isSafeZone: boolean;
  width: number;
  height: number;
  platforms: Array<{ x: number; y: number; width: number; oneWay: boolean }>;
  ladders: Array<{ x: number; topY: number; bottomY: number }>;
  portals: Array<{ x: number; y: number; label: string }>;
  npcs: Array<{ x: number; y: number; name: string }>;
  player: { x: number; y: number };
  monsters: Array<{ x: number; y: number; isBoss?: boolean }>;
}

export type ResolvedHotbarSlot =
  | { kind: 'skill'; skill: SkillDefinition }
  | { kind: 'consumable'; def: ItemDefinition; count: number }
  | null;

export interface UiSnapshot {
  account: AccountState;
  character: CharacterState;
  stats: CombatStats;
  attributeBreakdown?: AttributeBreakdown;
  attributeRoles?: Partial<Record<keyof AttributeStats, string>>;
  className: string;
  xpNeeded: number;
  mapName: string;
  hotbarSkills: SkillDefinition[];
  hotbarEntries?: ResolvedHotbarSlot[];
  cooldowns: Record<string, number>;
}

export interface UiBridge {
  subscribe(listener: () => void): () => void;
  getSnapshot(): UiSnapshot;
  getMinimapState(): MinimapSnapshot | null;
  activateSkill(skillId: string): ActionResult;
  activateHotbarSlot?(slotIndex: number): ActionResult;
  equipItem(uid: string): ActionResult;
  equipPotionToHotbar?(uid: string, slotIndex: number): ActionResult;
  equipSkillToHotbar?(skillId: string, slotIndex: number): ActionResult;
  unequipSlot(slot: EquipSlot): ActionResult;
  sellItem(uid: string, quantity?: number): ActionResult;
  dropItem?(uid: string): ActionResult;
  depositToBank?(uid: string): ActionResult;
  withdrawFromBank?(uid: string): ActionResult;
  buyItem?(defId: string, quantity?: number): ActionResult;
  acceptQuest?(questId: string): ActionResult;
  turnInQuest?(questId: string, targetClassNodeId?: ClassNodeId): ActionResult;
  onNpcInteract?(handler: (npcId: string) => void): () => void;
  allocateAttribute(stat: keyof AttributeStats, amount?: number): ActionResult;
  allocateSkillPoint?(skillId: string): ActionResult;
  resetProfile(): ActionResult;
  setTouchDirection(dir: 'left' | 'right' | 'up' | 'down', active: boolean): void;
  triggerJump(): void;
  setInputPaused(paused: boolean): void;
}

export function createGameBridge(
  store: GameStore,
  phaserHandle: PhaserAppHandle
): UiBridge {
  const npcHandlers = new Set<(npcId: string) => void>();
  const ensureSceneNpcHook = () => {
    const worldScene = phaserHandle.getWorldScene();
    if (worldScene) {
      worldScene.setNpcInteractHandler((npcId) => {
        for (const h of npcHandlers) h(npcId);
      });
    }
  };

  const getFallbackSkills = (char: CharacterState): SkillDefinition[] => {
    return Object.keys(char.skillRanks)
      .slice(0, 3)
      .map((id) => getActiveSkillById(id))
      .filter((sk): sk is NonNullable<typeof sk> => Boolean(sk));
  };

  const resolveHotbarEntries = (char: CharacterState): ResolvedHotbarSlot[] => {
    const raw = ensureCharacterHotbar(char);
    return raw.map((entry) => {
      if (!entry) return null;
      if (entry.kind === 'skill') {
        const sk = getActiveSkillById(entry.id);
        return sk ? { kind: 'skill', skill: sk } : null;
      }
      const def = ITEM_DEFINITIONS[entry.defId];
      if (!def) return null;
      return {
        kind: 'consumable',
        def,
        count: getBagItemCountByDefId(char, entry.defId),
      };
    });
  };

  return {
    subscribe(listener: () => void): () => void {
      return store.subscribe(listener);
    },

    onNpcInteract(handler: (npcId: string) => void): () => void {
      npcHandlers.add(handler);
      ensureSceneNpcHook();
      return () => npcHandlers.delete(handler);
    },

    getSnapshot(): UiSnapshot {
      ensureSceneNpcHook();
      const account = store.getState();
      const character = store.getActiveCharacter();
      const stats = computeCharacterStats(character);
      const attributeBreakdown = computeAttributeBreakdown(character);
      const attributeRoles: Partial<Record<keyof AttributeStats, string>> = {};
      for (const k of ['strength', 'agility', 'luck', 'vitality', 'wisdom'] as const) {
        const role = getAttributeRoleLabel(character.classNodeId, k);
        if (role) attributeRoles[k] = role;
      }
      const classNode = CLASS_TREE[character.classNodeId];
      const xpNeeded = xpForNextLevel(character.level);
      const worldScene = phaserHandle.getWorldScene();
      const mapName =
        worldScene?.getMapName() ||
        MAP_DEFINITIONS[character.currentMapId]?.name ||
        '';
      const hotbarSkills = worldScene
        ? worldScene.getHotbarSkills()
        : getFallbackSkills(character);
      const hotbarEntries = resolveHotbarEntries(character);
      const cooldowns = worldScene ? worldScene.getSkillCooldowns() : {};

      return {
        account,
        character,
        stats,
        attributeBreakdown,
        attributeRoles,
        className: classNode.name,
        xpNeeded,
        mapName,
        hotbarSkills,
        hotbarEntries,
        cooldowns,
      };
    },

    getMinimapState(): MinimapSnapshot | null {
      const worldScene = phaserHandle.getWorldScene();
      const live = worldScene?.getMinimapState();
      if (live) {
        return live;
      }

      const char = store.getActiveCharacter();
      const map = MAP_DEFINITIONS[char.currentMapId];
      if (!map) {
        return null;
      }

      return {
        mapId: map.id,
        mapName: map.name,
        isSafeZone: map.isSafeZone,
        width: map.width,
        height: map.height,
        platforms: map.platforms.map((p) => ({
          x: p.x,
          y: p.y,
          width: p.width,
          oneWay: p.oneWay,
        })),
        ladders: map.ladders.map((l) => ({
          x: l.x,
          topY: l.topY,
          bottomY: l.bottomY,
        })),
        portals: map.portals.map((p) => ({
          x: p.x,
          y: p.y,
          label: p.label,
        })),
        npcs: (map.npcs ?? []).map((n) => ({
          x: n.x,
          y: n.y,
          name: n.name,
        })),
        player: {
          x: map.defaultSpawn.x,
          y: map.defaultSpawn.y,
        },
        monsters: [],
      };
    },

    activateSkill(skillId: string): ActionResult {
      const worldScene = phaserHandle.getWorldScene();
      if (!worldScene) {
        return { ok: false, reason: 'World scene is still loading.' };
      }
      const char = store.getActiveCharacter();
      const sk = getActiveSkillById(skillId);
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
      const requirement = getSkillRequirementReason(char, sk);
      if (requirement) {
        return { ok: false, reason: `${sk.name} ${requirement.toLowerCase()}.` };
      }
      worldScene.triggerSkillById(skillId);
      return { ok: true };
    },

    activateHotbarSlot(slotIndex: number): ActionResult {
      const worldScene = phaserHandle.getWorldScene();
      if (worldScene) {
        return worldScene.activateHotbarSlot(slotIndex);
      }
      const char = store.getActiveCharacter();
      const entry = ensureCharacterHotbar(char)[slotIndex];
      if (!entry) return { ok: false, reason: 'Hotbar slot is empty.' };
      if (entry.kind === 'skill') {
        return { ok: false, reason: 'World scene is still loading.' };
      }
      const res = consumeHotbarPotion(char, entry.defId);
      if (res.ok) store.notify();
      return res;
    },

    equipItem(uid: string): ActionResult {
      const char = store.getActiveCharacter();
      const res = equipItemFromBag(char, uid);
      if (res.ok) store.notify();
      return res;
    },

    equipPotionToHotbar(uid: string, slotIndex: number): ActionResult {
      const char = store.getActiveCharacter();
      const res = equipConsumableToHotbar(char, uid, slotIndex);
      if (res.ok) store.notify();
      return res;
    },

    equipSkillToHotbar(skillId: string, slotIndex: number): ActionResult {
      const char = store.getActiveCharacter();
      const res = equipSkillToHotbar(char, skillId, slotIndex);
      if (res.ok) store.notify();
      return res;
    },

    unequipSlot(slot: EquipSlot): ActionResult {
      const char = store.getActiveCharacter();
      const res = unequipSlotToBag(char, slot);
      if (res.ok) store.notify();
      return res;
    },

    sellItem(uid: string, quantity = 1): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const goldEarned = sellBagItem(account, char, uid, quantity);
      if (goldEarned <= 0) {
        return { ok: false, reason: 'Could not sell item.' };
      }
      store.notify();
      return { ok: true };
    },

    dropItem(uid: string): ActionResult {
      const char = store.getActiveCharacter();
      const res = dropBagItem(char, uid);
      if (res.ok) store.notify();
      return res;
    },

    depositToBank(uid: string): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const res = transferBagItemToBank(account, char, uid);
      if (res.ok) store.notify();
      return res;
    },

    withdrawFromBank(uid: string): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const res = withdrawBankItemToBag(account, char, uid);
      if (res.ok) store.notify();
      return res;
    },

    buyItem(defId: string, quantity = 1): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const res = buyShopItem(account, char, defId, quantity);
      if (res.ok) {
        recordItemPurchase(char, defId, quantity);
        store.notify();
      }
      return res;
    },

    acceptQuest(questId: string): ActionResult {
      const char = store.getActiveCharacter();
      const res = acceptQuest(char, questId);
      if (res.ok) store.notify();
      return res;
    },

    turnInQuest(questId: string, targetClassNodeId?: ClassNodeId): ActionResult {
      const account = store.getState();
      const char = store.getActiveCharacter();
      const res = turnInQuest(account, char, questId, targetClassNodeId);
      if (res.ok) store.notify();
      return res;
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

    allocateSkillPoint(skillId: string): ActionResult {
      const char = store.getActiveCharacter();
      const check = canAllocateSkill(char, skillId);
      if (!check.ok) {
        return { ok: false, reason: check.reason ?? 'Cannot allocate skill point.' };
      }
      allocateSkillPoint(char, skillId);
      store.notify();
      return { ok: true };
    },

    resetProfile(): ActionResult {
      const fresh = createInitialAccount();
      store.replaceState(fresh);
      saveAccountToStorage(store);
      const worldScene = phaserHandle.getWorldScene();
      worldScene?.loadMap(fresh.characters[0].currentMapId);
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
