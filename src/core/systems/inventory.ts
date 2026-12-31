import { isNodeInBranch } from '../data/classes';
import { ITEM_DEFINITIONS } from '../data/items';
import {
  getActiveSkillById,
  getSkillById,
  getSkillsForClassNode,
} from '../data/skills';
import type {
  AccountState,
  ActionResult,
  CharacterState,
  EquipSlot,
  HotbarEntry,
  IInventoryService,
  ItemInstance,
} from '../models/types';
import { computeCharacterStats } from './stats';

let uidCounter = 1;

export const HOTBAR_SIZE = 8;
export const BAG_SLOT_CAPACITY = 40;
export const BANK_SLOT_CAPACITY = 80;
export const MAX_STACK_SIZE = 1000;

/** Equipment stays unique; materials, consumables and scrolls stack. */
export function isStackableDefId(defId: string): boolean {
  const def = ITEM_DEFINITIONS[defId];
  return Boolean(def && def.category !== 'equipment');
}

export function createItemInstance(
  defId: string,
  nowMs: number = Date.now(),
  quantity: number = 1
): ItemInstance {
  const def = ITEM_DEFINITIONS[defId];
  if (!def) {
    throw new Error(`Unknown item definition: ${defId}`);
  }
  const inst: ItemInstance = {
    uid: `itm_${nowMs.toString(36)}_${(uidCounter++).toString(36)}`,
    defId,
    tradable: def.tradable,
    updatedAtMs: nowMs,
  };
  if (isStackableDefId(defId)) {
    inst.quantity = Math.max(1, quantity);
  }
  return inst;
}

/**
 * Adds an item to a bag or bank list. Stackable items merge into existing
 * stacks up to MAX_STACK_SIZE, then spill into new stacks. Equipment always
 * takes its own slot. Returns false when the list has no room for the whole item.
 */
export function addItemToStackList(
  list: ItemInstance[],
  item: ItemInstance,
  capacity: number
): boolean {
  const def = ITEM_DEFINITIONS[item.defId];
  if (!def || def.category === 'equipment') {
    if (list.length >= capacity) return false;
    list.push(item);
    return true;
  }

  const totalQty = Math.max(1, item.quantity ?? 1);
  let roomInExisting = 0;
  for (const entry of list) {
    if (entry.defId !== item.defId || entry.tradable !== item.tradable) continue;
    roomInExisting += Math.max(0, MAX_STACK_SIZE - getItemQuantity(entry));
  }
  const overflow = Math.max(0, totalQty - roomInExisting);
  const newStacks = Math.ceil(overflow / MAX_STACK_SIZE);
  if (list.length + newStacks > capacity) return false;

  let remaining = totalQty;
  for (const entry of list) {
    if (remaining <= 0) break;
    if (entry.defId !== item.defId || entry.tradable !== item.tradable) continue;
    const room = Math.max(0, MAX_STACK_SIZE - getItemQuantity(entry));
    if (room <= 0) continue;
    const moved = Math.min(room, remaining);
    entry.quantity = getItemQuantity(entry) + moved;
    entry.updatedAtMs = item.updatedAtMs;
    remaining -= moved;
  }

  let first = true;
  while (remaining > 0) {
    const chunk = Math.min(MAX_STACK_SIZE, remaining);
    if (first) {
      item.quantity = chunk;
      list.push(item);
      first = false;
    } else {
      const extra = createItemInstance(item.defId, item.updatedAtMs, chunk);
      extra.tradable = item.tradable;
      list.push(extra);
    }
    remaining -= chunk;
  }
  return true;
}

/** Merges legacy or duplicated non-equipment stacks and clamps stack sizes. */
export function normalizeStackableItems(items: ItemInstance[]): ItemInstance[] {
  const result: ItemInstance[] = [];
  for (const item of items) {
    if (!item || typeof item.defId !== 'string') continue;
    const def = ITEM_DEFINITIONS[item.defId];
    if (!def || def.category === 'equipment') {
      delete item.quantity;
      result.push(item);
      continue;
    }
    let remaining = Math.max(1, Math.round(item.quantity ?? 1));
    const existing = result.find(
      (entry) =>
        entry.defId === item.defId &&
        entry.tradable === item.tradable &&
        getItemQuantity(entry) < MAX_STACK_SIZE
    );
    if (existing) {
      const moved = Math.min(MAX_STACK_SIZE - getItemQuantity(existing), remaining);
      existing.quantity = getItemQuantity(existing) + moved;
      existing.updatedAtMs = Math.max(existing.updatedAtMs, item.updatedAtMs);
      remaining -= moved;
    }
    if (remaining <= 0) continue;
    const stack = item;
    stack.quantity = Math.min(MAX_STACK_SIZE, remaining);
    result.push(stack);
  }
  return result;
}

