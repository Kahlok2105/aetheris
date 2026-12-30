import { useEffect, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ALL_EQUIP_SLOTS,
  type ActionResult,
  type AttributeStats,
  type EquipSlot,
  type ItemDefinition,
  type ItemRarity,
} from '../../core/models/types';
import {
  computeAttributeBreakdown,
  getAttributeRoleLabel,
} from '../../core/systems/stats';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { ItemGrid } from './ItemGrid';
import { Modal } from './Modal';
import { ProgressBar } from './ProgressBar';
import { SkillsModal } from './SkillsModal';

export type ModalTab = 'none' | 'character' | 'inventory' | 'skills';
type MobileEquipPane = 'equipped' | 'bag';
type PaperdollSlotId = EquipSlot;

interface ModalProps {
  tab: ModalTab;
  bridge: UiBridge;
  snapshot: UiSnapshot;
  onClose: () => void;
  onFeedback: (result: ActionResult, successMessage?: string) => void;
}

const SLOT_LABELS: Record<PaperdollSlotId, string> = {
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

const SLOT_SHORT_LABELS: Record<PaperdollSlotId, string> = {
  weapon: 'Weapon',
  head: 'Head',
  top: 'Top',
  bottoms: 'Bottom',
  gloves: 'Gloves',
  shoes: 'Shoes',
  cape: 'Cape',
  earrings: 'Earrings',
  necklace: 'Neck',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  offhand: 'Offhand',
};

const SLOT_GLYPHS: Record<PaperdollSlotId, string> = {
  head: '⌃',
  necklace: '◎',
  earrings: '◇',
  ring1: '○',
  ring2: '○',
  top: '▣',
  bottoms: '▤',
  gloves: '🧤',
  cape: '▷',
  weapon: '⚔',
  shoes: '👢',
  offhand: '🛡',
};

const PAPERDOLL_LEFT: PaperdollSlotId[] = ['necklace', 'earrings', 'ring1', 'ring2'];
const PAPERDOLL_RIGHT: PaperdollSlotId[] = ['top', 'bottoms', 'gloves', 'cape'];
const PAPERDOLL_BOTTOM: PaperdollSlotId[] = ['weapon', 'shoes', 'offhand'];

const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
};

