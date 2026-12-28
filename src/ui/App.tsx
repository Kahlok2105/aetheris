import { useEffect, useState } from 'preact/hooks';
import { JOB_DEFINITIONS } from '../core/data/classes';
import type { GameStore } from '../core/store/gameStore';
import { computeCharacterStats, xpForNextLevel } from '../core/systems/stats';
import type { PhaserAppHandle } from '../game/PhaserGame';
import { sharedInput } from '../game/input/InputManager';
import { GameModals, type ModalTab } from './components/Modals';

interface AppProps {
  store: GameStore;
  phaserHandle: PhaserAppHandle;
}

export function App({ store, phaserHandle }: AppProps) {
  const [, setTick] = useState(0);
  const [activeModal, setActiveModal] = useState<ModalTab>('none');
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );

  useEffect(() => {
    const unsub = store.subscribe(() => setTick((t) => t + 1));
    const cdTimer = window.setInterval(() => setTick((t) => t + 1), 120);
    return () => {
      unsub();
      window.clearInterval(cdTimer);
    };
  }, [store]);

  const account = store.getState();
  const char = store.getActiveCharacter();
  const stats = computeCharacterStats(char);
  const job = JOB_DEFINITIONS[char.jobId];
  const xpNeeded = xpForNextLevel(char.level);

  const worldScene = phaserHandle.getWorldScene();
  const hotbarSkills = worldScene ? worldScene.getHotbarSkills() : [];
  const cooldowns = worldScene ? worldScene.getSkillCooldowns() : {};
  const combatState = worldScene ? worldScene.getCombatState() : 'Idle';

  return (
    <>
      <div class="hud-top">
        <div class="char-card hud-interactive">
          <div class="char-header">
            <span>
              {char.name} <span style={{ color: '#38bdf8' }}>Lv.{char.level}</span>
            </span>
            <span style={{ fontSize: '11px', color: '#fde047' }}>{account.gold}g</span>
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
            {job?.name} · State: <span style={{ color: '#7dd3fc' }}>{combatState}</span>
          </div>

          <div class="bar-label">
            <span>HP</span>
            <span>
              {Math.ceil(char.hp)}/{stats.maxHp}
            </span>
          </div>
          <div class="bar-wrap">
            <div
              class="bar-fill-hp"
              style={{ width: `${Math.min(100, (char.hp / stats.maxHp) * 100)}%` }}
            />
          </div>

          <div class="bar-label">
            <span>MP</span>
            <span>
              {Math.ceil(char.mp)}/{stats.maxMp}
            </span>
          </div>
          <div class="bar-wrap">
            <div
              class="bar-fill-mp"
              style={{ width: `${Math.min(100, (char.mp / stats.maxMp) * 100)}%` }}
            />
          </div>

          <div class="bar-label">
            <span>XP</span>
            <span>
              {char.xp}/{xpNeeded}
            </span>
          </div>
          <div class="bar-wrap">
            <div
              class="bar-fill-xp"
              style={{ width: `${Math.min(100, (char.xp / xpNeeded) * 100)}%` }}
            />
          </div>
        </div>

        <div class="menu-bar hud-interactive">
          <button class="btn" onClick={() => setActiveModal('character')}>
            Character {char.unspentAttrPoints > 0 ? `(+${char.unspentAttrPoints})` : ''}
          </button>
          <button class="btn" onClick={() => setActiveModal('inventory')}>
            Equip (4/11)
          </button>
          <button class="btn" onClick={() => setShowTouchPad((s) => !s)}>
            {showTouchPad ? 'Hide Touch' : 'Touch Pad'}
          </button>
        </div>
      </div>

      <div class="hud-bottom">
        {showTouchPad ? (
          <div class="touch-dpad hud-interactive">
            <div />
            <button
              class="touch-btn"
              onPointerDown={() => sharedInput.setTouchDirection('up', true)}
              onPointerUp={() => sharedInput.setTouchDirection('up', false)}
              onPointerLeave={() => sharedInput.setTouchDirection('up', false)}
            >
              ▲
            </button>
            <div />
            <button
              class="touch-btn"
              onPointerDown={() => sharedInput.setTouchDirection('left', true)}
              onPointerUp={() => sharedInput.setTouchDirection('left', false)}
              onPointerLeave={() => sharedInput.setTouchDirection('left', false)}
            >
              ◀
            </button>
            <button
              class="touch-btn"
              onPointerDown={() => sharedInput.setTouchDirection('down', true)}
              onPointerUp={() => sharedInput.setTouchDirection('down', false)}
              onPointerLeave={() => sharedInput.setTouchDirection('down', false)}
            >
              ▼
            </button>
            <button
              class="touch-btn"
              onPointerDown={() => sharedInput.setTouchDirection('right', true)}
              onPointerUp={() => sharedInput.setTouchDirection('right', false)}
              onPointerLeave={() => sharedInput.setTouchDirection('right', false)}
            >
              ▶
            </button>
          </div>
        ) : (
          <div
            style={{
              fontSize: '11px',
              color: '#cbd5e1',
              background: 'rgba(15,23,42,0.75)',
              padding: '5px 8px',
              borderRadius: '6px',
            }}
          >
            Move: WASD / Arrows · Jump: Space · Drop: S+Space · Skills: 1, 2 (or Shift)
          </div>
        )}

        <div class="skill-hotbar hud-interactive">
          {hotbarSkills.map((sk, idx) => {
            const cd = cooldowns[sk.id] ?? 0;
            const hotkey = idx === 0 ? '1' : '2';
            return (
              <button
                key={sk.id}
                class="skill-btn"
                onClick={() => worldScene?.triggerSkillById(sk.id)}
              >
                <span class="hotkey">{hotkey}</span>
                <span>{sk.name}</span>
                {cd > 0 && <div class="skill-cd">{cd.toFixed(1)}</div>}
              </button>
            );
          })}
        </div>

        {showTouchPad ? (
          <div class="touch-actions hud-interactive">
            <button
              class="touch-action-btn"
              onPointerDown={() => sharedInput.triggerTouchJump()}
            >
              Jump
            </button>
          </div>
        ) : (
          <div />
        )}
      </div>

      <GameModals
        tab={activeModal}
        store={store}
        onClose={() => setActiveModal('none')}
      />
    </>
  );
}
