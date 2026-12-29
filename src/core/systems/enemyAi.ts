export type EnemyAiRole = 'rusher' | 'telegraph';

export type EnemyAiState =
  | 'patrol'
  | 'chase'
  | 'overshoot'
  | 'turnaround'
  | 'telegraph';

export interface EnemyAiConfig {
  aggroRadiusPx: number;
  deadzonePx: number;
  dirCommitSec: number;
  passTriggerPx: number;
  overshootPx: number;
  overshootMaxSec: number;
  overshootSpeedMult: number;
  turnPauseSec: number;
  turnDampingRate: number;
  reOvershootCdSec: number;
  telegraphRangePx: number;
  telegraphDurationSec: number;
  telegraphCooldownSec: number;
  rusherAttackRangePx: number;
  rusherAttackCooldownSec: number;
  patrolSpeedMult: number;
}

export const DEFAULT_ENEMY_AI_CONFIG: EnemyAiConfig = {
  aggroRadiusPx: 210,
  deadzonePx: 16,
  dirCommitSec: 0.25,
  passTriggerPx: 38,
  overshootPx: 52,
  overshootMaxSec: 0.65,
  overshootSpeedMult: 1.15,
  turnPauseSec: 0.28,
  turnDampingRate: 10,
  reOvershootCdSec: 0,
  telegraphRangePx: 75,
  telegraphDurationSec: 0.75,
  telegraphCooldownSec: 3.2,
  rusherAttackRangePx: 38,
  rusherAttackCooldownSec: 1.4,
  patrolSpeedMult: 0.6,
};

export interface EnemyAiRuntime {
  role: EnemyAiRole;
  state: EnemyAiState;
  facing: 1 | -1;
  vx: number;
  stateTimer: number;
  dirCommitTimer: number;
  reOvershootCdTimer: number;
  attackCooldown: number;
  // Sticky aggro: once the player gets close or damages this enemy, it stays
  // aggroed until it dies and respawns.
  aggroed: boolean;
}

export interface EnemyAiStepInput {
  dt: number;
  enemyX: number;
  enemyY: number;
  playerX: number;
  playerY: number;
  moveSpeed: number;
  spawnX: number;
  patrolRadius: number;
  minX: number;
  maxX: number;
  canPlayerBeHit: boolean;
  config?: Partial<EnemyAiConfig>;
}

export interface EnemyAiStepResult {
  vx: number;
  facing: 1 | -1;
  state: EnemyAiState;
  triggerTelegraphStart: boolean;
  triggerTelegraphHit: boolean;
  triggerMeleeHit: boolean;
}

export function createEnemyAiRuntime(
  role: EnemyAiRole,
  initialFacing: 1 | -1 = 1
): EnemyAiRuntime {
  return {
    role,
    state: 'patrol',
    facing: initialFacing,
    vx: 0,
    stateTimer: 0,
    dirCommitTimer: 0,
    reOvershootCdTimer: 0,
    attackCooldown: 0,
    aggroed: false,
  };
}

export function isHitByGroundSlam(
  bossX: number,
  bossGroundY: number,
  playerX: number,
  playerBottomY: number,
  playerOnGround: boolean,
  slamRangePx: number = 150,
  slamHeightPx: number = 28
): boolean {
  if (Math.abs(playerX - bossX) > slamRangePx) {
    return false;
  }
  if (!playerOnGround && bossGroundY - playerBottomY > slamHeightPx) {
    return false;
  }
  return true;
}

