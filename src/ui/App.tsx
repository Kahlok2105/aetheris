import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { ActionResult } from '../core/models/types';
import type { UiBridge } from './bridge/gameBridge';
import { GameButton } from './components/GameButton';
import { GameModals, type ModalTab } from './components/Modals';
import { ProgressBar } from './components/ProgressBar';
import { SkillSlot } from './components/SkillSlot';
import { ToastStack, type ToastMessage, type ToastTone } from './components/Toast';
import { TouchControls } from './components/TouchControls';

interface AppProps {
  bridge: UiBridge;
}

export function App({ bridge }: AppProps) {
  const [, setTick] = useState(0);
  const [activeModal, setActiveModal] = useState<ModalTab>('none');
  const [showRotateHint, setShowRotateHint] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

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
    const unsub = bridge.subscribe(() => setTick((t) => t + 1));
    const cdTimer = window.setInterval(() => {
      const cds = bridge.getSnapshot().cooldowns;
      const hasActiveCd = Object.values(cds).some((v) => v > 0);
      if (hasActiveCd) {
        setTick((t) => t + 1);
      }
    }, 120);
    return () => {
      unsub();
      window.clearInterval(cdTimer);
    };
  }, [bridge]);

  useEffect(() => {
    bridge.setInputPaused(activeModal !== 'none');
    return () => bridge.setInputPaused(false);
  }, [activeModal, bridge]);

  const snapshot = bridge.getSnapshot();
  const {
    account,
    character: char,
    stats,
    jobName,
    xpNeeded,
    mapName,
    hotbarSkills,
    cooldowns,
  } = snapshot;

  return (
    <>
      <div class="hud-top">
        <div class="hud-top-left">
          <div class="char-card hud-interactive">
            <div class="char-header">
              <span>
                {char.name} <span class="char-level tabular-nums">Lv.{char.level}</span>
              </span>
              <span class="char-gold tabular-nums">{account.gold}g</span>
            </div>
            <div class="char-meta">
              <span>{jobName}</span>
            </div>

            <ProgressBar label="HP" current={char.hp} max={stats.maxHp} tone="hp" />
            <ProgressBar label="MP" current={char.mp} max={stats.maxMp} tone="mp" />
            <ProgressBar label="XP" current={char.xp} max={xpNeeded} tone="xp" />
          </div>

          {mapName && <div class="map-chip hud-interactive">{mapName}</div>}
        </div>

        <div class="menu-bar hud-interactive">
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
        </div>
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

      <div class="hud-bottom">
        {showTouchPad ? (
          <TouchControls
            onDirectionChange={(dir, active) => bridge.setTouchDirection(dir, active)}
            onJump={() => bridge.triggerJump()}
          />
        ) : (
          <div class="kb-hint hud-interactive">
            Move: WASD / Arrows · Jump: Space / Up · Drop: S+Space · Skills: 1, 2 (or Shift)
          </div>
        )}

        <div class="hud-bottom-right hud-interactive">
          <div class="skill-hotbar" role="group" aria-label="Combat skills">
            {hotbarSkills.map((sk, idx) => {
              const cd = cooldowns[sk.id] ?? 0;
              const hotkey = idx === 0 ? '1' : '2 / Shift';
              return (
                <SkillSlot
                  key={sk.id}
                  name={sk.name}
                  hotkey={hotkey}
                  mpCost={sk.mpCost}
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
      </div>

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
