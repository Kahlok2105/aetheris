import type { ComponentChildren } from 'preact';
import { GameButton } from './GameButton';

export interface GamePanelProps {
  title: string;
  titleId?: string;
  onClose?: () => void;
  children: ComponentChildren;
}

export function GamePanel({
  title,
  titleId,
  onClose,
  children,
}: GamePanelProps) {
  return (
    <div class="ui-panel" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
      <div class="ui-panel__header">
        <h2 id={titleId} class="ui-panel__title">
          {title}
        </h2>
        {onClose && (
          <GameButton size="sm" onClick={onClose} aria-label="Close panel">
            Close
          </GameButton>
        )}
      </div>
      <div class="ui-panel__body">{children}</div>
    </div>
  );
}
