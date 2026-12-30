import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import type {
  CombatStats,
  EquipSlot,
  ItemDefinition,
  ItemInstance,
  ItemRarity,
} from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import { GameButton } from './GameButton';

export type ItemGridMode = 'equipment' | 'bank-bag' | 'bank-storage';

interface ItemGridProps {
  items: ItemInstance[];
  mode: ItemGridMode;
  equippedBySlot?: Partial<Record<EquipSlot, ItemInstance>>;
  emptyText?: string;
  onEquip?: (item: ItemInstance, def: ItemDefinition) => void;
  onDrop?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
  onDeposit?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
  onWithdraw?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
}

const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
};

const STAT_KEYS: Array<{
  key: keyof CombatStats;
  label: string;
  percent?: boolean;
}> = [
  { key: 'attack', label: 'Atk' },
  { key: 'defense', label: 'Def' },
  { key: 'maxHp', label: 'HP' },
  { key: 'maxMp', label: 'MP' },
  { key: 'moveSpeed', label: 'Spd' },
  { key: 'attackSpeed', label: 'Atk Spd', percent: true },
  { key: 'critChance', label: 'Crit', percent: true },
  { key: 'evasion', label: 'Eva', percent: true },
  { key: 'jumpForce', label: 'Jump' },
  { key: 'hpRegen', label: 'HP/s' },
  { key: 'mpRegen', label: 'MP/s' },
  { key: 'hpOnHit', label: 'HP on Hit' },
  { key: 'knockbackResist', label: 'KB Res', percent: true },
  { key: 'cooldownReduction', label: 'CDR', percent: true },
];

function formatPercentBonus(value: number): number {
  return Number((value * 100).toFixed(1));
}

function formatItemBonuses(def: ItemDefinition | null | undefined): string {
  if (!def?.statBonuses) return '';
  const b = def.statBonuses;
  const parts: string[] = [];
  if (b.attack) parts.push(`+${b.attack} Atk`);
  if (b.defense) parts.push(`+${b.defense} Def`);
  if (b.maxHp) parts.push(`+${b.maxHp} HP`);
  if (b.maxMp) parts.push(`+${b.maxMp} MP`);
  if (b.moveSpeed) parts.push(`+${Math.round(b.moveSpeed)} Spd`);
  if (b.attackSpeed) parts.push(`+${formatPercentBonus(b.attackSpeed)}% Atk Spd`);
  if (b.critChance) parts.push(`+${formatPercentBonus(b.critChance)}% Crit`);
  if (b.evasion) parts.push(`+${formatPercentBonus(b.evasion)}% Eva`);
  if (b.jumpForce) parts.push(`+${Math.round(b.jumpForce)} Jump`);
  if (b.hpRegen) parts.push(`+${b.hpRegen} HP/s`);
  if (b.mpRegen) parts.push(`+${b.mpRegen} MP/s`);
  if (b.hpOnHit) parts.push(`+${b.hpOnHit} HP on Hit`);
  if (b.knockbackResist) {
    parts.push(`+${formatPercentBonus(b.knockbackResist)}% KB Res`);
  }
  if (b.cooldownReduction) {
    parts.push(`+${formatPercentBonus(b.cooldownReduction)}% CDR`);
  }
  return parts.join(', ');
}

function getEquipmentDeltas(
  candidate: ItemDefinition,
  equippedDef: ItemDefinition | null | undefined
): Array<{ label: string; delta: number }> {
  const deltas: Array<{ label: string; delta: number }> = [];
  for (const { key, label, percent } of STAT_KEYS) {
    const nextVal = candidate.statBonuses?.[key] ?? 0;
    const prevVal = equippedDef?.statBonuses?.[key] ?? 0;
    const diff = Math.round((nextVal - prevVal) * (percent ? 100 : 1));
    if (diff !== 0) {
      deltas.push({ label, delta: diff });
    }
  }
  return deltas;
}

