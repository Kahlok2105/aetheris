import { describe, expect, it } from 'vitest';
import { ACTIVE_CLASS_SKILLS } from '../data/skills';
import { ITEM_DEFINITIONS } from '../data/items';
import { IDLE_ZONES, MAP_DEFINITIONS } from '../data/maps';
import { MONSTER_DEFINITIONS } from '../data/mobs';
import { ALL_EQUIP_SLOTS, M1_ACTIVE_EQUIP_SLOTS } from '../models/types';
import {
  createCharacter,
  createInitialAccount,
  deserializeAccount,
  serializeAccount,
} from '../store/gameStore';
import {
  CombatStateMachine,
  selectBasicAttackTarget,
} from '../systems/combatLogic';
import { simulateOfflineProgress } from '../systems/idleSimulator';
import {
  addItemToBag,
  buyShopItem,
  consumeHotbarPotion,
  createItemInstance,
  dropBagItem,
  equipConsumableToHotbar,
  equipItemFromBag,
  getBagItemCountByDefId,
  MAX_STACK_SIZE,
  sellBagItem,
  withdrawBankItemToBag,
  transferBagItemToBank,
  unequipSlotToBag,
} from '../systems/inventory';
import {
  acceptQuest,
  getAvailableQuestsForNpc,
  isQuestComplete,
  recordItemPurchase,
  recordMonsterKill,
  recordNpcTalk,
  turnInQuest,
} from '../systems/quests';
import {
  advanceJob,
  allocateAttribute,
  allocateSkillPoint,
  canAllocateSkill,
  grantCharacterXp,
  resetFromTutorial,
} from '../systems/progression';
import {
  applyRegenTick,
  applyStatBonuses,
  BASE_MP_REGEN_PER_SEC,
  calculateDamage,
  computeCharacterStats,
  getEffectiveCooldown,
  getPassiveMpRegen,
  rollEvasion,
  STAT_HARD_CAPS,
} from '../systems/stats';

