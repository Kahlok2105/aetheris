import { useState } from 'preact/hooks';
import { GameButton } from './GameButton';
import { GamePanel } from './GamePanel';
import { Modal } from './Modal';
import { ProgressBar } from './ProgressBar';
import { SkillSlot } from './SkillSlot';
import { ToastStack, type ToastMessage } from './Toast';
import { TouchControls } from './TouchControls';

export function ComponentDemo() {
  const [modalOpen, setModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([
    { id: 1, text: 'Equipped Iron Broadsword.', tone: 'success' },
    { id: 2, text: 'Not enough MP for Cleave.', tone: 'error' },
  ]);

  return (
    <div
      style={{
        padding: 'var(--ui-space-4)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--ui-space-4)',
        maxWidth: '720px',
        margin: '0 auto',
        overflowY: 'auto',
        height: '100dvh',
      }}
    >
      <GamePanel title="M0/M1 UI Component Fixture">
        <div class="card">
          <strong>Buttons</strong>
          <div class="row-actions" style={{ flexWrap: 'wrap' }}>
            <GameButton>Default</GameButton>
            <GameButton variant="primary">Primary</GameButton>
            <GameButton variant="danger">Danger</GameButton>
            <GameButton loading>Loading</GameButton>
            <GameButton disabled disabledReason="Requires Level 5">
              Disabled
            </GameButton>
            <GameButton onClick={() => setModalOpen(true)}>Open Modal</GameButton>
          </div>
        </div>

        <div class="card">
          <strong>Progress Bars (Normal / Empty / Full)</strong>
          <ProgressBar label="HP" current={84} max={120} tone="hp" />
          <ProgressBar label="MP" current={0} max={50} tone="mp" />
          <ProgressBar label="XP" current={100} max={100} tone="xp" />
        </div>

        <div class="card">
          <strong>Skill Slots (Ready / Cooldown / Insufficient MP)</strong>
          <div class="skill-hotbar">
            <SkillSlot
              name="Cleave"
              hotkey="1"
              mpCost={10}
              currentMp={30}
              cooldownSec={0}
              onActivate={() => {}}
            />
            <SkillSlot
              name="Shield Rush"
              hotkey="2"
              mpCost={12}
              currentMp={30}
              cooldownSec={2.4}
              onActivate={() => {}}
            />
            <SkillSlot
              name="Heavy Slam"
              hotkey="3"
              mpCost={25}
              currentMp={10}
              cooldownSec={0}
              onActivate={() => {}}
            />
          </div>
        </div>

        <div class="card">
          <strong>Touch Controls (Left Move + Jump)</strong>
          <TouchControls onDirectionChange={() => {}} onJump={() => {}} />
        </div>
      </GamePanel>

      <Modal open={modalOpen} title="Sample Modal" onClose={() => setModalOpen(false)}>
        <p style={{ margin: 0 }}>
          Focus is trapped inside this modal. Press Escape or Close to return focus.
        </p>
      </Modal>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