function getItemGlyph(def: ItemDefinition | undefined): string {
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

export function ItemGrid({
  items,
  mode,
  equippedBySlot,
  emptyText = 'Empty',
  onEquip,
  onDrop,
  onDeposit,
  onWithdraw,
}: ItemGridProps) {
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [lastPointerType, setLastPointerType] = useState<string>('mouse');
  const [tooltipPos, setTooltipPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = (uid: string) => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setActiveUid((curr) => (curr === uid ? null : curr));
    }, 180);
  };

  const updateTooltipPosition = () => {
    if (!activeUid) return;
    const trigger = slotRefs.current[activeUid];
    const tooltip = tooltipRef.current;
    if (!trigger || !tooltip) return;

    const tooltipRect = tooltip.getBoundingClientRect();
    const triggerRect = trigger.getBoundingClientRect();
    const margin = 8;
    const offset = 10;
    const pointer = pointerRef.current;
    // Anchor the tooltip next to the cursor so there is no gap to cross
    // when moving from the item slot into the tooltip actions.
    const anchorX = pointer
      ? pointer.x
      : triggerRect.left + triggerRect.width / 2;
    const anchorY = pointer ? pointer.y : triggerRect.bottom;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const tipW = tooltipRect.width;
    const tipH = tooltipRect.height;

    let left = anchorX + offset;
    let top = anchorY + offset;
    if (left + tipW > viewportW - margin) {
      left = anchorX - offset - tipW;
    }
    if (top + tipH > viewportH - margin) {
      top = anchorY - offset - tipH;
    }
    left = Math.max(margin, Math.min(left, viewportW - margin - tipW));
    top = Math.max(margin, Math.min(top, viewportH - margin - tipH));

    setTooltipPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!activeUid) {
      setTooltipPos(null);
      return;
    }
    updateTooltipPosition();
    const handleReflow = () => updateTooltipPosition();
    window.addEventListener('resize', handleReflow);
    window.addEventListener('scroll', handleReflow, true);
    return () => {
      window.removeEventListener('resize', handleReflow);
      window.removeEventListener('scroll', handleReflow, true);
    };
  }, [activeUid]);

  useLayoutEffect(() => {
    return () => {
      cancelClose();
    };
  }, []);

  if (items.length === 0) {
    return <span class="dialog-empty">{emptyText}</span>;
  }

  return (
    <div class="item-grid" role="list">
      {items.map((item) => {
        const def = ITEM_DEFINITIONS[item.defId];
        const qty = getItemQuantity(item);
        const bonusText = formatItemBonuses(def);
        const isActive = activeUid === item.uid;
        const isPotion =
          def?.category === 'consumable' && def?.consumableSubtype === 'potion';
        const isEquippable = def?.category === 'equipment' || isPotion;
        const isBlockedInBank = mode === 'bank-bag' && !item.tradable;

        const equippedInSlot =
          mode === 'equipment' && def?.slot && equippedBySlot
            ? equippedBySlot[def.slot]
            : undefined;
        const equippedDef = equippedInSlot
          ? ITEM_DEFINITIONS[equippedInSlot.defId]
          : undefined;
        const deltas =
          mode === 'equipment' && def?.category === 'equipment'
            ? getEquipmentDeltas(def, equippedDef)
            : [];

        const triggerPrimaryAction = () => {
          if (mode === 'bank-bag') {
            onDeposit?.(item, def);
            setActiveUid(null);
            return;
          }
          if (mode === 'bank-storage') {
            onWithdraw?.(item, def);
            setActiveUid(null);
            return;
          }
          if (def && isEquippable) {
            onEquip?.(item, def);
            setActiveUid(null);
          }
        };

        const ariaLabel = `${def?.name ?? item.defId}${qty > 1 ? ` x${qty}` : ''}${
          def?.rarity ? ` (${RARITY_LABELS[def.rarity]})` : ''
        }, ${item.tradable ? 'Tradable' : 'Untradable'}${
          bonusText ? `. ${bonusText}` : ''
        }`;

        return (
          <div
            key={item.uid}
            role="listitem"
            class={`item-slot-wrap${isActive ? ' item-slot-wrap--active' : ''}`}
            onMouseEnter={(e) => {
              cancelClose();
              pointerRef.current = { x: e.clientX, y: e.clientY };
              setActiveUid(item.uid);
            }}
            onMouseMove={(e) => {
              if (lastPointerType !== 'touch') {
                pointerRef.current = { x: e.clientX, y: e.clientY };
              }
            }}
            onMouseLeave={() => {
              if (lastPointerType === 'touch') return;
              scheduleClose(item.uid);
            }}
          >
            <button
              ref={(el) => {
                slotRefs.current[item.uid] = el;
              }}
              type="button"
              class={`item-slot item-slot--${def?.rarity ?? 'common'}${
                isActive ? ' item-slot--active' : ''
              }${isBlockedInBank ? ' item-slot--locked' : ''}`}
              aria-label={ariaLabel}
              aria-disabled={isBlockedInBank || undefined}
              onPointerDown={(e) => {
                setLastPointerType(e.pointerType || 'mouse');
              }}
              onFocus={() => setActiveUid(item.uid)}
              onClick={() => {
                if (lastPointerType === 'touch') {
                  if (activeUid !== item.uid) {
                    setActiveUid(item.uid);
                    return;
                  }
                }
                if (mode === 'bank-bag' || mode === 'bank-storage') {
                  triggerPrimaryAction();
                } else {
                  setActiveUid((curr) => (curr === item.uid ? null : item.uid));
                }
              }}
            >
              <span class="item-slot__glyph" aria-hidden="true">
                {getItemGlyph(def)}
              </span>
              {qty > 1 && (
                <span class="item-slot__qty tabular-nums">x{qty}</span>
              )}
              {!item.tradable && (
                <span class="item-slot__bound" aria-hidden="true" title="Untradable">
                  🔒
                </span>
              )}
            </button>

            {isActive && (
              <div
                ref={tooltipRef}
                class="item-tooltip"
                role="tooltip"
                style={{
                  top: `${tooltipPos?.top ?? -9999}px`,
                  left: `${tooltipPos?.left ?? -9999}px`,
                }}
              >
                <div class="item-tooltip__head">
                  <strong>
                    {def?.name ?? item.defId}
                    {qty > 1 ? ` x${qty}` : ''}
                  </strong>
                  {def?.rarity && (
                    <span class={`rarity-pill rarity-pill--${def.rarity}`}>
                      {RARITY_LABELS[def.rarity]}
                    </span>
                  )}
                </div>

                <div class="item-tooltip__tags">
                  <span
                    class={`tag ${item.tradable ? 'tag-tradable' : 'tag-bound'}`}
                  >
                    {item.tradable ? 'Tradable' : 'Untradable'}
                  </span>
                </div>

                {bonusText && (
                  <div class="item-tooltip__stats tabular-nums">{bonusText}</div>
                )}

                {deltas.length > 0 && (
                  <div class="stat-delta-row tabular-nums">
                    {deltas.map((d) => (
                      <span
                        key={d.label}
                        class={`stat-delta ${
                          d.delta > 0 ? 'stat-delta--pos' : 'stat-delta--neg'
                        }`}
                      >
                        {d.delta > 0 ? `+${d.delta}` : d.delta} {d.label}
                      </span>
                    ))}
                  </div>
                )}

                {isBlockedInBank && (
                  <div class="item-tooltip__warn">
                    Untradable items cannot enter the Account Bank.
                  </div>
                )}

                <div class="item-tooltip__actions">
                  {mode === 'equipment' && (
                    <>
                      {isEquippable && def && (
                        <GameButton
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            onEquip?.(item, def);
                            setActiveUid(null);
                          }}
                        >
                          Equip
                        </GameButton>
                      )}
                      <GameButton
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          onDrop?.(item, def);
                          setActiveUid(null);
                        }}
                      >
                        Drop
                      </GameButton>
                    </>
                  )}
                  {mode === 'bank-bag' && (
                    <GameButton
                      variant="primary"
                      size="sm"
                      disabled={!item.tradable}
                      disabledReason="Untradable items cannot enter the Account Bank"
                      onClick={() => {
                        onDeposit?.(item, def);
                        setActiveUid(null);
                      }}
                    >
                      Deposit
                    </GameButton>
                  )}
                  {mode === 'bank-storage' && (
                    <GameButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onWithdraw?.(item, def);
                        setActiveUid(null);
                      }}
                    >
                      Withdraw
                    </GameButton>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
