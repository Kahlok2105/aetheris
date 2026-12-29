import { describe, expect, it } from 'vitest';
import { CLASS_TREE, type ClassNodeId } from '../data/classes';
import {
  ACTIVE_CLASS_SKILLS,
  PASSIVE_CLASS_SKILLS,
  computePassiveStatBonuses,
} from '../data/skills';
import {
  createInitialAccount,
  deserializeAccount,
  serializeAccount,
} from '../store/gameStore';
import { equipSkillToHotbar } from '../systems/inventory';
import {
  advanceJob,
  allocateAttribute,
  resetAllocatedAttributes,
  resetFromTutorial,
} from '../systems/progression';
import {
  CLASS_ATTACK_SCALING,
  STAT_HARD_CAPS,
  computeAttackPower,
  computeAttributeBreakdown,
  computeCharacterStats,
  getAttributeRoleLabel,
} from '../systems/stats';

describe('16-Node Class Tree & Starter/Tier 1 Skills', () => {
  it('defines all 16 class nodes with valid parent/child hierarchy and no orphans', () => {
    const nodes = Object.values(CLASS_TREE);
    expect(nodes).toHaveLength(16);

    expect(CLASS_TREE.novice.parentId).toBeNull();
    expect(CLASS_TREE.novice.tier).toBe(0);
    expect(CLASS_TREE.novice.implemented).toBe(true);
    expect(CLASS_TREE.warrior.implemented).toBe(true);
    expect(CLASS_TREE.scout.implemented).toBe(true);
    expect(CLASS_TREE.mage.implemented).toBe(true);

    for (const node of nodes) {
      if (node.id === 'novice') continue;
      expect(node.parentId).not.toBeNull();
      const parent = CLASS_TREE[node.parentId as ClassNodeId];
      expect(parent).toBeDefined();
      expect(node.tier).toBe(parent.tier + 1);

      if (node.tier >= 2) {
        expect(node.implemented).toBe(false);
      }
    }
  });

  it('assigns expected Novice and Tier 1 active/mobility/buff skills and passives', () => {
    const skillsFor = (id: ClassNodeId) =>
      Object.values(ACTIVE_CLASS_SKILLS).filter((s) => s.classNodeId === id);

    // Novice (excluding tutorial_world_ender)
    expect(
      skillsFor('novice')
        .filter((s) => !s.isTutorialSkill)
        .map((s) => s.id)
        .sort()
    ).toEqual(['power_strike', 'quick_step']);

    // Warrior
    expect(skillsFor('warrior').map((s) => s.id).sort()).toEqual([
      'cleave',
      'iron_guard',
      'shield_bash',
    ]);
    expect(ACTIVE_CLASS_SKILLS.shield_bash.requiresOffhandTag).toBe('shield');
    expect(ACTIVE_CLASS_SKILLS.iron_guard.kind).toBe('buff');
    expect(CLASS_TREE.warrior.passiveId).toBe('tenacity');
    expect(PASSIVE_CLASS_SKILLS.tenacity.classNodeId).toBe('warrior');

    // Scout
    expect(skillsFor('scout').map((s) => s.id).sort()).toEqual([
      'backflip',
      'double_shot',
      'pinning_arrow',
    ]);
    expect(ACTIVE_CLASS_SKILLS.backflip.kind).toBe('mobility');
    expect(CLASS_TREE.scout.passiveId).toBe('dexterity');
    expect(PASSIVE_CLASS_SKILLS.dexterity.classNodeId).toBe('scout');

    // Mage
    expect(skillsFor('mage').map((s) => s.id).sort()).toEqual([
      'arcane_bolt',
      'blink',
      'frost_ring',
    ]);
    expect(ACTIVE_CLASS_SKILLS.blink.kind).toBe('mobility');
    expect(CLASS_TREE.mage.passiveId).toBe('mental_fortitude');
    expect(PASSIVE_CLASS_SKILLS.mental_fortitude.classNodeId).toBe('mage');
  });

  it('computes per-rank passive stat bonuses accurately and clamps to maxRank', () => {
    expect(computePassiveStatBonuses({ tenacity: 2 })).toEqual({
      strength: 2,
      agility: 0,
      luck: 0,
      vitality: 2,
      wisdom: 0,
      maxHp: 100,
      maxMp: 0,
    });

    expect(computePassiveStatBonuses({ dexterity: 3 })).toEqual({
      strength: 0,
      agility: 3,
      luck: 6,
      vitality: 0,
      wisdom: 0,
      maxHp: 0,
      maxMp: 0,
    });

    // Rank clamped at maxRank (5)
    expect(computePassiveStatBonuses({ mental_fortitude: 99 })).toEqual({
      strength: 0,
      agility: 0,
      luck: 0,
      vitality: 0,
      wisdom: 10,
      maxHp: 0,
      maxMp: 250,
    });
  });

  it('enforces unique skill IDs, valid CLASS_TREE node IDs, passive hotbar rejection, and stale save cleanup', () => {
    const activeIds = Object.keys(ACTIVE_CLASS_SKILLS);
    const passiveIds = Object.keys(PASSIVE_CLASS_SKILLS);
    const overlap = activeIds.filter((id) => passiveIds.includes(id));
    expect(overlap).toEqual([]);

    for (const sk of [...Object.values(ACTIVE_CLASS_SKILLS), ...Object.values(PASSIVE_CLASS_SKILLS)]) {
      expect(CLASS_TREE[sk.classNodeId]).toBeDefined();
    }

    const account = createInitialAccount(5000);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    hero.skillRanks.tenacity = 1;
    hero.skillRanks.cleave = 1;

    // Reject unknown and passive skills on hotbar slots 1-8
    expect(equipSkillToHotbar(hero, 'nonexistent_skill', 0).ok).toBe(false);
    expect(equipSkillToHotbar(hero, 'tenacity', 0).ok).toBe(false);
    expect(equipSkillToHotbar(hero, 'cleave', 2).ok).toBe(true);
    expect(hero.hotbar?.[2]).toEqual({ kind: 'skill', id: 'cleave' });

    // Save normalization drops unknown skill IDs and passive hotbar entries
    const staleAccount = createInitialAccount(6000);
    const staleHero = staleAccount.characters[0];
    staleHero.skillRanks = {
      cleave: 2,
      tenacity: 1,
      bogus_old_skill: 3,
    };
    staleHero.hotbar = [
      { kind: 'skill', id: 'cleave' },
      { kind: 'skill', id: 'tenacity' }, // passive -> dropped from hotbar
      { kind: 'skill', id: 'bogus_old_skill' }, // unknown -> dropped
      null,
      null,
      null,
      null,
      null,
    ];
    const restored = deserializeAccount(serializeAccount(staleAccount));
    expect(restored).not.toBeNull();
    expect(restored!.characters[0].skillRanks).toEqual({
      cleave: 2,
      tenacity: 1,
    });
    expect(restored!.characters[0].hotbar?.[0]).toEqual({
      kind: 'skill',
      id: 'cleave',
    });
    expect(restored!.characters[0].hotbar?.[1]).toBeNull();
    expect(restored!.characters[0].hotbar?.[2]).toBeNull();
  });

  it('refunds all spent attribute points on first job advancement (Novice → Tier 1) only', () => {
    const account = createInitialAccount(7000);
    const hero = account.characters[0];
    resetFromTutorial(hero);

    // Spend some attribute points before first advancement.
    hero.unspentAttrPoints = 8;
    expect(allocateAttribute(hero, 'strength', 4)).toBe(true);
    expect(allocateAttribute(hero, 'vitality', 2)).toBe(true);
    expect(hero.unspentAttrPoints).toBe(2);
    expect(hero.attributes.strength).toBe(4);
    expect(hero.attributes.vitality).toBe(2);

    // Reach level 10 and advance to Warrior (first advancement, Tier 0 → 1).
    hero.level = 10;
    expect(advanceJob(hero, 'warrior')).toBe(true);
    expect(hero.classNodeId).toBe('warrior');

    // All spent attributes refunded to unspent pool; attributes zeroed.
    expect(hero.unspentAttrPoints).toBe(2 + 4 + 2);
    expect(hero.attributes.strength).toBe(0);
    expect(hero.attributes.vitality).toBe(0);
    expect(hero.attributes.luck).toBe(0);

    // Advance again (Warrior → Templar, Tier 1 → 2): no refund, allocations
    // would now be permanent. Attributes stay zero since none were re-spent.
    hero.level = 30;
    expect(advanceJob(hero, 'templar')).toBe(true);
    expect(hero.classNodeId).toBe('templar');
    expect(hero.unspentAttrPoints).toBe(8);
    expect(hero.attributes.strength).toBe(0);
  });

  it('computes attribute breakdown cleanly and refunds only allocated attributes on resetAllocatedAttributes', () => {
    const account = createInitialAccount(8000);
    const hero = account.characters[0];
    resetFromTutorial(hero);

    hero.classNodeId = 'warrior';
    hero.skillRanks.tenacity = 2; // +2 Strength, +2 Vitality, +100 Max HP
    hero.unspentAttrPoints = 10;
    expect(allocateAttribute(hero, 'strength', 5)).toBe(true);
    expect(allocateAttribute(hero, 'vitality', 3)).toBe(true);

    const beforeReset = computeAttributeBreakdown(hero);
    expect(beforeReset.strength).toEqual({
      base: 5,
      skill: 2,
      gear: 0,
      buff: 0,
      total: 7,
    });
    expect(beforeReset.vitality).toEqual({
      base: 3,
      skill: 2,
      gear: 0,
      buff: 0,
      total: 5,
    });
    // Saved attributes remain strictly player-allocated
    expect(hero.attributes.strength).toBe(5);
    expect(hero.attributes.vitality).toBe(3);

    const refunded = resetAllocatedAttributes(hero);
    expect(refunded).toBe(8);
    expect(hero.unspentAttrPoints).toBe(10);
    expect(hero.attributes).toEqual({
      strength: 0,
      agility: 0,
      luck: 0,
      vitality: 0,
      wisdom: 0,
    });

    // Passive bonuses remain completely intact after reset
    const afterReset = computeAttributeBreakdown(hero);
    expect(afterReset.strength).toEqual({
      base: 0,
      skill: 2,
      gear: 0,
      buff: 0,
      total: 2,
    });
    expect(afterReset.vitality).toEqual({
      base: 0,
      skill: 2,
      gear: 0,
      buff: 0,
      total: 2,
    });
    expect(computeCharacterStats(hero).maxHp).toBeGreaterThan(100);
  });

  it('applies class-specific Attack scaling, computeAttackPower consistency, universal attribute utility, and hard caps', () => {
    expect(CLASS_ATTACK_SCALING.warrior).toEqual({
      primary: 'strength',
      primaryCoeff: 1.0,
      secondary: 'vitality',
      secondaryCoeff: 0.35,
    });
    expect(CLASS_ATTACK_SCALING.scout).toEqual({
      primary: 'agility',
      primaryCoeff: 0.85,
      secondary: 'luck',
      secondaryCoeff: 0.45,
    });
    expect(CLASS_ATTACK_SCALING.mage).toEqual({
      primary: 'wisdom',
      primaryCoeff: 1.35,
    });

    // Scout scales Attack from Agility + Luck, not Strength
    const scoutAccount = createInitialAccount(9000);
    const scout = scoutAccount.characters[0];
    resetFromTutorial(scout);
    scout.classNodeId = 'scout';
    scout.equipment = {};
    scout.attributes.agility = 20;
    scout.attributes.luck = 10;
    const scoutBreakdown = computeAttributeBreakdown(scout);
    const scoutStats = computeCharacterStats(scout);
    expect(scoutStats.attack).toBe(
      computeAttackPower(
        'scout',
        scout.level,
        scoutBreakdown,
        CLASS_TREE.scout.bonuses?.attack ?? 0
      )
    );

    // Mage scales Attack from Wisdom only
    const mageAccount = createInitialAccount(9100);
    const mage = mageAccount.characters[0];
    resetFromTutorial(mage);
    mage.classNodeId = 'mage';
    mage.equipment = {};
    mage.attributes.wisdom = 20;
    const mageBreakdown = computeAttributeBreakdown(mage);
    const mageStats = computeCharacterStats(mage);
    expect(mageStats.attack).toBe(
      computeAttackPower(
        'mage',
        mage.level,
        mageBreakdown,
        CLASS_TREE.mage.bonuses?.attack ?? 0
      )
    );
    expect(getAttributeRoleLabel('mage', 'wisdom')).toBe('Primary ATK');
    expect(getAttributeRoleLabel('mage', 'strength')).toBeNull();

    // Extreme stacking clamps to STAT_HARD_CAPS & universal secondary buffs still apply
    scout.attributes.agility = 9999;
    scout.attributes.strength = 20;
    scout.attributes.vitality = 20;
    scout.attributes.wisdom = 9999;
    const capped = computeCharacterStats(scout);
    expect(capped.attackSpeed).toBeLessThanOrEqual(STAT_HARD_CAPS.attackSpeedMax);
    expect(capped.evasion).toBeLessThanOrEqual(STAT_HARD_CAPS.evasionMax);
    expect(capped.cooldownReduction).toBeLessThanOrEqual(
      STAT_HARD_CAPS.cooldownReductionMax
    );
    expect(capped.hpRegen).toBe(5);
    expect(capped.knockbackResist).toBeGreaterThan(0);
  });
});
