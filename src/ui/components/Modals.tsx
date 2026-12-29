import { useEffect, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ALL_EQUIP_SLOTS,
  M1_ACTIVE_EQUIP_SLOTS,
  type ActionResult,
  type AttributeStats,
  type EquipSlot,
  type ItemDefinition,
  type ItemRarity,
} from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { Modal } from './Modal';
import { ProgressBar } from './ProgressBar';

export type ModalTab = 'none' | 'character' | 'inventory';
type MobileEquipPane = 'equipped' | 'bag';
type PaperdollSlotId = EquipSlot | 'offhand';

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
  { key: 'strength', label: 'Strength', effect: '+Attack' },
  { key: 'agility', label: 'Agility', effect: '+Speed & Evasion' },
  { key: 'luck', label: 'Luck', effect: '+Crit' },
  { key: 'vitality', label: 'Vitality', effect: '+HP & Defense' },
  { key: 'wisdom', label: 'Wisdom', effect: '+MP & CDR' },
];

const STAT_KEYS: Array<{
  key: 'attack' | 'defense' | 'maxHp' | 'maxMp' | 'moveSpeed';
  label: string;
}> = [
  { key: 'attack', label: 'Atk' },
  { key: 'defense', label: 'Def' },
  { key: 'maxHp', label: 'HP' },
  { key: 'maxMp', label: 'MP' },
  { key: 'moveSpeed', label: 'Spd' },
];

function formatItemBonuses(def: ItemDefinition | null | undefined): string {
  if (!def) return '';
  const parts: string[] = [];
  if (def.statBonuses?.attack) parts.push(`+${def.statBonuses.attack} Atk`);
  if (def.statBonuses?.defense) parts.push(`+${def.statBonuses.defense} Def`);
  if (def.statBonuses?.maxHp) parts.push(`+${def.statBonuses.maxHp} HP`);
  if (def.statBonuses?.maxMp) parts.push(`+${def.statBonuses.maxMp} MP`);
  if (def.statBonuses?.moveSpeed) parts.push(`+${Math.round(def.statBonuses.moveSpeed)} Spd`);
  return parts.join(', ');
}

function getEquipmentDeltas(
  candidate: ItemDefinition,
  equippedDef: ItemDefinition | null | undefined
): Array<{ label: string; delta: number }> {
  const deltas: Array<{ label: string; delta: number }> = [];
  for (const { key, label } of STAT_KEYS) {
    const nextVal = candidate.statBonuses?.[key] ?? 0;
    const prevVal = equippedDef?.statBonuses?.[key] ?? 0;
    const diff = Math.round(nextVal - prevVal);
    if (diff !== 0) {
      deltas.push({ label, delta: diff });
    }
  }
  return deltas;
}

