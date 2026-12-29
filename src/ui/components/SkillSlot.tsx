export interface SkillSlotProps {
  skillId?: string;
  name?: string;
  description?: string;
  hotkey: string;
  mpCost?: number;
  baseCooldownSec?: number;
  currentMp?: number;
  cooldownSec?: number;
  quantity?: number;
  disabled?: boolean;
  empty?: boolean;
  onActivate?: () => void;
}

const SKILL_ICON_PATHS: Record<string, string> = {
  power_strike: 'assets/skills/novice_power_strike.png',
  quick_step: 'assets/skills/novice_quick_step.png',
  cleave: 'assets/skills/warrior_cleave.png',
  shield_bash: 'assets/skills/warrior_shield_bash.png',
  iron_guard: 'assets/skills/warrior_iron_guard.png',
  double_shot: 'assets/skills/scout_double_shot.png',
  pinning_arrow: 'assets/skills/scout_pinning_arrow.png',
  backflip: 'assets/skills/scout_backflip.png',
  arcane_bolt: 'assets/skills/mage_arcane_bolt.png',
  frost_ring: 'assets/skills/mage_frost_ring.png',
  blink: 'assets/skills/mage_blink.png',
  tenacity: 'assets/skills/warrior_tenacity.png',
  dexterity: 'assets/skills/scout_dexterity.png',
  mental_fortitude: 'assets/skills/mage_mental_fortitude.png',
};

export function renderSkillIcon(skillId?: string, name?: string) {
  const pngPath = skillId && SKILL_ICON_PATHS[skillId];
  if (pngPath) {
    return (
      <img
        src={pngPath}
        alt={name ?? skillId}
        class="skill-slot__img"
        aria-hidden="true"
      />
    );
  }
  switch (skillId) {
    case 'cleave':
    case 'power_strike':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <path
            d="M4 18C9 17 15 11 19 4C18 11 13 17 6 20L4 18Z"
            fill="currentColor"
          />
          <path d="M14 5L19 4L18 9" stroke="currentColor" stroke-width="1.8" fill="none" />
        </svg>
      );
    case 'shield_bash':
    case 'iron_guard':
    case 'quick_step':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <path
            d="M12 3L19 6V12C19 16.5 16 19.5 12 21C8 19.5 5 16.5 5 12V6L12 3Z"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
          <path d="M8 12H16M13 9L16 12L13 15" stroke="currentColor" stroke-width="1.8" fill="none" />
        </svg>
      );
    case 'tutorial_world_ender':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill="currentColor" />
          <path
            d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7.1 7.1M16.9 16.9L19.1 19.1M19.1 4.9L16.9 7.1M7.1 16.9L4.9 19.1"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      );
    case 'double_shot':
    case 'pinning_arrow':
    case 'backflip':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <path d="M4 20L19 5M14 5H19V10" stroke="currentColor" stroke-width="2" fill="none" />
        </svg>
      );
    case 'arcane_bolt':
    case 'frost_ring':
    case 'blink':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <path
            d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'con_hp_potion_s':
    case 'con_mp_potion_s':
      return (
        <svg viewBox="0 0 24 24" class="skill-slot__svg" aria-hidden="true">
          <path
            d="M9 3H15V6L18 11V19C18 20.1 17.1 21 16 21H8C6.9 21 6 20.1 6 19V11L9 6V3Z"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
          <path d="M7 14H17V19H7V14Z" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <span class="skill-slot__glyph" aria-hidden="true">
          {(name ?? '?').slice(0, 2).toUpperCase()}
        </span>
      );
  }
}

export function SkillSlot({
  skillId,
  name = '',
  description = '',
  hotkey,
  mpCost = 0,
  baseCooldownSec,
  currentMp = 0,
  cooldownSec = 0,
  quantity,
  disabled = false,
  empty = false,
  onActivate,
}: SkillSlotProps) {
  if (empty) {
    return (
      <button
        type="button"
        class="skill-slot skill-slot--empty"
        aria-label={`Empty skill slot ${hotkey}`}
        aria-disabled="true"
        disabled
      >
        <span class="skill-slot__key">{hotkey}</span>
      </button>
    );
  }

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

  const titleText = `${name} (${mpCost} MP${
    baseCooldownSec ? `, ${baseCooldownSec}s CD` : ''
  })${description ? ` — ${description}` : ''}`;

  return (
    <div class="skill-slot-wrap">
      <button
        type="button"
        class={`skill-slot ${stateClass}`}
        aria-label={ariaLabel}
        aria-disabled={unavailable || undefined}
        title={titleText}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            e.preventDefault();
            onActivate?.();
          }
        }}
        onClick={() => onActivate?.()}
      >
        <span class="skill-slot__key">{hotkey}</span>
        <span class="skill-slot__icon">{renderSkillIcon(skillId, name)}</span>
        {quantity !== undefined && (
          <span class="skill-slot__qty tabular-nums">x{quantity}</span>
        )}
        {statusText && (
          <span class="skill-slot__status tabular-nums">{statusText}</span>
        )}
      </button>
      <div class="skill-slot__tooltip" role="tooltip">
        <div class="skill-slot__tooltip-title">{name}</div>
        <div class="skill-slot__tooltip-meta tabular-nums">
          {mpCost} MP{baseCooldownSec ? ` · ${baseCooldownSec}s CD` : ''}
        </div>
        {description && (
          <div class="skill-slot__tooltip-desc">{description}</div>
        )}
      </div>
    </div>
  );
}