const ATTR_LIST: Array<{ key: keyof AttributeStats; label: string; effect: string }> = [
  { key: 'strength', label: 'Strength', effect: '+Def & KB Resist' },
  { key: 'agility', label: 'Agility', effect: '+Atk Spd, Move, Eva' },
  { key: 'luck', label: 'Luck', effect: '+Crit & Crit DMG' },
  { key: 'vitality', label: 'Vitality', effect: '+HP, Def, HP Regen' },
  { key: 'wisdom', label: 'Wisdom', effect: '+MP, MP Regen, CDR' },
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

export function GameModals({
  tab,
  bridge,
  snapshot,
  onClose,
  onFeedback,
}: ModalProps) {
  const [pendingPotionUid, setPendingPotionUid] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobileEquipPane>('equipped');
  const [inspectedSlot, setInspectedSlot] = useState<PaperdollSlotId | null>(null);
  const [inspectedAttr, setInspectedAttr] = useState<keyof AttributeStats | null>(
    null
  );
  const [lastPointerType, setLastPointerType] = useState<string>('mouse');

  useEffect(() => {
    setPendingPotionUid(null);
    setConfirmReset(false);
    setInspectedSlot(null);
    setInspectedAttr(null);
  }, [tab]);

  const {
    character: char,
    stats,
    attributeBreakdown,
    attributeRoles,
    className,
    xpNeeded,
    hotbarEntries,
  } = snapshot;
  const breakdown = attributeBreakdown ?? computeAttributeBreakdown(char);

  const pendingPotionItem = pendingPotionUid
    ? char.bag.find((i) => i.uid === pendingPotionUid)
    : undefined;
  const pendingPotionDef = pendingPotionItem
    ? ITEM_DEFINITIONS[pendingPotionItem.defId]
    : undefined;

  const title =
    tab === 'character'
      ? `${char.name} — ${className}`
      : tab === 'skills'
        ? 'Skills'
        : 'Equipment';

  const renderSlotTooltip = (slotId: PaperdollSlotId) => {
    if (inspectedSlot !== slotId) return null;
    const eq = char.equipment[slotId];
    const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
    const bonusText = formatItemBonuses(def);

    const posClass =
      slotId === 'head'
        ? 'paperdoll-tooltip--below-center'
        : slotId === 'necklace'
          ? 'paperdoll-tooltip--below-left'
          : slotId === 'top'
            ? 'paperdoll-tooltip--below-right'
            : slotId === 'earrings' || slotId === 'ring1' || slotId === 'ring2' || slotId === 'weapon'
              ? 'paperdoll-tooltip--above-left'
              : slotId === 'bottoms' || slotId === 'gloves' || slotId === 'cape' || slotId === 'offhand'
                ? 'paperdoll-tooltip--above-right'
                : 'paperdoll-tooltip--above-center';

    return (
      <div class={`paperdoll-tooltip ${posClass}`} role="tooltip">
        <div class="paperdoll-tooltip__head">
          <strong>{def ? def.name : SLOT_LABELS[slotId]}</strong>
          {def ? (
            <span class={`rarity-pill rarity-pill--${def.rarity}`}>
              {RARITY_LABELS[def.rarity]}
            </span>
          ) : (
            <span class="text-muted text-small">Empty</span>
          )}
        </div>
        <div class="paperdoll-tooltip__meta tabular-nums">
          {def
            ? `${SLOT_LABELS[slotId]}${bonusText ? ` · ${bonusText}` : ''}`
            : `${SLOT_LABELS[slotId]} slot`}
        </div>
        {def && (
          <div class="paperdoll-tooltip__hint">
            Click or double-tap to unequip
          </div>
        )}
      </div>
    );
  };

  const renderPaperdollSlot = (slotId: PaperdollSlotId) => {
    const eq = char.equipment[slotId];
    const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
    const bonusText = formatItemBonuses(def);
    const isInspected = inspectedSlot === slotId;

    const ariaLabel = def
      ? `${def.name} (${RARITY_LABELS[def.rarity]}) — ${SLOT_LABELS[slotId]}${bonusText ? `. ${bonusText}` : ''}. Click or double-tap to unequip.`
      : `${SLOT_LABELS[slotId]} slot — Empty`;

    return (
      <div key={slotId} class="paperdoll-slot-wrap">
        <button
          type="button"
          class={`paperdoll-slot ${
            def
              ? `paperdoll-slot--filled paperdoll-slot--${def.rarity}`
              : 'paperdoll-slot--empty'
          }${isInspected ? ' paperdoll-slot--active' : ''}`}
          aria-label={ariaLabel}
          onPointerDown={(e) => {
            setLastPointerType(e.pointerType || 'mouse');
          }}
          onMouseEnter={() => setInspectedSlot(slotId)}
          onMouseLeave={() =>
            setInspectedSlot((curr) => (curr === slotId ? null : curr))
          }
          onFocus={() => setInspectedSlot(slotId)}
          onBlur={() =>
            setInspectedSlot((curr) => (curr === slotId ? null : curr))
          }
          onClick={() => {
            if (!eq) {
              setInspectedSlot((curr) => (curr === slotId ? null : slotId));
              return;
            }
            if (lastPointerType === 'touch') {
              if (inspectedSlot !== slotId) {
                setInspectedSlot(slotId);
                return;
              }
            }
            const res = bridge.unequipSlot(slotId);
            setInspectedSlot(null);
            onFeedback(res, `Unequipped ${def?.name ?? SLOT_LABELS[slotId]}.`);
          }}
        >
          <span class="paperdoll-slot__glyph" aria-hidden="true">
            {SLOT_GLYPHS[slotId]}
          </span>
          <span class="paperdoll-slot__label">{SLOT_SHORT_LABELS[slotId]}</span>
        </button>
        {renderSlotTooltip(slotId)}
      </div>
    );
  };

  return (
    <Modal open={tab !== 'none'} title={title} onClose={onClose}>
      {tab === 'character' && (
        <>
          <div class="char-header">
            <div class="char-header__preview" aria-hidden="true">
              <span
                class="pixel-sprite"
                style={{
                  width: '56px',
                  height: '56px',
                  backgroundImage: "url('assets/sprites/player/playerbase_sheet.png')",
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: `${-2 * (56 / 64)}px ${-2 * (56 / 64)}px`,
                  backgroundSize: `${398 * (56 / 64)}px ${464 * (56 / 64)}px`,
                }}
              />
            </div>
            <div class="char-header__info">
              <div class="char-header__title-row">
                <span class="char-header__level tabular-nums">Lv. {char.level}</span>
                <strong class="char-header__name">{char.name}</strong>
                <span class="char-header__meta">{className}</span>
              </div>
              <ProgressBar
                label="XP"
                current={char.xp}
                max={xpNeeded}
                tone="xp"
              />
            </div>
          </div>

          {confirmReset && (
            <div class="confirm-bar" role="alert">
              <span>
                Clear your profile and return to <strong>Tutorial Meadow</strong>?
              </span>
              <div class="row-actions">
                <GameButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const res = bridge.resetProfile();
                    setConfirmReset(false);
                    onClose();
                    onFeedback(res, 'Profile reset! Returned to Tutorial Meadow.');
                  }}
                >
                  Confirm Reset
                </GameButton>
                <GameButton size="sm" onClick={() => setConfirmReset(false)}>
                  Cancel
                </GameButton>
              </div>
            </div>
          )}

          <div class="grid-2">
            <div class="card">
              <div class="row-between">
                <strong>Attributes</strong>
                <span class="text-accent text-small tabular-nums">
                  Unspent: {char.unspentAttrPoints}
                </span>
              </div>
              <div class="dialog-list">
                {ATTR_LIST.map(({ key, label, effect }) => {
                  const entry = breakdown[key];
                  const isOpen = inspectedAttr === key;
                  const roleLabel =
                    attributeRoles?.[key] ??
                    getAttributeRoleLabel(char.classNodeId, key);
                  return (
                    <div class="dialog-row" key={key}>
                      <div
                        class="dialog-row__main attr-row-wrap"
                        onMouseEnter={() => setInspectedAttr(key)}
                        onMouseLeave={() =>
                          setInspectedAttr((curr) => (curr === key ? null : curr))
                        }
                      >
                        <div class="attr-trigger-row">
                          <button
                            type="button"
                            class="attr-trigger"
                            aria-label={`${label}: ${entry.total}`}
                            aria-expanded={isOpen}
                            onFocus={() => setInspectedAttr(key)}
                            onBlur={() =>
                              setInspectedAttr((curr) =>
                                curr === key ? null : curr
                              )
                            }
                            onClick={() =>
                              setInspectedAttr((curr) =>
                                curr === key ? null : key
                              )
                            }
                          >
                            <span>{label}:</span>{' '}
                            <strong class="tabular-nums">{entry.total}</strong>
                          </button>
                          {roleLabel && (
                            <span
                              class={`attr-role-pill ${
                                roleLabel === 'Primary ATK'
                                  ? 'attr-role-pill--primary'
                                  : 'attr-role-pill--secondary'
                              }`}
                            >
                              {roleLabel}
                            </span>
                          )}
                        </div>
                        <span class="dialog-row__meta">{effect}</span>

                        {isOpen && (
                          <div
                            class={`attr-tooltip tabular-nums${
                              key === 'strength' || key === 'agility'
                                ? ' attr-tooltip--below'
                                : ' attr-tooltip--above'
                            }`}
                            role="tooltip"
                          >
                            <div class="attr-tooltip__row">
                              <span>Base:</span>
                              <strong>{entry.base}</strong>
                            </div>
                            {entry.skill > 0 && (
                              <div class="attr-tooltip__row attr-tooltip__row--bonus">
                                <span>Skills:</span>
                                <strong>+{entry.skill}</strong>
                              </div>
                            )}
                            {entry.gear > 0 && (
                              <div class="attr-tooltip__row attr-tooltip__row--bonus">
                                <span>Gear:</span>
                                <strong>+{entry.gear}</strong>
                              </div>
                            )}
                            {entry.buff > 0 && (
                              <div class="attr-tooltip__row attr-tooltip__row--bonus">
                                <span>Buffs:</span>
                                <strong>+{entry.buff}</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <GameButton
                        variant="primary"
                        size="sm"
                        disabled={char.unspentAttrPoints < 1}
                        disabledReason="No unspent attribute points"
                        aria-label={`Increase ${label} by 1`}
                        onClick={() => {
                          const res = bridge.allocateAttribute(key, 1);
                          onFeedback(res);
                        }}
                      >
                        +1
                      </GameButton>
                    </div>
                  );
                })}
              </div>
            </div>

            <div class="stat-card-stack">
              <div class="card stat-group-card">
                <strong class="stat-group-card__title">Offense</strong>
                <div class="stat-grid tabular-nums">
                  <div class="stat-cell">
                    <span class="stat-cell__label">Attack</span>
                    <strong class="stat-cell__value">{stats.attack}</strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Atk Speed</span>
                    <strong class="stat-cell__value">
                      {stats.attackSpeed.toFixed(2)}/s
                    </strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Crit Chance</span>
                    <strong class="stat-cell__value">
                      {(stats.critChance * 100).toFixed(1)}%
                    </strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Crit Damage</span>
                    <strong class="stat-cell__value">
                      {stats.critMultiplier.toFixed(2)}x
                    </strong>
                  </div>
                </div>
              </div>

              <div class="card stat-group-card">
                <strong class="stat-group-card__title">Defense &amp; Mobility</strong>
                <div class="stat-grid tabular-nums">
                  <div class="stat-cell">
                    <span class="stat-cell__label">Defense</span>
                    <strong class="stat-cell__value">{stats.defense}</strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Max HP</span>
                    <strong class="stat-cell__value">{stats.maxHp}</strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Move Speed</span>
                    <strong class="stat-cell__value">
                      {Math.round(stats.moveSpeed)}
                    </strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Evasion</span>
                    <strong class="stat-cell__value">
                      {(stats.evasion * 100).toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>

              <div class="card stat-group-card">
                <strong class="stat-group-card__title">Resource &amp; CDR</strong>
                <div class="stat-grid tabular-nums">
                  <div class="stat-cell">
                    <span class="stat-cell__label">Max MP</span>
                    <strong class="stat-cell__value">{stats.maxMp}</strong>
                  </div>
                  <div class="stat-cell">
                    <span class="stat-cell__label">Cooldown Red.</span>
                    <strong class="stat-cell__value">
                      {(stats.cooldownReduction * 100).toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="char-danger-zone">
            <span class="text-muted text-small">
              Profile Management
            </span>
            <GameButton
              variant="danger"
              size="sm"
              onClick={() => setConfirmReset(true)}
            >
              Reset Profile
            </GameButton>
          </div>
        </>
      )}

      {tab === 'inventory' && (
        <>
          {pendingPotionItem && (
            <div class="confirm-bar hotbar-picker" role="dialog" aria-label="Choose hotbar slot">
              <div>
                <strong>
                  Assign {pendingPotionDef?.name ?? pendingPotionItem.defId} to Hotbar
                </strong>
                <div class="text-muted text-small">
                  Press a hotbar slot below to replace it with this potion.
                </div>
                <div class="hotbar-picker__grid">
                  {Array.from({ length: 8 }, (_, idx) => {
                    const entry = hotbarEntries?.[idx];
                    const slotLabel =
                      entry?.kind === 'skill'
                        ? entry.skill.name
                        : entry?.kind === 'consumable'
                          ? `${entry.def.name} (${entry.count})`
                          : 'Empty';
                    return (
                      <GameButton
                        key={`pick-${idx}`}
                        size="sm"
                        variant={entry ? 'default' : 'primary'}
                        onClick={() => {
                          const res = bridge.equipPotionToHotbar?.(
                            pendingPotionItem.uid,
                            idx
                          ) ?? { ok: false, reason: 'Hotbar equip unavailable.' };
                          setPendingPotionUid(null);
                          onFeedback(
                            res,
                            `Assigned ${pendingPotionDef?.name ?? 'potion'} to slot ${idx + 1}.`
                          );
                        }}
                      >
                        [{idx + 1}] {slotLabel}
                      </GameButton>
                    );
                  })}
                </div>
              </div>
              <GameButton size="sm" onClick={() => setPendingPotionUid(null)}>
                Cancel
              </GameButton>
            </div>
          )}

          <div class="equip-mobile-tabs" role="tablist" aria-label="Equipment sections">
            <GameButton
              size="sm"
              variant={mobilePane === 'equipped' ? 'primary' : 'default'}
              role="tab"
              aria-selected={mobilePane === 'equipped'}
              onClick={() => setMobilePane('equipped')}
            >
              Equipped ({ALL_EQUIP_SLOTS.length}/12)
            </GameButton>
            <GameButton
              size="sm"
              variant={mobilePane === 'bag' ? 'primary' : 'default'}
              role="tab"
              aria-selected={mobilePane === 'bag'}
              onClick={() => setMobilePane('bag')}
            >
              Bag ({char.bag.length}/40)
            </GameButton>
          </div>

          <div class={`equip-split equip-split--mobile-${mobilePane}`}>
            <div class="card equip-pane equip-pane--equipped">
              <div class="dialog-toolbar">
                <strong>Equipped Paper-Doll</strong>
                <span class="dialog-row__meta tabular-nums">
                  {ALL_EQUIP_SLOTS.length}/12 slots
                </span>
              </div>

              <div class="paperdoll-wrap">
                <div class="paperdoll-cross">
                  <div class="paperdoll-cross__top">
                    {renderPaperdollSlot('head')}
                  </div>

                  <div class="paperdoll-cross__left">
                    {PAPERDOLL_LEFT.map(renderPaperdollSlot)}
                  </div>

                  <div class="paperdoll-cross__center">
                    <div class="paperdoll-avatar" aria-hidden="true">
                      <span
                        class="pixel-sprite"
                        style={{
                          width: '64px',
                          height: '64px',
                          backgroundImage: "url('assets/sprites/player/playerbase_sheet.png')",
                          backgroundRepeat: 'no-repeat',
                          backgroundPosition: '-2px -2px',
                          backgroundSize: '398px 464px',
                        }}
                      />
                    </div>
                  </div>

                  <div class="paperdoll-cross__right">
                    {PAPERDOLL_RIGHT.map(renderPaperdollSlot)}
                  </div>

                  <div class="paperdoll-cross__bottom">
                    {PAPERDOLL_BOTTOM.map(renderPaperdollSlot)}
                  </div>
                </div>
              </div>
            </div>

            <div class="card equip-pane equip-pane--bag">
              <div class="dialog-toolbar">
                <strong>Bag</strong>
                <span class="dialog-row__meta tabular-nums">
                  {char.bag.length}/40
                </span>
              </div>
              <ItemGrid
                items={char.bag}
                mode="equipment"
                equippedBySlot={char.equipment}
                emptyText="Bag is empty"
                onEquip={(item, def) => {
                  if (def.category === 'equipment') {
                    const res = bridge.equipItem(item.uid);
                    onFeedback(res, `Equipped ${def.name}.`);
                  } else if (
                    def.category === 'consumable' &&
                    def.consumableSubtype === 'potion'
                  ) {
                    setPendingPotionUid(item.uid);
                  }
                }}
                onDrop={(item, def) => {
                  const res = bridge.dropItem?.(item.uid) ?? {
                    ok: false,
                    reason: 'Drop unavailable.',
                  };
                  onFeedback(res, `Dropped ${def?.name ?? item.defId}.`);
                }}
              />
            </div>
          </div>
        </>
      )}
      {tab === 'skills' && (
        <SkillsModal
          bridge={bridge}
          snapshot={snapshot}
          onFeedback={onFeedback}
        />
      )}
    </Modal>
  );
}
