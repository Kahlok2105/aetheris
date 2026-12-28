import { GameButton } from './GameButton';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div class="ui-toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} class={`ui-toast ui-toast--${t.tone}`}>
          <span>{t.text}</span>
          <GameButton
            size="sm"
            variant="ghost"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(t.id)}
          >
            ×
          </GameButton>
        </div>
      ))}
    </div>
  );
}
