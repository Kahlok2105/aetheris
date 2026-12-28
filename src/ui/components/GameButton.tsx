import type { ComponentChildren, JSX } from 'preact';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export interface GameButtonProps
  extends Omit<JSX.HTMLAttributes<HTMLButtonElement>, 'size' | 'loading'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  disabledReason?: string;
  type?: 'button' | 'submit' | 'reset';
  children: ComponentChildren;
}

export function GameButton({
  variant = 'default',
  size = 'md',
  disabled = false,
  loading = false,
  disabledReason,
  type = 'button',
  class: className = '',
  children,
  title,
  ...rest
}: GameButtonProps) {
  const isDisabled = disabled || loading;
  const classes = [
    'ui-btn',
    variant !== 'default' ? `ui-btn--${variant}` : '',
    size === 'sm' ? 'ui-btn--sm' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      class={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      title={isDisabled && disabledReason ? disabledReason : title}
      {...rest}
    >
      {loading ? 'Working…' : children}
    </button>
  );
}
