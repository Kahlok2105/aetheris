import type { SkillDefinition } from '../models/types';
import { getEffectiveCooldown } from './stats';

export type PlayerCombatState =
  | 'Idle'
  | 'Run'
  | 'JumpFall'
  | 'Climb'
  | 'BasicAttackWindup'
  | 'BasicAttackRecovery'
  | 'SkillCast'
  | 'Hitstun';

export interface TargetableEnemy {
  id: string;
  x: number;
  y: number;
  dead: boolean;
}

export interface CombatTickInput {
  dt: number;
  moveX: number;
  onGround: boolean;
  isClimbing: boolean;
  attackRange: number;
  attackSpeed: number;
  cooldownReduction: number;
  currentMp: number;
  enemies: TargetableEnemy[];
  facing: number;
}

export interface CombatTickEvents {
  basicAttackTriggered: TargetableEnemy | null;
  skillExecuted: SkillDefinition | null;
  newFacing: number;
  moveSpeedMultiplier: number;
  mpSpent: number;
}

export interface BasicAttackTiming {
  /** Seconds from swing start to the contact frame (damage lands here). */
  windupSec: number;
  /** Seconds from the contact frame back to idle. */
  recoverySec: number;
}

const Y_BAND_TOLERANCE_PX = 56;
const BEHIND_OVERLAP_PX = 48;
const BASIC_WINDUP_SEC = 0.09;
const BASIC_RECOVERY_SEC = 0.11;
const GLOBAL_LOCK_SEC = 0.25;
const INPUT_BUFFER_SEC = 0.12;

export function selectBasicAttackTarget(
  playerX: number,
  playerY: number,
  facing: number,
  attackRange: number,
  enemies: TargetableEnemy[]
): TargetableEnemy | null {
  let bestFront: TargetableEnemy | null = null;
  let bestFrontDist = attackRange;
  let bestBehind: TargetableEnemy | null = null;
  let bestBehindDist = BEHIND_OVERLAP_PX;

  for (const e of enemies) {
    if (e.dead) continue;
    if (Math.abs(e.y - playerY) > Y_BAND_TOLERANCE_PX) continue;

    const dx = e.x - playerX;
    const dist = Math.hypot(dx, e.y - playerY);
    const inFront = dx * facing >= 0;

    if (inFront && dist <= bestFrontDist) {
      bestFront = e;
      bestFrontDist = dist;
    } else if (!inFront && dist <= bestBehindDist) {
      bestBehind = e;
      bestBehindDist = dist;
    }
  }

  return bestFront ?? bestBehind;
}

export class CombatStateMachine {
  public state: PlayerCombatState = 'Idle';
  public stateTimer = 0;
  public basicCooldown = 0;
  public gcdTimer = 0;
  public skillCooldowns: Record<string, number> = {};

  private pendingBasicTarget: TargetableEnemy | null = null;
  private bufferedSkill: { skill: SkillDefinition; ttl: number } | null = null;
  private activeSkillCast: { skill: SkillDefinition; hitFired: boolean } | null = null;
  private basicWindupSec = BASIC_WINDUP_SEC;
  private basicRecoverySec = BASIC_RECOVERY_SEC;

  public queueSkill(skill: SkillDefinition): void {
    this.bufferedSkill = { skill, ttl: INPUT_BUFFER_SEC };
  }

  public applyHitstun(durationSec: number = 0.25): void {
    this.state = 'Hitstun';
    this.stateTimer = durationSec;
    // Cancel windups cleanly without spending MP if active frame hasn't fired
    this.pendingBasicTarget = null;
    this.activeSkillCast = null;
  }