export function getItemQuantity(item: ItemInstance): number {
  return item.quantity ?? 1;
}

export function getBagItemCountByDefId(char: CharacterState, defId: string): number {
  let total = 0;
  for (const item of char.bag) {
    if (item.defId === defId) {
      total += getItemQuantity(item);
    }
  }
  return total;
}

export function addItemToBag(char: CharacterState, item: ItemInstance): boolean {
  return addItemToStackList(char.bag, item, BAG_SLOT_CAPACITY);
}

export function equipItemFromBag(
  char: CharacterState,
  itemUid: string,
  preferredRingSlot?: 'ring1' | 'ring2',
  allowedSlots?: readonly EquipSlot[]
): ActionResult {
  const idx = char.bag.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, reason: 'Item not in bag' };

  const item = char.bag[idx];
  const def = ITEM_DEFINITIONS[item.defId];
  if (!def || def.category !== 'equipment' || !def.slot) {
    return { ok: false, reason: 'Item is not equippable' };
  }
  if (def.requiredLevel && char.level < def.requiredLevel) {
    return { ok: false, reason: `Requires Level ${def.requiredLevel}` };
  }
  if (
    def.requiredClass &&
    char.classNodeId !== 'novice' &&
    !def.requiredClass.some((nodeId) =>
      isNodeInBranch(char.classNodeId, nodeId)
    )
  ) {
    return { ok: false, reason: 'Wrong class for this item' };
  }

  let targetSlot: EquipSlot = def.slot;
  if (targetSlot === 'ring1' || targetSlot === 'ring2') {
    if (preferredRingSlot) {
      targetSlot = preferredRingSlot;
    } else if (!char.equipment.ring1) {
      targetSlot = 'ring1';
    } else if (!char.equipment.ring2) {
      targetSlot = 'ring2';
    } else {
      targetSlot = 'ring1';
    }
  }

  if (allowedSlots && !allowedSlots.includes(targetSlot)) {
    return { ok: false, reason: `Slot "${targetSlot}" is not unlocked in M1` };
  }

  const equippedWeaponDef = char.equipment.weapon
    ? ITEM_DEFINITIONS[char.equipment.weapon.defId]
    : undefined;
  if (targetSlot === 'offhand' && equippedWeaponDef?.twoHanded === true) {
    return { ok: false, reason: 'Two-handed weapon equipped' };
  }

  const previous = char.equipment[targetSlot];
  char.bag.splice(idx, 1);
  if (previous) {
    char.bag.push(previous);
  }
  item.updatedAtMs = Date.now();
  char.equipment[targetSlot] = item;

  // Equipping a two-handed weapon moves the offhand item back to the bag.
  if (targetSlot === 'weapon' && def.twoHanded === true) {
    const offhand = char.equipment.offhand;
    if (offhand) {
      delete char.equipment.offhand;
      offhand.updatedAtMs = Date.now();
      char.bag.push(offhand);
    }
  }
  return { ok: true };
}

export function unequipSlotToBag(
  char: CharacterState,
  slot: EquipSlot
): ActionResult {
  const equipped = char.equipment[slot];
  if (!equipped) return { ok: false, reason: 'Slot is empty' };
  if (char.bag.length >= BAG_SLOT_CAPACITY) {
    return { ok: false, reason: 'Bag is full' };
  }
  delete char.equipment[slot];
  equipped.updatedAtMs = Date.now();
  char.bag.push(equipped);
  return { ok: true };
}

export function transferBagItemToBank(
  account: AccountState,
  char: CharacterState,
  itemUid: string
): ActionResult {
  const idx = char.bag.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, reason: 'Item not found in bag' };

  const item = char.bag[idx];
  if (!item.tradable) {
    return { ok: false, reason: 'Item is untradable and cannot enter the Account Bank' };
  }

  const deposited: ItemInstance = { ...item, updatedAtMs: Date.now() };
  if (!addItemToStackList(account.bankItems, deposited, BANK_SLOT_CAPACITY)) {
    return { ok: false, reason: 'Account Bank is full' };
  }
  char.bag.splice(idx, 1);
  return { ok: true };
}

