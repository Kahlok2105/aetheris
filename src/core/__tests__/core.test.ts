import { describe, expect, it } from 'vitest';
import { SKILL_DEFINITIONS } from '../data/classes';
import { ALL_EQUIP_SLOTS, M1_ACTIVE_EQUIP_SLOTS } from '../models/types';
import { createCharacter, createInitialAccount } from '../store/gameStore';
import {
  CombatStateMachine,
  selectBasicAttackTarget,
} from '../systems/combatLogic';
import { simulateOfflineProgress } from '../systems/idleSimulator';
import {
  addItemToBag,
  createItemInstance,
  equipItemFromBag,
  transferBagItemToBank,
} from '../systems/inventory';
import {
  advanceJob,
  allocateAttribute,
  allocateSkillPoint,
  canAllocateSkill,
  grantCharacterXp,
} from '../systems/progression';
import {
  calculateDamage,
  computeCharacterStats,
  getEffectiveCooldown,
} from '../systems/stats';

describe('Core RPG & Combat Systems (M0/M1)', () => {
  it('computes 5-attribute stats (Strength, Agility, Luck, Vitality, Wisdom) with bounded caps', () => {
    const hero = createCharacter('c1', 'Aiden', 'vanguard');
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
    const cleave = SKILL_DEFINITIONS.vg_cleave;
    const dash = SKILL_DEFINITIONS.vg_dash;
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
    expect(ev1.skillExecuted?.id).toBe('vg_cleave');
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

  it('supports 11-slot architecture while enforcing 4 active slots in M1 and tradable bank rules', () => {
    expect(ALL_EQUIP_SLOTS).toHaveLength(11);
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

  it('allocates attributes independently, enforces skill branches, and caps offline time', () => {
    const hero = createCharacter('c1', 'Aiden', 'vanguard');
    expect(allocateAttribute(hero, 'luck', 2)).toBe(true);
    expect(hero.attributes.luck).toBe(7);

    hero.unspentSkillPoints = 4;
    expect(allocateSkillPoint(hero, 'vg_branch_iron')).toBe(true);
    expect(canAllocateSkill(hero, 'vg_branch_frenzy').ok).toBe(false);

    grantCharacterXp(hero, 2500);
    expect(hero.level).toBeGreaterThanOrEqual(10);
    expect(advanceJob(hero, 'vanguard_1')).toBe(true);

    const startMs = 1_000_000;
    const account = createInitialAccount(startMs);
    account.characters[0].idleAssignment = {
      activity: 'mining',
      zoneId: 'idle_copper_mine',
      startedAt: startMs,
    };
    const report = simulateOfflineProgress(account, startMs + 12 * 3600 * 1000, () => 0.99);
    expect(report.wasCapped).toBe(true);
    expect(report.cappedSeconds).toBe(8 * 3600);
  });
});
