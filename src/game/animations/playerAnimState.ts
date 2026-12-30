export type PlayerOneShotAnimKey =
  | 'player_hurt'
  | 'player_skill'
  | 'player_attack'
  | 'player_dash';

export type PlayerAnimKey =
  | PlayerOneShotAnimKey
  | 'player_jump'
  | 'player_walk'
  | 'player_idle';

export interface PlayerAnimInput {
  activeOneShot: PlayerOneShotAnimKey | null;
  isClimbing: boolean;
  onGround: boolean;
  moveX: number;
  velocityX: number;
}

export interface PlayerAnimResolution {
  key: PlayerAnimKey;
  pauseAnimation: boolean;
}

const ONE_SHOT_PRIORITY: Record<PlayerOneShotAnimKey, number> = {
  player_hurt: 4,
  player_skill: 3,
  player_attack: 3,
  player_dash: 3,
};

export function canOverrideOneShot(
  current: PlayerOneShotAnimKey | null,
  next: PlayerOneShotAnimKey
): boolean {
  if (!current) return true;
  return ONE_SHOT_PRIORITY[next] >= ONE_SHOT_PRIORITY[current];
}

/**
 * Resolves the player's animation state in strict priority order:
 * 1. player_hurt (highest)
 * 2. player_skill / player_attack / player_dash (one-shots)
 * 3. player_jump (airborne; paused cleanly when climbing a ladder)
 * 4. player_walk (horizontal ground movement)
 * 5. player_idle (default)
 */
export function resolvePlayerAnimState(
  input: PlayerAnimInput
): PlayerAnimResolution {
  if (input.activeOneShot) {
    return {
      key: input.activeOneShot,
      pauseAnimation: false,
    };
  }

  if (input.isClimbing) {
    return {
      key: 'player_jump',
      pauseAnimation: true,
    };
  }

  if (!input.onGround) {
    return {
      key: 'player_jump',
      pauseAnimation: false,
    };
  }

  if (input.moveX !== 0 || Math.abs(input.velocityX) > 10) {
    return {
      key: 'player_walk',
      pauseAnimation: false,
    };
  }

  return {
    key: 'player_idle',
    pauseAnimation: false,
  };
}
