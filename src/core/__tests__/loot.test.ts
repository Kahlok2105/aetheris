import { describe, expect, it } from 'vitest';
import { ITEM_DEFINITIONS } from '../data/items';
import { IDLE_ZONES } from '../data/maps';
import { MONSTER_DEFINITIONS } from '../data/mobs';
import { createInitialAccount } from '../store/gameStore';
import { simulateOfflineProgress } from '../systems/idleSimulator';
import { rollDropTable, rollIdleDropTable } from '../systems/loot';
import { resetFromTutorial } from '../systems/progression';

describe('Loot rolling', () => {
  it('rolls all entries with a low RNG, including materials and equipment', () => {
    const drops = rollDropTable(MONSTER_DEFINITIONS.moss_slime.dropTable, () => 0);
    expect(drops).toEqual([
      'mat_slime_gel',
      'eq_sweaty_headband',
      'wpn_rusty_sword',
      'eq_leather_cap',
      'eq_oak_buckler',
      'eq_copper_ring',
    ]);
    expect(ITEM_DEFINITIONS.mat_slime_gel.category).toBe('material');
  });

  it('returns nothing when the RNG is above every chance', () => {
    expect(rollDropTable(MONSTER_DEFINITIONS.moss_slime.dropTable, () => 0.99)).toEqual([]);
  });

  it('rolls independent mixed results deterministically', () => {
    // stone_boar: mat_iron_ore 0.35, eq_maple_cape 0.05, wpn_gale_recurve 0.03
    expect(rollDropTable(MONSTER_DEFINITIONS.stone_boar.dropTable, () => 0.1)).toEqual([
      'mat_iron_ore',
    ]);
    expect(rollDropTable(MONSTER_DEFINITIONS.stone_boar.dropTable, () => 0.02)).toEqual([
      'mat_iron_ore',
      'eq_maple_cape',
      'wpn_gale_recurve',
    ]);
    // Boss material drop: mat_golem_core 0.8
    expect(rollDropTable(MONSTER_DEFINITIONS.moss_golem.dropTable, () => 0.5)).toEqual([
      'mat_golem_core',
    ]);
  });

  it('handles edge chances, unknown item ids, and all item categories', () => {
    expect(rollDropTable([{ itemId: 'mat_slime_gel', chance: 0.5 }], () => 0.5)).toEqual([]);
    expect(rollDropTable([{ itemId: 'mat_slime_gel', chance: 1 }], () => 0.999)).toEqual([
      'mat_slime_gel',
    ]);
    expect(rollDropTable([{ itemId: 'mat_slime_gel', chance: 0 }], () => 0)).toEqual([]);
    expect(rollDropTable([], () => 0)).toEqual([]);

    expect(
      rollDropTable(
        [
          { itemId: 'unknown_item', chance: 1 },
          { itemId: 'mat_iron_ore', chance: 1 },
        ],
        () => 0
      )
    ).toEqual(['mat_iron_ore']);

    const mixed = rollDropTable(
      [
        { itemId: 'mat_iron_ore', chance: 1 },
        { itemId: 'con_hp_potion_s', chance: 1 },
        { itemId: 'eq_oak_buckler', chance: 1 },
      ],
      () => 0
    );
    expect(mixed).toEqual(['mat_iron_ore', 'con_hp_potion_s', 'eq_oak_buckler']);
    expect(mixed.map((id) => ITEM_DEFINITIONS[id].category)).toEqual([
      'material',
      'consumable',
      'equipment',
    ]);
  });

  it('caps idle drop rolls at 120 steps', () => {
    const drops = rollIdleDropTable(
      [{ itemId: 'mat_slime_gel', chancePerMinute: 1 }],
      1000,
      1,
      () => 0
    );
    expect(drops).toHaveLength(120);
    expect(drops.every((id) => id === 'mat_slime_gel')).toBe(true);
  });

  it('clamps idle step chance to 0.85', () => {
    const table = [{ itemId: 'mat_slime_gel', chancePerMinute: 100 }];
    expect(rollIdleDropTable(table, 1, 1, () => 0.84)).toEqual(['mat_slime_gel']);
    expect(rollIdleDropTable(table, 1, 1, () => 0.86)).toEqual([]);
  });

  it('applies the efficiency multiplier to idle step chance', () => {
    const table = [{ itemId: 'mat_slime_gel', chancePerMinute: 0.5 }];
    // 0.5 * 1 minute * 0.5 efficiency = 0.25
    expect(rollIdleDropTable(table, 1, 0.5, () => 0.24)).toEqual(['mat_slime_gel']);
    expect(rollIdleDropTable(table, 1, 0.5, () => 0.26)).toEqual([]);
    // 0.5 * 1 minute * 0.25 efficiency = 0.125
    expect(rollIdleDropTable(table, 1, 0.25, () => 0.12)).toEqual(['mat_slime_gel']);
    expect(rollIdleDropTable(table, 1, 0.25, () => 0.13)).toEqual([]);
  });

  it('rolls idle drops entry-major (entry first, steps second) and filters unknown ids', () => {
    const table = [
      { itemId: 'mat_slime_gel', chancePerMinute: 0.5 },
      { itemId: 'mat_iron_ore', chancePerMinute: 0.5 },
    ];
    const seq = [0.1, 0.9, 0.1, 0.9];
    let i = 0;
    const drops = rollIdleDropTable(table, 2, 1, () => seq[i++ % seq.length]);
    // Entry-major: entry A consumes 0.1 (hit) and 0.9 (miss); entry B repeats.
    expect(drops).toEqual(['mat_slime_gel', 'mat_iron_ore']);

    expect(
      rollIdleDropTable([{ itemId: 'unknown_item', chancePerMinute: 1 }], 1, 1, () => 0)
    ).toEqual([]);
  });

  it('simulateOfflineProgress still grants every zone item through the loot module', () => {
    const startMs = 10_000;
    const account = createInitialAccount(startMs);
    const hero = account.characters[0];
    resetFromTutorial(hero);
    hero.bag = [];
    hero.idleAssignment = {
      activity: 'monster_drops',
      zoneId: 'idle_meadow_hunt',
      startedAt: startMs,
    };

    const report = simulateOfflineProgress(account, startMs + 60_000, () => 0);
    const expected = (IDLE_ZONES.find((z) => z.id === 'idle_meadow_hunt')?.itemDropTable ?? []).map(
      (d) => d.itemId
    );

    expect(report.results).toHaveLength(1);
    expect(report.results[0].itemsGained.map((i) => i.defId)).toEqual(expected);
    expect(hero.bag.map((i) => i.defId)).toEqual(expected);
  });
});