export function GameModals({
  tab,
  bridge,
  snapshot,
  onClose,
  onFeedback,
}: ModalProps) {
  const [pendingSellUid, setPendingSellUid] = useState<string | null>(null);
  const [pendingPotionUid, setPendingPotionUid] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobileEquipPane>('equipped');
  const [inspectedSlot, setInspectedSlot] = useState<PaperdollSlotId | null>(null);
  const [lastPointerType, setLastPointerType] = useState<string>('mouse');

  useEffect(() => {
    setPendingSellUid(null);
    setPendingPotionUid(null);
    setConfirmReset(false);
    setInspectedSlot(null);
  }, [tab]);

  const { character: char, stats, className, jobName, xpNeeded, hotbarEntries } =
    snapshot;

  const pendingPotionItem = pendingPotionUid
    ? char.bag.find((i) => i.uid === pendingPotionUid)
    : undefined;
  const pendingPotionDef = pendingPotionItem
    ? ITEM_DEFINITIONS[pendingPotionItem.defId]
    : undefined;

  const title =
    tab === 'character' ? `${char.name} — ${className}` : 'Equipment';

  const pendingSellItem = pendingSellUid
    ? char.bag.find((i) => i.uid === pendingSellUid)
    : undefined;
  const pendingSellDef = pendingSellItem
    ? ITEM_DEFINITIONS[pendingSellItem.defId]
    : undefined;

  const renderPaperdollSlot = (slotId: PaperdollSlotId) => {
    const isRealSlot = slotId !== 'offhand';
    const isUnlocked =
      isRealSlot && M1_ACTIVE_EQUIP_SLOTS.includes(slotId as EquipSlot);
    const eq = isRealSlot ? char.equipment[slotId as EquipSlot] : undefined;
    const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
    const bonusText = formatItemBonuses(def);
    const isInspected = inspectedSlot === slotId;

    const ariaLabel = !isUnlocked
      ? `${SLOT_LABELS[slotId]} slot — Unlocks in M2+`
      : def
        ? `${def.name} (${RARITY_LABELS[def.rarity]}) — ${SLOT_LABELS[slotId]}${bonusText ? `. ${bonusText}` : ''}. Click or double-tap to unequip.`
        : `${SLOT_LABELS[slotId]} slot — Empty`;

    return (
      <button
        key={slotId}
        type="button"
        class={`paperdoll-slot ${
          !isUnlocked
            ? 'paperdoll-slot--locked'
            : def
              ? `paperdoll-slot--filled paperdoll-slot--${def.rarity}`
              : 'paperdoll-slot--empty'
        }${isInspected ? ' paperdoll-slot--active' : ''}`}
        aria-label={ariaLabel}
        aria-disabled={!isUnlocked}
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
          if (!isUnlocked || !eq) {
            setInspectedSlot((curr) => (curr === slotId ? null : slotId));
            return;
          }
          if (lastPointerType === 'touch') {
            if (inspectedSlot !== slotId) {
              setInspectedSlot(slotId);
              return;
            }
          }
          const res = bridge.unequipSlot(slotId as EquipSlot);
          setInspectedSlot(null);
          onFeedback(res, `Unequipped ${def?.name ?? SLOT_LABELS[slotId]}.`);
        }}
      >
        <span class="paperdoll-slot__glyph" aria-hidden="true">
          {SLOT_GLYPHS[slotId]}
        </span>
        <span class="paperdoll-slot__label">{SLOT_SHORT_LABELS[slotId]}</span>
        {!isUnlocked && <span class="paperdoll-slot__lock">M2+</span>}
      </button>
    );
  };

  const renderInspectedTooltip = () => {
    if (!inspectedSlot) return null;
    const isRealSlot = inspectedSlot !== 'offhand';
    const isUnlocked =
      isRealSlot && M1_ACTIVE_EQUIP_SLOTS.includes(inspectedSlot as EquipSlot);
    const eq = isRealSlot
      ? char.equipment[inspectedSlot as EquipSlot]
      : undefined;
    const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
    const bonusText = formatItemBonuses(def);

    return (
      <div class="paperdoll-tooltip" role="tooltip">
        <div class="paperdoll-tooltip__head">
          <strong>{def ? def.name : SLOT_LABELS[inspectedSlot]}</strong>
          {!isUnlocked ? (
            <span class="paperdoll-slot__lock">M2+</span>
          ) : def ? (
            <span class={`rarity-pill rarity-pill--${def.rarity}`}>
              {RARITY_LABELS[def.rarity]}
            </span>
          ) : (
            <span class="text-muted text-small">Empty</span>
          )}
        </div>
        <div class="paperdoll-tooltip__meta tabular-nums">
          {!isUnlocked
            ? `${SLOT_LABELS[inspectedSlot]} unlocks in M2+`
            : def
              ? `${SLOT_LABELS[inspectedSlot]}${bonusText ? ` · ${bonusText}` : ''}`
              : `${SLOT_LABELS[inspectedSlot]} slot`}
        </div>
        {isUnlocked && def && (
          <div class="paperdoll-tooltip__hint">
            Click or double-tap to unequip
          </div>
        )}
      </div>
    );
  };

  return (
    <Modal open={tab !== 'none'} title={title} onClose={onClose}>
      {tab === 'character' && (
        <>
          <div class="char-header">
            <div class="char-header__preview" aria-hidden="true">
              <img
                src="assets/sprites/player_base_64x64.png"
                alt=""
                width={56}
                height={56}
                class="pixel-sprite"
              />
            </div>
            <div class="char-header__info">
              <div class="char-header__title-row">
                <span class="char-header__level tabular-nums">Lv. {char.level}</span>
                <strong class="char-header__name">{char.name}</strong>
                <span class="char-header__meta">
                  {className} · {jobName}
                </span>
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
                {ATTR_LIST.map(({ key, label, effect }) => (
                  <div class="dialog-row" key={key}>
                    <div class="dialog-row__main">
                      <div class="dialog-row__title">
                        <span>{label}:</span>{' '}
                        <strong class="tabular-nums">{char.attributes[key]}</strong>
                      </div>
                      <span class="dialog-row__meta">{effect}</span>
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
                ))}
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

          {pendingSellItem && (
            <div class="confirm-bar" role="alert">
              <span>
                Sell <strong>{pendingSellDef?.name ?? pendingSellItem.defId}</strong> for{' '}
                <strong class="text-accent tabular-nums">
                  {pendingSellDef?.sellValue ?? 0}g
                </strong>
                ?
              </span>
              <div class="row-actions">
                <GameButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const res = bridge.sellItem(pendingSellItem.uid);
                    setPendingSellUid(null);
                    onFeedback(
                      res,
                      `Sold ${pendingSellDef?.name ?? 'item'} for ${pendingSellDef?.sellValue ?? 0}g.`
                    );
                  }}
                >
                  Confirm Sell
                </GameButton>
                <GameButton size="sm" onClick={() => setPendingSellUid(null)}>
                  Cancel
                </GameButton>
              </div>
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
              Equipped ({M1_ACTIVE_EQUIP_SLOTS.length}/{ALL_EQUIP_SLOTS.length})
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
                  {M1_ACTIVE_EQUIP_SLOTS.length}/12 slots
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
                      <img
                        src="assets/sprites/player_base_64x64.png"
                        alt=""
                        width={64}
                        height={64}
                        class="pixel-sprite"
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

                {renderInspectedTooltip()}
              </div>
            </div>

            <div class="card equip-pane equip-pane--bag">
              <div class="dialog-toolbar">
                <strong>Bag</strong>
                <span class="dialog-row__meta tabular-nums">
                  {char.bag.length}/40
                </span>
              </div>
              <div class="dialog-list">
                {char.bag.length === 0 && (
                  <span class="dialog-empty">Bag is empty</span>
                )}
                {char.bag.map((item) => {
                  const def = ITEM_DEFINITIONS[item.defId];
                  const bonusText = formatItemBonuses(def);
                  const qty = getItemQuantity(item);
                  const isPotion =
                    def?.category === 'consumable' &&
                    def?.consumableSubtype === 'potion';
                  const equippedInSlot = def?.slot
                    ? char.equipment[def.slot]
                    : undefined;
                  const equippedDef = equippedInSlot
                    ? ITEM_DEFINITIONS[equippedInSlot.defId]
                    : undefined;
                  const deltas =
                    def?.category === 'equipment'
                      ? getEquipmentDeltas(def, equippedDef)
                      : [];
                  const tradeOffText = [bonusText, def?.description]
                    .filter(Boolean)
                    .join(' — ');

                  return (
                    <div
                      class={`dialog-row bag-item-row ${
                        def?.rarity ? `bag-item-row--${def.rarity}` : ''
                      }`}
                      key={item.uid}
                      title={
                        tradeOffText
                          ? `${def?.name ?? item.defId} — ${tradeOffText}`
                          : undefined
                      }
                    >
                      <div class="dialog-row__main">
                        <div class="dialog-row__title">
                          <strong>
                            {def?.name ?? item.defId}
                            {qty > 1 ? ` x${qty}` : ''}
                          </strong>
                          {def?.rarity && (
                            <span class={`rarity-pill rarity-pill--${def.rarity}`}>
                              {RARITY_LABELS[def.rarity]}
                            </span>
                          )}
                          <span
                            class={`tag ${item.tradable ? 'tag-tradable' : 'tag-bound'}`}
                          >
                            {item.tradable ? 'Tradable' : 'Bound'}
                          </span>
                        </div>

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

                        {(bonusText || def?.sellValue !== undefined) && (
                          <div class="dialog-row__meta tabular-nums">
                            {bonusText ? `${bonusText} · ` : ''}
                            Sell: {def?.sellValue ?? 0}g
                          </div>
                        )}
                      </div>

                      <div class="row-actions bag-item-actions">
                        {def?.category === 'equipment' && (
                          <GameButton
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              const res = bridge.equipItem(item.uid);
                              onFeedback(res, `Equipped ${def.name}.`);
                            }}
                          >
                            Equip
                          </GameButton>
                        )}
                        {isPotion && (
                          <GameButton
                            variant="primary"
                            size="sm"
                            onClick={() => setPendingPotionUid(item.uid)}
                          >
                            Equip
                          </GameButton>
                        )}
                        <GameButton
                          variant="danger"
                          size="sm"
                          onClick={() => setPendingSellUid(item.uid)}
                        >
                          Sell
                        </GameButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
