import type { ComponentChildren } from 'preact';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import type {
  CharacterState,
  EquipSlot,
  ItemDefinition,
  ItemInstance,
} from '../../core/models/types';
import {
  getItemQuantity,
  isStackableDefId,
  MAX_STACK_SIZE,
} from '../../core/systems/inventory';
import {
  getConsumableEffectText,
  getItemCategoryLabel,
  getItemGlyph,
  getItemRequirementLines,
  getItemStatRows,
  RARITY_LABELS,
} from '../itemDisplay';

interface ItemTooltipProps {
  item: ItemInstance;
  def: ItemDefinition;
  compareDef?: ItemDefinition | null;
  character?: Pick<CharacterState, 'level' | 'classNodeId'>;
  warning?: string;
  hint?: string;
  children?: ComponentChildren;
}

export function ItemTooltipContent({
  item,
  def,
  compareDef,
  character,
  warning,
  hint,
  children,
}: ItemTooltipProps) {
  const qty = getItemQuantity(item);
  const stackable = isStackableDefId(item.defId);
  const isEquipment = def.category === 'equipment';
  const requirements = isEquipment
    ? getItemRequirementLines(def, character)
    : [];
  const statRows = isEquipment ? getItemStatRows(def, compareDef) : [];
  const compareName = compareDef?.name;
  const effectText = getConsumableEffectText(def);

  return (
    <div class={`item-tip item-tip--${def.rarity}`}>
      <div class={`item-tip__header item-tip__header--${def.rarity}`}>
        <div class="item-tip__title-row">
          <span class="item-tip__glyph" aria-hidden="true">
            {getItemGlyph(def)}
          </span>
          <strong class="item-tip__name">{def.name}</strong>
        </div>
        <div class="item-tip__sub">
          <span class={`rarity-pill rarity-pill--${def.rarity}`}>
            {RARITY_LABELS[def.rarity]}
          </span>
          <span class="item-tip__type">{getItemCategoryLabel(def)}</span>
          {def.twoHanded && (
            <span class="item-tip__type">Two-Handed</span>
          )}
        </div>
      </div>

      {requirements.length > 0 && (
        <div class="item-tip__section item-tip__reqs">
          {requirements.map((line) => (
            <div
              key={line.text}
              class={`item-tip__req${line.unmet ? ' item-tip__req--unmet' : ''}`}
            >
              {line.text}
            </div>
          ))}
        </div>
      )}

      {isEquipment && statRows.length > 0 && (
        <div class="item-tip__section item-tip__stats tabular-nums">
          <div class="item-tip__section-title">Stats</div>
          {statRows.map((row) => (
            <div class="item-tip__stat-row" key={row.key}>
              <span class="item-tip__stat-label">{row.label}</span>
              <span class="item-tip__stat-values">
                <strong class="item-tip__stat-value">{row.valueText}</strong>
                {row.deltaText && (
                  <span
                    class={`stat-delta ${
                      row.deltaTone === 'pos'
                        ? 'stat-delta--pos'
                        : 'stat-delta--neg'
                    }`}
                  >
                    {row.deltaText}
                  </span>
                )}
              </span>
            </div>
          ))}
          {compareName && (
            <div class="item-tip__compare-note">
              Compared to {compareName}
            </div>
          )}
        </div>
      )}

      {!isEquipment && effectText && (
        <div class="item-tip__section item-tip__effect">
          {effectText}
        </div>
      )}

      {def.description && (
        <div class="item-tip__section item-tip__desc">{def.description}</div>
      )}

      <div class="item-tip__section item-tip__meta tabular-nums">
        {stackable && (
          <div class="item-tip__meta-row">
            <span>Quantity</span>
            <strong>
              {qty} / {MAX_STACK_SIZE}
            </strong>
          </div>
        )}
        <div class="item-tip__meta-row">
          <span>Sell value</span>
          <strong>{def.sellValue}g</strong>
        </div>
        <div class="item-tip__meta-row">
          <span>Binding</span>
          <strong>{item.tradable ? 'Tradable' : 'Untradable'}</strong>
        </div>
      </div>

      {warning && <div class="item-tip__warn">{warning}</div>}

      {hint && <div class="item-tip__hint">{hint}</div>}

      {children && <div class="item-tip__actions">{children}</div>}
    </div>
  );
}

export function getCompareDef(
  def: ItemDefinition,
  equippedBySlot?: Partial<Record<EquipSlot, ItemInstance>>
): ItemDefinition | null {
  if (!equippedBySlot || def.category !== 'equipment' || !def.slot) return null;
  const equipped = equippedBySlot[def.slot];
  if (!equipped) return null;
  return ITEM_DEFINITIONS[equipped.defId] ?? null;
}
