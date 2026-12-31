// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_CLASS_SKILLS } from '../../core/data/skills';
import { GameStore } from '../../core/store/gameStore';
import { addItemToBag, createItemInstance } from '../../core/systems/inventory';
import { acceptQuest, recordMonsterKill } from '../../core/systems/quests';
import { computeCharacterStats, xpForNextLevel } from '../../core/systems/stats';
import { App } from '../App';
import type { MinimapSnapshot, UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from '../components/GameButton';
import { Modal } from '../components/Modal';
import { NpcModals } from '../components/NpcModals';
import { ProgressBar } from '../components/ProgressBar';
import { QuestTracker } from '../components/QuestTracker';
import { SkillSlot } from '../components/SkillSlot';
import { TouchControls } from '../components/TouchControls';

afterEach(() => {
  cleanup();
});

function createMockMinimap(overrides?: Partial<MinimapSnapshot>): MinimapSnapshot {
  return {
    mapId: 'm1_training_meadow',
    mapName: 'Training Meadow',
    isSafeZone: false,
    width: 1400,
    height: 720,
    platforms: [
      { x: 0, y: 640, width: 1400, oneWay: false },
      { x: 220, y: 510, width: 320, oneWay: true },
    ],
    ladders: [{ x: 380, topY: 510, bottomY: 640 }],
    portals: [{ x: 1320, y: 600, label: 'To Maple Grove' }],
    npcs: [{ x: 180, y: 610, name: 'Instructor' }],
    player: { x: 140, y: 600 },
    monsters: [
      { x: 700, y: 600, isBoss: false },
      { x: 1050, y: 500, isBoss: true },
    ],
    ...overrides,
  };
}

function createMockBridge(
  overrides?: Partial<UiSnapshot>,
  minimapOverrides?: Partial<MinimapSnapshot> | null
): {
  bridge: UiBridge;
  spies: {
    activateSkill: ReturnType<typeof vi.fn>;
    equipItem: ReturnType<typeof vi.fn>;
    equipPotionToHotbar: ReturnType<typeof vi.fn>;
    equipSkillToHotbar: ReturnType<typeof vi.fn>;
    unequipSlot: ReturnType<typeof vi.fn>;
    sellItem: ReturnType<typeof vi.fn>;
    dropItem: ReturnType<typeof vi.fn>;
    depositToBank: ReturnType<typeof vi.fn>;
    withdrawFromBank: ReturnType<typeof vi.fn>;
    buyItem: ReturnType<typeof vi.fn>;
    acceptQuest: ReturnType<typeof vi.fn>;
    turnInQuest: ReturnType<typeof vi.fn>;
    allocateAttribute: ReturnType<typeof vi.fn>;
    allocateSkillPoint: ReturnType<typeof vi.fn>;
    resetProfile: ReturnType<typeof vi.fn>;
    setTouchDirection: ReturnType<typeof vi.fn>;
    triggerJump: ReturnType<typeof vi.fn>;
    setInputPaused: ReturnType<typeof vi.fn>;
  };
} {
  const store = new GameStore();
  const char = store.getActiveCharacter();
  const stats = computeCharacterStats(char);
  const spies = {
    activateSkill: vi.fn(() => ({ ok: true })),
    equipItem: vi.fn(() => ({ ok: true })),
    equipPotionToHotbar: vi.fn(() => ({ ok: true })),
    equipSkillToHotbar: vi.fn(() => ({ ok: true })),
    unequipSlot: vi.fn(() => ({ ok: true })),
    sellItem: vi.fn(() => ({ ok: true })),
    dropItem: vi.fn(() => ({ ok: true })),
    depositToBank: vi.fn(() => ({ ok: true })),
    withdrawFromBank: vi.fn(() => ({ ok: true })),
    buyItem: vi.fn(() => ({ ok: true })),
    acceptQuest: vi.fn(() => ({ ok: true })),
    turnInQuest: vi.fn(() => ({ ok: true })),
    allocateAttribute: vi.fn(() => ({ ok: true })),
    allocateSkillPoint: vi.fn(() => ({ ok: true })),
    resetProfile: vi.fn(() => ({ ok: true })),
    setTouchDirection: vi.fn(),
    triggerJump: vi.fn(),
    setInputPaused: vi.fn(),
  };

  const bridge: UiBridge = {
    subscribe: (fn) => store.subscribe(fn),
    getSnapshot: () => ({
      account: store.getState(),
      character: char,
      stats,
      className: 'Novice',
      xpNeeded: xpForNextLevel(char.level),
      mapName: 'Training Meadow',
      hotbarSkills: [
        ACTIVE_CLASS_SKILLS.cleave,
        ACTIVE_CLASS_SKILLS.quick_step,
      ],
      cooldowns: {},
      ...overrides,
    }),
    getMinimapState: () =>
      minimapOverrides === null ? null : createMockMinimap(minimapOverrides),
    activateSkill: spies.activateSkill,
    equipItem: spies.equipItem,
    equipPotionToHotbar: spies.equipPotionToHotbar,
    equipSkillToHotbar: spies.equipSkillToHotbar,
    unequipSlot: spies.unequipSlot,
    sellItem: spies.sellItem,
    dropItem: spies.dropItem,
    depositToBank: spies.depositToBank,
    withdrawFromBank: spies.withdrawFromBank,
    buyItem: spies.buyItem,
    acceptQuest: spies.acceptQuest,
    turnInQuest: spies.turnInQuest,
    allocateAttribute: spies.allocateAttribute,
    allocateSkillPoint: spies.allocateSkillPoint,
    resetProfile: spies.resetProfile,
    setTouchDirection: spies.setTouchDirection,
    triggerJump: spies.triggerJump,
    setInputPaused: spies.setInputPaused,
  };

  return { bridge, spies };
}

describe('M0/M1 Shared UI Components', () => {
  it('renders GameButton with disabledReason and loading state', () => {
    const { rerender } = render(
      <GameButton disabled disabledReason="Requires Lv.5">
        Upgrade
      </GameButton>
    );
    const btn = screen.getByRole('button', { name: 'Upgrade' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.getAttribute('title')).toBe('Requires Lv.5');

    rerender(<GameButton loading>Upgrade</GameButton>);
    const loadingBtn = screen.getByRole('button', { name: 'Working…' });
    expect(loadingBtn.getAttribute('aria-busy')).toBe('true');
  });

  it('renders ProgressBar with accessible ARIA attributes and empty state', () => {
    render(<ProgressBar label="HP" current={0} max={120} tone="hp" />);
    const bar = screen.getByRole('progressbar', { name: 'HP' });
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('120');
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
  });

  it('renders SkillSlot cooldown and low-MP states without hiding skill name', () => {
    const onActivate = vi.fn();
    const { rerender } = render(
      <SkillSlot
        name="Cleave"
        hotkey="1"
        mpCost={10}
        currentMp={30}
        cooldownSec={2.3}
        onActivate={onActivate}
      />
    );
    expect(screen.getByText('Cleave')).toBeTruthy();
    expect(screen.getByText('2.3s')).toBeTruthy();

    rerender(
      <SkillSlot
        name="Cleave"
        hotkey="1"
        mpCost={25}
        currentMp={10}
        cooldownSec={0}
        onActivate={onActivate}
      />
    );
    expect(screen.getByText('Cleave')).toBeTruthy();
    expect(screen.getByText('Low MP')).toBeTruthy();
  });

  it('renders inert empty SkillSlot with hotkey only and disabled state', () => {
    const onActivate = vi.fn();
    render(<SkillSlot empty hotkey="4" onActivate={onActivate} />);
    const btn = screen.getByRole('button', { name: 'Empty skill slot 4' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    expect(btn.className).toContain('skill-slot--empty');
    expect(screen.getByText('4')).toBeTruthy();
    fireEvent.click(btn);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('closes Modal on Escape and sets ARIA dialog semantics', () => {
    const onClose = vi.fn();
    render(
      <Modal open={true} title="Character Sheet" onClose={onClose}>
        <button type="button">Inner Action</button>
      </Modal>
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('releases TouchControls direction on pointercancel so movement never sticks', () => {
    const onDir = vi.fn();
    const onJump = vi.fn();
    render(<TouchControls onDirectionChange={onDir} onJump={onJump} />);

    const leftBtn = screen.getByRole('button', { name: 'Move left' });
    fireEvent.pointerDown(leftBtn);
    expect(onDir).toHaveBeenCalledWith('left', true);

    fireEvent.pointerCancel(leftBtn);
    expect(onDir).toHaveBeenCalledWith('left', false);

    const jumpBtn = screen.getByRole('button', { name: 'Jump' });
    fireEvent.pointerDown(jumpBtn);
    expect(onJump).toHaveBeenCalledTimes(1);
  });
});

describe('M1 HUD & Modal Integration', () => {
  it('pauses game input while Character modal is open and resumes on close', () => {
    const { bridge, spies } = createMockBridge();
    render(<App bridge={bridge} />);

    expect(spies.setInputPaused).toHaveBeenLastCalledWith(false);

    fireEvent.click(screen.getByRole('button', { name: /Character/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(spies.setInputPaused).toHaveBeenLastCalledWith(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(spies.setInputPaused).toHaveBeenLastCalledWith(false);
  });

  it('shows toast feedback on skill failure and lets the player drop a bag item instead of selling it', () => {
    const { bridge, spies } = createMockBridge();
    spies.activateSkill.mockReturnValueOnce({
      ok: false,
      reason: 'Not enough MP for Cleave.',
    });

    render(<App bridge={bridge} />);

    // Skill failure surfaces a toast instead of failing silently
    fireEvent.click(screen.getByRole('button', { name: /Cleave/i }));
    expect(screen.getByText('Not enough MP for Cleave.')).toBeTruthy();

    // Open Equipment modal, inspect a bag slot: Sell is gone, Drop destroys the item
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    const capSlots = screen.getAllByRole('button', { name: /Traveler Cap/i });
    fireEvent.focus(capSlots[0]);
    expect(screen.queryByRole('button', { name: 'Sell' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Drop' }));
    expect(spies.dropItem).toHaveBeenCalledTimes(1);
    expect(spies.sellItem).not.toHaveBeenCalled();
  });

  it('renders Minimap in .hud-top-right, unified .hud-dock in .hud-footer, and TouchControls in .hud-touch-layer when toggled', () => {
    const { bridge } = createMockBridge(undefined, { isSafeZone: true });
    const { container } = render(<App bridge={bridge} />);

    // Top-left is clean (no .hud-top-left)
    expect(container.querySelector('.hud-top-left')).toBeNull();

    // Minimap in .hud-top-right with Safe badge and radar markers
    const topRight = container.querySelector('.hud-top-right');
    expect(topRight?.querySelector('.minimap')).toBeTruthy();
    expect(topRight?.textContent).toContain('Training Meadow');
    expect(topRight?.textContent).toContain('Safe');
    expect(topRight?.querySelector('.minimap__player')).toBeTruthy();
    expect(topRight?.querySelector('.minimap__boss')).toBeTruthy();

    // Unified .hud-dock inside .hud-footer
    const footer = container.querySelector('.hud-footer');
    const dock = footer?.querySelector('.hud-dock');
    expect(dock).toBeTruthy();

    // Status block with HP and MP bars
    const status = dock?.querySelector('.hud-dock__status');
    expect(status).toBeTruthy();
    expect(status?.textContent).toContain('LV.');
    expect(status?.querySelector('[role="progressbar"][aria-label="HP"]')).toBeTruthy();
    expect(status?.querySelector('[role="progressbar"][aria-label="MP"]')).toBeTruthy();

    // 8 WoW-style icon action bar slots (2 active skills + 6 empty slots including 8)
    const actionbar = dock?.querySelector('.hud-dock__actionbar');
    const skillGroup = actionbar?.querySelector('[role="group"][aria-label="Combat skills"]');
    expect(skillGroup).toBeTruthy();
    const slots = skillGroup?.querySelectorAll('.skill-slot');
    expect(slots?.length).toBe(8);
    const emptySlots = skillGroup?.querySelectorAll('.skill-slot--empty');
    expect(emptySlots?.length).toBe(6);
    expect(screen.getByRole('button', { name: 'Empty skill slot 4' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Empty skill slot 8' })).toBeTruthy();

    // 6 compact menu buttons (3 top, 3 bottom)
    const menu = dock?.querySelector('.hud-dock__menu');
    expect(menu).toBeTruthy();
    expect(menu?.querySelectorAll('button').length).toBe(6);
    expect(menu?.textContent).toContain('Character');
    expect(menu?.textContent).toContain('Equipment');
    expect(menu?.textContent).toContain('Touch Pad');
    expect(menu?.textContent).toContain('Skills');
    expect(menu?.textContent).toContain('Bank');
    expect(menu?.textContent).toContain('Idle');

    // Full-width XP bar at bottom of dock
    const exp = dock?.querySelector('.hud-dock__exp');
    expect(exp?.querySelector('[role="progressbar"][aria-label="XP"]')).toBeTruthy();

    // TouchControls not mounted until toggled
    expect(container.querySelector('.hud-touch-layer')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Touch Pad' }));

    const touchLayer = container.querySelector('.hud-touch-layer');
    expect(touchLayer?.querySelector('[aria-label="Movement controls"]')).toBeTruthy();
    expect(touchLayer?.querySelector('[aria-label="Jump"]')).toBeTruthy();
  });

  it('reduces the skill hotbar from 8 slots to 4 on narrow viewports', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 500,
    });
    try {
      const { bridge } = createMockBridge();
      const { container } = render(<App bridge={bridge} />);
      const slots = container.querySelectorAll(
        '.hud-dock__actionbar .skill-slot'
      );
      expect(slots.length).toBe(4);
      expect(
        screen.queryByRole('button', { name: 'Empty skill slot 8' })
      ).toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalWidth,
      });
    }
  });

  it('requires confirmation before resetting profile and returning to Tutorial Meadow', () => {
    const { bridge, spies } = createMockBridge();
    render(<App bridge={bridge} />);

    fireEvent.click(screen.getByRole('button', { name: /Character/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset Profile' }));
    expect(spies.resetProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reset' }));
    expect(spies.resetProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the Hotbar Slot Picker when clicking Equip on a potion in the bag', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    addItemToBag(char, createItemInstance('con_hp_potion_s', Date.now(), 2));
    const { bridge, spies } = createMockBridge({ character: char });

    render(<App bridge={bridge} />);
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));

    const potionSlot = screen.getByRole('button', { name: /HP Potion/i });
    fireEvent.focus(potionSlot);
    fireEvent.click(screen.getByRole('button', { name: 'Equip' }));

    expect(
      screen.getByRole('dialog', { name: 'Choose hotbar slot' })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /\[4\]/i }));
    expect(spies.equipPotionToHotbar).toHaveBeenCalledWith(expect.any(String), 3);
  });

  it('renders Merchant (consumables-only sell), Blacksmith (equipment-only sell + upgrade placeholder), and QuestTracker', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    addItemToBag(char, createItemInstance('con_hp_potion_s', Date.now(), 2));
    acceptQuest(char, 'q1_meet_town');

    const { bridge } = createMockBridge({ character: char });
    const snapshot = bridge.getSnapshot();

    const { rerender } = render(
      <NpcModals
        npcId="npc_merchant_lyra"
        bridge={bridge}
        snapshot={snapshot}
        onClose={() => {}}
        onFeedback={() => {}}
      />
    );
    expect(screen.getByText('Sell Consumables (Consumables Only)')).toBeTruthy();
    expect(screen.queryByText('Traveler Cap')).toBeNull();

    rerender(
      <NpcModals
        npcId="npc_blacksmith_kael"
        bridge={bridge}
        snapshot={snapshot}
        onClose={() => {}}
        onFeedback={() => {}}
      />
    );
    expect(screen.getByText('Sell Equipment (Equipment Only)')).toBeTruthy();
    expect(screen.getByText('Oak Buckler')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade with Scrolls' }));
    expect(screen.getByText('Item Upgrade Forge (Placeholder)')).toBeTruthy();

    render(<QuestTracker character={char} />);
    expect(screen.getByText('Town Introductions')).toBeTruthy();
  });

  it('renders Character modal header strip, grouped stat cards, clean attribute totals with breakdown tooltip, and no Combat Power score', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    char.attributes.strength = 12;
    char.skillRanks.tenacity = 5; // +5 Strength
    const { bridge } = createMockBridge({ character: char });
    render(<App bridge={bridge} />);

    fireEvent.click(screen.getByRole('button', { name: /Character/i }));
    const dialog = screen.getByRole('dialog');

    expect(dialog.textContent).toContain('Lv. 1');
    expect(dialog.textContent).toContain('Novice');
    expect(dialog.textContent).toContain('Offense');
    expect(dialog.textContent).toContain('Defense & Mobility');
    expect(dialog.textContent).toContain('Resource & CDR');
    expect(dialog.textContent).not.toMatch(/Combat Power/i);
    expect(dialog.querySelector('.char-danger-zone')).toBeTruthy();

    // Displays clean total (17), not inline 12 (+5), plus class-aware Primary/Secondary ATK badges
    expect(dialog.textContent).toContain('Primary ATK');
    expect(dialog.textContent).toContain('Secondary ATK');
    const strBtn = screen.getByRole('button', { name: 'Strength: 17' });
    expect(strBtn.textContent).toContain('17');
    expect(strBtn.textContent).not.toContain('(+5)');

    // Focus/hover shows breakdown omitting zero-value Gear/Buffs rows
    fireEvent.focus(strBtn);
    const tooltip = dialog.querySelector('.attr-tooltip')!;
    expect(tooltip.textContent).toContain('Base:12');
    expect(tooltip.textContent).toContain('Skills:+5');
    expect(tooltip.textContent).not.toContain('Gear:');
    expect(tooltip.textContent).not.toContain('Buffs:');
  });

  it('renders Equipment 12-slot cross paper-doll, tooltip/unequip parity, stat deltas, and mobile pane tabs', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    // Add a stronger cap to inspect stat deltas against the equipped Traveler Cap
    addItemToBag(char, createItemInstance('eq_leather_cap', Date.now(), 1));
    char.equipment.offhand = createItemInstance('eq_oak_buckler', Date.now(), 1);
    const { bridge, spies } = createMockBridge({ character: char });

    render(<App bridge={bridge} />);
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    const dialog = screen.getByRole('dialog');

    expect(dialog.querySelectorAll('.paperdoll-slot').length).toBe(12);
    // All 12 core slots are active; no locked placeholders remain.
    expect(dialog.querySelectorAll('.paperdoll-slot--locked').length).toBe(0);
    expect(dialog.querySelectorAll('.paperdoll-slot--empty').length).toBe(9);
    expect(screen.queryByRole('button', { name: 'Unequip' })).toBeNull();
    expect(dialog.textContent).not.toContain('M2+');
    expect(dialog.textContent).not.toContain('No core');
    expect(dialog.textContent).toContain('12/12 slots');

    const capSlots = screen.getAllByRole('button', { name: /Traveler Cap/i });
    fireEvent.focus(capSlots[0]);
    expect(dialog.querySelector('.item-tooltip')?.textContent).toContain('Traveler Cap');
    expect(dialog.querySelector('.stat-delta--pos')).toBeTruthy();

    // Hover/focus shows tooltip; desktop single click selects, double-click unequips
    const weaponSlot = screen.getByRole('button', { name: /Iron Broadsword/i });
    fireEvent.focus(weaponSlot);
    expect(dialog.querySelector('.paperdoll-tooltip')?.textContent).toContain(
      'Iron Broadsword'
    );
    expect(dialog.querySelector('.paperdoll-tooltip')?.textContent).toContain(
      'Double-click or double-tap to unequip'
    );
    fireEvent.click(weaponSlot);
    expect(spies.unequipSlot).not.toHaveBeenCalled();
    fireEvent.dblClick(weaponSlot);
    expect(spies.unequipSlot).toHaveBeenCalledWith('weapon');

    // Touch tap-once opens tooltip without unequipping; second tap unequips
    const topSlot = screen.getByRole('button', { name: /Adventurer Tunic/i });
    fireEvent.pointerDown(topSlot, { pointerType: 'touch' });
    fireEvent.click(topSlot);
    expect(spies.unequipSlot).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('.paperdoll-tooltip')?.textContent).toContain(
      'Adventurer Tunic'
    );

    fireEvent.pointerDown(topSlot, { pointerType: 'touch' });
    fireEvent.click(topSlot);
    expect(spies.unequipSlot).toHaveBeenCalledWith('top');

    // Offhand socket shows its tooltip and unequips on double-click like other slots.
    const offhandSlot = screen.getByRole('button', { name: /Oak Buckler/i });
    fireEvent.focus(offhandSlot);
    expect(dialog.querySelector('.paperdoll-tooltip')?.textContent).toContain(
      'Oak Buckler'
    );
    fireEvent.dblClick(offhandSlot);
    expect(spies.unequipSlot).toHaveBeenCalledWith('offhand');

    // Mobile tab switcher toggles active pane class
    const bagTab = screen.getByRole('tab', { name: /Bag/i });
    fireEvent.click(bagTab);
    expect(dialog.querySelector('.equip-split--mobile-bag')).toBeTruthy();
  });

  it('double-clicks a bag equipment item to equip it and renders rich tooltips for equipment, consumables, and materials', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    char.bag = [];
    const cap = createItemInstance('eq_leather_cap', Date.now(), 1);
    addItemToBag(char, cap);
    addItemToBag(char, createItemInstance('con_hp_potion_s', Date.now(), 3));
    addItemToBag(char, createItemInstance('mat_slime_gel', Date.now(), 12));
    const { bridge, spies } = createMockBridge({ character: char });

    render(<App bridge={bridge} />);
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    const dialog = screen.getByRole('dialog');

    // Equipment tooltip shows rarity, slot, requirements, stat rows, and hint
    const capSlot = dialog.querySelector('.equip-pane--bag .item-slot')!;
    fireEvent.focus(capSlot);
    const equipTip = dialog.querySelector('.item-tooltip')!;
    expect(equipTip.textContent).toContain('Traveler Cap');
    expect(equipTip.textContent).toContain('Head');
    expect(equipTip.textContent).toContain('Defense');
    expect(equipTip.textContent).toContain('+2');
    expect(equipTip.textContent).toContain('Double-click to equip');
    expect(equipTip.textContent).toContain('Sell value');

    fireEvent.dblClick(capSlot);
    expect(spies.equipItem).toHaveBeenCalledWith(cap.uid);

    // Consumable tooltip shows effect, stack count, and hotbar hint
    const potionSlot = screen.getByRole('button', { name: /Minor HP Potion/i });
    fireEvent.focus(potionSlot);
    const potionTip = dialog.querySelector('.item-tooltip')!;
    expect(potionTip.textContent).toContain('Potion');
    expect(potionTip.textContent).toContain('Restores 60 HP');
    expect(potionTip.textContent).toContain('3 / 1000');
    expect(potionTip.textContent).toContain('Equip to assign to the hotbar.');

    // Material tooltip shows material type, stack count, and no Equip button
    const gelSlot = screen.getByRole('button', { name: /Verdant Gel/i });
    fireEvent.focus(gelSlot);
    const gelTip = dialog.querySelector('.item-tooltip')!;
    expect(gelTip.textContent).toContain('Material');
    expect(gelTip.textContent).toContain('12 / 1000');
    expect(gelTip.querySelector('.ui-btn')).toBeTruthy();
    expect(gelTip.textContent).not.toContain('Double-click to equip');
  });

  it('opens Account Bank (Keeper Mira) from HUD Bank button with deposit/withdraw and untradable guard', () => {
    const store = new GameStore();
    const account = store.getState();
    const char = store.getActiveCharacter();
    const boundItem = createItemInstance('eq_leather_cap', Date.now(), 1);
    boundItem.tradable = false;
    addItemToBag(char, boundItem);
    const bankItem = createItemInstance('eq_swift_boots', Date.now() + 1, 1);
    account.bankItems.push(bankItem);

    const { bridge, spies } = createMockBridge({ account, character: char });
    render(<App bridge={bridge} />);

    fireEvent.click(screen.getByRole('button', { name: 'Bank' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Keeper Mira — Account Bank');
    expect(dialog.textContent).toContain('1 / 80');
    expect(dialog.textContent).toContain('3 / 40');

    // Untradable bag item cannot be deposited
    const untradableSlot = screen.getByRole('button', { name: /Untradable/i });
    fireEvent.focus(untradableSlot);
    const depositBtn = screen.getByRole('button', { name: 'Deposit' }) as HTMLButtonElement;
    expect(depositBtn.disabled).toBe(true);

    // Tradable bag item deposits cleanly
    const tradableSlots = screen.getAllByRole('button', { name: /Traveler Cap.*Tradable/i });
    fireEvent.focus(tradableSlots[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Deposit' }));
    expect(spies.depositToBank).toHaveBeenCalledTimes(1);

    // Bank storage item withdraws cleanly
    const bankSlot = dialog.querySelector('.bank-pane--storage .item-slot')!;
    fireEvent.focus(bankSlot);
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect(spies.withdrawFromBank).toHaveBeenCalledWith(bankItem.uid);
  });

  it('opens Skills window from HUD, defaults to Novice/Warrior job tab, shows Shield Bash offhand note, and assigns active skills without passive Assign', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    char.classNodeId = 'warrior';
    char.skillRanks.cleave = 1;
    char.unspentSkillPoints = 2;
    const { bridge, spies } = createMockBridge({
      character: char,
      hotbarEntries: [
        { kind: 'skill', skill: ACTIVE_CLASS_SKILLS.cleave },
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    });

    render(<App bridge={bridge} />);
    fireEvent.click(screen.getByRole('button', { name: /Skills/i }));
    const dialog = screen.getByRole('dialog');

    expect(dialog.textContent).toContain('SP: 2');
    expect(dialog.textContent).toContain('Cleave');
    expect(dialog.textContent).toContain('Shield Bash');
    expect(dialog.textContent).toContain('Requires Shield in Offhand');
    expect(dialog.textContent).toContain('Tenacity');
    expect(dialog.textContent).toContain('[1]');

    // Skill cards show current rank effects and the next-rank upgrade preview
    expect(dialog.textContent).toContain('Current effects · Rank 1');
    expect(dialog.textContent).toContain('Damage: 175% ATK');
    expect(dialog.textContent).toContain('Rank 2: Damage 175% → 196%.');
    expect(dialog.textContent).toContain('Rank 1 effects · Not learned');
    expect(dialog.textContent).toContain('Damage: 135% ATK + 50% DEF');
    expect(dialog.textContent).toContain('Incoming damage: -30%');
    expect(dialog.textContent).toContain('Duration: 4s');
    expect(dialog.textContent).toContain(
      'Learn at Rank 1: +1 Strength, +1 Vitality, +50 Max HP.'
    );

    // Only Cleave has rank > 0 among Warrior active skills, so only 1 Assign button exists (none on Tenacity passive)
    const assignBtns = screen.getAllByRole('button', { name: 'Assign' });
    expect(assignBtns).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Increase Cleave rank' }));
    expect(spies.allocateSkillPoint).toHaveBeenCalledWith('cleave');

    fireEvent.click(assignBtns[0]);
    fireEvent.click(screen.getByRole('button', { name: /\[3\]/i }));
    expect(spies.equipSkillToHotbar).toHaveBeenCalledWith('cleave', 2);

    // Only unlocked tabs for the current job are shown
    expect(
      screen.getAllByRole('tab').map((tab) => tab.textContent)
    ).toEqual(['Novice', 'Warrior']);
    expect(screen.queryByRole('tab', { name: /Templar/i })).toBeNull();
  });

  it('offers Warrior, Scout, and Mage choices when turning in the Job Advancement quest', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    char.level = 10;
    acceptQuest(char, 'q5_job_advance');
    recordMonsterKill(char, 'moss_slime_king');

    const { bridge, spies } = createMockBridge({ character: char });
    const snapshot = bridge.getSnapshot();
    render(
      <NpcModals
        npcId="npc_elder_rowan"
        bridge={bridge}
        snapshot={snapshot}
        onClose={() => {}}
        onFeedback={() => {}}
      />
    );

    const warriorBtn = screen.getByRole('button', { name: 'Become Warrior' });
    const scoutBtn = screen.getByRole('button', { name: 'Become Scout' });
    expect(screen.getByRole('button', { name: 'Become Mage' })).toBeTruthy();
    expect(warriorBtn).toBeTruthy();
    expect(scoutBtn).toBeTruthy();

    fireEvent.click(scoutBtn);
    expect(spies.turnInQuest).toHaveBeenCalledWith('q5_job_advance', 'scout');
  });

  it('shows passive totals, max rank state, and no-rank-bonus notice in the Skills window', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    char.classNodeId = 'warrior';
    char.skillRanks.cleave = 5;
    char.skillRanks.iron_guard = 1;
    char.skillRanks.tenacity = 2;
    const { bridge } = createMockBridge({ character: char });

    render(<App bridge={bridge} />);
    fireEvent.click(screen.getByRole('button', { name: /Skills/i }));
    const dialog = screen.getByRole('dialog');

    // Cleave at max rank: 175% x 1.48 = 259%
    expect(dialog.textContent).toContain('Current effects · Rank 5');
    expect(dialog.textContent).toContain('Damage: 259% ATK');
    expect(dialog.textContent).toContain('Max rank reached.');

    // Buff skill has no damage scaling and no extra rank benefit yet
    expect(dialog.textContent).toContain('Incoming damage: -30%');
    expect(dialog.textContent).toContain('Rank 2: no effect change yet.');

    // Passive shows current totals and what the next rank adds
    expect(dialog.textContent).toContain('Current effects · Rank 2');
    expect(dialog.textContent).toContain('+2 Strength, +2 Vitality, +100 Max HP');
    expect(dialog.textContent).toContain(
      'Rank 3 adds: +1 Strength, +1 Vitality, +50 Max HP (total +3 Strength, +3 Vitality, +150 Max HP).'
    );
  });

  it('hides non-Novice skill tabs for a Novice character', () => {
    const store = new GameStore();
    const char = store.getActiveCharacter();
    expect(char.classNodeId).toBe('novice');
    const { bridge } = createMockBridge({ character: char });
    render(<App bridge={bridge} />);

    fireEvent.click(screen.getByRole('button', { name: /Skills/i }));
    expect(
      screen.getAllByRole('tab').map((tab) => tab.textContent)
    ).toEqual(['Novice']);
    expect(screen.queryByRole('tab', { name: /Warrior/i })).toBeNull();
  });
});
