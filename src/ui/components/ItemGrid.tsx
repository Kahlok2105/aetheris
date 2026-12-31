import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import type {
  CharacterState,
  EquipSlot,
  ItemDefinition,
  ItemInstance,
} from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import {
  formatItemBonuses,
  getItemGlyph,
  RARITY_LABELS,
} from '../itemDisplay';
import { GameButton } from './GameButton';
import { getCompareDef, ItemTooltipContent } from './ItemTooltip';

export type ItemGridMode = 'equipment' | 'bank-bag' | 'bank-storage';

interface ItemGridProps {
  items: ItemInstance[];
  mode: ItemGridMode;
  equippedBySlot?: Partial<Record<EquipSlot, ItemInstance>>;
  character?: Pick<CharacterState, 'level' | 'classNodeId'>;
  emptyText?: string;
  onEquip?: (item: ItemInstance, def: ItemDefinition) => void;
  onDrop?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
  onDeposit?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
  onWithdraw?: (item: ItemInstance, def: ItemDefinition | undefined) => void;
}

export function ItemGrid({
  items,
  mode,
  equippedBySlot,
  character,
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

        const equippedDef = def
          ? getCompareDef(def, equippedBySlot)
          : null;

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

        const hint =
          mode === 'equipment'
            ? def?.category === 'equipment'
              ? 'Double-click to equip'
              : isPotion
                ? 'Equip to assign to the hotbar.'
                : undefined
            : mode === 'bank-bag'
              ? item.tradable
                ? 'Click to deposit'
                : undefined
              : 'Click to withdraw';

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
              onDblClick={() => {
                if (mode === 'equipment' && def && isEquippable) {
                  triggerPrimaryAction();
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

            {isActive && def && (
              <div
                ref={tooltipRef}
                class={`item-tooltip item-tooltip--${def.rarity}`}
                role="tooltip"
                style={{
                  top: `${tooltipPos?.top ?? -9999}px`,
                  left: `${tooltipPos?.left ?? -9999}px`,
                }}
              >
                <ItemTooltipContent
                  item={item}
                  def={def}
                  compareDef={equippedDef}
                  character={character}
                  warning={
                    isBlockedInBank
                      ? 'Untradable items cannot enter the Account Bank.'
                      : undefined
                  }
                  hint={hint}
                >
                  {mode === 'equipment' && (
                    <>
                      {isEquippable && (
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
                </ItemTooltipContent>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
