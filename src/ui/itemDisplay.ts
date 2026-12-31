import { CLASS_TREE, isNodeInBranch } from '../core/data/classes';
import type {
  AttributeStats,
  CombatStats,
  EquipSlot,
  ItemDefinition,
  ItemRarity,
} from '../core/models/types';

export const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  head: 'Head',
  top: 'Top',
  bottoms: 'Bottom',
  gloves: 'Gloves',
  shoes: 'Shoes',
  cape: 'Cape',
  earrings: 'Earrings',
  necklace: 'Necklace',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  offhand: 'Offhand',
};

interface StatMeta {
  key: keyof CombatStats;
  label: string;
  percent?: boolean;
}

const STAT_META: StatMeta[] = [
  { key: 'attack', label: 'Attack' },
  { key: 'defense', label: 'Defense' },
  { key: 'maxHp', label: 'Max HP' },
  { key: 'maxMp', label: 'Max MP' },
  { key: 'attackSpeed', label: 'Attack Speed', percent: true },
  { key: 'critChance', label: 'Crit Chance', percent: true },
  { key: 'evasion', label: 'Evasion', percent: true },
  { key: 'moveSpeed', label: 'Move Speed' },
  { key: 'jumpForce', label: 'Jump Force' },
  { key: 'hpRegen', label: 'HP Regen' },
  { key: 'mpRegen', label: 'MP Regen' },
  { key: 'hpOnHit', label: 'HP on Hit' },
  { key: 'knockbackResist', label: 'KB Resist', percent: true },
  { key: 'cooldownReduction', label: 'Cooldown Red.', percent: true },
];

const ATTRIBUTE_META: Array<{ key: keyof AttributeStats; label: string }> = [
  { key: 'strength', label: 'Strength' },
  { key: 'agility', label: 'Agility' },
  { key: 'luck', label: 'Luck' },
  { key: 'vitality', label: 'Vitality' },
  { key: 'wisdom', label: 'Wisdom' },
];

export interface ItemStatRow {
  key: string;
  label: string;
  valueText: string;
  deltaText?: string;
  deltaTone?: 'pos' | 'neg';
}

function trimNumber(value: number): string {
  return String(Number(value.toFixed(1)));
}

function formatSigned(key: string, value: number): string {
  const meta = [...STAT_META].find((m) => m.key === key);
  const amount = meta?.percent ? trimNumber(value * 100) : trimNumber(value);
  const sign = value >= 0 ? '+' : '';
  return meta?.percent ? `${sign}${amount}%` : `${sign}${amount}`;
}

function formatDelta(key: string, value: number): string {
  const meta = [...STAT_META].find((m) => m.key === key);
  const amount = meta?.percent
    ? Number((value * 100).toFixed(1))
    : Number(value.toFixed(1));
  return `${amount > 0 ? '+' : ''}${amount}${meta?.percent ? '%' : ''}`;
}

/**
 * Builds the stat rows for an equipment tooltip.
 * Pass compareDef as undefined to hide deltas, or as null to compare
 * against an empty slot (all values shown as gains).
 */
