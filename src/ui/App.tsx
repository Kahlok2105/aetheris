import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ActionResult } from '../core/models/types';
import type { MinimapSnapshot, UiBridge } from './bridge/gameBridge';
import { GameButton } from './components/GameButton';
import { Minimap } from './components/Minimap';
import { GameModals, type ModalTab } from './components/Modals';
import { ProgressBar } from './components/ProgressBar';
import { SkillSlot } from './components/SkillSlot';
import { ToastStack, type ToastMessage, type ToastTone } from './components/Toast';
import { TouchControls } from './components/TouchControls';

interface AppProps {
  bridge: UiBridge;
}

const ACTION_HOTKEYS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export function App({ bridge }: AppProps) {
  const [, setTick] = useState(0);
  const [minimap, setMinimap] = useState<MinimapSnapshot | null>(() =>
    bridge.getMinimapState()
  );
  const [activeModal, setActiveModal] = useState<ModalTab>('none');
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
      window.clearInterval(pollTimer);
    };
  }, [bridge]);

  useEffect(() => {
    bridge.setInputPaused(activeModal !== 'none');
    return () => bridge.setInputPaused(false);
  }, [activeModal, bridge]);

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
    account,
    character: char,
    stats,
    jobName,
    xpNeeded,
    hotbarSkills,
    cooldowns,
  } = snapshot;

  return (
    <>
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
                <span class="hud-dock__gold tabular-nums">{account.gold}g</span>
              </div>
              <div class="hud-dock__bars">
                <ProgressBar label="HP" current={char.hp} max={stats.maxHp} tone="hp" />
                <ProgressBar label="MP" current={char.mp} max={stats.maxMp} tone="mp" />
              </div>
            </div>

            <div class="hud-dock__actionbar">
              <div class="skill-hotbar" role="group" aria-label="Combat skills">
                {ACTION_HOTKEYS.map((hotkey, idx) => {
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
                disabledReason="Skill tree unlocks in M2"
              >
                Skills
              </GameButton>
              <GameButton
                size="sm"
                disabled
                disabledReason="Shared bank unlocks in M2"
              >
                Bank
              </GameButton>
              <GameButton
                size="sm"
                disabled
                disabledReason="Idle assignments unlock in M3"
              >
                Idle
              </GameButton>
            </div>
          </div>

          <div class="hud-dock__exp">
            <ProgressBar label="XP" current={char.xp} max={xpNeeded} tone="xp" />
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

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
