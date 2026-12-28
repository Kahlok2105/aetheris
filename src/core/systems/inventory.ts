import { ITEM_DEFINITIONS } from '../data/items';
import type {
  AccountState,
  ActionResult,
  CharacterState,
  EquipSlot,
  IInventoryService,
  ItemInstance,
} from '../models/types';

let uidCounter = 1;

export function createItemInstance(defId: string, nowMs: number = Date.now()): ItemInstance {
  const def = ITEM_DEFINITIONS[defId];
  if (!def) {
    throw new Error(`Unknown item definition: ${defId}`);
  }
  return {
    uid: `itm_${nowMs.toString(36)}_${(uidCounter++).toString(36)}`,
    defId,
    tradable: def.tradable,
    updatedAtMs: nowMs,
  };
}

export function addItemToBag(char: CharacterState, item: ItemInstance): boolean {
  if (char.bag.length >= 40) return false;
  char.bag.push(item);
  return true;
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
  if (def.requiredClass && !def.requiredClass.includes(char.classId)) {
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

  const previous = char.equipment[targetSlot];
  char.bag.splice(idx, 1);
  if (previous) {
    char.bag.push(previous);
  }
  item.updatedAtMs = Date.now();
  char.equipment[targetSlot] = item;
  return { ok: true };
}

export function unequipSlotToBag(
  char: CharacterState,
  slot: EquipSlot
): ActionResult {
  const equipped = char.equipment[slot];
  if (!equipped) return { ok: false, reason: 'Slot is empty' };
  if (char.bag.length >= 40) return { ok: false, reason: 'Bag is full' };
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

  char.bag.splice(idx, 1);
  item.updatedAtMs = Date.now();
  account.bankItems.push(item);
  return { ok: true };
}

export function withdrawBankItemToBag(
  account: AccountState,
  char: CharacterState,
  itemUid: string
): ActionResult {
  if (char.bag.length >= 40) return { ok: false, reason: 'Character bag is full' };
  const idx = account.bankItems.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, reason: 'Item not found in Account Bank' };

  const [item] = account.bankItems.splice(idx, 1);
  item.updatedAtMs = Date.now();
  char.bag.push(item);
  return { ok: true };
}

export function sellBagItem(
  account: AccountState,
  char: CharacterState,
  itemUid: string
): number {
  const idx = char.bag.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return 0;
  const [item] = char.bag.splice(idx, 1);
  const def = ITEM_DEFINITIONS[item.defId];
  const value = def?.sellValue ?? 1;
  account.gold += value;
  return value;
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