export function getItemStatRows(
  def: ItemDefinition,
  compareDef?: ItemDefinition | null
): ItemStatRow[] {
  const rows: ItemStatRow[] = [];
  const bonuses = def.statBonuses ?? {};
  const compare = compareDef?.statBonuses ?? {};
  const showDelta = compareDef !== undefined;

  for (const meta of STAT_META) {
    const cur = bonuses[meta.key] ?? 0;
    const prev = compare[meta.key] ?? 0;
    if (cur === 0 && prev === 0) continue;
    const row: ItemStatRow = {
      key: meta.key,
      label: meta.label,
      valueText: cur === 0 ? '—' : formatSigned(meta.key, cur),
    };
    if (showDelta) {
      const diff = Number((cur - prev).toFixed(6));
      if (Math.abs(diff) > 0.0001) {
        row.deltaText = formatDelta(meta.key, diff);
        row.deltaTone = diff > 0 ? 'pos' : 'neg';
      }
    }
    rows.push(row);
  }

  const attrBonuses = def.attrBonuses ?? {};
  const compareAttrs = compareDef?.attrBonuses ?? {};
  for (const meta of ATTRIBUTE_META) {
    const cur = attrBonuses[meta.key] ?? 0;
    const prev = compareAttrs[meta.key] ?? 0;
    if (cur === 0 && prev === 0) continue;
    const row: ItemStatRow = {
      key: meta.key,
      label: meta.label,
      valueText: cur === 0 ? '—' : `${cur > 0 ? '+' : ''}${cur}`,
    };
    if (showDelta) {
      const diff = cur - prev;
      if (diff !== 0) {
        row.deltaText = `${diff > 0 ? '+' : ''}${diff}`;
        row.deltaTone = diff > 0 ? 'pos' : 'neg';
      }
    }
    rows.push(row);
  }

  return rows;
}

export interface ItemRequirementLine {
  text: string;
  unmet: boolean;
}

export function getItemRequirementLines(
  def: ItemDefinition,
  character?: { level: number; classNodeId: string }
): ItemRequirementLine[] {
  const lines: ItemRequirementLine[] = [];
  if (def.requiredLevel && def.requiredLevel > 1) {
    lines.push({
      text: `Requires Lv. ${def.requiredLevel}`,
      unmet: Boolean(character && character.level < def.requiredLevel),
    });
  }
  if (def.requiredClass && def.requiredClass.length > 0) {
    const names = def.requiredClass
      .map((id) => CLASS_TREE[id]?.name ?? id)
      .join(' / ');
    const unmet = Boolean(
      character &&
        character.classNodeId !== 'novice' &&
        !def.requiredClass.some((nodeId) =>
          isNodeInBranch(character.classNodeId as never, nodeId)
        )
    );
    lines.push({ text: `Class: ${names}`, unmet });
  }
  return lines;
}

export function getItemGlyph(def: ItemDefinition | undefined): string {
  if (!def) return '◆';
  if (def.category === 'equipment') {
    switch (def.slot) {
      case 'weapon':
        return '⚔';
      case 'offhand':
        return '🛡';
      case 'head':
        return '⌃';
      case 'top':
        return '▣';
      case 'bottoms':
        return '▤';
      case 'gloves':
        return '🧤';
      case 'shoes':
        return '👢';
      case 'cape':
        return '▷';
      case 'earrings':
        return '◇';
      case 'necklace':
        return '◎';
      case 'ring1':
      case 'ring2':
        return '○';
      default:
        return '⚔';
    }
  }
  if (def.category === 'consumable') {
    return def.consumableSubtype === 'scroll' ? '📜' : '🧪';
  }
  return '◆';
}

export function getItemCategoryLabel(def: ItemDefinition): string {
  if (def.category === 'equipment') {
    return def.slot ? SLOT_LABELS[def.slot] : 'Equipment';
  }
  if (def.category === 'consumable') {
    return def.consumableSubtype === 'scroll' ? 'Enhancement Scroll' : 'Potion';
  }
  return 'Material';
}

export function getConsumableEffectText(def: ItemDefinition): string {
  if (def.category !== 'consumable') return '';
  if (def.consumableSubtype === 'scroll') {
    return 'Used by the Blacksmith to upgrade gear.';
  }
  const parts: string[] = [];
  if (def.restoreEffect?.hp) parts.push(`Restores ${def.restoreEffect.hp} HP`);
  if (def.restoreEffect?.mp) parts.push(`Restores ${def.restoreEffect.mp} MP`);
  return parts.join(' · ');
}

/** Plain-text bonuses for aria labels and compact slots. */
export function formatItemBonuses(def: ItemDefinition | null | undefined): string {
  if (!def) return '';
  const parts: string[] = [];
  for (const row of getItemStatRows(def)) {
    parts.push(`${row.valueText} ${row.label}`);
  }
  return parts.join(', ');
}
