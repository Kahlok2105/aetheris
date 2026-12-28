// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SKILL_DEFINITIONS } from '../../core/data/classes';
import { GameStore } from '../../core/store/gameStore';
import { computeCharacterStats, xpForNextLevel } from '../../core/systems/stats';
import { App } from '../App';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from '../components/GameButton';
import { Modal } from '../components/Modal';
import { ProgressBar } from '../components/ProgressBar';
import { SkillSlot } from '../components/SkillSlot';
import { TouchControls } from '../components/TouchControls';

afterEach(() => {
  cleanup();
});

function createMockBridge(overrides?: Partial<UiSnapshot>): {
  bridge: UiBridge;
  spies: {
    activateSkill: ReturnType<typeof vi.fn>;
    equipItem: ReturnType<typeof vi.fn>;
    unequipSlot: ReturnType<typeof vi.fn>;
    sellItem: ReturnType<typeof vi.fn>;
    allocateAttribute: ReturnType<typeof vi.fn>;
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
    unequipSlot: vi.fn(() => ({ ok: true })),
    sellItem: vi.fn(() => ({ ok: true })),
    allocateAttribute: vi.fn(() => ({ ok: true })),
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
      className: 'Vanguard',
      jobName: 'Squire',
      xpNeeded: xpForNextLevel(char.level),
      mapName: 'Training Meadow',
      hotbarSkills: [
        SKILL_DEFINITIONS.vg_cleave,
        SKILL_DEFINITIONS.vg_dash,
      ],
      cooldowns: {},
      ...overrides,
    }),
    activateSkill: spies.activateSkill,
    equipItem: spies.equipItem,
    unequipSlot: spies.unequipSlot,
    sellItem: spies.sellItem,
    allocateAttribute: spies.allocateAttribute,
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

  it('requires confirmation before selling a bag item and shows toast feedback on failure', () => {
    const { bridge, spies } = createMockBridge();
    spies.activateSkill.mockReturnValueOnce({
      ok: false,
      reason: 'Not enough MP for Cleave.',
    });

    render(<App bridge={bridge} />);

    // Skill failure surfaces a toast instead of failing silently
    fireEvent.click(screen.getByRole('button', { name: /Cleave/i }));
    expect(screen.getByText('Not enough MP for Cleave.')).toBeTruthy();

    // Open Equipment modal and click Sell -> shows confirmation bar, does not sell immediately
    fireEvent.click(screen.getByRole('button', { name: 'Equipment' }));
    const sellButtons = screen.getAllByRole('button', { name: 'Sell' });
    fireEvent.click(sellButtons[0]);
    expect(spies.sellItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Sell' }));
    expect(spies.sellItem).toHaveBeenCalledTimes(1);
  });

  it('places TouchControls on the left and SkillHotbar on the right when Touch Pad is toggled', () => {
    const { bridge } = createMockBridge();
    const { container } = render(<App bridge={bridge} />);

    fireEvent.click(screen.getByRole('button', { name: 'Touch Pad' }));

    const leftCluster = container.querySelector('.hud-bottom-left');
    const rightCluster = container.querySelector('.hud-bottom-right');
    expect(leftCluster?.querySelector('[aria-label="Movement controls"]')).toBeTruthy();
    expect(leftCluster?.querySelector('[aria-label="Jump"]')).toBeTruthy();
    expect(rightCluster?.querySelector('[aria-label="Combat skills"]')).toBeTruthy();
  });
});
