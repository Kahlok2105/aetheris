export interface SkillSlotProps {
  name: string;
  hotkey: string;
  mpCost: number;
  currentMp: number;
  cooldownSec: number;
  disabled?: boolean;
  onActivate: () => void;
}

export function SkillSlot({
  name,
  hotkey,
  mpCost,
  currentMp,
  cooldownSec,
  disabled = false,
  onActivate,
}: SkillSlotProps) {
  const onCooldown = cooldownSec > 0;
  const insufficientMp = currentMp < mpCost;
  const unavailable = disabled || onCooldown || insufficientMp;

  const stateClass = disabled
    ? 'skill-slot--disabled'
    : onCooldown
      ? 'skill-slot--cooldown'
      : insufficientMp
        ? 'skill-slot--no-mp'
        : '';

  const statusText = disabled
    ? 'Locked'
    : onCooldown
      ? `${cooldownSec.toFixed(1)}s`
      : insufficientMp
        ? 'Low MP'
        : null;

  const ariaLabel = `${name}, key ${hotkey}, cost ${mpCost} MP${
    onCooldown ? `, cooldown ${cooldownSec.toFixed(1)} seconds` : ''
  }${insufficientMp ? ', insufficient MP' : ''}`;

  return (
    <button
      type="button"
      class={`skill-slot ${stateClass}`}
      aria-label={ariaLabel}
      aria-disabled={unavailable || undefined}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          e.preventDefault();
          onActivate();
        }
      }}
      onClick={() => onActivate()}
    >
      <span class="skill-slot__top">
        <span class="skill-slot__key">{hotkey}</span>
        <span class="skill-slot__cost tabular-nums">{mpCost}</span>
      </span>
      <span class="skill-slot__name">{name}</span>
      {statusText && (
        <span class="skill-slot__status tabular-nums">{statusText}</span>
      )}
    </button>
  );
}
