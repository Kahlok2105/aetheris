import { CLASS_CONFIGS, JOB_DEFINITIONS } from '../../core/data/classes';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ALL_EQUIP_SLOTS,
  M1_ACTIVE_EQUIP_SLOTS,
  type AttributeStats,
  type EquipSlot,
} from '../../core/models/types';
import type { GameStore } from '../../core/store/gameStore';
import {
  equipItemFromBag,
  sellBagItem,
  unequipSlotToBag,
} from '../../core/systems/inventory';
import { allocateAttribute } from '../../core/systems/progression';
import { computeCharacterStats } from '../../core/systems/stats';

export type ModalTab = 'none' | 'character' | 'inventory';

interface ModalProps {
  tab: ModalTab;
  store: GameStore;
  onClose: () => void;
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

const ATTR_LIST: Array<{ key: keyof AttributeStats; label: string }> = [
  { key: 'strength', label: 'Strength' },
  { key: 'agility', label: 'Agility' },
  { key: 'luck', label: 'Luck' },
  { key: 'vitality', label: 'Vitality' },
  { key: 'wisdom', label: 'Wisdom' },
];

export function GameModals({ tab, store, onClose }: ModalProps) {
  if (tab === 'none') return null;

  const account = store.getState();
  const char = store.getActiveCharacter();
  const stats = computeCharacterStats(char);
  const job = JOB_DEFINITIONS[char.jobId];

  return (
    <div class="modal-backdrop" onClick={onClose}>
      <div class="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h2>
            {tab === 'character' &&
              `Character & 5 Attributes — ${char.name} (${CLASS_CONFIGS[char.classId].name})`}
            {tab === 'inventory' &&
              `Equipment (${M1_ACTIVE_EQUIP_SLOTS.length} of ${ALL_EQUIP_SLOTS.length} Slots Active in M1)`}
          </h2>
          <button class="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div class="modal-body">
          {tab === 'character' && (
            <div class="grid-2">
              <div class="card">
                <div class="row-between">
                  <strong>Attributes</strong>
                  <span style={{ fontSize: '12px', color: '#fde047' }}>
                    Unspent: {char.unspentAttrPoints}
                  </span>
                </div>
                <div
                  style={{
                    marginTop: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {ATTR_LIST.map(({ key, label }) => (
                    <div class="row-between" key={key}>
                      <span style={{ fontSize: '13px' }}>
                        {label}: <strong>{char.attributes[key]}</strong>
                      </span>
                      <button
                        class="btn btn-primary"
                        disabled={char.unspentAttrPoints < 1}
                        onClick={() => {
                          allocateAttribute(char, key, 1);
                          store.notify();
                        }}
                      >
                        +1
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div class="card" style={{ fontSize: '12px', lineHeight: '1.65' }}>
                <strong>{job?.name}</strong> (Provisional Melee)
                <div>
                  Max HP: {stats.maxHp} | Max MP: {stats.maxMp}
                </div>
                <div>
                  Attack: {stats.attack} | Defense: {stats.defense}
                </div>
                <div>Attack Speed: {stats.attackSpeed.toFixed(2)}/s</div>
                <div>
                  Crit: {(stats.critChance * 100).toFixed(1)}% (
                  {stats.critMultiplier.toFixed(2)}x)
                </div>
                <div>
                  Move Speed: {Math.round(stats.moveSpeed)} | Evasion:{' '}
                  {(stats.evasion * 100).toFixed(1)}%
                </div>
                <div>
                  Cooldown Reduction: {(stats.cooldownReduction * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          )}

          {tab === 'inventory' && (
            <div class="grid-2">
              <div class="card">
                <strong>Active M1 Slots (4 / 11 Extensible)</strong>
                <div
                  style={{
                    marginTop: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {M1_ACTIVE_EQUIP_SLOTS.map((slot) => {
                    const eq = char.equipment[slot];
                    const def = eq ? ITEM_DEFINITIONS[eq.defId] : null;
                    return (
                      <div class="row-between" key={slot} style={{ fontSize: '12px' }}>
                        <span>
                          <span style={{ color: '#94a3b8' }}>{SLOT_LABELS[slot]}:</span>{' '}
                          {def ? (
                            <strong>{def.name}</strong>
                          ) : (
                            <em style={{ color: '#64748b' }}>Empty</em>
                          )}
                        </span>
                        {eq && (
                          <button
                            class="btn"
                            style={{ padding: '2px 7px', fontSize: '11px' }}
                            onClick={() => {
                              unequipSlotToBag(char, slot);
                              store.notify();
                            }}
                          >
                            Unequip
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '10px' }}>
                  Remaining 7 slots (Bottoms, Gloves, Cape, Earrings, Necklace, Ring 1, Ring 2) unlock in M2+.
                </div>
              </div>

              <div class="card">
                <strong>Character Bag ({char.bag.length}/40)</strong>
                <div
                  style={{
                    marginTop: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {char.bag.length === 0 && (
                    <span style={{ fontSize: '12px', color: '#64748b' }}>
                      Bag is empty
                    </span>
                  )}
                  {char.bag.map((item) => {
                    const def = ITEM_DEFINITIONS[item.defId];
                    return (
                      <div class="row-between" key={item.uid} style={{ fontSize: '12px' }}>
                        <div>
                          <strong>{def?.name ?? item.defId}</strong>{' '}
                          <span class={`tag ${item.tradable ? 'tag-tradable' : 'tag-bound'}`}>
                            {item.tradable ? 'Tradable' : 'Untradable'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {def?.category === 'equipment' && (
                            <button
                              class="btn btn-primary"
                              style={{ padding: '3px 7px', fontSize: '11px' }}
                              onClick={() => {
                                equipItemFromBag(
                                  char,
                                  item.uid,
                                  undefined,
                                  M1_ACTIVE_EQUIP_SLOTS
                                );
                                store.notify();
                              }}
                            >
                              Equip
                            </button>
                          )}
                          <button
                            class="btn"
                            style={{ padding: '3px 7px', fontSize: '11px' }}
                            onClick={() => {
                              sellBagItem(account, char, item.uid);
                              store.notify();
                            }}
                          >
                            Sell
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
