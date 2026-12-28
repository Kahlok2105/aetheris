export type ProgressTone = 'hp' | 'mp' | 'xp';

export interface ProgressBarProps {
  label: string;
  current: number;
  max: number;
  tone: ProgressTone;
}

export function ProgressBar({ label, current, max, tone }: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, current));
  const pct = Math.round((clamped / safeMax) * 100);
  const isEmpty = clamped <= 0;

  return (
    <div class="ui-progress">
      <div class="ui-progress__header">
        <span class="ui-progress__label">{label}</span>
        <span class="tabular-nums">
          {Math.ceil(clamped)}/{safeMax}
        </span>
      </div>
      <div
        class="ui-progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={Math.ceil(clamped)}
      >
        <div
          class={`ui-progress__fill ui-progress__fill--${tone} ${
            isEmpty ? 'ui-progress__fill--empty' : ''
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
