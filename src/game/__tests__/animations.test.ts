import { describe, expect, it } from 'vitest';
import {
  buildAnimationKey,
  getAnimationConfigs,
  getNpcSheetSpec,
  getSpriteSheetPaths,
  NPC_SHEET_SPECS,
  parseGenericSheetJson,
  PLAYER_SHEET_SPEC,
} from '../animations/genericSheet';
import {
  computeRoamBounds,
  createNpcRoamState,
  stepNpcRoam,
} from '../animations/npcRoam';
import {
  canOverrideOneShot,
  resolvePlayerAnimState,
} from '../animations/playerAnimState';

describe('genericSheet manifest & subfolder path helpers', () => {
  it('resolves category subfolder paths for player, npc, and mobs', () => {
    expect(
      getSpriteSheetPaths(
        PLAYER_SHEET_SPEC.category,
        PLAYER_SHEET_SPEC.baseName
      )
    ).toEqual({
      pngPath: 'assets/sprites/player/playerbase_sheet.png',
      jsonPath: 'assets/sprites/player/playerbase_sheet.json',
    });

    const keeperSpec = getNpcSheetSpec('npc_keeper_mira');
    expect(keeperSpec).toBeDefined();
    expect(
      getSpriteSheetPaths(keeperSpec!.category, keeperSpec!.baseName)
    ).toEqual({
      pngPath: 'assets/sprites/npc/npc_keeper_mir_64x64_sheet.png',
      jsonPath: 'assets/sprites/npc/npc_keeper_mir_64x64_sheet.json',
    });

    expect(NPC_SHEET_SPECS).toHaveLength(4);
    expect(getSpriteSheetPaths('mobs', 'slime_sheet')).toEqual({
      pngPath: 'assets/sprites/mobs/slime_sheet.png',
      jsonPath: 'assets/sprites/mobs/slime_sheet.json',
    });
  });

  it('parses valid generic sheet JSON and maps animation keys and loop modes', () => {
    const raw = {
      name: 'playerbase',
      image: 'playerbase_sheet.png',
      frameWidth: 64,
      frameHeight: 64,
      sheetWidth: 398,
      sheetHeight: 464,
      pivot: { x: 0.5, y: 1 },
      animations: {
        Idle: { fps: 6, loopMode: 'loop', frames: [0, 1, 2, 3] },
        Walk: { fps: 9, loopMode: 'loop', frames: [4, 5, 6, 7, 8, 9] },
        Attack: { fps: 6, loopMode: 'once', frames: [14, 15, 16, 17] },
      },
      frames: [
        { index: 0, x: 2, y: 2, w: 64, h: 64 },
        { index: 1, x: 68, y: 2, w: 64, h: 64 },
      ],
    };

    const parsed = parseGenericSheetJson(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.pivot).toEqual({ x: 0.5, y: 1 });
    expect(buildAnimationKey('player', 'Idle')).toBe('player_idle');

    const configs = getAnimationConfigs(parsed!, 'player');
    expect(configs).toEqual([
      { key: 'player_idle', frameIndices: [0, 1, 2, 3], frameRate: 6, repeat: -1 },
      {
        key: 'player_walk',
        frameIndices: [4, 5, 6, 7, 8, 9],
        frameRate: 9,
        repeat: -1,
      },
      {
        key: 'player_attack',
        frameIndices: [14, 15, 16, 17],
        frameRate: 6,
        repeat: 0,
      },
    ]);
  });

  it('returns null gracefully on invalid or missing manifest data', () => {
    expect(parseGenericSheetJson(null)).toBeNull();
    expect(parseGenericSheetJson({})).toBeNull();
    expect(
      parseGenericSheetJson({
        name: 'bad',
        image: 'bad.png',
        frameWidth: 64,
        frameHeight: 64,
        animations: {},
        frames: [],
      })
    ).toBeNull();
  });
});

describe('playerAnimState priority state machine', () => {
  it('enforces strict priority: hurt > one-shots > jump/climb > walk > idle', () => {
    expect(
      resolvePlayerAnimState({
        activeOneShot: 'player_hurt',
        isClimbing: true,
        onGround: false,
        moveX: 1,
        velocityX: 200,
      })
    ).toEqual({ key: 'player_hurt', pauseAnimation: false });

    expect(
      resolvePlayerAnimState({
        activeOneShot: 'player_attack',
        isClimbing: false,
        onGround: true,
        moveX: 1,
        velocityX: 150,
      })
    ).toEqual({ key: 'player_attack', pauseAnimation: false });

    expect(
      resolvePlayerAnimState({
        activeOneShot: null,
        isClimbing: true,
        onGround: false,
        moveX: 0,
        velocityX: 0,
      })
    ).toEqual({ key: 'player_jump', pauseAnimation: true });

    expect(
      resolvePlayerAnimState({
        activeOneShot: null,
        isClimbing: false,
        onGround: false,
        moveX: 1,
        velocityX: 120,
      })
    ).toEqual({ key: 'player_jump', pauseAnimation: false });

    expect(
      resolvePlayerAnimState({
        activeOneShot: null,
        isClimbing: false,
        onGround: true,
        moveX: -1,
        velocityX: -120,
      })
    ).toEqual({ key: 'player_walk', pauseAnimation: false });

    expect(
      resolvePlayerAnimState({
        activeOneShot: null,
        isClimbing: false,
        onGround: true,
        moveX: 0,
        velocityX: 0,
      })
    ).toEqual({ key: 'player_idle', pauseAnimation: false });
  });

  it('allows hurt to override skill/attack/dash one-shots', () => {
    expect(canOverrideOneShot('player_skill', 'player_hurt')).toBe(true);
    expect(canOverrideOneShot('player_hurt', 'player_attack')).toBe(false);
  });
});

