export interface NpcRoamState {
  npcId: string;
  animPrefix: string;
  homeX: number;
  minX: number;
  maxX: number;
  roamRadius: number;
  x: number;
  y: number;
  facing: 1 | -1;
  defaultFacing: 1 | -1;
  state: 'idle' | 'walk';
  stateTimer: number;
  targetX: number;
  moveSpeed: number;
  canWalk: boolean;
}

export interface NpcRoamStepInput {
  dt: number;
  playerX: number;
  playerY: number;
  isInteracting: boolean;
  interactRangeX?: number;
  interactRangeY?: number;
  rng?: () => number;
}

export interface NpcRoamStepResult {
  x: number;
  flipX: boolean;
  animKey: string;
  isPausedForInteraction: boolean;
}

const DEFAULT_ROAM_RADIUS = 55;
const DEFAULT_MOVE_SPEED = 28;
const DEFAULT_INTERACT_RANGE_X = 56;
const DEFAULT_INTERACT_RANGE_Y = 56;
const MIN_IDLE_SEC = 1.5;
const MAX_IDLE_SEC = 4.0;
const MIN_TARGET_DIST_PX = 14;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function randomIdleDuration(rng: () => number): number {
  return MIN_IDLE_SEC + rng() * (MAX_IDLE_SEC - MIN_IDLE_SEC);
}

export function computeRoamBounds(
  homeX: number,
  roamRadius: number,
  platformMinX: number,
  platformMaxX: number,
  halfWidth = 16
): { minX: number; maxX: number } {
  const safePlatMin = platformMinX + halfWidth;
  const safePlatMax = platformMaxX - halfWidth;
  if (safePlatMin >= safePlatMax) {
    const mid = (platformMinX + platformMaxX) * 0.5;
    return { minX: mid, maxX: mid };
  }
  const minX = clamp(homeX - roamRadius, safePlatMin, safePlatMax);
  const maxX = clamp(homeX + roamRadius, safePlatMin, safePlatMax);
  if (minX > maxX) {
    return { minX: homeX, maxX: homeX };
  }
  return { minX, maxX };
}

export function createNpcRoamState(params: {
  npcId: string;
  animPrefix: string;
  homeX: number;
  y: number;
  minX: number;
  maxX: number;
  roamRadius?: number;
  moveSpeed?: number;
  canWalk: boolean;
  defaultFacing?: 1 | -1;
  rng?: () => number;
}): NpcRoamState {
  const rng = params.rng ?? Math.random;
  const roamRadius = params.roamRadius ?? DEFAULT_ROAM_RADIUS;
  const minX = Math.min(params.minX, params.maxX);
  const maxX = Math.max(params.minX, params.maxX);
  const startX = clamp(params.homeX, minX, maxX);
  const defaultFacing = params.defaultFacing ?? 1;

  return {
    npcId: params.npcId,
    animPrefix: params.animPrefix,
    homeX: params.homeX,
    minX,
    maxX,
    roamRadius,
    x: startX,
    y: params.y,
    facing: defaultFacing,
    defaultFacing,
    state: 'idle',
    stateTimer: randomIdleDuration(rng),
    targetX: startX,
    moveSpeed: params.moveSpeed ?? DEFAULT_MOVE_SPEED,
    canWalk: params.canWalk,
  };
}

function pickRoamTargetX(roam: NpcRoamState, rng: () => number): number {
  const span = roam.maxX - roam.minX;
  if (span <= 2) return roam.x;

  let candidate = roam.minX + rng() * span;
  if (span >= MIN_TARGET_DIST_PX * 2) {
    for (let i = 0; i < 4; i++) {
      if (Math.abs(candidate - roam.x) >= MIN_TARGET_DIST_PX) break;
      candidate = roam.minX + rng() * span;
    }
    if (Math.abs(candidate - roam.x) < MIN_TARGET_DIST_PX) {
      const distLeft = roam.x - roam.minX;
      const distRight = roam.maxX - roam.x;
      candidate = distRight >= distLeft ? roam.maxX : roam.minX;
    }
  }
  return clamp(candidate, roam.minX, roam.maxX);
}

export function stepNpcRoam(
  roam: NpcRoamState,
  input: NpcRoamStepInput
): NpcRoamStepResult {
  const rng = input.rng ?? Math.random;
  const rangeX = input.interactRangeX ?? DEFAULT_INTERACT_RANGE_X;
  const rangeY = input.interactRangeY ?? DEFAULT_INTERACT_RANGE_Y;

  const playerNear =
    Math.abs(input.playerX - roam.x) < rangeX &&
    Math.abs(input.playerY - roam.y) < rangeY;

  if (input.isInteracting || playerNear) {
    roam.facing = input.playerX < roam.x ? -1 : 1;
    if (roam.state === 'walk') {
      roam.state = 'idle';
      roam.stateTimer = randomIdleDuration(rng);
    }
    return {
      x: roam.x,
      flipX: roam.facing !== roam.defaultFacing,
      animKey: `${roam.animPrefix}_idle`,
      isPausedForInteraction: true,
    };
  }

  if (!roam.canWalk || roam.maxX - roam.minX < 2) {
    roam.state = 'idle';
    return {
      x: roam.x,
      flipX: roam.facing !== roam.defaultFacing,
      animKey: `${roam.animPrefix}_idle`,
      isPausedForInteraction: false,
    };
  }

  if (roam.state === 'idle') {
    roam.stateTimer -= input.dt;
    if (roam.stateTimer <= 0) {
      roam.targetX = pickRoamTargetX(roam, rng);
      if (Math.abs(roam.targetX - roam.x) >= 1) {
        roam.state = 'walk';
        roam.facing = roam.targetX < roam.x ? -1 : 1;
        return {
          x: roam.x,
          flipX: roam.facing !== roam.defaultFacing,
          animKey: `${roam.animPrefix}_walk`,
          isPausedForInteraction: false,
        };
      }
      roam.stateTimer = randomIdleDuration(rng);
    }
    return {
      x: roam.x,
      flipX: roam.facing !== roam.defaultFacing,
      animKey: `${roam.animPrefix}_idle`,
      isPausedForInteraction: false,
    };
  }

  // Walk state
  const dx = roam.targetX - roam.x;
  const step = roam.moveSpeed * input.dt;
  if (Math.abs(dx) <= Math.max(1, step)) {
    roam.x = clamp(roam.targetX, roam.minX, roam.maxX);
    roam.state = 'idle';
    roam.stateTimer = randomIdleDuration(rng);
    return {
      x: roam.x,
      flipX: roam.facing !== roam.defaultFacing,
      animKey: `${roam.animPrefix}_idle`,
      isPausedForInteraction: false,
    };
  }

  const dir: 1 | -1 = dx > 0 ? 1 : -1;
  roam.facing = dir;
  const nextX = roam.x + dir * step;
  const clampedX = clamp(nextX, roam.minX, roam.maxX);
  roam.x = clampedX;

  if (
    (dir < 0 && clampedX <= roam.minX) ||
    (dir > 0 && clampedX >= roam.maxX)
  ) {
    roam.state = 'idle';
    roam.stateTimer = randomIdleDuration(rng);
    return {
      x: roam.x,
      flipX: roam.facing !== roam.defaultFacing,
      animKey: `${roam.animPrefix}_idle`,
      isPausedForInteraction: false,
    };
  }

  return {
    x: roam.x,
    flipX: roam.facing !== roam.defaultFacing,
    animKey: `${roam.animPrefix}_walk`,
    isPausedForInteraction: false,
  };
}
