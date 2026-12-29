import { useEffect, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ALL_EQUIP_SLOTS,
  M1_ACTIVE_EQUIP_SLOTS,
  type ActionResult,
  type AttributeStats,
  type EquipSlot,
  type ItemDefinition,
} from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { Modal } from './Modal';

export type ModalTab = 'none' | 'character' | 'inventory';

interface ModalProps {
  tab: ModalTab;
  bridge: UiBridge;
  snapshot: UiSnapshot;
  onClose: () => void;
  onFeedback: (result: ActionResult, successMessage?: string) => void;
}

const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  head: 'Head',
  top: 'Top',
  bottoms: 'Bottoms',
  gloves: 'Gloves',
  shoes: 'Shoes',
  cape: 'Cape',
  earrings: 'Earrings',
  necklace: 'Necklace',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
};

const ATTR_LIST: Array<{ key: keyof AttributeStats; label: string; effect: string }> = [
  { key: 'strength', label: 'Strength', effect: '+Attack' },
  { key: 'agility', label: 'Agility', effect: '+Speed & Evasion' },
  { key: 'luck', label: 'Luck', effect: '+Crit' },
  { key: 'vitality', label: 'Vitality', effect: '+HP & Defense' },
  { key: 'wisdom', label: 'Wisdom', effect: '+MP & CDR' },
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

  useEffect(() => {
    setPendingSellUid(null);
    setPendingPotionUid(null);
    setConfirmReset(false);
  }, [tab]);

  const { character: char, stats, className, jobName, hotbarEntries } = snapshot;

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

  return (
    <Modal open={tab !== 'none'} title={title} onClose={onClose}>
      {tab === 'character' && (
        <>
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

            <div class="card">
              <div class="row-between">
                <strong>{jobName}</strong>
                <GameButton
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmReset(true)}
                >
                  Reset Profile
                </GameButton>
              </div>
              <div class="stat-list text-small tabular-nums">
                <div>
                  Max HP: {stats.maxHp} · Max MP: {stats.maxMp}
                </div>
                <div>
                  Attack: {stats.attack} · Defense: {stats.defense}
                </div>
                <div>Attack Speed: {stats.attackSpeed.toFixed(2)}/s</div>
                <div>
                  Crit: {(stats.critChance * 100).toFixed(1)}% (
                  {stats.critMultiplier.toFixed(2)}x)
                </div>
                <div>
                  Move Speed: {Math.round(stats.moveSpeed)} · Evasion:{' '}
                  {(stats.evasion * 100).toFixed(1)}%
                </div>
                <div>
                  Cooldown Reduction: {(stats.cooldownReduction * 100).toFixed(1)}%
                </div>
              </div>
            </div>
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

          <div class="grid-2">
            <div class="card">
              <div class="dialog-toolbar">
                <strong>Equipped</strong>
                <span class="dialog-row__meta tabular-nums">
                  {M1_ACTIVE_EQUIP_SLOTS.length}/{ALL_EQUIP_SLOTS.length} slots
                </span>
              </div>
              <div class="dialog-list">
                {M1_ACTIVE_EQUIP_SLOTS.map((slot) => {
                  const eq = char.equipment[slot];
                  const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
                  const bonusText = formatItemBonuses(def);
                  return (
                    <div
                      class="dialog-row"
                      key={slot}
                      title={
                        def
                          ? `${def.name}${bonusText ? ` — ${bonusText}` : ''}`
                          : undefined
                      }
                    >
                      <div class="dialog-row__main">
                        <div class="dialog-row__title">
                          <span class="text-muted">{SLOT_LABELS[slot]}</span>
                          {def ? (
                            <strong>{def.name}</strong>
                          ) : (
                            <em class="text-muted">Empty</em>
                          )}
                        </div>
                        {bonusText && (
                          <div class="dialog-row__meta">{bonusText}</div>
                        )}
                      </div>
                      {eq && (
                        <GameButton
                          size="sm"
                          onClick={() => {
                            const res = bridge.unequipSlot(slot);
                            onFeedback(res, `Unequipped ${def?.name ?? SLOT_LABELS[slot]}.`);
                          }}
                        >
                          Unequip
                        </GameButton>
                      )}
                    </div>
                  );
                })}
              </div>
              <div class="dialog-row__meta">
                Bottoms, Gloves, Cape, Earrings, Necklace, Ring 1, Ring 2 unlock
                in M2+.
              </div>
            </div>

            <div class="card">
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
                  const tradeOffText = [
                    bonusText,
                    def?.description,
                  ]
                    .filter(Boolean)
                    .join(' — ');
                  return (
                    <div
                      class="dialog-row"
                      key={item.uid}
                      title={
                        tradeOffText
                          ? `${def?.name ?? item.defId}${tradeOffText ? ` — ${tradeOffText}` : ''}`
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
                            <span class="text-muted text-small">({def.rarity})</span>
                          )}
                          <span class={`tag ${item.tradable ? 'tag-tradable' : 'tag-bound'}`}>
                            {item.tradable ? 'Tradable' : 'Untradable'}
                          </span>
                        </div>
                        {(bonusText || def?.sellValue !== undefined) && (
                          <div class="dialog-row__meta tabular-nums">
                            {bonusText ? `${bonusText} · ` : ''}
                            Sell: {def?.sellValue ?? 0}g
                          </div>
                        )}
                      </div>
                      <div class="row-actions">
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