  public update(input: CombatTickInput): CombatTickEvents {
    const { dt } = input;
    const events: CombatTickEvents = {
      basicAttackTriggered: null,
      skillExecuted: null,
      newFacing: input.facing,
      moveSpeedMultiplier: 1.0,
      mpSpent: 0,
    };

    if (input.moveX !== 0 && this.state !== 'SkillCast' && this.state !== 'Hitstun') {
      events.newFacing = input.moveX > 0 ? 1 : -1;
    }

    // Decrement timers
    if (this.basicCooldown > 0) this.basicCooldown = Math.max(0, this.basicCooldown - dt);
    if (this.gcdTimer > 0) this.gcdTimer = Math.max(0, this.gcdTimer - dt);
    for (const id of Object.keys(this.skillCooldowns)) {
      if (this.skillCooldowns[id] > 0) {
        this.skillCooldowns[id] = Math.max(0, this.skillCooldowns[id] - dt);
      }
    }

    if (this.bufferedSkill) {
      this.bufferedSkill.ttl -= dt;
      if (this.bufferedSkill.ttl <= 0) {
        this.bufferedSkill = null;
      }
    }

    if (input.isClimbing) {
      this.state = 'Climb';
      this.pendingBasicTarget = null;
      this.activeSkillCast = null;
      return events;
    }

    // Hitstun lock
    if (this.state === 'Hitstun') {
      this.stateTimer -= dt;
      events.moveSpeedMultiplier = 0.35;
      if (this.stateTimer <= 0) {
        this.state = input.onGround ? (input.moveX !== 0 ? 'Run' : 'Idle') : 'JumpFall';
      }
      return events;
    }

    // Skill interruption: manual skill can cancel BasicAttackWindup / BasicAttackRecovery
    if (
      this.bufferedSkill &&
      this.state !== 'SkillCast' &&
      this.gcdTimer <= 0
    ) {
      const sk = this.bufferedSkill.skill;
      const cd = this.skillCooldowns[sk.id] ?? 0;
      if (cd <= 0 && input.currentMp >= sk.mpCost) {
        this.bufferedSkill = null;
        this.pendingBasicTarget = null;
        this.state = 'SkillCast';
        this.stateTimer = 0.18;
        this.gcdTimer = GLOBAL_LOCK_SEC;
        this.skillCooldowns[sk.id] = getEffectiveCooldown(
          sk.cooldownSec,
          input.cooldownReduction
        );
        this.activeSkillCast = { skill: sk, hitFired: true };
        events.skillExecuted = sk;
        events.mpSpent = sk.mpCost;
        events.moveSpeedMultiplier = sk.type === 'mobility' ? 1.0 : 0.4;
        return events;
      }
    }

    // Active SkillCast
    if (this.state === 'SkillCast') {
      this.stateTimer -= dt;
      const isMobility = this.activeSkillCast?.skill.type === 'mobility';
      events.moveSpeedMultiplier = isMobility ? 1.0 : 0.4;
      if (this.stateTimer <= 0) {
        this.activeSkillCast = null;
        this.state = input.onGround ? (input.moveX !== 0 ? 'Run' : 'Idle') : 'JumpFall';
      }
      return events;
    }

    // Basic Attack Windup
    if (this.state === 'BasicAttackWindup') {
      this.stateTimer -= dt;
      events.moveSpeedMultiplier = 0.85;
      if (this.stateTimer <= 0) {
        if (this.pendingBasicTarget && !this.pendingBasicTarget.dead) {
          events.basicAttackTriggered = this.pendingBasicTarget;
        }
        this.pendingBasicTarget = null;
        this.state = 'BasicAttackRecovery';
        this.stateTimer = this.basicRecoverySec;
      }
      return events;
    }

    // Basic Attack Recovery
    if (this.state === 'BasicAttackRecovery') {
      this.stateTimer -= dt;
      events.moveSpeedMultiplier = 0.9;
      if (this.stateTimer <= 0) {
        this.state = input.onGround ? (input.moveX !== 0 ? 'Run' : 'Idle') : 'JumpFall';
      }
      return events;
    }

    // Try starting automatic basic attack
    if (this.basicCooldown <= 0) {
      const target = selectBasicAttackTarget(
        0, // caller passes relative or we use world coords via helper below
        0,
        events.newFacing,
        input.attackRange,
        []
      );
      void target;
    }

    // Locomotion state update
    if (!input.onGround) {
      this.state = 'JumpFall';
    } else if (input.moveX !== 0) {
      this.state = 'Run';
    } else {
      this.state = 'Idle';
    }

    return events;
  }

  public tryStartBasicAttack(
    playerX: number,
    playerY: number,
    facing: number,
    attackRange: number,
    attackSpeed: number,
    enemies: TargetableEnemy[],
    timing?: BasicAttackTiming
  ): number | null {
    if (
      this.basicCooldown > 0 ||
      this.state === 'Climb' ||
      this.state === 'SkillCast' ||
      this.state === 'Hitstun' ||
      this.state === 'BasicAttackWindup' ||
      this.state === 'BasicAttackRecovery'
    ) {
      return null;
    }

    const target = selectBasicAttackTarget(
      playerX,
      playerY,
      facing,
      attackRange,
      enemies
    );
    if (!target) return null;

    this.basicWindupSec = Math.max(0.01, timing?.windupSec ?? BASIC_WINDUP_SEC);
    this.basicRecoverySec = Math.max(0.01, timing?.recoverySec ?? BASIC_RECOVERY_SEC);
    this.pendingBasicTarget = target;
    this.state = 'BasicAttackWindup';
    this.stateTimer = this.basicWindupSec;
    this.basicCooldown = 1 / Math.max(0.5, attackSpeed);
    return target.x >= playerX ? 1 : -1;
  }
}
