import { describe, expect, it } from 'vitest';
import {
  createEnemyAiRuntime,
  DEFAULT_ENEMY_AI_CONFIG,
  isHitByGroundSlam,
  stepEnemyAi,
} from '../systems/enemyAi';

describe('Enemy AI Overshoot, Turnaround, Deadzone & Role Split', () => {
  it('keeps moving during chase deadzone and enters turnaround when player moves behind past deadzone', () => {
    const ai = createEnemyAiRuntime('rusher', 1);
    ai.state = 'chase';
    ai.dirCommitTimer = DEFAULT_ENEMY_AI_CONFIG.dirCommitSec;

    // Player is slightly behind (-6px, inside 16px deadzone) and within commit window
    const s1 = stepEnemyAi(ai, {
      dt: 0.016,
      enemyX: 500,
      enemyY: 600,
      playerX: 494,
      playerY: 600,
      moveSpeed: 55,
      spawnX: 500,
      patrolRadius: 150,
      minX: 200,
      maxX: 800,
      canPlayerBeHit: false,
      config: { passTriggerPx: 5 }, // isolate deadzone behavior from overshoot
    });
    expect(s1.facing).toBe(1);
    expect(s1.vx).toBe(55);

    // After commit window expires, if |dx| <= deadzonePx, monster keeps moving instead of parking at vx=0
    ai.dirCommitTimer = 0;
    const s2 = stepEnemyAi(ai, {
      dt: 0.016,
      enemyX: 500,
      enemyY: 600,
      playerX: 490, // |dx| = 10 <= 16 deadzone
      playerY: 600,
      moveSpeed: 55,
      spawnX: 500,
      patrolRadius: 150,
      minX: 200,
      maxX: 800,
      canPlayerBeHit: false,
      config: { passTriggerPx: 5 },
    });
    expect(s2.facing).toBe(1);
    expect(s2.vx).toBe(55);

    // Once player is behind beyond deadzonePx, monster realizes and enters turnaround
    const s3 = stepEnemyAi(ai, {
      dt: 0.016,
      enemyX: 500,
      enemyY: 600,
      playerX: 470, // dx = -30 < -16 deadzone
      playerY: 600,
      moveSpeed: 55,
      spawnX: 500,
      patrolRadius: 150,
      minX: 200,
      maxX: 800,
      canPlayerBeHit: false,
    });
    expect(s3.state).toBe('turnaround');
  });

  it('runs rusher overshoot pass -> turnaround pause (dampened vx) -> face player & re-chase', () => {
    const ai = createEnemyAiRuntime('rusher', 1);
    ai.state = 'chase';

    const playerX = 500;
    let enemyX = 470; // |dx| = 30 <= passTriggerPx (38)

    // Enter overshoot
    const enter = stepEnemyAi(ai, {
      dt: 0.05,
      enemyX,
      enemyY: 600,
      playerX,
      playerY: 600,
      moveSpeed: 80,
      spawnX: 450,
      patrolRadius: 200,
      minX: 100,
      maxX: 900,
      canPlayerBeHit: true,
    });
    expect(enter.state).toBe('overshoot');
    expect(enter.facing).toBe(1);
    expect(enter.vx).toBeGreaterThan(80);

    // Simulate movement past player until overshootPx (52px past playerX = 552)
    let enteredTurnaround = false;
    let prevSpeed = Math.abs(enter.vx);
    let turnaroundDamped = false;

    for (let i = 0; i < 40; i++) {
      const dt = 0.05;
      enemyX += ai.vx * dt;
      const res = stepEnemyAi(ai, {
        dt,
        enemyX,
        enemyY: 600,
        playerX,
        playerY: 600,
        moveSpeed: 80,
        spawnX: 450,
        patrolRadius: 200,
        minX: 100,
        maxX: 900,
        canPlayerBeHit: false,
      });

      if (res.state === 'overshoot') {
        expect(res.facing).toBe(1); // keeps locked facing during pass
      } else if (res.state === 'turnaround') {
        enteredTurnaround = true;
        expect(res.facing).toBe(1); // still facing pass direction during pause
        if (Math.abs(res.vx) < prevSpeed) {
          turnaroundDamped = true;
        }
        prevSpeed = Math.abs(res.vx);
      } else if (enteredTurnaround && res.state === 'chase') {
        // After turnaround pause completes: faces player (-1)
        expect(res.facing).toBe(-1);
        break;
      }
    }

    expect(enteredTurnaround).toBe(true);
    expect(turnaroundDamped).toBe(true);
    expect(ai.state).toBe('chase');
    expect(ai.facing).toBe(-1);
  });

  it('stops overshoot early at platform edge / leash limit', () => {
    const ai = createEnemyAiRuntime('rusher', 1);
    ai.state = 'overshoot';
    ai.stateTimer = DEFAULT_ENEMY_AI_CONFIG.overshootMaxSec;
    ai.vx = 80;

    // Enemy is at maxX (540), player is at 520 (only 20px past, < 52px overshootPx)
    const res = stepEnemyAi(ai, {
      dt: 0.05,
      enemyX: 540,
      enemyY: 470,
      playerX: 520,
      playerY: 470,
      moveSpeed: 80,
      spawnX: 360,
      patrolRadius: 110,
      minX: 220,
      maxX: 540,
      canPlayerBeHit: false,
    });

    expect(res.state).toBe('turnaround');
    expect(Math.abs(res.vx)).toBeLessThan(80);
  });

  it('anchors heavier telegraphed enemy at attack range during wind-up instead of overshooting', () => {
    const ai = createEnemyAiRuntime('telegraph', 1);
    ai.state = 'chase';

    // Within telegraphRangePx (75) and attackCooldown = 0
    const start = stepEnemyAi(ai, {
      dt: 0.05,
      enemyX: 460,
      enemyY: 600,
      playerX: 500,
      playerY: 600,
      moveSpeed: 85,
      spawnX: 500,
      patrolRadius: 180,
      minX: 200,
      maxX: 900,
      canPlayerBeHit: true,
    });

    expect(start.state).toBe('telegraph');
    expect(start.triggerTelegraphStart).toBe(true);
    expect(start.vx).toBe(0);

    // Remains anchored at vx = 0 during wind-up even if player crosses over
    const mid = stepEnemyAi(ai, {
      dt: 0.3,
      enemyX: 460,
      enemyY: 600,
      playerX: 450,
      playerY: 600,
      moveSpeed: 85,
      spawnX: 500,
      patrolRadius: 180,
      minX: 200,
      maxX: 900,
      canPlayerBeHit: true,
    });
    expect(mid.state).toBe('telegraph');
    expect(mid.vx).toBe(0);
    expect(mid.facing).toBe(1);

    // Finishes wind-up -> triggers hit & returns to chase
    const end = stepEnemyAi(ai, {
      dt: 0.5,
      enemyX: 460,
      enemyY: 600,
      playerX: 450,
      playerY: 600,
      moveSpeed: 85,
      spawnX: 500,
      patrolRadius: 180,
      minX: 200,
      maxX: 900,
      canPlayerBeHit: true,
    });
    expect(end.triggerTelegraphHit).toBe(true);
    expect(end.state).toBe('chase');
  });

  it('repeats bump + damage -> overshoot -> turnaround -> chase across multiple passes without stopping', () => {
    const ai = createEnemyAiRuntime('rusher', 1);
    ai.state = 'chase';

    const playerX = 500;
    let enemyX = 430;
    let overshootCount = 0;
    let turnaroundCount = 0;
    let meleeHits = 0;
    let prevState: string = ai.state;

    for (let i = 0; i < 140; i++) {
      const dt = 0.05;
      const res = stepEnemyAi(ai, {
        dt,
        enemyX,
        enemyY: 600,
        playerX,
        playerY: 600,
        moveSpeed: 80,
        spawnX: 500,
        patrolRadius: 200,
        minX: 100,
        maxX: 900,
        canPlayerBeHit: true,
      });

      if (res.state === 'overshoot' && prevState !== 'overshoot') {
        overshootCount++;
      }
      if (res.state === 'turnaround' && prevState !== 'turnaround') {
        turnaroundCount++;
      }
      if (res.triggerMeleeHit) {
        meleeHits++;
      }
      if (res.state === 'chase') {
        expect(Math.abs(res.vx)).toBe(80);
      }

      prevState = res.state;
      enemyX += res.vx * dt;
    }

    expect(overshootCount).toBeGreaterThanOrEqual(2);
    expect(turnaroundCount).toBeGreaterThanOrEqual(2);
    expect(meleeHits).toBeGreaterThanOrEqual(2);
  });

  it('keeps telegraph enemy moving/overshooting when telegraph is on cooldown instead of parking in front of player', () => {
    const ai = createEnemyAiRuntime('telegraph', 1);
    ai.state = 'chase';
    ai.attackCooldown = 2.5; // on cooldown

    // Inside telegraphRangePx * 0.7 (e.g. 45px away), should keep moving toward player
    const approach = stepEnemyAi(ai, {
      dt: 0.05,
      enemyX: 455,
      enemyY: 600,
      playerX: 500,
      playerY: 600,
      moveSpeed: 85,
      spawnX: 500,
      patrolRadius: 180,
      minX: 200,
      maxX: 900,
      canPlayerBeHit: true,
    });
    expect(approach.state).toBe('chase');
    expect(approach.vx).toBe(85);

    // When bumping into player (within passTriggerPx = 38), enters overshoot & deals contact damage
    const bump = stepEnemyAi(ai, {
      dt: 0.05,
      enemyX: 470,
      enemyY: 600,
      playerX: 500,
      playerY: 600,
      moveSpeed: 85,
      spawnX: 500,
      patrolRadius: 180,
      minX: 200,
      maxX: 900,
      canPlayerBeHit: true,
    });
    expect(bump.state).toBe('overshoot');
    expect(bump.vx).toBeGreaterThan(85);
  });

  it('hits grounded players with Ground Slam and misses players who jump above the shockwave', () => {
    const bossX = 800;
    const bossGroundY = 720;

    // Grounded player within range -> hit
    expect(isHitByGroundSlam(bossX, bossGroundY, 880, 720, true, 150, 28)).toBe(true);
    // Player jumped high enough (> 28px above ground) -> dodged
    expect(isHitByGroundSlam(bossX, bossGroundY, 880, 680, false, 150, 28)).toBe(false);
    // Grounded player outside horizontal range -> missed
    expect(isHitByGroundSlam(bossX, bossGroundY, 980, 720, true, 150, 28)).toBe(false);
  });
});
