import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ActionResult } from '../core/models/types';
import type { MinimapSnapshot, UiBridge } from './bridge/gameBridge';
import { GameButton } from './components/GameButton';
import { Minimap } from './components/Minimap';
import { GameModals, type ModalTab } from './components/Modals';
import { NpcModals, type NpcModalId } from './components/NpcModals';
import { ProgressBar } from './components/ProgressBar';
import { QuestTracker } from './components/QuestTracker';
import { SkillSlot } from './components/SkillSlot';
import { ToastStack, type ToastMessage, type ToastTone } from './components/Toast';
import { TouchControls } from './components/TouchControls';

interface AppProps {
  bridge: UiBridge;
}

const ACTION_HOTKEYS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
// Mirrors the CSS container breakpoint in styles.css (@container hud-footer max-width: 899px).
const FULL_HOTBAR_MIN_WIDTH = 900;

function getHotbarSlotCount(width: number): 4 | 8 {
  return width >= FULL_HOTBAR_MIN_WIDTH ? 8 : 4;
}

export function App({ bridge }: AppProps) {
  const [, setTick] = useState(0);
  const [hotbarSlots, setHotbarSlots] = useState<4 | 8>(() =>
    getHotbarSlotCount(
      typeof window === 'undefined' ? FULL_HOTBAR_MIN_WIDTH : window.innerWidth
    )
  );
  const [minimap, setMinimap] = useState<MinimapSnapshot | null>(() =>
    bridge.getMinimapState()
  );
  const [activeModal, setActiveModal] = useState<ModalTab>('none');
  const [activeNpcModal, setActiveNpcModal] = useState<NpcModalId>('none');
  const [showRotateHint, setShowRotateHint] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);
  const footerRef = useRef<HTMLElement | null>(null);

  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );

  const pushToast = useCallback((text: string, tone: ToastTone = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const handleFeedback = useCallback(
    (res: ActionResult, successMessage?: string) => {
      if (!res.ok) {
        pushToast(res.reason ?? 'Action failed.', 'error');
      } else if (successMessage) {
        pushToast(successMessage, 'success');
      }
    },
    [pushToast]
  );

  useEffect(() => {
    const unsub = bridge.subscribe(() => {
      setMinimap(bridge.getMinimapState());
      setTick((t) => t + 1);
    });
    const unsubNpc = bridge.onNpcInteract?.((npcId) => {
      if (
        npcId === 'npc_elder_rowan' ||
        npcId === 'npc_merchant_lyra' ||
        npcId === 'npc_blacksmith_kael'
      ) {
        setActiveModal('none');
        setActiveNpcModal(npcId);
      }
    });
    const pollTimer = window.setInterval(() => {
      const cds = bridge.getSnapshot().cooldowns;
      const hasActiveCd = Object.values(cds).some((v) => v > 0);
      if (hasActiveCd) {
        setTick((t) => t + 1);
      }
      setMinimap(bridge.getMinimapState());
    }, 120);
    return () => {
      unsub();
      unsubNpc?.();
      window.clearInterval(pollTimer);
    };
  }, [bridge]);

  useEffect(() => {
    bridge.setInputPaused(activeModal !== 'none' || activeNpcModal !== 'none');
    return () => bridge.setInputPaused(false);
  }, [activeModal, activeNpcModal, bridge]);

  // Shrink the hotbar from 8 to 4 slots as the dock gets narrower.
  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;

    const applyWidth = (width: number) => {
      if (width > 0) setHotbarSlots(getHotbarSlotCount(width));
    };

    applyWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const onResize = () => applyWidth(window.innerWidth);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      applyWidth(
        entry ? entry.contentRect.width : el.getBoundingClientRect().width
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof document === 'undefined') return;

    const updateFooterHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--hud-footer-height', `${h}px`);
        window.dispatchEvent(new Event('resize'));
      }
    };

    updateFooterHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateFooterHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showTouchPad]);

  const snapshot = bridge.getSnapshot();
  const {
    character: char,
    stats,
    jobName,
    xpNeeded,
    hotbarSkills,
    hotbarEntries,
    cooldowns,
  } = snapshot;

  return (
    <>
      <QuestTracker character={char} />

      <div class="hud-top-right">
        <Minimap minimap={minimap} />
      </div>

      {showRotateHint && (
        <div class="rotate-hint hud-interactive" role="status">
          <span>Landscape recommended for combat</span>
          <GameButton
            size="sm"
            variant="ghost"
            aria-label="Dismiss orientation hint"
            onClick={() => setShowRotateHint(false)}
          >
            ×
          </GameButton>
        </div>
      )}

      {showTouchPad && (
        <div class="hud-touch-layer">
          <TouchControls
            onDirectionChange={(dir, active) => bridge.setTouchDirection(dir, active)}
            onJump={() => bridge.triggerJump()}
          />
        </div>
      )}

      <footer class="hud-footer" ref={footerRef} aria-label="Player HUD">
        <div class="hud-dock hud-interactive">
          <div class="hud-dock__main">
            <div class="hud-dock__status">
              <div class="hud-dock__identity-row">
                <span class="hud-dock__level tabular-nums">LV.{char.level}</span>
                <span class="hud-dock__name">{char.name}</span>
                <span class="hud-dock__job">{jobName}</span>
              </div>
              <div class="hud-dock__bars">
                <ProgressBar label="HP" current={char.hp} max={stats.maxHp} tone="hp" />
                <ProgressBar label="MP" current={char.mp} max={stats.maxMp} tone="mp" />
              </div>
              <div class="hud-dock__exp">
                <ProgressBar label="XP" current={char.xp} max={xpNeeded} tone="xp" />
              </div>
            </div>

            <div class="hud-dock__actionbar">
              <div class="skill-hotbar" role="group" aria-label="Combat skills">
                {ACTION_HOTKEYS.slice(0, hotbarSlots).map((hotkey, idx) => {
                  const entry = hotbarEntries?.[idx];
                  if (hotbarEntries) {
                    if (!entry) {
                      return <SkillSlot key={`empty-${hotkey}`} empty hotkey={hotkey} />;
                    }
                    if (entry.kind === 'consumable') {
                      return (
                        <SkillSlot
                          key={`pot-${entry.def.id}-${hotkey}`}
                          skillId={entry.def.id}
                          name={entry.def.name}
                          description={entry.def.description}
                          hotkey={hotkey}
                          mpCost={0}
                          currentMp={char.mp}
                          quantity={entry.count}
                          disabled={entry.count <= 0}
                          onActivate={() => {
                            const res = bridge.activateHotbarSlot?.(idx) ?? {
                              ok: false,
                              reason: 'Slot unavailable.',
                            };
                            if (!res.ok) handleFeedback(res);
                          }}
                        />
                      );
                    }
                    const sk = entry.skill;
                    const cd = cooldowns[sk.id] ?? 0;
                    return (
                      <SkillSlot
                        key={`${sk.id}-${hotkey}`}
                        skillId={sk.id}
                        name={sk.name}
                        description={sk.description}
                        hotkey={hotkey}
                        mpCost={sk.mpCost}
                        baseCooldownSec={sk.cooldownSec}
                        currentMp={char.mp}
                        cooldownSec={cd}
                        onActivate={() => {
                          const res = bridge.activateHotbarSlot
                            ? bridge.activateHotbarSlot(idx)
                            : bridge.activateSkill(sk.id);
                          if (!res.ok) handleFeedback(res);
                        }}
                      />
                    );
                  }

                  const sk = hotbarSkills[idx];
                  if (!sk) {
                    return <SkillSlot key={`empty-${hotkey}`} empty hotkey={hotkey} />;
                  }
                  const cd = cooldowns[sk.id] ?? 0;
                  return (
                    <SkillSlot
                      key={sk.id}
                      skillId={sk.id}
                      name={sk.name}
                      description={sk.description}
                      hotkey={hotkey}
                      mpCost={sk.mpCost}
                      baseCooldownSec={sk.cooldownSec}
                      currentMp={char.mp}
                      cooldownSec={cd}
                      onActivate={() => {
                        const res = bridge.activateSkill(sk.id);
                        if (!res.ok) handleFeedback(res);
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div class="hud-dock__menu" aria-label="Game menus">
              <GameButton
                size="sm"
                onClick={() => setActiveModal('character')}
              >
                Character
                {char.unspentAttrPoints > 0 ? ` (+${char.unspentAttrPoints})` : ''}
              </GameButton>
              <GameButton
                size="sm"
                onClick={() => setActiveModal('inventory')}
              >
                Equipment
              </GameButton>
              <GameButton
                size="sm"
                onClick={() => setShowTouchPad((s) => !s)}
              >
                {showTouchPad ? 'Hide Touch' : 'Touch Pad'}
              </GameButton>
              <GameButton
                size="sm"
                disabled
                aria-disabled="true"
                disabledReason="Skill tree unlocks in M2"
              >
                <span class="hud-menu-btn__label">Skills</span>
                <span class="hud-menu-btn__lock" aria-hidden="true">M2</span>
              </GameButton>
              <GameButton
                size="sm"
                disabled
                aria-disabled="true"
                disabledReason="Shared bank unlocks in M2"
              >
                <span class="hud-menu-btn__label">Bank</span>
                <span class="hud-menu-btn__lock" aria-hidden="true">M2</span>
              </GameButton>
              <GameButton
                size="sm"
                disabled
                aria-disabled="true"
                disabledReason="Idle assignments unlock in M3"
              >
                <span class="hud-menu-btn__label">Idle</span>
                <span class="hud-menu-btn__lock" aria-hidden="true">M3</span>
              </GameButton>
            </div>
          </div>
        </div>
      </footer>

      <GameModals
        tab={activeModal}
        bridge={bridge}
        snapshot={snapshot}
        onClose={() => setActiveModal('none')}
        onFeedback={handleFeedback}
      />

      <NpcModals
        npcId={activeNpcModal}
        bridge={bridge}
        snapshot={snapshot}
        onClose={() => setActiveNpcModal('none')}
        onFeedback={handleFeedback}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
