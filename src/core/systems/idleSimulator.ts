import { ITEM_DEFINITIONS } from '../data/items';
import { IDLE_ZONES } from '../data/maps';
import type {
  AccountState,
  CharacterState,
  ItemInstance,
  OfflineReport,
} from '../models/types';
import { addItemToBag, createItemInstance } from './inventory';
import { grantCharacterXp } from './progression';
import { computeCharacterStats } from './stats';

export function computeIdleEfficiency(
  char: CharacterState,
  zoneId: string
): number {
  const zone = IDLE_ZONES.find((z) => z.id === zoneId);
  if (!zone) return 0.25;

  const stats = computeCharacterStats(char);
  const estDps = stats.attack * stats.attackSpeed * (1 + stats.critChance * (stats.critMultiplier - 1));
  const dpsRatio = estDps / Math.max(1, zone.targetDps);
  const defRatio = (stats.defense + stats.maxHp * 0.05) / Math.max(1, zone.targetDefense + 5);

  const combined = Math.min(1.0, (dpsRatio * 0.6 + defRatio * 0.4));
  return Math.max(0.25, Number(combined.toFixed(2)));
}

export function simulateOfflineProgress(
  account: AccountState,
  nowMs: number,
  rng: () => number = Math.random
): OfflineReport {
  const rawElapsedSec = Math.max(0, Math.floor((nowMs - account.lastSavedAt) / 1000));
  const cappedSeconds = Math.min(rawElapsedSec, account.offlineCapSeconds);
  const wasCapped = rawElapsedSec > account.offlineCapSeconds;

  const results: OfflineReport['results'] = [];

  if (cappedSeconds >= 5) {
    const minutes = cappedSeconds / 60;

    for (const char of account.characters) {
      if (!char.idleAssignment) continue;
      const zone = IDLE_ZONES.find((z) => z.id === char.idleAssignment!.zoneId);
      if (!zone) continue;

      const efficiency = computeIdleEfficiency(char, zone.id);
      const xpGained = Math.floor(zone.xpPerMinute * minutes * efficiency);
      const goldGained = Math.floor(zone.goldPerMinute * minutes * efficiency);

      const prevLevel = char.level;
      grantCharacterXp(char, xpGained);
      account.gold += goldGained;

      const materialsGained: Record<string, number> = {};
      for (const mat of zone.materialRewards) {
        const qty = Math.floor(mat.perMinute * minutes * efficiency);
        if (qty > 0) {
          materialsGained[mat.itemId] = (materialsGained[mat.itemId] ?? 0) + qty;
          account.bankMaterials[mat.itemId] =
            (account.bankMaterials[mat.itemId] ?? 0) + qty;
        }
      }

      const itemsGained: ItemInstance[] = [];
      // Cap discrete drop rolls per offline session to keep computation O(1)
      const rollSteps = Math.min(120, Math.max(1, Math.floor(minutes)));
      const minutesPerStep = minutes / rollSteps;

      for (const drop of zone.itemDropTable) {
        const stepChance = Math.min(0.85, drop.chancePerMinute * minutesPerStep * efficiency);
        for (let i = 0; i < rollSteps; i++) {
          if (rng() < stepChance && ITEM_DEFINITIONS[drop.itemId]) {
            const inst = createItemInstance(drop.itemId);
            if (addItemToBag(char, inst)) {
              itemsGained.push(inst);
            }
          }
        }
      }

      results.push({
        characterId: char.id,
        characterName: char.name,
        activity: char.idleAssignment.activity,
        zoneId: zone.id,
        efficiency,
        xpGained,
        goldGained,
        materialsGained,
        itemsGained,
        leveledUpTo: char.level > prevLevel ? char.level : undefined,
      });
    }
  }

  account.lastSavedAt = nowMs;

  return {
    elapsedSeconds: rawElapsedSec,
    cappedSeconds,
    wasCapped,
    results,
  };
}
