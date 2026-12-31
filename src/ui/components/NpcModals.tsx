import { useEffect, useState } from 'preact/hooks';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import type { ActionResult } from '../../core/models/types';
import { getItemQuantity } from '../../core/systems/inventory';
import { getAvailableJobAdvancements } from '../../core/systems/progression';
import {
  getActiveQuests,
  getAvailableQuestsForNpc,
  getTurnInQuestsForNpc,
  isQuestComplete,
} from '../../core/systems/quests';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { ItemGrid } from './ItemGrid';
import { Modal } from './Modal';

export type NpcModalId =
  | 'none'
  | 'npc_elder_rowan'
  | 'npc_merchant_lyra'
  | 'npc_blacksmith_kael'
  | 'npc_keeper_mira';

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
  'wpn_rusty_sword',
  'wpn_iron_broadsword',
  'wpn_oak_longbow',
  'wpn_ash_staff',
  'eq_sweaty_headband',
  'eq_leather_cap',
  'eq_linen_tunic',
  'eq_leather_guards',
  'eq_oak_buckler',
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
  const [bankMobilePane, setBankMobilePane] = useState<'storage' | 'bag'>('storage');

  useEffect(() => {
    setBlacksmithTab('shop');
    setBankMobilePane('storage');
  }, [npcId]);

  const { account, character: char } = snapshot;

  const title =
    npcId === 'npc_merchant_lyra'
      ? 'Merchant Lyra'
      : npcId === 'npc_blacksmith_kael'
        ? 'Blacksmith Kael'
        : npcId === 'npc_keeper_mira'
          ? 'Keeper Mira — Account Bank'
          : 'Elder Rowan';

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
  const jobAdvancementOptions = getAvailableJobAdvancements(char);

  const buyItem = (defId: string, name: string, price: number) => {
    const res = bridge.buyItem?.(defId, 1) ?? {
      ok: false,
      reason: 'Shop unavailable',
    };
    onFeedback(res, `Bought ${name} for ${price}g.`);
  };

  const sellItem = (uid: string, name: string, value: number) => {
    const res = bridge.sellItem(uid, 1);
    onFeedback(res, `Sold 1x ${name} for ${value}g.`);
  };

  return (
    <Modal open={npcId !== 'none'} title={title} onClose={onClose}>
      {npcId === 'npc_keeper_mira' && (
        <>
          <div class="bank-mobile-tabs" role="tablist" aria-label="Account Bank sections">
            <GameButton
              size="sm"
              variant={bankMobilePane === 'storage' ? 'primary' : 'default'}
              role="tab"
              aria-selected={bankMobilePane === 'storage'}
              onClick={() => setBankMobilePane('storage')}
            >
              Storage ({account.bankItems.length}/80)
            </GameButton>
            <GameButton
              size="sm"
              variant={bankMobilePane === 'bag' ? 'primary' : 'default'}
              role="tab"
              aria-selected={bankMobilePane === 'bag'}
              onClick={() => setBankMobilePane('bag')}
            >
              Bag ({char.bag.length}/40)
            </GameButton>
          </div>

          <div class={`bank-split bank-split--mobile-${bankMobilePane}`}>
            <div class="card bank-pane bank-pane--storage">
              <div class="dialog-toolbar">
                <strong>Account Storage</strong>
                <span class="dialog-row__meta tabular-nums">
                  {account.bankItems.length} / 80
                </span>
              </div>
              <ItemGrid
                items={account.bankItems}
                mode="bank-storage"
                character={char}
                emptyText="Account storage is empty. Deposit tradable items from your Bag."
                onWithdraw={(item, def) => {
                  const res = bridge.withdrawFromBank?.(item.uid) ?? {
                    ok: false,
                    reason: 'Account Bank unavailable.',
                  };
                  onFeedback(res, `Withdrew ${def?.name ?? item.defId}.`);
                }}
              />
            </div>

            <div class="card bank-pane bank-pane--bag">
              <div class="dialog-toolbar">
                <strong>Bag</strong>
                <span class="dialog-row__meta tabular-nums">
                  {char.bag.length} / 40
                </span>
              </div>
              <ItemGrid
                items={char.bag}
                mode="bank-bag"
                character={char}
                emptyText="Bag is empty"
                onDeposit={(item, def) => {
                  const res = bridge.depositToBank?.(item.uid) ?? {
                    ok: false,
                    reason: 'Account Bank unavailable.',
                  };
                  onFeedback(res, `Deposited ${def?.name ?? item.defId}.`);
                }}
              />
            </div>
          </div>
        </>
      )}

      {npcId === 'npc_merchant_lyra' && (
        <div class="grid-2">
          <div class="card">
            <div class="dialog-toolbar">
              <strong>Buy Consumables</strong>
              <span class="dialog-toolbar__gold tabular-nums">
                Gold: {account.gold}g
              </span>
            </div>
            <div class="dialog-list">
              {MERCHANT_STOCK_IDS.map((defId) => {
                const def = ITEM_DEFINITIONS[defId];
                if (!def) return null;
                const price = def.buyValue ?? def.sellValue * 2;
                return (
                  <div class="dialog-row" key={def.id}>
                    <div class="dialog-row__main">
                      <div class="dialog-row__title">
                        <strong>{def.name}</strong>
                      </div>
                      <div class="dialog-row__desc">{def.description}</div>
                    </div>
                    <GameButton
                      variant="primary"
                      size="sm"
                      class="dialog-price-btn"
                      disabled={account.gold < price}
                      disabledReason={`Need ${price}g`}
                      onClick={() => buyItem(def.id, def.name, price)}
                    >
                      Buy ({price}g)
                    </GameButton>
                  </div>
                );
              })}
            </div>
          </div>

          <div class="card">
            <div class="dialog-toolbar">
              <strong>Sell Consumables (Consumables Only)</strong>
            </div>
            <div class="dialog-list">
              {bagConsumables.length === 0 && (
                <span class="dialog-empty">
                  No consumables in your bag to sell.
                </span>
              )}
              {bagConsumables.map((item) => {
                const def = ITEM_DEFINITIONS[item.defId];
                const qty = getItemQuantity(item);
                const sellValue = def?.sellValue ?? 1;
                const name = def?.name ?? item.defId;
                return (
                  <div class="dialog-row" key={item.uid}>
                    <div class="dialog-row__main">
                      <div class="dialog-row__title">
                        <strong>
                          {name}
                          {qty > 1 ? ` x${qty}` : ''}
                        </strong>
                      </div>
                      <div class="dialog-row__meta tabular-nums">
                        Sell: {sellValue}g each
                      </div>
                    </div>
                    <GameButton
                      variant="danger"
                      size="sm"
                      class="dialog-price-btn"
                      onClick={() => sellItem(item.uid, name, sellValue)}
                    >
                      Sell 1 ({sellValue}g)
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
          <div class="dialog-toolbar">
            <div class="dialog-tabs" role="group" aria-label="Blacksmith">
              <GameButton
                size="sm"
                aria-pressed={blacksmithTab === 'shop'}
                variant={blacksmithTab === 'shop' ? 'primary' : 'default'}
                onClick={() => setBlacksmithTab('shop')}
              >
                Buy / Sell Equipment
              </GameButton>
              <GameButton
                size="sm"
                aria-pressed={blacksmithTab === 'upgrade'}
                variant={blacksmithTab === 'upgrade' ? 'primary' : 'default'}
                onClick={() => setBlacksmithTab('upgrade')}
              >
                Upgrade with Scrolls
              </GameButton>
            </div>
            <span class="dialog-toolbar__gold tabular-nums">
              Gold: {account.gold}g
            </span>
          </div>

          {blacksmithTab === 'shop' && (
            <div class="grid-2">
              <div class="card">
                <div class="dialog-toolbar">
                  <strong>Buy Equipment</strong>
                </div>
                <div class="dialog-list">
                  {BLACKSMITH_STOCK_IDS.map((defId) => {
                    const def = ITEM_DEFINITIONS[defId];
                    if (!def) return null;
                    const price = def.buyValue ?? def.sellValue * 2;
                    return (
                      <div class="dialog-row" key={def.id}>
                        <div class="dialog-row__main">
                          <div class="dialog-row__title">
                            <strong>{def.name}</strong>
                          </div>
                          <div class="dialog-row__desc">{def.description}</div>
                        </div>
                        <GameButton
                          variant="primary"
                          size="sm"
                          class="dialog-price-btn"
                          disabled={account.gold < price}
                          disabledReason={`Need ${price}g`}
                          onClick={() => buyItem(def.id, def.name, price)}
                        >
                          Buy ({price}g)
                        </GameButton>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div class="card">
                <div class="dialog-toolbar">
                  <strong>Sell Equipment (Equipment Only)</strong>
                </div>
                <div class="dialog-list">
                  {bagEquipment.length === 0 && (
                    <span class="dialog-empty">
                      No equipment in your bag to sell.
                    </span>
                  )}
                  {bagEquipment.map((item) => {
                    const def = ITEM_DEFINITIONS[item.defId];
                    const name = def?.name ?? item.defId;
                    const sellValue = def?.sellValue ?? 1;
                    return (
                      <div class="dialog-row" key={item.uid}>
                        <div class="dialog-row__main">
                          <div class="dialog-row__title">
                            <strong>{name}</strong>
                          </div>
                          <div class="dialog-row__meta tabular-nums">
                            Sell: {sellValue}g
                          </div>
                        </div>
                        <GameButton
                          variant="danger"
                          size="sm"
                          class="dialog-price-btn"
                          onClick={() => sellItem(item.uid, name, sellValue)}
                        >
                          Sell ({sellValue}g)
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
              <p class="dialog-row__desc">
                Scroll-based equipment upgrading is reserved for a future update.
                You currently have {bagEquipment.length} equipment item(s) in bag
                and{' '}
                {bagScrolls.reduce((sum, s) => sum + getItemQuantity(s), 0)}{' '}
                enhancement scroll(s).
              </p>
              <div>
                <GameButton
                  variant="primary"
                  size="sm"
                  disabled
                  disabledReason="Upgrade logic is a placeholder (coming later)"
                >
                  Upgrade Item (Coming Soon)
                </GameButton>
              </div>
            </div>
          )}
        </>
      )}

      {npcId === 'npc_elder_rowan' && (
        <div class="dialog-list">
          {turnInQuests.map((q) => (
            <div class="dialog-row" key={q.id}>
              <div class="dialog-row__main">
                <div class="dialog-row__title">
                  <span class="tag tag-ready">Ready</span>
                  <strong>{q.title}</strong>
                </div>
                <div class="dialog-row__desc">{q.description}</div>
                <div class="dialog-row__meta tabular-nums">
                  Reward: {q.rewards.xp} XP, {q.rewards.gold}g
                </div>
              </div>
              {q.advanceJobOnTurnIn ? (
                <div class="row-actions">
                  {jobAdvancementOptions.map((node) => (
                    <GameButton
                      key={node.id}
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        const res = bridge.turnInQuest?.(q.id, node.id) ?? {
                          ok: false,
                          reason: 'Quest system unavailable',
                        };
                        onFeedback(
                          res,
                          `Completed "${q.title}"! You are now ${node.name}. (+${q.rewards.xp} XP, +${q.rewards.gold}g)`
                        );
                      }}
                    >
                      Become {node.name}
                    </GameButton>
                  ))}
                </div>
              ) : (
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
              )}
            </div>
          ))}

          {availableQuests.map((q) => (
            <div class="dialog-row" key={q.id}>
              <div class="dialog-row__main">
                <div class="dialog-row__title">
                  <span class="tag tag-new">New Quest</span>
                  <strong>{q.title}</strong>
                </div>
                <div class="dialog-row__desc">{q.description}</div>
                <div class="dialog-row__meta tabular-nums">
                  Reward: {q.rewards.xp} XP, {q.rewards.gold}g
                </div>
              </div>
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
          ))}

          {activeQuests
            .filter((q) => !isQuestComplete(char, q.id))
            .map((q) => {
              const progress = char.questProgress?.[q.id];
              return (
                <div class="dialog-row" key={q.id}>
                  <div class="dialog-row__main">
                    <div class="dialog-row__title">
                      <span class="tag tag-active">Active</span>
                      <strong>{q.title}</strong>
                    </div>
                    <div class="dialog-row__desc">{q.description}</div>
                    <ul class="dialog-objectives tabular-nums">
                      {q.objectives.map((obj) => (
                        <li key={obj.id}>
                          {obj.label}: {progress?.counts[obj.id] ?? 0}/
                          {obj.requiredCount}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}

          {turnInQuests.length === 0 &&
            availableQuests.length === 0 &&
            activeQuests.length === 0 && (
              <div class="card">
                <div class="dialog-row__title">
                  <span class="tag tag-muted">Complete</span>
                  <strong>All Town Guide Quests Complete!</strong>
                </div>
                <p class="dialog-row__desc">
                  You have completed Elder Rowan&apos;s starter quest chain.
                  {char.level < 10
                    ? ' Return to Elder Rowan at Lv. 10 to start your Job Advancement.'
                    : ' Explore Shattered Hollow beyond Mossy Cliff!'}
                </p>
              </div>
            )}
        </div>
      )}
    </Modal>
  );
}