describe('Core RPG & Combat Systems (M0/M1)', () => {
  it('computes 5-attribute stats (Strength, Agility, Luck, Vitality, Wisdom) with bounded caps', () => {
    const hero = createCharacter('c1', 'Aiden', 'novice');
    hero.attributes.wisdom = 100; // would exceed 40% without cap
    hero.attributes.luck = 200; // would exceed 65% crit without cap

    const stats = computeCharacterStats(hero);
    expect(stats.cooldownReduction).toBeLessThanOrEqual(0.4);
    expect(stats.critChance).toBeLessThanOrEqual(0.65);
    expect(getEffectiveCooldown(10, stats.cooldownReduction)).toBe(6);

    const lowDef = calculateDamage(20, 1.0, 0, 0, 1.5, 0.99);
    const highDef = calculateDamage(20, 1.0, 100, 0, 1.5, 0.99);
    expect(lowDef.damage).toBe(20);
    expect(highDef.damage).toBe(10);
  });

  it('selects basic attack targets by Y-band and front-facing priority', () => {
    const enemies = [
      { id: 'above', x: 110, y: 100, dead: false }, // outside 56px Y-band
      { id: 'behind', x: 80, y: 200, dead: false }, // 20px behind
      { id: 'front', x: 140, y: 200, dead: false }, // 40px in front
    ];

    const target = selectBasicAttackTarget(100, 200, 1, 64, enemies);
    expect(target?.id).toBe('front');

    // If no front enemy, falls back to close behind overlap
    const behindOnly = selectBasicAttackTarget(100, 200, 1, 64, [
      enemies[0],
      enemies[1],
    ]);
    expect(behindOnly?.id).toBe('behind');
  });

  it('handles combat state transitions, skill interruption, GCD, and input buffering', () => {
    const fsm = new CombatStateMachine();
    const cleave = ACTIVE_CLASS_SKILLS.cleave;
    const dash = ACTIVE_CLASS_SKILLS.quick_step;
    const enemy = { id: 'e1', x: 130, y: 200, dead: false };

    // Start automatic basic attack -> BasicAttackWindup
    const dir = fsm.tryStartBasicAttack(100, 200, 1, 64, 1.2, [enemy]);
    expect(dir).toBe(1);
    expect(fsm.state).toBe('BasicAttackWindup');

    // Manual skill interrupts BasicAttackWindup cleanly
    fsm.queueSkill(cleave);
    const ev1 = fsm.update({
      dt: 0.02,
      moveX: 1,
      onGround: true,
      isClimbing: false,
      attackRange: 64,
      attackSpeed: 1.2,
      cooldownReduction: 0,
      currentMp: 50,
      enemies: [enemy],
      facing: 1,
    });
    expect(ev1.skillExecuted?.id).toBe('cleave');
    expect(ev1.mpSpent).toBe(cleave.mpCost);
    expect(fsm.state).toBe('SkillCast');

    // Queuing second skill immediately is held by GCD (0.25s) and input buffer (0.12s)
    fsm.queueSkill(dash);
    const ev2 = fsm.update({
      dt: 0.1,
      moveX: 0,
      onGround: true,
      isClimbing: false,
      attackRange: 64,
      attackSpeed: 1.2,
      cooldownReduction: 0,
      currentMp: 42,
      enemies: [enemy],
      facing: 1,
    });
    expect(ev2.skillExecuted).toBeNull();

    // Hitstun interrupts windup
    fsm.applyHitstun(0.2);
    expect(fsm.state).toBe('Hitstun');
  });

  it('uses optional basic attack timing overrides for windup and recovery', () => {
    const fsm = new CombatStateMachine();
    const enemy = { id: 'e1', x: 130, y: 200, dead: false };
    const baseInput = {
      moveX: 0,
      onGround: true,
      isClimbing: false,
      attackRange: 64,
      attackSpeed: 1.2,
      cooldownReduction: 0,
      currentMp: 50,
      enemies: [enemy],
      facing: 1,
    };

    const dir = fsm.tryStartBasicAttack(
      100,
      200,
      1,
      64,
      1.2,
      [enemy],
      { windupSec: 0.17, recoverySec: 0.22 }
    );
    expect(dir).toBe(1);

    // Still winding up at the old 0.09s default; no hit yet.
    const early = fsm.update({ ...baseInput, dt: 0.09 });
    expect(early.basicAttackTriggered).toBeNull();
    expect(fsm.state).toBe('BasicAttackWindup');

    // Contact lands on the custom windup frame.
    const contact = fsm.update({ ...baseInput, dt: 0.09 });
    expect(contact.basicAttackTriggered?.id).toBe('e1');
    expect(fsm.state).toBe('BasicAttackRecovery');

    // Recovery uses the custom duration (0.22s), not the 0.11s default.
    const midRecovery = fsm.update({ ...baseInput, dt: 0.15 });
    expect(midRecovery.basicAttackTriggered).toBeNull();
    expect(fsm.state).toBe('BasicAttackRecovery');
    fsm.update({ ...baseInput, dt: 0.1 });
    expect(fsm.state).toBe('Idle');
  });

  it('supports 12-slot architecture while enforcing 4 active slots in M1 and tradable bank rules', () => {
    expect(ALL_EQUIP_SLOTS).toHaveLength(12);
    expect(ALL_EQUIP_SLOTS).toContain('offhand');
    expect(M1_ACTIVE_EQUIP_SLOTS).toHaveLength(4);

    const account = createInitialAccount(1000);
    const hero = account.characters[0];

    const cap = createItemInstance('eq_leather_cap');
    addItemToBag(hero, cap);
    expect(equipItemFromBag(hero, cap.uid, undefined, M1_ACTIVE_EQUIP_SLOTS).ok).toBe(true);

    // Ring slot is extensible in architecture, but gated in M1 active 4-slot mode
    const ring = createItemInstance('eq_copper_ring');
    addItemToBag(hero, ring);
    const ringAttempt = equipItemFromBag(hero, ring.uid, undefined, M1_ACTIVE_EQUIP_SLOTS);
    expect(ringAttempt.ok).toBe(false);

    // Untradable item cannot enter Shared Bank
    const soulbound = createItemInstance('wpn_moss_greatsword');
    addItemToBag(hero, soulbound);
    expect(transferBagItemToBank(account, hero, soulbound.uid).ok).toBe(false);
  });

  it('spawns new characters in tutorial meadow at Lv.100 / 9999 stats and resets to Lv.1 / 0 stats on town entry', () => {
    const hero = createCharacter('c_tut', 'Aiden', 'novice');
    expect(hero.currentMapId).toBe('m1_training_meadow');
    expect(hero.level).toBe(100);
    expect(hero.attributes).toEqual({
      strength: 9999,
      agility: 9999,
      luck: 9999,
      vitality: 9999,
      wisdom: 9999,
    });
    expect(hero.skillRanks.tutorial_world_ender).toBe(1);
    expect(MAP_DEFINITIONS.m1_training_meadow.disableRewards).toBe(true);
    expect(MAP_DEFINITIONS.m1_training_meadow.portals[0]?.targetMapId).toBe('town_maple_grove');

    resetFromTutorial(hero);
    expect(hero.level).toBe(1);
    expect(hero.xp).toBe(0);
    expect(hero.attributes).toEqual({
      strength: 0,
      agility: 0,
      luck: 0,
      vitality: 0,
      wisdom: 0,
    });
    expect(hero.skillRanks.tutorial_world_ender).toBeUndefined();
    const lv1Stats = computeCharacterStats(hero);
    expect(hero.hp).toBe(lv1Stats.maxHp);
    expect(hero.mp).toBe(lv1Stats.maxMp);
  });

  it('allocates attributes independently, enforces skill branches, and caps offline time', () => {
    const hero = createCharacter('c1', 'Aiden', 'novice');
    resetFromTutorial(hero);
    hero.unspentAttrPoints = 3;
    expect(allocateAttribute(hero, 'luck', 2)).toBe(true);
    expect(hero.attributes.luck).toBe(2);

    hero.unspentSkillPoints = 4;
    expect(allocateSkillPoint(hero, 'power_strike')).toBe(true);
    expect(canAllocateSkill(hero, 'shield_bash').ok).toBe(false);

    grantCharacterXp(hero, 2500);
    expect(hero.level).toBeGreaterThanOrEqual(10);
    expect(advanceJob(hero, 'warrior')).toBe(true);

    const startMs = 1_000_000;
    const account = createInitialAccount(startMs);
    resetFromTutorial(account.characters[0]);
    account.characters[0].idleAssignment = {
      activity: 'mining',
      zoneId: 'idle_copper_mine',
      startedAt: startMs,
    };
    const report = simulateOfflineProgress(account, startMs + 12 * 3600 * 1000, () => 0.99);
    expect(report.wasCapped).toBe(true);
    expect(report.cappedSeconds).toBe(8 * 3600);
  });

  it('stacks consumables, supports shop buy/sell, and equips/consumes potions on the hotbar', () => {
    const account = createInitialAccount(2000);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    account.gold = 100;

    expect(buyShopItem(account, hero, 'con_hp_potion_s', 2).ok).toBe(true);
    expect(account.gold).toBe(70);
    expect(getBagItemCountByDefId(hero, 'con_hp_potion_s')).toBe(2);

    const potStack = hero.bag.find((i) => i.defId === 'con_hp_potion_s')!;
    expect(equipConsumableToHotbar(hero, potStack.uid, 3).ok).toBe(true);
    expect(hero.hotbar?.[3]).toEqual({ kind: 'consumable', defId: 'con_hp_potion_s' });

    hero.hp = 20;
    expect(consumeHotbarPotion(hero, 'con_hp_potion_s').ok).toBe(true);
    expect(hero.hp).toBe(80);
    expect(getBagItemCountByDefId(hero, 'con_hp_potion_s')).toBe(1);

    const goldEarned = sellBagItem(account, hero, potStack.uid, 1);
    expect(goldEarned).toBe(7);
    expect(getBagItemCountByDefId(hero, 'con_hp_potion_s')).toBe(0);

    // Dropping destroys the item and gives no gold
    const goldBeforeDrop = account.gold;
    const droppable = createItemInstance('eq_leather_cap');
    addItemToBag(hero, droppable);
    expect(dropBagItem(hero, droppable.uid).ok).toBe(true);
    expect(hero.bag.some((i) => i.uid === droppable.uid)).toBe(false);
    expect(account.gold).toBe(goldBeforeDrop);
  });

  it('stacks loot and consumables up to 1000 and keeps equipment unique', () => {
    const account = createInitialAccount(2500);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    hero.bag = [];

    expect(MAX_STACK_SIZE).toBe(1000);

    // Materials and consumables merge into one stack per definition.
    expect(addItemToBag(hero, createItemInstance('mat_slime_gel', 1, 1))).toBe(true);
    expect(addItemToBag(hero, createItemInstance('mat_slime_gel', 2, 2))).toBe(true);
    expect(hero.bag).toHaveLength(1);
    expect(getBagItemCountByDefId(hero, 'mat_slime_gel')).toBe(3);
    expect(hero.bag[0].quantity).toBe(3);

    expect(addItemToBag(hero, createItemInstance('con_scroll_weapon', 3, 4))).toBe(true);
    expect(addItemToBag(hero, createItemInstance('con_scroll_weapon', 4, 1))).toBe(true);
    expect(getBagItemCountByDefId(hero, 'con_scroll_weapon')).toBe(5);

    // Overflow past 1000 spills into a second stack.
    expect(addItemToBag(hero, createItemInstance('con_hp_potion_s', 5, 600))).toBe(true);
    expect(addItemToBag(hero, createItemInstance('con_hp_potion_s', 6, 600))).toBe(true);
    const potionStacks = hero.bag.filter((i) => i.defId === 'con_hp_potion_s');
    expect(potionStacks).toHaveLength(2);
    expect(potionStacks.map((i) => i.quantity)).toEqual([1000, 200]);

    // Equipment never merges: two identical caps occupy two slots.
    expect(addItemToBag(hero, createItemInstance('eq_leather_cap', 7))).toBe(true);
    expect(addItemToBag(hero, createItemInstance('eq_leather_cap', 8))).toBe(true);
    expect(hero.bag.filter((i) => i.defId === 'eq_leather_cap')).toHaveLength(2);
    expect(hero.bag.filter((i) => i.defId === 'eq_leather_cap')[0].quantity).toBeUndefined();

    // Bank deposit and withdraw merge stacks the same way.
    const matStack = hero.bag.find((i) => i.defId === 'mat_slime_gel')!;
    expect(transferBagItemToBank(account, hero, matStack.uid).ok).toBe(true);
    expect(account.bankItems).toHaveLength(1);
    expect(account.bankItems[0].quantity).toBe(3);
    expect(withdrawBankItemToBag(account, hero, account.bankItems[0].uid).ok).toBe(true);
    expect(getBagItemCountByDefId(hero, 'mat_slime_gel')).toBe(3);

    // Legacy saves with split material entries merge on load.
    const raw = JSON.parse(serializeAccount(account));
    raw.characters[0].bag = [
      { uid: 'm1', defId: 'mat_copper_ore', tradable: true, updatedAtMs: 1, quantity: 4 },
      { uid: 'm2', defId: 'mat_copper_ore', tradable: true, updatedAtMs: 2 },
    ];
    const loaded = deserializeAccount(JSON.stringify(raw));
    expect(loaded?.characters[0].bag).toHaveLength(1);
    expect(loaded?.characters[0].bag[0].quantity).toBe(5);
  });

  it('progresses through the Town Guide quest chain and verifies Shattered Hollow Lv.10 map', () => {
    const account = createInitialAccount(3000);
    const hero = account.characters[0];
    resetFromTutorial(hero);

    expect(acceptQuest(hero, 'q1_meet_town').ok).toBe(true);
    expect(isQuestComplete(hero, 'q1_meet_town')).toBe(false);
    recordNpcTalk(hero, 'npc_merchant_lyra');
    recordNpcTalk(hero, 'npc_blacksmith_kael');
    expect(isQuestComplete(hero, 'q1_meet_town')).toBe(true);
    expect(turnInQuest(account, hero, 'q1_meet_town').ok).toBe(true);

    expect(acceptQuest(hero, 'q2_stock_up').ok).toBe(true);
    recordItemPurchase(hero, 'con_hp_potion_s', 1);
    expect(turnInQuest(account, hero, 'q2_stock_up').ok).toBe(true);

    expect(acceptQuest(hero, 'q3_slime_cull').ok).toBe(true);
    for (let i = 0; i < 5; i++) recordMonsterKill(hero, 'moss_slime');
    expect(turnInQuest(account, hero, 'q3_slime_cull').ok).toBe(true);
    expect(getBagItemCountByDefId(hero, 'con_scroll_weapon')).toBe(1);

    const hollow = MAP_DEFINITIONS.field_shattered_hollow;
    expect(hollow).toBeDefined();
    expect(hollow.recommendedLevel).toBe(10);
    expect(hollow.spawns.every((s) => s.monsterId === 'hollow_sentinel')).toBe(true);
  });

  it('offers the Lv.10 Job Advancement quest, lets the player choose their class on turn-in, and wires the Moss Slime King map', () => {
    const account = createInitialAccount(3500);
    const hero = account.characters[0];
    resetFromTutorial(hero);

    hero.level = 9;
    expect(
      getAvailableQuestsForNpc(hero, 'npc_elder_rowan').some(
        (q) => q.id === 'q5_job_advance'
      )
    ).toBe(false);

    hero.level = 10;
    expect(
      getAvailableQuestsForNpc(hero, 'npc_elder_rowan').some(
        (q) => q.id === 'q5_job_advance'
      )
    ).toBe(true);

    expect(acceptQuest(hero, 'q5_job_advance').ok).toBe(true);
    expect(hero.classNodeId).toBe('novice');
    expect(isQuestComplete(hero, 'q5_job_advance')).toBe(false);

    recordMonsterKill(hero, 'moss_slime_king');
    expect(isQuestComplete(hero, 'q5_job_advance')).toBe(true);

    const spBefore = hero.unspentSkillPoints;
    // No class chosen yet: the quest must not advance the Novice.
    expect(turnInQuest(account, hero, 'q5_job_advance').ok).toBe(false);
    expect(hero.classNodeId).toBe('novice');
    expect(isQuestComplete(hero, 'q5_job_advance')).toBe(true);

    expect(turnInQuest(account, hero, 'q5_job_advance', 'scout').ok).toBe(true);
    expect(hero.classNodeId).toBe('scout');
    expect(hero.unspentSkillPoints).toBe(spBefore + 2);
    expect(
      getAvailableQuestsForNpc(hero, 'npc_elder_rowan').some(
        (q) => q.id === 'q5_job_advance'
      )
    ).toBe(false);

    const grotto = MAP_DEFINITIONS.field_slime_grotto;
    expect(grotto).toBeDefined();
    expect(grotto.recommendedLevel).toBe(10);
    expect(grotto.spawns.some((s) => s.monsterId === 'moss_slime_king')).toBe(true);
    expect(MONSTER_DEFINITIONS.moss_slime_king.isBoss).toBe(true);
    expect(MONSTER_DEFINITIONS.moss_slime_king.maxHp).toBeGreaterThan(
      MONSTER_DEFINITIONS.moss_slime.maxHp
    );
    expect(
      MAP_DEFINITIONS.field_green_meadow.portals.some(
        (p) => p.targetMapId === 'field_slime_grotto'
      )
    ).toBe(true);
  });

  it('registers Sweaty Headband, Rusty Sword, and Leather Guards with visualKeys, equip/unequip, shop buy/sell, and drops', () => {
    expect(ITEM_DEFINITIONS.eq_sweaty_headband.visualKey).toBe('sweaty-headband');
    expect(ITEM_DEFINITIONS.wpn_rusty_sword.visualKey).toBe('rusty-sword');
    expect(ITEM_DEFINITIONS.eq_leather_guards.visualKey).toBe('leather-guards');

    expect(
      MONSTER_DEFINITIONS.moss_slime.dropTable.some(
        (d) => d.itemId === 'eq_sweaty_headband'
      )
    ).toBe(true);
    expect(
      MONSTER_DEFINITIONS.moss_slime.dropTable.some(
        (d) => d.itemId === 'wpn_rusty_sword'
      )
    ).toBe(true);
    expect(
      MONSTER_DEFINITIONS.forest_rabbit.dropTable.some(
        (d) => d.itemId === 'eq_leather_guards'
      )
    ).toBe(true);

    const account = createInitialAccount(4000);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    account.gold = 100;

    expect(buyShopItem(account, hero, 'eq_sweaty_headband', 1).ok).toBe(true);
    expect(buyShopItem(account, hero, 'wpn_rusty_sword', 1).ok).toBe(true);
    expect(buyShopItem(account, hero, 'eq_leather_guards', 1).ok).toBe(true);
    expect(account.gold).toBe(43);

    const headband = hero.bag.find((i) => i.defId === 'eq_sweaty_headband')!;
    const sword = hero.bag.find((i) => i.defId === 'wpn_rusty_sword')!;
    const guards = hero.bag.find((i) => i.defId === 'eq_leather_guards')!;

    expect(equipItemFromBag(hero, headband.uid, undefined, M1_ACTIVE_EQUIP_SLOTS).ok).toBe(true);
    expect(equipItemFromBag(hero, sword.uid, undefined, M1_ACTIVE_EQUIP_SLOTS).ok).toBe(true);
    expect(equipItemFromBag(hero, guards.uid).ok).toBe(true);

    expect(unequipSlotToBag(hero, 'head').ok).toBe(true);
    expect(unequipSlotToBag(hero, 'weapon').ok).toBe(true);
    expect(unequipSlotToBag(hero, 'gloves').ok).toBe(true);

    expect(sellBagItem(account, hero, headband.uid, 1)).toBe(6);
    expect(sellBagItem(account, hero, sword.uid, 1)).toBe(8);
    expect(sellBagItem(account, hero, guards.uid, 1)).toBe(9);
  });

  it('supports offhand equip/unequip, stat aggregation, and legacy save normalization', () => {
    const bucklerDef = ITEM_DEFINITIONS.eq_oak_buckler;
    expect(bucklerDef.slot).toBe('offhand');
    expect(bucklerDef.visualKey).toBe('oak-buckler');
    expect(bucklerDef.tradable).toBe(true);
    expect(bucklerDef.buyValue).toBe(20);
    expect(bucklerDef.sellValue).toBe(8);

    expect(
      MONSTER_DEFINITIONS.moss_slime.dropTable.some(
        (d) => d.itemId === 'eq_oak_buckler'
      )
    ).toBe(true);
    expect(
      IDLE_ZONES.find((z) => z.id === 'idle_meadow_hunt')?.itemDropTable.some(
        (d) => d.itemId === 'eq_oak_buckler'
      )
    ).toBe(true);

    const account = createInitialAccount(5000);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    account.gold = 100;
    const before = computeCharacterStats(hero);

    expect(buyShopItem(account, hero, 'eq_oak_buckler', 1).ok).toBe(true);
    expect(account.gold).toBe(80);
    const buckler = hero.bag.find((i) => i.defId === 'eq_oak_buckler')!;
    expect(equipItemFromBag(hero, buckler.uid).ok).toBe(true);
    expect(hero.equipment.offhand?.uid).toBe(buckler.uid);

    const withOffhand = computeCharacterStats(hero);
    expect(withOffhand.defense).toBe(before.defense + 2);

    const roundTrip = deserializeAccount(serializeAccount(account));
    expect(roundTrip?.characters[0].equipment.offhand?.uid).toBe(buckler.uid);

    expect(unequipSlotToBag(hero, 'offhand').ok).toBe(true);
    expect(hero.equipment.offhand).toBeUndefined();
    expect(computeCharacterStats(hero).defense).toBe(before.defense);
    expect(sellBagItem(account, hero, buckler.uid, 1)).toBe(8);
    expect(account.gold).toBe(88);

    // Older saves without offhand (or with unknown slot keys) stay loadable.
    const legacy = JSON.parse(serializeAccount(account));
    delete legacy.characters[0].equipment.offhand;
    legacy.characters[0].equipment.mystery_slot = buckler;
    const loadedLegacy = deserializeAccount(JSON.stringify(legacy));
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.characters[0].equipment.offhand).toBeUndefined();
    expect(
      (loadedLegacy?.characters[0].equipment as Record<string, unknown>).mystery_slot
    ).toBeUndefined();
  });

  it('integrates the 17-weapon catalog with canonical stat keys and two-handed flags', () => {
    const weaponIds = [
      'wpn_rusty_sword',
      'wpn_steel_rapier',
      'wpn_serrated_sword',
      'wpn_moss_greatsword',
      'wpn_woodcutter_hatchet',
      'wpn_butchers_axe',
      'wpn_timber_broadaxe',
      'wpn_training_bow',
      'wpn_oak_longbow',
      'wpn_briar_composite',
      'wpn_kitchen_knife',
      'wpn_dew_dirk',
      'wpn_amber_stiletto',
      'wpn_nightfall_fang',
      'wpn_training_wand',
      'wpn_oak_staff',
      'wpn_emerald_hands',
    ];
    for (const id of weaponIds) {
      expect(ITEM_DEFINITIONS[id], id).toBeDefined();
      expect(ITEM_DEFINITIONS[id].slot).toBe('weapon');
      expect(ITEM_DEFINITIONS[id].weaponKind).toBeDefined();
      expect(ITEM_DEFINITIONS[id]).not.toHaveProperty('pendingHooks');
    }

    // Greatsword/greataxe use their own heavy swing kinds and stay two-handed.
    expect(ITEM_DEFINITIONS.wpn_moss_greatsword.weaponKind).toBe('greatsword');
    expect(ITEM_DEFINITIONS.wpn_moss_greatsword.twoHanded).toBe(true);
    expect(ITEM_DEFINITIONS.wpn_timber_broadaxe.weaponKind).toBe('greataxe');
    expect(ITEM_DEFINITIONS.wpn_timber_broadaxe.twoHanded).toBe(true);

    // Sample spears use the spear swing kind.
    expect(ITEM_DEFINITIONS.wpn_wooden_spear.weaponKind).toBe('spear');
    expect(ITEM_DEFINITIONS.wpn_iron_spear.weaponKind).toBe('spear');
    expect(ITEM_DEFINITIONS.wpn_wooden_spear.slot).toBe('weapon');
    expect(ITEM_DEFINITIONS.wpn_iron_spear.slot).toBe('weapon');

    // All bows are two-handed (policy: no offhand with a bow).
    for (const bowId of [
      'wpn_oak_longbow',
      'wpn_gale_recurve',
      'wpn_training_bow',
      'wpn_briar_composite',
    ]) {
      expect(ITEM_DEFINITIONS[bowId].twoHanded, bowId).toBe(true);
    }
    expect(ITEM_DEFINITIONS.wpn_steel_rapier.twoHanded).toBeUndefined();
    expect(ITEM_DEFINITIONS.wpn_training_wand.weaponKind).toBe('staff');
    expect(ITEM_DEFINITIONS.wpn_dew_dirk.weaponKind).toBe('dagger');

    // Suggested pending hooks map to canonical, wired stat keys.
    expect(ITEM_DEFINITIONS.wpn_serrated_sword.statBonuses?.hpOnHit).toBe(5);
    expect(ITEM_DEFINITIONS.wpn_emerald_hands.statBonuses?.mpRegen).toBe(2);
    expect(ITEM_DEFINITIONS.wpn_dew_dirk.statBonuses?.evasion).toBe(0.04);
  });

  it('accumulates and clamps hpRegen, mpRegen, hpOnHit, knockbackResist, and evasion', () => {
    const hero = createInitialAccount(6000).characters[0];
    resetFromTutorial(hero);

    const baseline = computeCharacterStats(hero);
    const baseHp = baseline.hpRegen ?? 0;
    const baseMp = baseline.mpRegen ?? 0;
    const target = computeCharacterStats(hero);
    applyStatBonuses(target, {
      hpRegen: 1.5,
      mpRegen: 2,
      hpOnHit: 5,
      knockbackResist: 0.1,
      evasion: 0.04,
    });
    expect(target.hpRegen).toBeCloseTo(baseHp + 1.5, 5);
    expect(target.mpRegen).toBeCloseTo(baseMp + 2, 5);
    expect(target.hpOnHit).toBe(5);
    expect(target.knockbackResist).toBeCloseTo(0.1, 5);

    // Equipped items flow through the canonical keys.
    hero.level = 14;
    hero.equipment.weapon = createItemInstance('wpn_serrated_sword');
    expect(computeCharacterStats(hero).hpOnHit).toBe(5);
    hero.equipment.weapon = createItemInstance('wpn_emerald_hands');
    expect(computeCharacterStats(hero).mpRegen).toBeCloseTo(baseMp + 2, 5);

    // Negative attribute scaling clamps back to zero.
    hero.attributes.vitality = -100;
    hero.attributes.wisdom = -100;
    hero.attributes.strength = -100;
    hero.attributes.agility = -100;
    const clamped = computeCharacterStats(hero);
    expect(clamped.hpRegen).toBe(0);
    expect(clamped.knockbackResist).toBe(0);
    expect(clamped.evasion).toBe(0);
  });

  it('rolls evasion within clamps and applies passive regen ticks with MP fallback', () => {
    expect(rollEvasion(0.3, 0.29)).toBe(true);
    expect(rollEvasion(0.3, 0.3)).toBe(false);
    expect(rollEvasion(0, 0)).toBe(false);
    expect(rollEvasion(-1, 0)).toBe(false);
    // Roll chance clamps at STAT_HARD_CAPS.evasionMax (0.45).
    expect(rollEvasion(5, 0.44)).toBe(true);
    expect(rollEvasion(5, 0.45)).toBe(false);
    expect(STAT_HARD_CAPS.evasionMax).toBe(0.45);

    expect(getPassiveMpRegen({ mpRegen: 0 })).toBe(BASE_MP_REGEN_PER_SEC);
    expect(getPassiveMpRegen({})).toBe(BASE_MP_REGEN_PER_SEC);
    expect(getPassiveMpRegen({ mpRegen: 4.5 })).toBe(4.5);

    expect(applyRegenTick(90, 100, 5, 20, 2.5, 3)).toEqual({ hp: 92.5, mp: 8 });
    expect(applyRegenTick(99, 100, 18, 20, 5, 5)).toEqual({ hp: 100, mp: 20 });
    expect(applyRegenTick(50, 100, 10, 20, -5, -2)).toEqual({ hp: 50, mp: 10 });
  });

  it('blocks offhand with two-handed weapons and sanitizes legacy saves', () => {
    const account = createInitialAccount(7000);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    hero.level = 10;

    const buckler = createItemInstance('eq_oak_buckler');
    const greatsword = createItemInstance('wpn_moss_greatsword');
    addItemToBag(hero, buckler);
    addItemToBag(hero, greatsword);

    expect(equipItemFromBag(hero, buckler.uid).ok).toBe(true);
    expect(hero.equipment.offhand?.uid).toBe(buckler.uid);

    // Equipping the two-handed weapon moves the offhand to the bag.
    expect(equipItemFromBag(hero, greatsword.uid).ok).toBe(true);
    expect(hero.equipment.weapon?.uid).toBe(greatsword.uid);
    expect(hero.equipment.offhand).toBeUndefined();
    expect(hero.bag.some((i) => i.uid === buckler.uid)).toBe(true);

    // Offhand is rejected while a two-handed weapon is equipped.
    const rejected = equipItemFromBag(hero, buckler.uid);
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBe('Two-handed weapon equipped');
    expect(hero.equipment.offhand).toBeUndefined();

    // Stats ignore any in-memory offhand paired with a two-handed weapon.
    const before = computeCharacterStats(hero);
    hero.equipment.offhand = createItemInstance('eq_oak_buckler');
    const withStrayOffhand = computeCharacterStats(hero);
    expect(withStrayOffhand.defense).toBe(before.defense);
    delete hero.equipment.offhand;

    // Legacy saves with both equipped keep the buckler in the bag.
    const legacy = JSON.parse(serializeAccount(account));
    legacy.characters[0].equipment.offhand = {
      uid: 'legacy_buckler',
      defId: 'eq_oak_buckler',
      tradable: true,
      updatedAtMs: 1000,
    };
    const loaded = deserializeAccount(JSON.stringify(legacy));
    expect(loaded).not.toBeNull();
    expect(loaded?.characters[0].equipment.offhand).toBeUndefined();
    expect(
      loaded?.characters[0].bag.some((i) => i.uid === 'legacy_buckler')
    ).toBe(true);
  });
});

