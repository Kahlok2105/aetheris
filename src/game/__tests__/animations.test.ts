import { describe, expect, it } from 'vitest';
import {
  buildAnimationKey,
  getAnimationConfigs,
  getMobAnimSet,
  getMobSheetSpec,
  getNpcSheetSpec,
  getSpriteSheetPaths,
  MOB_ANIM_SETS,
  MOB_SHEET_SPECS,
  NPC_SHEET_SPECS,
  parseGenericSheetJson,
  PLAYER_SHEET_SPEC,
  resolveFrameAnchorLocal,
} from '../animations/genericSheet';
import {
  DEFAULT_ATTACH_POINTS,
  DEFAULT_EQUIPMENT_ANCHORS,
  SLOT_ATTACH_KEY,
} from '../equipmentVisuals';
import {
  computeRoamBounds,
  createNpcRoamState,
  stepNpcRoam,
} from '../animations/npcRoam';
import {
  canOverrideOneShot,
  resolvePlayerAnimState,
} from '../animations/playerAnimState';
import {
  computeAnimTimeScale,
  getWeaponAttackProfile,
  resolveWeaponKind,
  WEAPON_SWING_PROFILES,
} from '../animations/weaponSwing';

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

describe('sheet frame anchors & equipment attachment', () => {
  it('parses optional per-frame anchors and ignores malformed ones', () => {
    const raw = {
      name: 'with_anchors',
      image: 'with_anchors.png',
      frameWidth: 64,
      frameHeight: 64,
      pivot: { x: 0.5, y: 1 },
      animations: { Idle: { fps: 6, loopMode: 'loop', frames: [0] } },
      frames: [
        {
          index: 0,
          x: 0,
          y: 0,
          w: 64,
          h: 64,
          anchors: {
            head: { x: 32.2, y: 16 },
            handRight: { x: 43, y: 45 },
            broken: { x: 'nope', y: 1 },
          },
        },
        { index: 1, x: 64, y: 0, w: 64, h: 64 },
      ],
    };

    const parsed = parseGenericSheetJson(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.frames[0].anchors).toEqual({
      head: { x: 32.2, y: 16 },
      handRight: { x: 43, y: 45 },
    });
    expect(parsed!.frames[1].anchors).toBeUndefined();
  });

  it('converts frame-local anchors into rig-local points relative to the feet', () => {
    const sheet = {
      pivot: { x: 0.5, y: 1 },
      frameWidth: 64,
      frameHeight: 64,
      scale: 1,
    };
    // Frame 0 head anchor maps to the previous fixed hat position (0, -45).
    const frame0Head = resolveFrameAnchorLocal(
      { x: 32.2, y: 16 },
      sheet,
      0,
      3
    );
    expect(frame0Head.x).toBeCloseTo(0.2, 5);
    expect(frame0Head.y).toBe(-45);
    const walkHead = resolveFrameAnchorLocal(
      { x: 32.1, y: 14 },
      sheet,
      0,
      3
    );
    expect(walkHead.x).toBeCloseTo(0.1, 5);
    expect(walkHead.y).toBe(-47);
    const hand = resolveFrameAnchorLocal(
      { x: 43, y: 45 },
      sheet,
      0,
      3
    );
    expect(hand.x).toBe(11);
    expect(hand.y).toBe(-16);
  });

  it('maps slots to attachment points and keeps zero item offsets as defaults', () => {
    expect(SLOT_ATTACH_KEY).toEqual({
      hat: 'head',
      weapon: 'handRight',
      gloves: 'handLeft',
      offhand: 'handLeft',
    });
    expect(DEFAULT_EQUIPMENT_ANCHORS.hat.offsetX).toBe(0);
    expect(DEFAULT_EQUIPMENT_ANCHORS.hat.offsetY).toBe(0);
    expect(DEFAULT_EQUIPMENT_ANCHORS.weapon.offsetX).toBe(0);
    expect(DEFAULT_EQUIPMENT_ANCHORS.weapon.offsetY).toBe(0);
    expect(DEFAULT_ATTACH_POINTS.handRight).toEqual({ x: 11, y: -16 });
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

describe('weapon swing profiles & timing helpers', () => {
  it('derives basic and skill timings from the profile with matching body clip keys', () => {
    const basic = getWeaponAttackProfile('sword', 'basic');
    const def = WEAPON_SWING_PROFILES.sword;
    expect(basic.bodyAnimKey).toBe('player_attack');
    expect(basic.hitMs).toBe(def.hitMs);
    expect(basic.recoveryMs).toBe(def.recoveryMs);
    expect(basic.totalMs).toBe(def.hitMs + def.recoveryMs);

    const skill = getWeaponAttackProfile('sword', 'skill');
    expect(skill.bodyAnimKey).toBe('player_skill');
    expect(skill.hitMs).toBe(def.skill.hitMs);
    expect(skill.totalMs).toBe(def.skill.hitMs + def.skill.recoveryMs);
    expect(skill.totalMs).toBeGreaterThan(basic.totalMs);
  });

  it('maps equipped weapons to swing kinds with a sword fallback', () => {
    expect(resolveWeaponKind('wpn_rusty_sword')).toBe('sword');
    expect(resolveWeaponKind('wpn_oak_longbow')).toBe('bow');
    expect(resolveWeaponKind('wpn_gale_recurve')).toBe('bow');
    expect(resolveWeaponKind('wpn_ash_staff')).toBe('staff');
    expect(resolveWeaponKind('wpn_moss_greatsword')).toBe('greatsword');
    expect(resolveWeaponKind('wpn_steel_rapier')).toBe('sword');
    expect(resolveWeaponKind('wpn_timber_broadaxe')).toBe('greataxe');
    expect(resolveWeaponKind('wpn_butchers_axe')).toBe('axe');
    expect(resolveWeaponKind('wpn_dew_dirk')).toBe('dagger');
    expect(resolveWeaponKind('wpn_emerald_hands')).toBe('staff');
    expect(resolveWeaponKind('wpn_wooden_spear')).toBe('spear');
    expect(resolveWeaponKind('wpn_iron_spear')).toBe('spear');
    expect(resolveWeaponKind(undefined)).toBe('sword');
    expect(resolveWeaponKind('unknown_item')).toBe('sword');
  });

  it('gives heavy two-handed kinds slower swings and the spear a forward thrust', () => {
    const kinds = Object.keys(WEAPON_SWING_PROFILES);
    expect(kinds).toHaveLength(8);

    const sword = getWeaponAttackProfile('sword', 'basic');
    const greatsword = getWeaponAttackProfile('greatsword', 'basic');
    expect(greatsword.totalMs).toBeGreaterThan(sword.totalMs);
    expect(greatsword.hitMs).toBeGreaterThan(sword.hitMs);
    expect(greatsword.recoveryMs).toBeGreaterThan(sword.recoveryMs);
    expect(
      getWeaponAttackProfile('greatsword', 'skill').totalMs
    ).toBeGreaterThan(getWeaponAttackProfile('sword', 'skill').totalMs);

    const axe = getWeaponAttackProfile('axe', 'basic');
    const greataxe = getWeaponAttackProfile('greataxe', 'basic');
    expect(greataxe.totalMs).toBeGreaterThan(axe.totalMs);
    expect(greataxe.hitMs).toBeGreaterThan(axe.hitMs);
    expect(greataxe.recoveryMs).toBeGreaterThan(axe.recoveryMs);
    expect(
      getWeaponAttackProfile('greataxe', 'skill').totalMs
    ).toBeGreaterThan(getWeaponAttackProfile('axe', 'skill').totalMs);

    const spear = getWeaponAttackProfile('spear', 'basic');
    expect(spear.impact).toBe('stab');
    expect(spear.toX).toBeGreaterThan(spear.fromX);
  });

  it('scales body animation playback to the swing duration within safe bounds', () => {
    // 667ms attack clip against a 220ms sword swing plays about 3x faster.
    expect(computeAnimTimeScale(666.7, 220)).toBeCloseTo(3, 1);
    // Very fast swings stay readable at the cap.
    expect(computeAnimTimeScale(1200, 100)).toBe(3);
    // Very slow targets do not slow the clip below the floor.
    expect(computeAnimTimeScale(200, 2000)).toBe(0.5);
    expect(computeAnimTimeScale(0, 220)).toBe(1);
    expect(computeAnimTimeScale(667, 0)).toBe(1);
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

describe('mob sheet specs and wired animation sets', () => {
  it('registers forest rabbit, spore mushroom, moss slime, and moss slime king sheets', () => {
    expect(MOB_SHEET_SPECS.map((s) => s.id)).toEqual([
      'forest_rabbit',
      'spore_mushroom',
      'moss_slime',
      'moss_slime_king',
      'dew_slime',
      'dandy_puff',
      'pebble_beetle',
    ]);
    expect(getMobSheetSpec('forest_rabbit')).toBeDefined();
    expect(getSpriteSheetPaths('mobs', 'forest_rabbit_sheet')).toEqual({
      pngPath: 'assets/sprites/mobs/forest_rabbit_sheet.png',
      jsonPath: 'assets/sprites/mobs/forest_rabbit_sheet.json',
    });
    expect(getSpriteSheetPaths('mobs', 'spore_mushroom_sheet')).toEqual({
      pngPath: 'assets/sprites/mobs/spore_mushroom_sheet.png',
      jsonPath: 'assets/sprites/mobs/spore_mushroom_sheet.json',
    });
  });

  it('wires the requested mob animations and keeps Spore Puff on the spore sheet for the elite', () => {
    expect(getMobAnimSet('forest_rabbit')).toEqual({
      idle: 'Idle',
      move: 'Hop',
      attack: 'Headbutt',
      hurt: 'Hurt',
    });
    expect(getMobAnimSet('spore_mushroom')).toEqual({
      idle: 'Idle',
      move: 'Waddle',
      attack: 'Headbonk',
      hurt: 'Hurt',
      special: 'Spore Puff',
    });
    expect(getMobAnimSet('moss_slime').move).toBe('Hop');
    expect(getMobAnimSet('moss_slime_king').move).toBe('Slither');
    expect(getMobAnimSet('dew_slime')).toEqual({
      idle: 'Idle',
      move: 'Hop',
      attack: 'Gel Bump',
    });
    expect(getMobAnimSet('dandy_puff')).toEqual({
      idle: 'Idle',
      move: 'Hop',
      attack: 'Leaf Slap',
    });
    expect(getMobAnimSet('pebble_beetle')).toEqual({
      idle: 'Idle',
      move: 'Hop',
      attack: 'Horn Butt',
    });
    expect(MOB_ANIM_SETS.spore_mushroom.special).toBe('Spore Puff');
    expect(buildAnimationKey('spore_mushroom', 'Spore Puff')).toBe(
      'spore_mushroom_spore puff'
    );
  });
});
