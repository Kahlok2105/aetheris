import { useEffect, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import type { ActionResult } from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import {
  getActiveQuests,
  getAvailableQuestsForNpc,
  getTurnInQuestsForNpc,
  isQuestComplete,
} from '../../core/systems/quests';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { Modal } from './Modal';

export type NpcModalId =
  | 'none'
  | 'npc_elder_rowan'
  | 'npc_merchant_lyra'
  | 'npc_blacksmith_kael';

interface NpcModalsProps {
  npcId: NpcModalId;
  bridge: UiBridge;
  snapshot: UiSnapshot;
  onClose: () => void;
  onFeedback: (result: ActionResult, successMessage?: string) => void;
}

const MERCHANT_STOCK_IDS = [
  'con_hp_potion_s',
  'con_mp_potion_s',
  'con_scroll_weapon',
  'con_scroll_armor',
] as const;

const BLACKSMITH_STOCK_IDS = [
  'wpn_iron_broadsword',
  'wpn_oak_longbow',
  'wpn_ash_staff',
  'eq_leather_cap',
  'eq_linen_tunic',
  'eq_swift_boots',
] as const;

export function NpcModals({
  npcId,
  bridge,
  snapshot,
  onClose,
  onFeedback,
}: NpcModalsProps) {
  const [blacksmithTab, setBlacksmithTab] = useState<'shop' | 'upgrade'>('shop');

  useEffect(() => {
    setBlacksmithTab('shop');
  }, [npcId]);

  const { account, character: char } = snapshot;

  const title =
    npcId === 'npc_merchant_lyra'
      ? 'Merchant Lyra — Consumables & Scrolls'
      : npcId === 'npc_blacksmith_kael'
        ? 'Blacksmith Kael — Equipment & Forging'
        : 'Elder Rowan — Town Guide & Quests';

  const bagConsumables = char.bag.filter(
    (item) => ITEM_DEFINITIONS[item.defId]?.category === 'consumable'
  );
  const bagEquipment = char.bag.filter(
    (item) => ITEM_DEFINITIONS[item.defId]?.category === 'equipment'
  );
  const bagScrolls = char.bag.filter(
    (item) => ITEM_DEFINITIONS[item.defId]?.consumableSubtype === 'scroll'
  );

  const availableQuests = getAvailableQuestsForNpc(char, 'npc_elder_rowan');
  const turnInQuests = getTurnInQuestsForNpc(char, 'npc_elder_rowan');
  const activeQuests = getActiveQuests(char);

  return (
    <Modal open={npcId !== 'none'} title={title} onClose={onClose}>
      {npcId === 'npc_merchant_lyra' && (
        <div class="grid-2">
          <div class="card">
            <div class="row-between">
              <strong>Buy Consumables</strong>
              <span class="text-accent tabular-nums">Gold: {account.gold}g</span>
            </div>
            <div class="stat-list">
              {MERCHANT_STOCK_IDS.map((defId) => {
                const def = ITEM_DEFINITIONS[defId];
                if (!def) return null;
                const price = def.buyValue ?? def.sellValue * 2;
                return (
                  <div class="row-between" key={def.id}>
                    <div>
                      <strong>{def.name}</strong>
                      <div class="text-muted text-small">{def.description}</div>
                    </div>
                    <GameButton
                      variant="primary"
                      size="sm"
                      disabled={account.gold < price}
                      disabledReason={`Need ${price}g`}
                      onClick={() => {
                        const res = bridge.buyItem?.(def.id, 1) ?? {
                          ok: false,
                          reason: 'Shop unavailable',
                        };
                        onFeedback(res, `Bought ${def.name} for ${price}g.`);
                      }}
                    >
                      Buy ({price}g)
                    </GameButton>
                  </div>
                );
              })}
            </div>
          </div>

          <div class="card">
            <strong>Sell Consumables (Consumables Only)</strong>
            <div class="stat-list">
              {bagConsumables.length === 0 && (
                <span class="text-muted">No consumables in your bag to sell.</span>
              )}
              {bagConsumables.map((item) => {
                const def = ITEM_DEFINITIONS[item.defId];
                const qty = getItemQuantity(item);
                return (
                  <div class="row-between" key={item.uid}>
                    <div>
                      <strong>
                        {def?.name ?? item.defId}
                        {qty > 1 ? ` x${qty}` : ''}
                      </strong>
                      <div class="text-muted text-small tabular-nums">
                        Sell: {def?.sellValue ?? 1}g each
                      </div>
                    </div>
                    <GameButton
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        const res = bridge.sellItem(item.uid, 1);
                        onFeedback(
                          res,
                          `Sold 1x ${def?.name ?? 'item'} for ${def?.sellValue ?? 1}g.`
                        );
                      }}
                    >
                      Sell 1 ({def?.sellValue ?? 1}g)
                    </GameButton>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {npcId === 'npc_blacksmith_kael' && (
        <>
          <div class="row-actions" style="margin-bottom: 12px;">
            <GameButton
              size="sm"
              variant={blacksmithTab === 'shop' ? 'primary' : 'default'}
              onClick={() => setBlacksmithTab('shop')}
            >
              Buy / Sell Equipment
            </GameButton>
            <GameButton
              size="sm"
              variant={blacksmithTab === 'upgrade' ? 'primary' : 'default'}
              onClick={() => setBlacksmithTab('upgrade')}
            >
              Upgrade with Scrolls
            </GameButton>
          </div>

          {blacksmithTab === 'shop' && (
            <div class="grid-2">
              <div class="card">
                <div class="row-between">
                  <strong>Buy Equipment</strong>
                  <span class="text-accent tabular-nums">Gold: {account.gold}g</span>
                </div>
                <div class="stat-list">
                  {BLACKSMITH_STOCK_IDS.map((defId) => {
                    const def = ITEM_DEFINITIONS[defId];
                    if (!def) return null;
                    const price = def.buyValue ?? def.sellValue * 2;
                    return (
                      <div class="row-between" key={def.id}>
                        <div>
                          <strong>{def.name}</strong>
                          <div class="text-muted text-small">{def.description}</div>
                        </div>
                        <GameButton
                          variant="primary"
                          size="sm"
                          disabled={account.gold < price}
                          disabledReason={`Need ${price}g`}
                          onClick={() => {
                            const res = bridge.buyItem?.(def.id, 1) ?? {
                              ok: false,
                              reason: 'Shop unavailable',
                            };
                            onFeedback(res, `Bought ${def.name} for ${price}g.`);
                          }}
                        >
                          Buy ({price}g)
                        </GameButton>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div class="card">
                <strong>Sell Equipment (Equipment Only)</strong>
                <div class="stat-list">
                  {bagEquipment.length === 0 && (
                    <span class="text-muted">No equipment in your bag to sell.</span>
                  )}
                  {bagEquipment.map((item) => {
                    const def = ITEM_DEFINITIONS[item.defId];
                    return (
                      <div class="row-between" key={item.uid}>
                        <div>
                          <strong>{def?.name ?? item.defId}</strong>
                          <div class="text-muted text-small tabular-nums">
                            Sell: {def?.sellValue ?? 1}g
                          </div>
                        </div>
                        <GameButton
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            const res = bridge.sellItem(item.uid, 1);
                            onFeedback(
                              res,
                              `Sold ${def?.name ?? 'equipment'} for ${def?.sellValue ?? 1}g.`
                            );
                          }}
                        >
                          Sell ({def?.sellValue ?? 1}g)
                        </GameButton>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {blacksmithTab === 'upgrade' && (
            <div class="card">
              <strong>Item Upgrade Forge (Placeholder)</strong>
              <p class="text-muted text-small">
                Scroll-based equipment upgrading is reserved for a future update.
                You currently have {bagEquipment.length} equipment item(s) in bag and{' '}
                {bagScrolls.reduce((sum, s) => sum + getItemQuantity(s), 0)} enhancement
                scroll(s).
              </p>
              <GameButton
                variant="primary"
                disabled
                disabledReason="Upgrade logic is a placeholder (coming later)"
              >
                Upgrade Item (Coming Soon)
              </GameButton>
            </div>
          )}
        </>
      )}

      {npcId === 'npc_elder_rowan' && (
        <div class="stat-list">
          {turnInQuests.map((q) => (
            <div class="card" key={q.id}>
              <div class="row-between">
                <strong>Ready to Turn In: {q.title}</strong>
                <GameButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const res = bridge.turnInQuest?.(q.id) ?? {
                      ok: false,
                      reason: 'Quest system unavailable',
                    };
                    onFeedback(
                      res,
                      `Completed "${q.title}"! (+${q.rewards.xp} XP, +${q.rewards.gold}g)`
                    );
                  }}
                >
                  Turn In
                </GameButton>
              </div>
              <div class="text-muted text-small">{q.description}</div>
            </div>
          ))}

          {availableQuests.map((q) => (
            <div class="card" key={q.id}>
              <div class="row-between">
                <strong>New Quest: {q.title}</strong>
                <GameButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const res = bridge.acceptQuest?.(q.id) ?? {
                      ok: false,
                      reason: 'Quest system unavailable',
                    };
                    onFeedback(res, `Accepted quest: ${q.title}`);
                  }}
                >
                  Accept Quest
                </GameButton>
              </div>
              <div class="text-muted text-small">{q.description}</div>
              <div class="text-small text-accent tabular-nums">
                Reward: {q.rewards.xp} XP, {q.rewards.gold}g
              </div>
            </div>
          ))}

          {activeQuests
            .filter((q) => !isQuestComplete(char, q.id))
            .map((q) => {
              const progress = char.questProgress?.[q.id];
              return (
                <div class="card" key={q.id}>
                  <strong>In Progress: {q.title}</strong>
                  <div class="text-muted text-small">{q.description}</div>
                  <div class="stat-list text-small tabular-nums">
                    {q.objectives.map((obj) => (
                      <div key={obj.id}>
                        • {obj.label}: {progress?.counts[obj.id] ?? 0}/{obj.requiredCount}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

          {turnInQuests.length === 0 &&
            availableQuests.length === 0 &&
            activeQuests.length === 0 && (
              <div class="card">
                <strong>All Town Guide Quests Complete!</strong>
                <p class="text-muted text-small">
                  You have completed Elder Rowan&apos;s starter quest chain. Explore
                  Shattered Hollow beyond Mossy Cliff!
                </p>
              </div>
            )}
        </div>
      )}
    </Modal>
  );
}
