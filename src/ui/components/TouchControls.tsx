import type { JSX } from 'preact';

export type Direction = 'left' | 'right' | 'up' | 'down';

export interface TouchControlsProps {
  onDirectionChange: (dir: Direction, active: boolean) => void;
  onJump: () => void;
}

export function TouchControls({
  onDirectionChange,
  onJump,
}: TouchControlsProps) {
  const bindDir = (
    dir: Direction
  ): Partial<JSX.HTMLAttributes<HTMLButtonElement>> => ({
    onPointerDown: (e) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic test environments
      }
      onDirectionChange(dir, true);
    },
    onPointerUp: () => onDirectionChange(dir, false),
    onPointerCancel: () => onDirectionChange(dir, false),
    onPointerLeave: () => onDirectionChange(dir, false),
  });

  return (
    <div class="hud-bottom-left hud-interactive">
      <div class="touch-dpad" role="group" aria-label="Movement controls">
        <div />
        <button
          type="button"
          class="touch-btn"
          aria-label="Move up or climb"
          {...bindDir('up')}
        >
          ▲
        </button>
        <div />
        <button
          type="button"
          class="touch-btn"
          aria-label="Move left"
          {...bindDir('left')}
        >
          ◀
        </button>
        <button
          type="button"
          class="touch-btn"
          aria-label="Move down or drop"
          {...bindDir('down')}
        >
          ▼
        </button>
        <button
          type="button"
          class="touch-btn"
          aria-label="Move right"
          {...bindDir('right')}
        >
          ▶
        </button>
      </div>

      <button
        type="button"
        class="touch-jump-btn"
        aria-label="Jump"
        onPointerDown={(e) => {
          e.preventDefault();
          onJump();
        }}
        onClick={() => onJump()}
      >
        Jump
      </button>
    </div>
  );
}
