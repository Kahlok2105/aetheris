import { ITEM_DEFINITIONS } from '../data/items';

export interface DropEntry {
  itemId: string;
  chance: number;
}

export interface TimedDropEntry {
  itemId: string;
  chancePerMinute: number;
}

export const IDLE_DROP_MAX_STEPS = 120;
export const IDLE_DROP_CHANCE_CAP = 0.85;

/**
 * Roll every entry independently. The RNG is always called once per entry,
 * even when the entry cannot drop, so deterministic RNG sequences stay stable.
 */
export function rollDropTable(
  dropTable: readonly DropEntry[],
  rng: () => number = Math.random
): string[] {
  const drops: string[] = [];
  for (const entry of dropTable) {
    const roll = rng();
    if (roll < entry.chance && ITEM_DEFINITIONS[entry.itemId]) {
      drops.push(entry.itemId);
    }
  }
  return drops;
}

/**
 * Roll the timed drop table for an offline session.
 * Keeps the 120-step cap and 0.85 per-step clamp, and loops entry-major
 * (entry first, steps second) to match the previous RNG call order.
 */
export function rollIdleDropTable(
  dropTable: readonly TimedDropEntry[],
  minutes: number,
  efficiency: number,
  rng: () => number = Math.random
): string[] {
  const steps = Math.min(
    IDLE_DROP_MAX_STEPS,
    Math.max(1, Math.floor(minutes))
  );
  const minutesPerStep = minutes / steps;
  const drops: string[] = [];

  for (const entry of dropTable) {
    const stepChance = Math.min(
      IDLE_DROP_CHANCE_CAP,
      entry.chancePerMinute * minutesPerStep * efficiency
    );
    for (let i = 0; i < steps; i++) {
      const rolled = rollDropTable(
        [{ itemId: entry.itemId, chance: stepChance }],
        rng
      );
      if (rolled.length > 0) {
        drops.push(entry.itemId);
      }
    }
  }

  return drops;
}