export function stepEnemyAi(
  runtime: EnemyAiRuntime,
  input: EnemyAiStepInput
): EnemyAiStepResult {
  const cfg: EnemyAiConfig = input.config
    ? { ...DEFAULT_ENEMY_AI_CONFIG, ...input.config }
    : DEFAULT_ENEMY_AI_CONFIG;

  const dt = Math.max(0, input.dt);

  if (runtime.dirCommitTimer > 0) {
    runtime.dirCommitTimer = Math.max(0, runtime.dirCommitTimer - dt);
  }
  if (runtime.reOvershootCdTimer > 0) {
    runtime.reOvershootCdTimer = Math.max(0, runtime.reOvershootCdTimer - dt);
  }
  if (runtime.attackCooldown > 0) {
    runtime.attackCooldown = Math.max(0, runtime.attackCooldown - dt);
  }

  const dx = input.playerX - input.enemyX;
  const dy = input.playerY - input.enemyY;
  const absDx = Math.abs(dx);
  const distToPlayer = Math.hypot(dx, dy);
  if (distToPlayer < cfg.aggroRadiusPx) {
    runtime.aggroed = true;
  }
  const inAggro = runtime.aggroed;

  const atLeftBound = input.enemyX <= input.minX + 1;
  const atRightBound = input.enemyX >= input.maxX - 1;
  const isAtFacingBound = (dir: 1 | -1): boolean =>
    (dir < 0 && atLeftBound) || (dir > 0 && atRightBound);

  let triggerTelegraphStart = false;
  let triggerTelegraphHit = false;
  let triggerMeleeHit = false;

  // 1. Heavy telegraphed wind-up: stay anchored at attack range
  if (runtime.state === 'telegraph') {
    runtime.stateTimer -= dt;
    runtime.vx = 0;
    if (runtime.stateTimer <= 0) {
      runtime.stateTimer = 0;
      triggerTelegraphHit = true;
      runtime.state = inAggro ? 'chase' : 'patrol';
      runtime.dirCommitTimer = cfg.dirCommitSec;
    }
    return {
      vx: runtime.vx,
      facing: runtime.facing,
      state: runtime.state,
      triggerTelegraphStart,
      triggerTelegraphHit,
      triggerMeleeHit,
    };
  }

  // 2. Rusher overshoot pass: keep locked facing, run past player up to overshootPx / overshootMaxSec or edge/leash
  if (runtime.state === 'overshoot') {
    runtime.stateTimer -= dt;
    const pastPlayerPx = (input.enemyX - input.playerX) * runtime.facing;

    if (
      distToPlayer < cfg.rusherAttackRangePx &&
      runtime.attackCooldown <= 0 &&
      input.canPlayerBeHit
    ) {
      runtime.attackCooldown = cfg.rusherAttackCooldownSec;
      triggerMeleeHit = true;
    }

    if (
      pastPlayerPx >= cfg.overshootPx ||
      runtime.stateTimer <= 0 ||
      isAtFacingBound(runtime.facing)
    ) {
      runtime.state = 'turnaround';
      runtime.stateTimer = cfg.turnPauseSec;
      runtime.vx = runtime.vx * Math.exp(-cfg.turnDampingRate * dt);
    } else {
      runtime.vx = runtime.facing * input.moveSpeed * cfg.overshootSpeedMult;
    }

    return {
      vx: runtime.vx,
      facing: runtime.facing,
      state: runtime.state,
      triggerTelegraphStart,
      triggerTelegraphHit,
      triggerMeleeHit,
    };
  }

  // 3. Turnaround pause: smoothly dampen vx, then face player, start reOvershootCdSec, and re-enter chase/telegraph
  if (runtime.state === 'turnaround') {
    runtime.stateTimer -= dt;
    runtime.vx = runtime.vx * Math.exp(-cfg.turnDampingRate * dt);

    if (runtime.stateTimer <= 0) {
      runtime.stateTimer = 0;
      runtime.vx = 0;
      if (absDx > 2) {
        runtime.facing = dx >= 0 ? 1 : -1;
      }
      runtime.dirCommitTimer = cfg.dirCommitSec;
      runtime.reOvershootCdTimer = cfg.reOvershootCdSec;

      if (!inAggro) {
        runtime.state = 'patrol';
      } else if (
        runtime.role === 'telegraph' &&
        distToPlayer < cfg.telegraphRangePx &&
        runtime.attackCooldown <= 0
      ) {
        runtime.state = 'telegraph';
        runtime.stateTimer = cfg.telegraphDurationSec;
        runtime.attackCooldown = cfg.telegraphCooldownSec;
        triggerTelegraphStart = true;
      } else {
        runtime.state = 'chase';
        runtime.vx = isAtFacingBound(runtime.facing)
          ? 0
          : runtime.facing * input.moveSpeed;
      }
    }

    return {
      vx: runtime.vx,
      facing: runtime.facing,
      state: runtime.state,
      triggerTelegraphStart,
      triggerTelegraphHit,
      triggerMeleeHit,
    };
  }

  // 4. Chase state (continuous momentum; realize & turnaround if player is behind)
  if (runtime.state === 'chase') {
    if (!inAggro) {
      runtime.state = 'patrol';
    } else {
      if (runtime.dirCommitTimer <= 0 && dx * runtime.facing < -cfg.deadzonePx) {
        runtime.state = 'turnaround';
        runtime.stateTimer = cfg.turnPauseSec;
        runtime.vx = runtime.vx * Math.exp(-cfg.turnDampingRate * dt);
        return {
          vx: runtime.vx,
          facing: runtime.facing,
          state: runtime.state,
          triggerTelegraphStart,
          triggerTelegraphHit,
          triggerMeleeHit,
        };
      }

      if (
        runtime.role === 'telegraph' &&
        distToPlayer < cfg.telegraphRangePx &&
        runtime.attackCooldown <= 0
      ) {
        if (absDx > 2) {
          runtime.facing = dx >= 0 ? 1 : -1;
        }
        runtime.state = 'telegraph';
        runtime.stateTimer = cfg.telegraphDurationSec;
        runtime.attackCooldown = cfg.telegraphCooldownSec;
        runtime.vx = 0;
        triggerTelegraphStart = true;
      } else {
        if (
          distToPlayer < cfg.rusherAttackRangePx &&
          runtime.attackCooldown <= 0 &&
          input.canPlayerBeHit
        ) {
          runtime.attackCooldown = cfg.rusherAttackCooldownSec;
          triggerMeleeHit = true;
        }

        if (
          runtime.reOvershootCdTimer <= 0 &&
          dx * runtime.facing >= -cfg.deadzonePx &&
          absDx <= cfg.passTriggerPx &&
          Math.abs(dy) <= 56
        ) {
          if (isAtFacingBound(runtime.facing)) {
            runtime.state = 'turnaround';
            runtime.stateTimer = cfg.turnPauseSec;
            runtime.vx = runtime.vx * Math.exp(-cfg.turnDampingRate * dt);
          } else {
            runtime.state = 'overshoot';
            runtime.stateTimer = cfg.overshootMaxSec;
            runtime.vx = runtime.facing * input.moveSpeed * cfg.overshootSpeedMult;
          }
        } else if (isAtFacingBound(runtime.facing)) {
          runtime.vx = 0;
        } else {
          runtime.vx = runtime.facing * input.moveSpeed;
        }
      }

      return {
        vx: runtime.vx,
        facing: runtime.facing,
        state: runtime.state,
        triggerTelegraphStart,
        triggerTelegraphHit,
        triggerMeleeHit,
      };
    }
  }

  // 5. Patrol state
  if (inAggro) {
    runtime.state = 'chase';
    if (absDx > cfg.deadzonePx) {
      runtime.facing = dx >= 0 ? 1 : -1;
    }
    runtime.dirCommitTimer = cfg.dirCommitSec;
    if (
      runtime.role === 'telegraph' &&
      distToPlayer < cfg.telegraphRangePx &&
      runtime.attackCooldown <= 0
    ) {
      if (absDx > 2) {
        runtime.facing = dx >= 0 ? 1 : -1;
      }
      runtime.state = 'telegraph';
      runtime.stateTimer = cfg.telegraphDurationSec;
      runtime.attackCooldown = cfg.telegraphCooldownSec;
      runtime.vx = 0;
      triggerTelegraphStart = true;
    } else if (isAtFacingBound(runtime.facing)) {
      runtime.vx = 0;
    } else {
      runtime.vx = runtime.facing * input.moveSpeed;
    }
  } else {
    // Roam freely across the whole walkable area instead of staying near spawn.
    if (input.enemyX >= input.maxX - 1) runtime.facing = -1;
    if (input.enemyX <= input.minX + 1) runtime.facing = 1;
    runtime.vx = isAtFacingBound(runtime.facing)
      ? 0
      : runtime.facing * input.moveSpeed * cfg.patrolSpeedMult;
  }

  return {
    vx: runtime.vx,
    facing: runtime.facing,
    state: runtime.state,
    triggerTelegraphStart,
    triggerTelegraphHit,
    triggerMeleeHit,
  };
}