export function withdrawBankItemToBag(
  account: AccountState,
  char: CharacterState,
  itemUid: string
): ActionResult {
  const idx = account.bankItems.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, reason: 'Item not found in Account Bank' };

  const source = account.bankItems[idx];
  const withdrawn: ItemInstance = { ...source, updatedAtMs: Date.now() };
  if (!addItemToStackList(char.bag, withdrawn, BAG_SLOT_CAPACITY)) {
    return { ok: false, reason: 'Character bag is full' };
  }
  account.bankItems.splice(idx, 1);
  return { ok: true };
}

export function dropBagItem(
  char: CharacterState,
  itemUid: string
): ActionResult {
  const idx = char.bag.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, reason: 'Item not found in bag.' };
  const item = char.bag[idx];
  if (isStackableDefId(item.defId)) {
    const qty = getItemQuantity(item);
    if (qty > 1) {
      item.quantity = qty - 1;
      item.updatedAtMs = Date.now();
      return { ok: true };
    }
  }
  char.bag.splice(idx, 1);
  return { ok: true };
}

export function sellBagItem(
  account: AccountState,
  char: CharacterState,
  itemUid: string,
  quantity: number = 1
): number {
  const idx = char.bag.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return 0;
  const item = char.bag[idx];
  const currentQty = getItemQuantity(item);
  const sellQty = Math.max(1, Math.min(quantity, currentQty));
  const def = ITEM_DEFINITIONS[item.defId];
  const unitValue = def?.sellValue ?? 1;
  const totalValue = unitValue * sellQty;

  if (currentQty > sellQty) {
    item.quantity = currentQty - sellQty;
    item.updatedAtMs = Date.now();
  } else {
    char.bag.splice(idx, 1);
  }
  account.gold += totalValue;
  return totalValue;
}

export function buyShopItem(
  account: AccountState,
  char: CharacterState,
  defId: string,
  quantity: number = 1
): ActionResult {
  const def = ITEM_DEFINITIONS[defId];
  if (!def) return { ok: false, reason: 'Unknown item.' };
  const unitPrice = def.buyValue ?? def.sellValue * 2;
  const qty = Math.max(1, quantity);
  const totalCost = unitPrice * qty;
  if (account.gold < totalCost) {
    return { ok: false, reason: `Not enough gold (need ${totalCost}g).` };
  }

  if (def.category !== 'equipment') {
    const inst = createItemInstance(defId, Date.now(), qty);
    if (!addItemToBag(char, inst)) {
      return { ok: false, reason: 'Character bag is full.' };
    }
  } else {
    if (char.bag.length + qty > BAG_SLOT_CAPACITY) {
      return { ok: false, reason: 'Character bag is full.' };
    }
    for (let i = 0; i < qty; i++) {
      addItemToBag(char, createItemInstance(defId));
    }
  }

  account.gold -= totalCost;
  return { ok: true };
}

export function getDefaultHotbar(char: CharacterState): HotbarEntry[] {
  const slots: HotbarEntry[] = Array.from({ length: HOTBAR_SIZE }, () => null);
  const classSkills = getSkillsForClassNode(char.classNodeId)
    .filter((s) => s.kind !== 'passive' && (char.skillRanks[s.id] ?? 0) > 0)
    .slice(0, 2);

  classSkills.forEach((sk, i) => {
    slots[i] = { kind: 'skill', id: sk.id };
  });
  if ((char.skillRanks.tutorial_world_ender ?? 0) > 0) {
    slots[classSkills.length] = { kind: 'skill', id: 'tutorial_world_ender' };
  }
  return slots;
}

export function ensureCharacterHotbar(char: CharacterState): HotbarEntry[] {
  if (!char.hotbar || char.hotbar.length !== HOTBAR_SIZE) {
    char.hotbar = getDefaultHotbar(char);
  }
  // Keep tutorial_world_ender synced out when removed after leaving Tutorial Meadow
  if ((char.skillRanks.tutorial_world_ender ?? 0) <= 0) {
    for (let i = 0; i < char.hotbar.length; i++) {
      const entry = char.hotbar[i];
      if (entry?.kind === 'skill' && entry.id === 'tutorial_world_ender') {
        char.hotbar[i] = null;
      }
    }
  }
  return char.hotbar;
}

