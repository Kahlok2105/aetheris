import { describe, expect, it } from 'vitest';
import { ACTIVE_CLASS_SKILLS } from '../data/skills';
import { ITEM_DEFINITIONS } from '../data/items';
import { IDLE_ZONES, MAP_DEFINITIONS, MONSTER_DEFINITIONS } from '../data/maps';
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
  sellBagItem,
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
  calculateDamage,
  computeCharacterStats,
  getEffectiveCooldown,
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
    for (let i = 0; i < 5; i++) recordMonsterKill(hero, 'meadow_slime');
    expect(turnInQuest(account, hero, 'q3_slime_cull').ok).toBe(true);
    expect(getBagItemCountByDefId(hero, 'con_scroll_weapon')).toBe(1);

    const hollow = MAP_DEFINITIONS.field_shattered_hollow;
    expect(hollow).toBeDefined();
    expect(hollow.recommendedLevel).toBe(10);
    expect(hollow.spawns.every((s) => s.monsterId === 'hollow_sentinel')).toBe(true);
  });

  it('offers the Lv.10 Job Advancement quest, lets the player choose their class on turn-in, and wires the Slime King map', () => {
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

    recordMonsterKill(hero, 'slime_king');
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
    expect(grotto.spawns.some((s) => s.monsterId === 'slime_king')).toBe(true);
    expect(MONSTER_DEFINITIONS.slime_king.isBoss).toBe(true);
    expect(MONSTER_DEFINITIONS.slime_king.maxHp).toBeGreaterThan(
      MONSTER_DEFINITIONS.meadow_slime.maxHp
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
      MONSTER_DEFINITIONS.meadow_slime.dropTable.some(
        (d) => d.itemId === 'eq_sweaty_headband'
      )
    ).toBe(true);
    expect(
      MONSTER_DEFINITIONS.meadow_slime.dropTable.some(
        (d) => d.itemId === 'wpn_rusty_sword'
      )
    ).toBe(true);
    expect(
      MONSTER_DEFINITIONS.stump_sprite.dropTable.some(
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
      MONSTER_DEFINITIONS.meadow_slime.dropTable.some(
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
});