describe('mob roster wiring', () => {
  it('replaces the first two mobs with Forest Rabbit, Spore Mushroom, Moss Slime, and adds the Elite miniboss', () => {
    expect(MONSTER_DEFINITIONS.meadow_slime).toBeUndefined();
    expect(MONSTER_DEFINITIONS.stump_sprite).toBeUndefined();
    expect(MONSTER_DEFINITIONS.forest_rabbit).toBeDefined();
    expect(MONSTER_DEFINITIONS.spore_mushroom).toBeDefined();
    expect(MONSTER_DEFINITIONS.moss_slime).toBeDefined();

    const elite = MONSTER_DEFINITIONS.spore_mushroom_elite;
    expect(elite).toBeDefined();
    expect(elite.isMiniboss).toBe(true);
    expect(elite.elite).toBe(true);
    expect(elite.sheetId).toBe('spore_mushroom');
    expect(elite.displayScale).toBeGreaterThanOrEqual(2);
    expect(elite.displayScale).toBeLessThanOrEqual(3);
    expect(MONSTER_DEFINITIONS.moss_slime_king.displayScale).toBe(1.25);
    expect(elite.maxHp).toBeGreaterThan(MONSTER_DEFINITIONS.spore_mushroom.maxHp);
    expect(elite.attack).toBeGreaterThan(MONSTER_DEFINITIONS.spore_mushroom.attack);

    const meadow = MAP_DEFINITIONS.field_green_meadow;
    expect(meadow.spawns.some((s) => s.monsterId === 'spore_mushroom_elite')).toBe(true);
    expect(meadow.spawns.every((s) => Boolean(MONSTER_DEFINITIONS[s.monsterId]))).toBe(true);

    expect(MONSTER_DEFINITIONS.moss_slime_king.isBoss).toBe(true);
    expect(MONSTER_DEFINITIONS.slime_king).toBeUndefined();
  });

  it('defines Dew Slime, Dandy Puff, and Pebble Beetle ready for spawning', () => {
    for (const id of ['dew_slime', 'dandy_puff', 'pebble_beetle']) {
      const def = MONSTER_DEFINITIONS[id];
      expect(def).toBeDefined();
      expect(def.id).toBe(id);
      expect(def.sheetId).toBeUndefined();
      expect(def.maxHp).toBeGreaterThan(0);
      expect(def.attack).toBeGreaterThan(0);
      expect(
        def.dropTable.every((d) => Boolean(ITEM_DEFINITIONS[d.itemId]))
      ).toBe(true);
    }
  });
});