describe('npcRoam bounded patrol & interaction awareness', () => {
  it('clamps roam bounds to platform edges', () => {
    expect(computeRoamBounds(320, 55, 0, 1200, 20)).toEqual({
      minX: 265,
      maxX: 375,
    });
    expect(computeRoamBounds(30, 55, 0, 1200, 20)).toEqual({
      minX: 20,
      maxX: 85,
    });
  });

  it('stays within [minX, maxX] and flips direction toward target', () => {
    const roam = createNpcRoamState({
      npcId: 'npc_elder_rowan',
      animPrefix: 'npc_elder_rowan',
      homeX: 320,
      y: 605,
      minX: 265,
      maxX: 375,
      roamRadius: 55,
      moveSpeed: 30,
      canWalk: true,
      rng: () => 0, // min idle 1.5s, then picks minX (265)
    });

    // Tick through idle (1.5s) -> transitions to walk toward 265 (left)
    let res = stepNpcRoam(roam, {
      dt: 1.6,
      playerX: 900,
      playerY: 605,
      isInteracting: false,
      rng: () => 0,
    });
    expect(roam.state).toBe('walk');
    expect(res.animKey).toBe('npc_elder_rowan_walk');
    expect(res.flipX).toBe(true);

    // Walk several steps and verify bounds are respected
    for (let i = 0; i < 30; i++) {
      res = stepNpcRoam(roam, {
        dt: 0.1,
        playerX: 900,
        playerY: 605,
        isInteracting: false,
        rng: () => 0.9,
      });
      expect(res.x).toBeGreaterThanOrEqual(265);
      expect(res.x).toBeLessThanOrEqual(375);
    }
  });

  it('pauses roaming, plays idle, and faces the player when interacting or nearby', () => {
    const roam = createNpcRoamState({
      npcId: 'npc_blacksmith_kael',
      animPrefix: 'npc_blacksmith_kael',
      homeX: 680,
      y: 605,
      minX: 625,
      maxX: 735,
      canWalk: true,
      rng: () => 0,
    });
    roam.state = 'walk';
    roam.targetX = 735;

    // Player approaches from the left -> pauses, plays idle, faces left (flipX: true)
    const nearLeft = stepNpcRoam(roam, {
      dt: 0.1,
      playerX: 650,
      playerY: 605,
      isInteracting: false,
    });
    expect(nearLeft.isPausedForInteraction).toBe(true);
    expect(nearLeft.animKey).toBe('npc_blacksmith_kael_idle');
    expect(nearLeft.flipX).toBe(true);
    expect(nearLeft.x).toBe(680);

    // Player talks from the right -> faces right (flipX: false)
    const talkRight = stepNpcRoam(roam, {
      dt: 0.1,
      playerX: 710,
      playerY: 605,
      isInteracting: true,
    });
    expect(talkRight.isPausedForInteraction).toBe(true);
    expect(talkRight.flipX).toBe(false);
  });

  it('stays in idle when canWalk is false', () => {
    const roam = createNpcRoamState({
      npcId: 'npc_merchant_lyra',
      animPrefix: 'npc_merchant_lyra',
      homeX: 480,
      y: 605,
      minX: 425,
      maxX: 535,
      canWalk: false,
      rng: () => 0,
    });

    const res = stepNpcRoam(roam, {
      dt: 5.0,
      playerX: 900,
      playerY: 605,
      isInteracting: false,
    });
    expect(res.x).toBe(480);
    expect(res.animKey).toBe('npc_merchant_lyra_idle');
  });

  it('accounts for left-authored sprites (defaultFacing: -1) when computing flipX', () => {
    const roam = createNpcRoamState({
      npcId: 'npc_keeper_mira',
      animPrefix: 'npc_keeper_mira',
      homeX: 920,
      y: 605,
      minX: 865,
      maxX: 975,
      canWalk: true,
      defaultFacing: -1,
      rng: () => 0,
    });

    // Moving left: authored left, so flipX should be false
    const walkLeft = stepNpcRoam(roam, {
      dt: 1.6,
      playerX: 200,
      playerY: 605,
      isInteracting: false,
      rng: () => 0, // picks minX (865)
    });
    expect(walkLeft.animKey).toBe('npc_keeper_mira_walk');
    expect(walkLeft.flipX).toBe(false);

    // Player approaches from the right: needs to face right, so flipX should be true
    const faceRight = stepNpcRoam(roam, {
      dt: 0.1,
      playerX: 950,
      playerY: 605,
      isInteracting: false,
    });
    expect(faceRight.isPausedForInteraction).toBe(true);
    expect(faceRight.flipX).toBe(true);
  });
});