export function equipSkillToHotbar(
  char: CharacterState,
  skillId: string,
  slotIndex: number
): ActionResult {
  if (slotIndex < 0 || slotIndex >= HOTBAR_SIZE) {
    return { ok: false, reason: 'Invalid hotbar slot.' };
  }
  const anySkill = getSkillById(skillId);
  if (!anySkill) {
    return { ok: false, reason: 'Unknown skill.' };
  }
  if (anySkill.kind === 'passive') {
    return {
      ok: false,
      reason: 'Passive skills cannot be assigned to the hotbar.',
    };
  }
  const activeSkill = getActiveSkillById(skillId);
  if (!activeSkill) {
    return { ok: false, reason: 'Unknown active skill.' };
  }
  if ((char.skillRanks[skillId] ?? 0) <= 0) {
    return { ok: false, reason: `Learn ${activeSkill.name} before assigning it.` };
  }
  const hotbar = ensureCharacterHotbar(char);
  hotbar[slotIndex] = { kind: 'skill', id: skillId };
  return { ok: true };
}

export function equipConsumableToHotbar(
  char: CharacterState,
  itemUid: string,
  slotIndex: number
): ActionResult {
  if (slotIndex < 0 || slotIndex >= HOTBAR_SIZE) {
    return { ok: false, reason: 'Invalid hotbar slot.' };
  }
  const item = char.bag.find((i) => i.uid === itemUid);
  if (!item) return { ok: false, reason: 'Item not found in bag.' };
  const def = ITEM_DEFINITIONS[item.defId];
  if (!def || def.category !== 'consumable' || def.consumableSubtype !== 'potion') {
    return { ok: false, reason: 'Only potions can be equipped to the hotbar.' };
  }
  const hotbar = ensureCharacterHotbar(char);
  hotbar[slotIndex] = { kind: 'consumable', defId: item.defId };
  return { ok: true };
}

export function consumeHotbarPotion(
  char: CharacterState,
  defId: string
): ActionResult {
  const def = ITEM_DEFINITIONS[defId];
  if (!def || def.category !== 'consumable' || def.consumableSubtype !== 'potion') {
    return { ok: false, reason: 'Item is not a usable potion.' };
  }
  const idx = char.bag.findIndex((i) => i.defId === defId);
  if (idx === -1) {
    return { ok: false, reason: `Out of ${def.name}.` };
  }

  const stats = computeCharacterStats(char);
  const hpGain = def.restoreEffect?.hp ?? 0;
  const mpGain = def.restoreEffect?.mp ?? 0;
  if (hpGain > 0 && mpGain === 0 && char.hp >= stats.maxHp) {
    return { ok: false, reason: 'HP is already full.' };
  }
  if (mpGain > 0 && hpGain === 0 && char.mp >= stats.maxMp) {
    return { ok: false, reason: 'MP is already full.' };
  }

  char.hp = Math.min(stats.maxHp, char.hp + hpGain);
  char.mp = Math.min(stats.maxMp, char.mp + mpGain);

  const item = char.bag[idx];
  const qty = getItemQuantity(item);
  if (qty > 1) {
    item.quantity = qty - 1;
    item.updatedAtMs = Date.now();
  } else {
    char.bag.splice(idx, 1);
  }
  return { ok: true };
}

export class LocalInventoryService implements IInventoryService {
  equip(
    char: CharacterState,
    itemUid: string,
    allowedSlots?: readonly EquipSlot[]
  ): ActionResult {
    return equipItemFromBag(char, itemUid, undefined, allowedSlots);
  }

  unequip(char: CharacterState, slot: EquipSlot): ActionResult {
    return unequipSlotToBag(char, slot);
  }

  depositToBank(
    account: AccountState,
    char: CharacterState,
    itemUid: string
  ): ActionResult {
    return transferBagItemToBank(account, char, itemUid);
  }

  withdrawFromBank(
    account: AccountState,
    char: CharacterState,
    itemUid: string
  ): ActionResult {
    return withdrawBankItemToBag(account, char, itemUid);
  }
}
