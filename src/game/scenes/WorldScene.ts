import Phaser from 'phaser';
import { CLASS_TREE } from '../../core/data/classes';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ACTIVE_CLASS_SKILLS,
  getActiveSkillById,
  getSkillsForClassNode,
} from '../../core/data/skills';
import { MONSTER_DEFINITIONS, type MonsterDef } from '../../core/data/mobs';
import {
  MAP_DEFINITIONS,
  type MapDefinition,
  type PlatformDef,
} from '../../core/data/maps';
import type { ActionResult, SkillDefinition } from '../../core/models/types';
import type { GameStore } from '../../core/store/gameStore';
import { CombatStateMachine } from '../../core/systems/combatLogic';
import {
  createEnemyAiRuntime,
  isHitByGroundSlam,
  stepEnemyAi,
  type EnemyAiRuntime,
} from '../../core/systems/enemyAi';
import {
  addItemToBag,
  consumeHotbarPotion,
  createItemInstance,
  ensureCharacterHotbar,
} from '../../core/systems/inventory';
import { rollDropTable } from '../../core/systems/loot';
import { grantCharacterXp, resetFromTutorial } from '../../core/systems/progression';
import {
  getSkillAttackPower,
  getSkillDamageMultiplierAtRank,
  getSkillRequirementReason,
  selectSkillTargets,
} from '../../core/systems/skillEffects';
import {
  getAvailableQuestsForNpc,
  getTurnInQuestsForNpc,
  recordMonsterKill,
  recordNpcTalk,
} from '../../core/systems/quests';
import {
  applyRegenTick,
  calculateDamage,
  computeCharacterStats,
  getPassiveMpRegen,
  rollEvasion,
} from '../../core/systems/stats';
import {
  buildAnimationKey,
  getMobAnimSet,
  getMobSheetSpec,
  getNpcSheetSpec,
  getSpriteSheetPaths,
  MOB_SHEET_SPECS,
  NPC_SHEET_SPECS,
  PLAYER_SHEET_SPEC,
  registerGenericSheet,
  resolveFrameAnchorLocal,
  type RegisteredSheetMeta,
} from '../animations/genericSheet';
import {
  computeRoamBounds,
  createNpcRoamState,
  stepNpcRoam,
  type NpcRoamState,
} from '../animations/npcRoam';
import {
  canOverrideOneShot,
  resolvePlayerAnimState,
  type PlayerOneShotAnimKey,
} from '../animations/playerAnimState';
import {
  computeAnimTimeScale,
  getWeaponAttackProfile,
  resolveWeaponKind,
  type WeaponAttackTiming,
} from '../animations/weaponSwing';
import {
  DEFAULT_ATTACH_POINTS,
  DEFAULT_EQUIPMENT_ANCHORS,
  EQUIPMENT_VISUALS,
  getEquipDebugEnabled,
  resolveEquipmentVisual,
  SLOT_ATTACH_KEY,
  type EquipAnchorSlot,
  type EquipAttachKey,
  type EquipAttachPoint,
  type EquipmentAnchor,
  type EquipmentVisualEntry,
} from '../equipmentVisuals';
import { sharedInput } from '../input/InputManager';
import { getRenderPixelRatio } from '../renderScale';

const EQUIP_ANCHOR_SLOTS: readonly EquipAnchorSlot[] = [
  'hat',
  'weapon',
  'gloves',
  'offhand',
];

const DROP_PICKUP_DELAY_SEC = 0.4;
const DROP_DESPAWN_SEC = 35;
const MAX_GROUND_DROPS = 24;
const DROP_PICKUP_HALF_W = 34;
const DROP_PICKUP_HALF_H = 46;
const DROP_POP_UP_MS = 180;
const DROP_POP_DOWN_MS = 280;
const DROP_FULL_COOLDOWN_SEC = 1.2;
const DROP_FADE_MS = 160;
// Extra drawn area past the map edges, so camera shake never shows empty canvas.
const MAP_EDGE_BACKDROP_MARGIN_PX = 96;

const DROP_RARITY_COLORS: Record<string, number> = {
  common: 0x94a3b8,
  uncommon: 0x4ade80,
  rare: 0x38bdf8,
  epic: 0xc084fc,
};

interface LiveGroundDrop {
  itemId: string;
  container: Phaser.GameObjects.Container;
  icon: Phaser.GameObjects.Image;
  x: number;
  groundY: number;
  ageSec: number;
  despawnTimer: number;
  bobPhase: number;
  baseIconY: number;
  settled: boolean;
  collected: boolean;
  destroyed: boolean;
  fullCooldown: number;
}

interface LiveMonster {
  id: string;
  def: MonsterDef;
  sprite: Phaser.Physics.Arcade.Sprite;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hp: number;
  spawnX: number;
  spawnY: number;
  patrolRadius: number;
  ai: EnemyAiRuntime;
  telegraphCircle?: Phaser.GameObjects.Arc;
  telegraphZone?: Phaser.GameObjects.Rectangle;
  /** Atlas spec id used for this monster (defaults to def.id). */
  sheetId: string;
  /** Sheet meta scale multiplied by def.displayScale. */
  baseScale: number;
  /** Drawn sprite height in world pixels (frame height x baseScale). */
  visualHeight: number;
  /** Per-cast Spore Puff guard: a cast can damage the player only once. */
  sporePuffHit: boolean;
  /** Stun: rooted and unable to act while above 0. */
  stunTimer: number;
  /** Slow: movement speed is multiplied by (1 - slowPercent) while above 0. */
  slowTimer: number;
  slowPercent: number;
  /** Seconds an action clip (hurt, attack, puff recovery) owns the sprite. */
  animLockTimer: number;
  dead: boolean;
  respawnTimer: number;
}

interface LiveNpc {
  id: string;
  sprite?: Phaser.GameObjects.Sprite;
  fallbackRect?: Phaser.GameObjects.Rectangle;
  fallbackHead?: Phaser.GameObjects.Arc;
  nameplate: Phaser.GameObjects.Text;
  marker: Phaser.GameObjects.Text;
  roam: NpcRoamState;
}

const MODAL_NPC_IDS = new Set([
  'npc_elder_rowan',
  'npc_merchant_lyra',
  'npc_blacksmith_kael',
  'npc_keeper_mira',
]);

// Elite Spore Mushroom — Spore Puff (frames 25-30 on the 7 fps clip).
// Windup = frames 25-27 rooted; hit lands as frame 28 starts; recovery = 28-30.
const SPORE_PUFF_SHEET_FPS = 7;
const SPORE_PUFF_WINDUP_SEC = 3 / SPORE_PUFF_SHEET_FPS;
const SPORE_PUFF_RECOVERY_SEC = 3 / SPORE_PUFF_SHEET_FPS;
const SPORE_PUFF_RADIUS = 90;
const SPORE_PUFF_TRIGGER_RANGE_PX = 130;
const SPORE_PUFF_COOLDOWN_SEC = 4.5;
const SPORE_PUFF_ATK_MULT = 1.5;

export class WorldScene extends Phaser.Scene {
  private store!: GameStore;
  private currentMap!: MapDefinition;
  private player!: Phaser.GameObjects.Container;
  private playerRig!: Phaser.GameObjects.Container;
  private playerBaseSprite!: Phaser.GameObjects.Sprite;
  private equipmentLayers!: Record<EquipAnchorSlot, Phaser.GameObjects.Image>;
  private equipmentDebugGraphics!: Phaser.GameObjects.Graphics;
  private equipmentDebug = false;
  private playerBaseY = 0;
  private playerBobOffset = 0;
  private equipmentAnchors: Record<EquipAnchorSlot, EquipmentAnchor> = {
    ...DEFAULT_EQUIPMENT_ANCHORS,
  };
  private playerIdleTween?: Phaser.Tweens.Tween;
  private townBgTile?: Phaser.GameObjects.TileSprite;
  private backdropGfx?: Phaser.GameObjects.Graphics;
  private groundGfx?: Phaser.GameObjects.Graphics;
  private groundPlatform?: PlatformDef;
  private spriteBottomPadCache = new Map<string, number>();
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters: LiveMonster[] = [];
  private liveNpcs: LiveNpc[] = [];
  private groundDrops: LiveGroundDrop[] = [];
  private npcMarkers = new Map<string, Phaser.GameObjects.Text>();
  private npcInteractHandler?: (npcId: string) => void;
  private combatFsm = new CombatStateMachine();
  private playerSheetMeta: RegisteredSheetMeta | null = null;
  private npcSheetMeta = new Map<string, RegisteredSheetMeta>();
  private mobSheetMeta = new Map<string, RegisteredSheetMeta>();
  private activePlayerOneShot: PlayerOneShotAnimKey | null = null;
  private oneShotSafetyTimer = 0;
  private activeAnimTimeScale = 1;
  private restartOneShotAnim = false;
  private activeWeaponTween?: Phaser.Tweens.TweenChain;
  private weaponSwinging = false;
  /** Swing pose offset composed on top of the current frame's hand anchor. */
  private weaponSwingOffset = { x: 0, angle: 0 };
  private pendingSkillImpact?: Phaser.Time.TimerEvent;
  private activeInteractingNpcId: string | null = null;

  private facing = 1;
  private isClimbing = false;
  private dashTimerSec = 0;
  private dashDir: 1 | -1 = 1;
  private dashSpeed = 550;
  private backflipTimerSec = 0;
  private backflipDir: 1 | -1 = -1;
  private backflipSpeed = 325;
  private backflipTween?: Phaser.Tweens.Tween;
  private dropThroughTimer = 0;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private invulnTimer = 0;
  private guardTimerSec = 0;
  private guardDamageReduction = 0;
  private mpRegenTimer = 0;
  private portalCooldown = 0;
  private lastCharacterId = '';
  private lastClassNodeId = '';

  constructor() {
    super({ key: 'WorldScene' });
  }

  init(data: { store: GameStore }): void {
    this.store = data.store;
  }

  preload(): void {
    const playerPaths = getSpriteSheetPaths(
      PLAYER_SHEET_SPEC.category,
      PLAYER_SHEET_SPEC.baseName
    );
    this.load.image(PLAYER_SHEET_SPEC.textureKey, playerPaths.pngPath);
    this.load.json(PLAYER_SHEET_SPEC.jsonKey, playerPaths.jsonPath);

    for (const spec of NPC_SHEET_SPECS) {
      const paths = getSpriteSheetPaths(spec.category, spec.baseName);
      this.load.image(spec.textureKey, paths.pngPath);
      this.load.json(spec.jsonKey, paths.jsonPath);
    }

    for (const spec of MOB_SHEET_SPECS) {
      const paths = getSpriteSheetPaths(spec.category, spec.baseName);
      this.load.image(spec.textureKey, paths.pngPath);
      this.load.json(spec.jsonKey, paths.jsonPath);
    }

    this.load.image('maple_grove_bg', 'assets/backgrounds/maple_grove_bg.png');
    for (const visual of Object.values(EQUIPMENT_VISUALS)) {
      this.load.image(visual.textureKey, visual.assetPath);
    }
  }

  create(): void {
    sharedInput.attachScene(this);
    this.generateTextures();
    this.generateDropTextures();
    this.registerSpriteSheets();
    this.equipmentDebug = getEquipDebugEnabled();
    for (const visual of Object.values(EQUIPMENT_VISUALS)) {
      if (this.textures.exists(visual.textureKey)) {
        this.textures
          .get(visual.textureKey)
          .setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    // Canvas backing pixels are multiplied by dpr, so zoom the camera by dpr to
    // keep the same world view in CSS pixels.
    this.cameras.main.setZoom(getRenderPixelRatio());
    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.resetMobilityState();
      this.cleanupPlayerAnimations();
      this.liveNpcs = [];
      this.activeInteractingNpcId = null;
      this.clearGroundDrops();
    });

    const active = this.store.getActiveCharacter();
    this.lastCharacterId = active.id;
    this.lastClassNodeId = active.classNodeId;
    this.loadMap(active.currentMapId);

    this.store.subscribe(() => {
      const curr = this.store.getActiveCharacter();
      if (curr.id !== this.lastCharacterId) {
        this.lastCharacterId = curr.id;
        this.lastClassNodeId = curr.classNodeId;
        this.combatFsm = new CombatStateMachine();
        this.loadMap(curr.currentMapId);
      } else if (this.player) {
        this.syncEquipmentVisuals();
        this.refreshNpcMarkers();
        if (curr.classNodeId !== this.lastClassNodeId) {
          this.lastClassNodeId = curr.classNodeId;
          this.playJobAdvanceSparkle(curr.classNodeId);
        }
      }
    });
  }

  private registerSpriteSheets(): void {
    this.playerSheetMeta = registerGenericSheet(
      this,
      PLAYER_SHEET_SPEC.textureKey,
      PLAYER_SHEET_SPEC.jsonKey,
      PLAYER_SHEET_SPEC.animPrefix
    );

    this.npcSheetMeta.clear();
    for (const spec of NPC_SHEET_SPECS) {
      const meta = registerGenericSheet(
        this,
        spec.textureKey,
        spec.jsonKey,
        spec.animPrefix
      );
      if (meta) {
        this.npcSheetMeta.set(spec.id, meta);
      }
    }

    this.mobSheetMeta.clear();
    for (const spec of MOB_SHEET_SPECS) {
      const meta = registerGenericSheet(
        this,
        spec.textureKey,
        spec.jsonKey,
        spec.animPrefix
      );
      if (meta) {
        this.mobSheetMeta.set(spec.id, meta);
      }
    }
  }

  private resetMobilityState(): void {
    this.cancelWeaponAction();
    this.dashTimerSec = 0;
    this.backflipTimerSec = 0;
    this.backflipTween?.stop();
    this.backflipTween = undefined;
    if (this.playerRig) {
      this.playerRig.setAngle(0);
    }
    if (this.player) {
      this.player.setAngle(0);
      const body = this.player.body as Phaser.Physics.Arcade.Body | undefined;
      if (body && !this.isClimbing) {
        body.setAllowGravity(true);
      }
    }
  }

  private cleanupPlayerAnimations(): void {
    this.cancelWeaponAction();
    this.activePlayerOneShot = null;
    this.oneShotSafetyTimer = 0;
    this.activeAnimTimeScale = 1;
    this.restartOneShotAnim = false;
    this.playerIdleTween?.stop();
    this.playerIdleTween = undefined;
    if (this.playerBaseSprite) {
      this.playerBaseSprite.off(
        Phaser.Animations.Events.ANIMATION_COMPLETE,
        this.handlePlayerAnimComplete,
        this
      );
    }
  }

  private handlePlayerAnimComplete(anim: Phaser.Animations.Animation): void {
    if (this.activePlayerOneShot && anim.key === this.activePlayerOneShot) {
      this.activePlayerOneShot = null;
      this.oneShotSafetyTimer = 0;
    }
  }

  private triggerPlayerOneShot(
    key: PlayerOneShotAnimKey,
    durationSec?: number
  ): void {
    if (!this.anims.exists(key)) return;
    if (!canOverrideOneShot(this.activePlayerOneShot, key)) return;
    this.activePlayerOneShot = key;
    this.restartOneShotAnim = true;
    let lockSec = durationSec;
    if (lockSec === undefined) {
      const anim = this.anims.get(key);
      lockSec =
        anim && anim.frameRate > 0
          ? anim.frames.length / anim.frameRate + 0.15
          : 0.75;
    }
    this.oneShotSafetyTimer = Math.max(0.1, lockSec);
  }

  private updatePlayerAnimation(
    dt: number,
    moveX: number,
    body: Phaser.Physics.Arcade.Body
  ): void {
    if (!this.playerBaseSprite || !this.playerBaseSprite.scene) return;

    if (this.activePlayerOneShot) {
      this.oneShotSafetyTimer -= dt;
      if (this.oneShotSafetyTimer <= 0) {
        this.activePlayerOneShot = null;
        this.oneShotSafetyTimer = 0;
      }
    }

    const { key, pauseAnimation } = resolvePlayerAnimState({
      activeOneShot: this.activePlayerOneShot,
      isClimbing: this.isClimbing,
      onGround: body.blocked.down,
      moveX,
      velocityX: body.velocity.x,
    });

    if (!this.anims.exists(key)) return;

    const desiredTimeScale =
      this.activePlayerOneShot && key === this.activePlayerOneShot
        ? this.activeAnimTimeScale
        : 1;
    if (this.restartOneShotAnim) {
      this.restartOneShotAnim = false;
      this.playerBaseSprite.anims.stop();
    }
    this.playerBaseSprite.anims.timeScale = desiredTimeScale;

    if (pauseAnimation) {
      if (this.playerBaseSprite.anims.currentAnim?.key !== key) {
        this.playerBaseSprite.play(key, true);
      }
      this.playerBaseSprite.anims.pause();
    } else {
      if (this.playerBaseSprite.anims.isPaused) {
        this.playerBaseSprite.anims.resume();
      }
      this.playerBaseSprite.play(key, true);
    }
  }

  private updateNpcs(dt: number): void {
    const inputLocked = sharedInput.isInputLocked();
    if (!inputLocked) {
      this.activeInteractingNpcId = null;
    }

    for (const npc of this.liveNpcs) {
      const isInteracting =
        this.activeInteractingNpcId === npc.id && inputLocked;
      const step = stepNpcRoam(npc.roam, {
        dt,
        playerX: this.player.x,
        playerY: this.player.y,
        isInteracting,
      });

      if (npc.sprite) {
        npc.sprite.x = step.x;
        npc.sprite.setFlipX(step.flipX);
        if (this.anims.exists(step.animKey)) {
          npc.sprite.play(step.animKey, true);
        }
      } else if (npc.fallbackRect && npc.fallbackHead) {
        npc.fallbackRect.x = step.x;
        npc.fallbackHead.x = step.x;
      }

      npc.nameplate.x = step.x;
      npc.marker.x = step.x;
    }
  }

  public setNpcInteractHandler(handler: (npcId: string) => void): void {
    this.npcInteractHandler = handler;
  }

  private refreshNpcMarkers(): void {
    const char = this.store.getActiveCharacter();
    for (const [npcId, marker] of this.npcMarkers.entries()) {
      const turnIns = getTurnInQuestsForNpc(char, npcId);
      const available = getAvailableQuestsForNpc(char, npcId);
      if (turnIns.length > 0) {
        marker.setText('?').setColor('#fde047').setVisible(true);
      } else if (available.length > 0) {
        marker.setText('!').setColor('#fde047').setVisible(true);
      } else {
        marker.setVisible(false);
      }
    }
  }

  /**
   * World labels are Phaser Text textures. Rasterize them at the device pixel
   * ratio so they stay sharp on high-density screens instead of being stretched.
   */
  private addWorldText(
    x: number,
    y: number,
    content: string,
    style: Phaser.Types.GameObjects.Text.TextStyle
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, content, {
      ...style,
      resolution: getRenderPixelRatio(),
    });
  }

  private generateTextures(): void {
    if (this.textures.exists('player_box')) return;

    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(0, 0, 28, 42, 6);
    g.fillStyle(0x1e293b, 1);
    g.fillRect(16, 10, 8, 6);
    g.generateTexture('player_box', 28, 42);
    g.clear();
    g.destroy();
  }

  private generateDropTextures(): void {
    for (const [rarity, color] of Object.entries(DROP_RARITY_COLORS)) {
      const key = `drop_gem_${rarity}`;
      if (this.textures.exists(key)) continue;
      const g = this.add.graphics();
      g.fillStyle(0x0f172a, 0.85);
      g.fillTriangle(10, 0, 22, 11, 10, 22);
      g.fillTriangle(10, 0, -2, 11, 10, 22);
      g.fillStyle(color, 1);
      g.fillTriangle(10, 3, 19, 11, 10, 19);
      g.fillTriangle(10, 3, 1, 11, 10, 19);
      g.fillStyle(0xffffff, 0.85);
      g.fillTriangle(10, 6, 14, 11, 10, 12);
      g.generateTexture(key, 20, 20);
      g.destroy();
    }
  }

  private handleResize(gameSize?: Phaser.Structs.Size): void {
    const dpr = getRenderPixelRatio();
    const cam = this.cameras.main;
    if (cam.zoom !== dpr) cam.setZoom(dpr);
    this.layoutTownBackground(gameSize?.width, gameSize?.height);
    this.layoutMapBackdrop(gameSize?.width, gameSize?.height);
  }

  /**
   * Redraws the sky and ground so they fill the whole visible area, even when
   * the viewport is larger than the map. The play area and the camera bounds
   * stay at the map size; only the drawn backdrop grows.
   */
  private layoutMapBackdrop(
    canvasWidth?: number,
    canvasHeight?: number
  ): void {
    if (!this.currentMap) return;
    const map = this.currentMap;
    const cam = this.cameras.main;
    const zoom = cam.zoom || 1;
    const camW = canvasWidth ?? cam.width;
    const camH = canvasHeight ?? cam.height;
    const viewW = camW / zoom;
    const viewH = camH / zoom;
    // With camera bounds on the map, extra viewport space shows past the map
    // right and bottom edges. Extend all sides by a small shake margin.
    const left = MAP_EDGE_BACKDROP_MARGIN_PX;
    const top = MAP_EDGE_BACKDROP_MARGIN_PX;
    const right = Math.max(0, viewW - map.width) + MAP_EDGE_BACKDROP_MARGIN_PX;
    const bottom =
      Math.max(0, viewH - map.height) + MAP_EDGE_BACKDROP_MARGIN_PX;
    this.drawMapSky(left, top, right, bottom);
    this.drawMapGround(left, top, right, bottom);
  }

  private drawMapSky(
    left: number,
    top: number,
    right: number,
    bottom: number
  ): void {
    const bg = this.backdropGfx;
    if (!bg || !bg.scene) return;
    const map = this.currentMap;
    const fullW = map.width + left + right;
    const topCol = Phaser.Display.Color.HexStringToColor(map.skyTopHex).color;
    const botCol = Phaser.Display.Color.HexStringToColor(map.skyBottomHex).color;

    bg.clear();
    // Keep the vertical gradient over the map height so in-map colors match.
    bg.fillGradientStyle(topCol, topCol, botCol, botCol, 1);
    bg.fillRect(-left, 0, fullW, map.height);
    bg.fillStyle(topCol, 1);
    bg.fillRect(-left, -top, fullW, top);
    bg.fillStyle(botCol, 1);
    bg.fillRect(-left, map.height, fullW, bottom);

    // Distant silhouettes repeat at the same 260px step past the map edges.
    bg.fillStyle(0x0f172a, 0.25);
    const startX = -Math.ceil(left / 260) * 260;
    for (let x = startX; x < map.width + right; x += 260) {
      bg.fillTriangle(
        x,
        map.height,
        x + 140,
        map.height - 220,
        x + 300,
        map.height
      );
    }
  }

  private drawMapGround(
    left: number,
    _top: number,
    right: number,
    bottom: number
  ): void {
    const g = this.groundGfx;
    const p = this.groundPlatform;
    if (!g || !g.scene || !p) return;
    const map = this.currentMap;
    const isTown = map.id === 'town_maple_grove';
    const x0 = p.x - left;
    const x1 = p.x + p.width + right;
    const y0 = p.y;
    const y1 = map.height + bottom;
    const w = x1 - x0;
    const h = y1 - y0;
    const seamStartX = p.x + 48 - Math.ceil(left / 64) * 64;

    g.clear();
    if (isTown) {
      const grassHeight = Math.min(16, h);
      g.fillStyle(0x4d3f33, 1);
      g.fillRect(x0, y0, w, h);
      g.fillStyle(0x6e8b4a, 1);
      g.fillRect(x0, y0, w, grassHeight);
      g.fillStyle(0x231f1a, 1);
      g.fillRect(x0, y0, w, 2);
      if (h > grassHeight + 2) {
        g.fillStyle(0x3a2f26, 0.75);
        g.fillRect(x0, y0 + grassHeight, w, 3);
        g.lineStyle(1, 0x382d24, 0.45);
        for (let sx = seamStartX; sx < x1; sx += 64) {
          g.lineBetween(sx, y0 + grassHeight + 3, sx, y1);
        }
        for (let sy = y0 + grassHeight + 28; sy < y1; sy += 28) {
          g.lineBetween(x0, sy, x1, sy);
        }
      }
    } else {
      g.fillStyle(0x334155, 1);
      g.fillRect(x0, y0, w, h);
      g.fillStyle(0x475569, 1);
      g.fillRect(x0, y0, w, 4);
      if (h > 24) {
        g.fillStyle(0x1e293b, 0.55);
        g.fillRect(x0, y0 + 22, w, y1 - (y0 + 22));
        g.lineStyle(1, 0x475569, 0.25);
        for (let sx = seamStartX; sx < x1; sx += 64) {
          g.lineBetween(sx, y0 + 22, sx, y1);
        }
      }
    }
  }

  private layoutTownBackground(canvasWidth?: number, canvasHeight?: number): void {
    if (!this.townBgTile || !this.townBgTile.scene) return;
    const zoom = this.cameras.main.zoom || 1;
    const camW = canvasWidth ?? this.cameras.main.width;
    const camH = canvasHeight ?? this.cameras.main.height;
    const viewW = camW / zoom;
    const viewH = camH / zoom;
    const src = this.textures
      .get('maple_grove_bg')
      .getSourceImage() as HTMLImageElement;
    const texH = src?.height || 270;
    const tileScale = Math.max(0.5, viewH / texH);

    this.townBgTile.setOrigin(0.5, 0.5);
    this.townBgTile.setPosition(camW / 2, camH / 2);
    this.townBgTile.setSize(viewW, viewH);
    this.townBgTile.setTileScale(tileScale, tileScale);
  }

  private getSpriteBottomPadding(
    key: string,
    frameRect?: { x: number; y: number; w: number; h: number } | null
  ): number {
    const cacheKey = frameRect
      ? `${key}:${frameRect.x},${frameRect.y},${frameRect.w},${frameRect.h}`
      : key;
    const cached = this.spriteBottomPadCache.get(cacheKey);
    if (cached !== undefined) return cached;
    if (!this.textures.exists(key) || typeof document === 'undefined') {
      return 0;
    }

    const src = this.textures.get(key).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | undefined;
    if (!src || !src.width || !src.height) return 0;

    const sx = frameRect ? frameRect.x : 0;
    const sy = frameRect ? frameRect.y : 0;
    const sw = frameRect ? frameRect.w : src.width;
    const sh = frameRect ? frameRect.h : src.height;
    if (sw <= 0 || sh <= 0) return 0;

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;

    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    const { data, width, height } = ctx.getImageData(0, 0, sw, sh);
    let maxY = height - 1;
    let found = false;
    for (let y = height - 1; y >= 0 && !found; y--) {
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (data[rowOffset + x * 4 + 3] > 0) {
          maxY = y;
          found = true;
          break;
        }
      }
    }

    const pad = found ? height - 1 - maxY : 0;
    this.spriteBottomPadCache.set(cacheKey, pad);
    return pad;
  }

  public loadMap(mapId: string, spawnX?: number, spawnY?: number): void {
    this.resetMobilityState();
    this.cleanupPlayerAnimations();
    this.clearGroundDrops();
    this.children.removeAll(true);
    this.townBgTile = undefined;
    this.backdropGfx = undefined;
    this.groundGfx = undefined;
    this.groundPlatform = undefined;
    this.monsters = [];
    this.liveNpcs = [];
    this.activeInteractingNpcId = null;
    this.npcMarkers.clear();
    this.isClimbing = false;

    const map = MAP_DEFINITIONS[mapId] ?? MAP_DEFINITIONS.m1_training_meadow;
    this.currentMap = map;

    const active = this.store.getActiveCharacter();
    active.currentMapId = map.id;

    this.physics.world.setBounds(0, 0, map.width, map.height);
    this.cameras.main.setBounds(0, 0, map.width, map.height);

    // Sky / Town Backdrop
    if (map.id === 'town_maple_grove' && this.textures.exists('maple_grove_bg')) {
      this.townBgTile = this.add
        .tileSprite(0, 0, map.width, map.height, 'maple_grove_bg')
        .setOrigin(0.5, 0.5)
        .setScrollFactor(0, 0)
        .setDepth(-10);
      this.layoutTownBackground();
    } else {
      this.backdropGfx = this.add.graphics().setDepth(-10);
    }

    // Platforms
    this.platforms = this.physics.add.staticGroup();
    const isTown = map.id === 'town_maple_grove';
    for (const p of map.platforms) {
      const platHeight = p.oneWay ? 20 : Math.max(20, map.height - p.y);
      const platColor = p.oneWay ? 0x92400e : isTown ? 0x4d3f33 : 0x334155;
      const rect = this.add.rectangle(
        p.x + p.width / 2,
        p.y + platHeight / 2,
        p.width,
        platHeight,
        platColor
      );

      if (p.oneWay) {
        this.add.rectangle(p.x + p.width / 2, p.y + 2, p.width, 4, 0xd97706);
      } else {
        // Ground visuals are drawn by drawMapGround() so they can extend past
        // the map edges when the viewport is bigger than the map.
        rect.setVisible(false);
        this.groundPlatform = p;
        this.groundGfx = this.add.graphics().setDepth(-5);
      }

      this.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(p.width, platHeight);
      rect.setData('oneWay', p.oneWay);
      this.platforms.add(rect);
    }

    this.layoutMapBackdrop();

    // Ladders
    for (const l of map.ladders) {
      const height = l.bottomY - l.topY;
      this.add.rectangle(l.x - 8, l.topY + height / 2, 4, height, 0xb45309);
      this.add.rectangle(l.x + 8, l.topY + height / 2, 4, height, 0xb45309);
      for (let ry = l.topY + 12; ry < l.bottomY; ry += 18) {
        this.add.rectangle(l.x, ry, 18, 3, 0xf59e0b);
      }
    }

    // Town Safe-Zone Landmarks & Resource Nodes
    if (map.isSafeZone) {
      for (let lx = 180; lx < map.width - 120; lx += 320) {
        this.add.rectangle(lx, 608, 6, 64, 0x475569);
        this.add.circle(lx, 574, 10, 0xfef08a, 0.85);
      }
      this.addWorldText(map.width / 2, 48, 'SAFE ZONE — No Combat', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#86efac',
        backgroundColor: '#0f172a99',
        padding: { x: 8, y: 4 },
      }).setOrigin(0.5);
    }

    for (const node of map.resourceNodes) {
      const nodeColor = node.type === 'mining' ? 0x94a3b8 : 0x4ade80;
      this.add.circle(node.x, node.y, 12, nodeColor, 0.9);
      this.addWorldText(node.x, node.y - 20, node.label, {
        fontSize: '11px',
        color: '#cbd5e1',
        backgroundColor: '#0f172ab3',
        padding: { x: 3, y: 1 },
      }).setOrigin(0.5);
    }

    // Town NPCs
    for (const npc of map.npcs ?? []) {
      const groundPlat = map.platforms.find(
        (p) => npc.x >= p.x && npc.x <= p.x + p.width && p.y >= npc.y
      );
      const groundY = groundPlat ? groundPlat.y : npc.y + 35;
      const npcSpec = getNpcSheetSpec(npc.id);
      const npcMeta = this.npcSheetMeta.get(npc.id);

      let npcSprite: Phaser.GameObjects.Sprite | undefined;
      let fallbackRect: Phaser.GameObjects.Rectangle | undefined;
      let fallbackHead: Phaser.GameObjects.Arc | undefined;

      if (npcMeta && this.textures.exists(npcMeta.textureKey)) {
        const bottomPad = this.getSpriteBottomPadding(
          npcMeta.textureKey,
          npcMeta.firstFrameRect
        );
        npcSprite = this.add
          .sprite(npc.x, groundY + bottomPad, npcMeta.textureKey, '0')
          .setOrigin(npcMeta.pivot.x, npcMeta.pivot.y)
          .setScale(npcMeta.scale)
          .setDepth(5);
        const idleKey = `${npcMeta.animPrefix}_idle`;
        if (this.anims.exists(idleKey)) {
          npcSprite.play(idleKey);
        }
      } else {
        fallbackRect = this.add
          .rectangle(npc.x, npc.y, 24, 38, 0x38bdf8, 0.9)
          .setDepth(5);
        fallbackHead = this.add
          .circle(npc.x, npc.y - 24, 8, 0xfde68a)
          .setDepth(5);
      }

      const nameplate = this.addWorldText(
        npc.x,
        groundY - 76,
        `${npc.name}\n[${npc.role}] (E)`,
        {
          fontSize: '11px',
          align: 'center',
          color: '#e0f2fe',
          backgroundColor: '#0f172ab3',
          padding: { x: 4, y: 2 },
        }
      )
        .setOrigin(0.5)
        .setDepth(6);

      const marker = this.addWorldText(npc.x, groundY - 102, '', {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#0f172a',
        strokeThickness: 3,
      })
        .setOrigin(0.5)
        .setDepth(7)
        .setVisible(false);
      this.npcMarkers.set(npc.id, marker);

      const platMinX = groundPlat ? groundPlat.x : 0;
      const platMaxX = groundPlat ? groundPlat.x + groundPlat.width : map.width;
      const bounds = computeRoamBounds(npc.x, 55, platMinX, platMaxX, 20);
      const animPrefix = npcMeta?.animPrefix ?? npcSpec?.animPrefix ?? npc.id;
      const canWalk = Boolean(
        npcSprite && this.anims.exists(`${animPrefix}_walk`)
      );

      this.liveNpcs.push({
        id: npc.id,
        sprite: npcSprite,
        fallbackRect,
        fallbackHead,
        nameplate,
        marker,
        roam: createNpcRoamState({
          npcId: npc.id,
          animPrefix,
          homeX: npc.x,
          y: groundY,
          minX: bounds.minX,
          maxX: bounds.maxX,
          roamRadius: 55,
          moveSpeed: 28,
          canWalk,
          defaultFacing: npcSpec?.defaultFacing ?? 1,
        }),
      });
    }
    this.refreshNpcMarkers();

    // Tutorial Signposts
    for (const hint of map.tutorialHints ?? []) {
      this.add.rectangle(hint.x, hint.y + 18, 6, 36, 0x78350f).setDepth(2);
      this.add.rectangle(hint.x, hint.y, 28, 18, 0xb45309).setDepth(2);
      this.addWorldText(hint.x, hint.y - 30, `${hint.title}\n${hint.body}`, {
        fontSize: '11px',
        align: 'center',
        color: '#fef3c7',
        backgroundColor: '#0f172acc',
        padding: { x: 6, y: 4 },
        stroke: '#0f172a',
        strokeThickness: 2,
      })
        .setOrigin(0.5)
        .setDepth(4);
    }

    // Portals
    for (const portal of map.portals) {
      const outer = this.add.ellipse(portal.x, portal.y, 44, 68, 0x38bdf8, 0.28);
      outer.setStrokeStyle(3, 0x7dd3fc, 0.9);
      this.add.ellipse(portal.x, portal.y, 24, 44, 0xe0f2fe, 0.55);
      this.tweens.add({
        targets: outer,
        scaleX: 1.08,
        scaleY: 1.06,
        alpha: 0.45,
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
      this.addWorldText(portal.x, portal.y - 50, `${portal.label}\n[E or ↑]`, {
        fontSize: '11px',
        align: 'center',
        fontStyle: 'bold',
        color: '#bae6fd',
        backgroundColor: '#0f172ab3',
        padding: { x: 4, y: 2 },
      })
        .setOrigin(0.5)
        .setDepth(6);
    }

    // Player (Container-based paper-doll rig with preserved 28x42 Arcade physics body)
    const startX = spawnX ?? map.defaultSpawn.x;
    const startY = spawnY ?? map.defaultSpawn.y;
    this.player = this.add.container(startX, startY);
    this.player.setDepth(10);
    this.physics.add.existing(this.player);

    const playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    playerBody.setSize(28, 42);
    playerBody.setOffset(-14, -21);
    playerBody.setCollideWorldBounds(true);

    // Visual rig anchored at the feet (body bottom = container.y + 21)
    const hasPlayerSheet =
      this.playerSheetMeta !== null &&
      this.textures.exists(this.playerSheetMeta.textureKey);
    const playerKey = hasPlayerSheet
      ? this.playerSheetMeta!.textureKey
      : 'player_box';
    const playerPivot = this.playerSheetMeta?.pivot ?? { x: 0.5, y: 1 };
    const playerScale = this.playerSheetMeta?.scale ?? 1;
    const playerBottomPad = this.getSpriteBottomPadding(
      playerKey,
      this.playerSheetMeta?.firstFrameRect
    );
    this.playerRig = this.add.container(0, 21);
    this.playerBaseSprite = this.add
      .sprite(0, playerBottomPad, playerKey, hasPlayerSheet ? '0' : undefined)
      .setOrigin(playerPivot.x, playerPivot.y)
      .setScale(playerScale);
    this.playerBaseSprite.on(
      Phaser.Animations.Events.ANIMATION_COMPLETE,
      this.handlePlayerAnimComplete,
      this
    );
    this.playerRig.add(this.playerBaseSprite);
    if (hasPlayerSheet && this.anims.exists('player_idle')) {
      this.playerBaseSprite.play('player_idle', true);
    }

    // Paper-doll layers. Anchors and offsets live in equipmentVisuals.ts.
    // playerRig.scaleX mirrors for left-facing, so children stay unflipped
    // with their right-facing angles; no double-flip is applied.
    const makeEquipmentLayer = (depthOffset: number) => {
      const layer = this.add.image(0, 0, '__DEFAULT');
      layer.setVisible(false);
      layer.setFlipX(false);
      layer.setDepth(depthOffset);
      return layer;
    };
    this.equipmentLayers = {
      hat: makeEquipmentLayer(DEFAULT_EQUIPMENT_ANCHORS.hat.depthOffset),
      weapon: makeEquipmentLayer(DEFAULT_EQUIPMENT_ANCHORS.weapon.depthOffset),
      gloves: makeEquipmentLayer(DEFAULT_EQUIPMENT_ANCHORS.gloves.depthOffset),
      offhand: makeEquipmentLayer(DEFAULT_EQUIPMENT_ANCHORS.offhand.depthOffset),
    };
    for (const slot of EQUIP_ANCHOR_SLOTS) {
      this.playerRig.add(this.equipmentLayers[slot]);
    }
    this.equipmentDebugGraphics = this.add.graphics();
    this.equipmentDebugGraphics.setDepth(100);
    this.playerRig.add(this.equipmentDebugGraphics);

    this.player.add(this.playerRig);
    this.playerRig.setScale(this.facing < 0 ? -1 : 1, 1);

    this.playerBaseY = playerBottomPad;
    this.playerBobOffset = 0;
    this.playerBaseSprite.y = this.playerBaseY;
    this.playerIdleTween?.stop();
    if (!hasPlayerSheet) {
      this.playerIdleTween = this.tweens.add({
        targets: this,
        playerBobOffset: 1.5,
        duration: 650,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
        onUpdate: () => this.applyIdleBob(),
      });
    }

    this.syncEquipmentVisuals();

    this.physics.add.collider(
      this.player,
      this.platforms,
      undefined,
      (_playerObj, platObj) => {
        if (this.isClimbing) return false;
        const oneWay = (platObj as Phaser.GameObjects.GameObject).getData('oneWay');
        if (!oneWay) return true;
        if (this.dropThroughTimer > 0) return false;
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        const platBody = (platObj as Phaser.GameObjects.Rectangle)
          .body as Phaser.Physics.Arcade.StaticBody;
        return pBody.velocity.y >= 0 && pBody.bottom <= platBody.top + 10;
      }
    );

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

    // Monsters
    map.spawns.forEach((sp, idx) => {
      const def = MONSTER_DEFINITIONS[sp.monsterId];
      if (!def) return;
      this.spawnMonster(`mob_${idx}`, def, sp.x, sp.y, sp.patrolRadius);
    });
  }

  private applyIdleBob(): void {
    if (!this.playerBaseSprite || !this.equipmentLayers) return;
    this.playerBaseSprite.y = this.playerBaseY - this.playerBobOffset;
    this.syncEquipmentLayerPoses();
  }

  /**
   * Resolves the current body attachment points in rig-local pixels. Sheet
   * anchors are stored in frame-local pixels; convert them with the sheet
   * pivot, frame size, scale, and the sprite's bottom padding. Missing anchors
   * fall back to DEFAULT_ATTACH_POINTS. playerRig.scaleX mirrors the rig for
   * left-facing, so points stay right-facing and are never negated here.
   */
  private getCurrentAttachPoints(): Record<EquipAttachKey, EquipAttachPoint> {
    const points: Record<EquipAttachKey, EquipAttachPoint> = {
      head: { ...DEFAULT_ATTACH_POINTS.head },
      handRight: { ...DEFAULT_ATTACH_POINTS.handRight },
      handLeft: { ...DEFAULT_ATTACH_POINTS.handLeft },
    };
    const meta = this.playerSheetMeta;
    if (!meta || !this.playerBaseSprite || !this.playerBaseSprite.scene) {
      return points;
    }
    const frameKey = this.playerBaseSprite.frame?.name;
    const frameAnchors = frameKey ? meta.frameAnchors[frameKey] : undefined;
    if (!frameAnchors) return points;

    const spriteX = this.playerBaseSprite.x;
    for (const key of Object.keys(points) as EquipAttachKey[]) {
      const raw = frameAnchors[key];
      if (!raw) continue;
      points[key] = resolveFrameAnchorLocal(
        raw,
        meta,
        spriteX,
        this.playerBaseY
      );
    }
    return points;
  }

  /** Places every equipment layer on its slot attachment point for this frame. */
  private syncEquipmentLayerPoses(): void {
    if (!this.equipmentLayers || !this.store) return;
    const points = this.getCurrentAttachPoints();
    for (const slot of EQUIP_ANCHOR_SLOTS) {
      const layer = this.equipmentLayers[slot];
      if (!layer || !layer.scene) continue;
      const anchor = this.equipmentAnchors[slot] ?? DEFAULT_EQUIPMENT_ANCHORS[slot];
      const point = points[SLOT_ATTACH_KEY[slot]];
      let x = point.x + anchor.offsetX;
      const y = point.y + anchor.offsetY - this.playerBobOffset;
      let angle = anchor.angle;
      if (slot === 'weapon' && this.weaponSwinging) {
        x += this.weaponSwingOffset.x;
        angle += this.weaponSwingOffset.angle;
      }
      layer.setPosition(x, y);
      layer.setAngle(angle);
    }
  }

  private syncEquipmentVisuals(): void {
    if (!this.playerRig || !this.equipmentLayers || !this.store) return;
    const char = this.store.getActiveCharacter();
    const activeVisuals: Partial<Record<EquipAnchorSlot, EquipmentVisualEntry>> = {};
    for (const item of Object.values(char.equipment)) {
      if (!item) continue;
      const def = ITEM_DEFINITIONS[item.defId];
      const visual = resolveEquipmentVisual(item.defId, def?.visualKey);
      if (visual) {
        activeVisuals[visual.slot] = visual;
      }
    }

    for (const slot of EQUIP_ANCHOR_SLOTS) {
      const layer = this.equipmentLayers[slot];
      const visual = activeVisuals[slot];
      const fallback = DEFAULT_EQUIPMENT_ANCHORS[slot];
      const hasVisual = Boolean(
        visual && this.textures.exists(visual.textureKey)
      );
      // Store the item's anchor relative to the slot attachment point.
      // Layer position/angle are applied by syncEquipmentLayerPoses().
      this.equipmentAnchors[slot] = hasVisual && visual ? visual : fallback;
      if (hasVisual && visual) {
        this.textures
          .get(visual.textureKey)
          .setFilter(Phaser.Textures.FilterMode.NEAREST);
        layer.setTexture(visual.textureKey);
        layer.setOrigin(visual.originX, visual.originY);
        layer.setFlipX(false);
        layer.setScale(visual.scaleX, visual.scaleY);
        layer.setDepth(visual.depthOffset);
        layer.setVisible(true);
      } else {
        layer.setVisible(false);
        layer.setTexture('__DEFAULT');
        layer.setOrigin(fallback.originX, fallback.originY);
        layer.setFlipX(false);
        layer.setScale(fallback.scaleX, fallback.scaleY);
        layer.setDepth(fallback.depthOffset);
      }
    }

    // Containers draw children in list order, not by depth, so sort once per sync.
    this.playerRig.sort('depth');
    this.drawEquipmentDebug(activeVisuals);
    this.syncEquipmentLayerPoses();
  }

  private drawEquipmentDebug(
    activeVisuals: Partial<Record<EquipAnchorSlot, EquipmentVisualEntry>>
  ): void {
    const g = this.equipmentDebugGraphics;
    if (!g) return;
    g.clear();
    if (!this.equipmentDebug) return;
    g.lineStyle(1, 0xff2bd6, 1);
    for (const slot of EQUIP_ANCHOR_SLOTS) {
      if (!activeVisuals[slot]) continue;
      const layer = this.equipmentLayers[slot];
      if (!layer || !layer.visible) continue;
      // Layer position is the live attachment point (anchor + item offset).
      const x = layer.x;
      const y = layer.y;
      g.lineBetween(x - 5, y, x + 5, y);
      g.lineBetween(x, y - 5, x, y + 5);
      g.strokeCircle(x, y, 2.5);
    }
  }

  private spawnMonster(
    id: string,
    def: MonsterDef,
    x: number,
    y: number,
    patrolRadius: number
  ): void {
    const sheetId = def.sheetId ?? def.id;
    const mobSpec = getMobSheetSpec(sheetId);
    const mobMeta = this.mobSheetMeta.get(sheetId);
    const hasSheet = Boolean(mobMeta && this.textures.exists(mobMeta.textureKey));
    const texKey = hasSheet ? mobMeta!.textureKey : `mob_${def.id}`;
    if (!hasSheet && !this.textures.exists(texKey)) {
      const g = this.add.graphics();
      const col = Phaser.Display.Color.HexStringToColor(def.colorHex).color;
      g.fillStyle(col, 1);
      g.fillRoundedRect(0, 0, def.width, def.height, 8);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(def.width * 0.3, def.height * 0.35, 3);
      g.fillCircle(def.width * 0.7, def.height * 0.35, 3);
      g.generateTexture(texKey, def.width, def.height);
      g.destroy();
    }

    const baseScale = (mobMeta?.scale ?? 1) * (def.displayScale ?? 1);
    const visualHeight = (mobMeta?.frameHeight ?? def.height) * baseScale;
    const sprite = this.physics.add.sprite(
      x,
      y,
      texKey,
      hasSheet ? '0' : undefined
    );
    if (hasSheet && mobMeta) {
      // Pin the pivot to the lowest visible art row, not the frame bottom.
      // That removes the visual gap without moving sprite.y below the ground,
      // so the minimap marker and skill origin stay on the floor line.
      const bottomPad = this.getSpriteBottomPadding(
        texKey,
        mobMeta.firstFrameRect
      );
      const feetLocalY = Math.max(1, mobMeta.frameHeight - bottomPad);
      const originX = mobMeta.pivot.x;
      const originY =
        mobMeta.pivot.y === 1
          ? feetLocalY / mobMeta.frameHeight
          : mobMeta.pivot.y;
      sprite.setOrigin(originX, originY);
      sprite.setScale(baseScale);
      // Keep the physics body at the def footprint (feet only), not the scaled
      // visual size. A 5x visual body would overlap upper platforms and float.
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      const localW = def.width / baseScale;
      const localH = def.height / baseScale;
      body.setSize(localW, localH, false);
      body.setOffset(
        (mobMeta.frameWidth - localW) * originX,
        feetLocalY - localH
      );
      if (def.elite) {
        // Subtle elite tint; bottom-center pivot keeps the feet grounded.
        sprite.setTint(0xd9f99d);
      }
      const animPrefix = mobSpec?.animPrefix ?? mobMeta.animPrefix;
      const idleKey = buildAnimationKey(animPrefix, getMobAnimSet(sheetId).idle);
      if (this.anims.exists(idleKey)) {
        sprite.play(idleKey);
      }
    }
    sprite.setCollideWorldBounds(true);
    this.physics.add.collider(sprite, this.platforms);

    const hpBarBg = this.add.rectangle(x, y - visualHeight - 10, 40, 5, 0x0f172a);
    const hpBarFill = this.add.rectangle(x, y - visualHeight - 10, 40, 5, 0xef4444);
    const label = this.addWorldText(
      x,
      y - visualHeight - 22,
      def.elite ? `\u2605 Lv.${def.level} ${def.name}` : `Lv.${def.level} ${def.name}`,
      {
        fontSize: '11px',
        color: def.elite ? '#fde047' : '#e2e8f0',
        backgroundColor: def.elite ? '#3f2d0a99' : '#0f172aa6',
        padding: { x: 4, y: 1 },
      }
    ).setOrigin(0.5);

    const role =
      def.id === 'stone_boar' || Boolean(def.isBoss) || Boolean(def.isMiniboss)
        ? 'telegraph'
        : 'rusher';

    this.monsters.push({
      id,
      def,
      sprite,
      hpBarBg,
      hpBarFill,
      label,
      hp: def.maxHp,
      spawnX: x,
      spawnY: y,
      patrolRadius,
      ai: createEnemyAiRuntime(role, 1),
      sheetId,
      baseScale,
      visualHeight,
      sporePuffHit: false,
      stunTimer: 0,
      slowTimer: 0,
      slowPercent: 0,
      animLockTimer: 0,
      dead: false,
      respawnTimer: 0,
    });
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    if (this.townBgTile) {
      this.townBgTile.tilePositionX =
        (this.cameras.main.scrollX * 0.2) / (this.townBgTile.tileScaleX || 1);
    }
    const char = this.store.getActiveCharacter();
    const stats = computeCharacterStats(char);
    const body = this.player.body as Phaser.Physics.Arcade.Body;

    if (this.dropThroughTimer > 0) this.dropThroughTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.guardTimerSec > 0) {
      this.guardTimerSec = Math.max(0, this.guardTimerSec - dt);
      if (this.guardTimerSec <= 0) {
        this.guardDamageReduction = 0;
        this.spawnFloatingText(
          this.player.x,
          this.player.y - 46,
          'Iron Guard ended',
          '#fde68a'
        );
      }
    }
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    if (this.dashTimerSec > 0) {
      this.dashTimerSec = Math.max(0, this.dashTimerSec - dt);
    }
    if (this.backflipTimerSec > 0) {
      this.backflipTimerSec = Math.max(0, this.backflipTimerSec - dt);
    }

    if (body.blocked.down) {
      this.coyoteTimer = 0.1;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    // Passive HP/MP regen (stats.hpRegen and stats.mpRegen per second)
    this.mpRegenTimer += dt;
    if (this.mpRegenTimer >= 1.0) {
      this.mpRegenTimer = 0;
      const next = applyRegenTick(
        char.hp,
        stats.maxHp,
        char.mp,
        stats.maxMp,
        stats.hpRegen ?? 0,
        getPassiveMpRegen(stats)
      );
      char.hp = next.hp;
      char.mp = next.mp;
      this.store.notify();
    }

    // Input & Ladders
    const moveX = sharedInput.getMoveX();
    const upHeld = sharedInput.isUpHeld();
    const downHeld = sharedInput.isDownHeld();
    const interactPressed = sharedInput.consumeInteractPressed();
    if (sharedInput.consumeJumpPressed()) {
      this.jumpBufferTimer = 0.12; // 120ms jump input buffer
    }

    // Queue manual hotbar slots (keys 1-8)
    for (let i = 0; i < 8; i++) {
      if (sharedInput.consumeHotbarPressed(i)) {
        this.activateHotbarSlot(i);
      }
    }

    const overlappingLadder = this.currentMap.ladders.find(
      (l) =>
        Math.abs(this.player.x - l.x) < 20 &&
        this.player.y >= l.topY - 12 &&
        this.player.y <= l.bottomY + 10
    );

    // Check Portal & NPC interaction
    if (this.portalCooldown <= 0 && !this.isClimbing) {
      const overlappingPortal = this.currentMap.portals.find(
        (p) =>
          Math.abs(this.player.x - p.x) < 34 &&
          Math.abs(this.player.y - p.y) < 48
      );
      if (overlappingPortal && (interactPressed || (upHeld && !overlappingLadder))) {
        const previousMapId = this.currentMap.id;
        this.portalCooldown = 0.6;
        if (
          previousMapId === 'm1_training_meadow' &&
          overlappingPortal.targetMapId === 'town_maple_grove'
        ) {
          resetFromTutorial(char);
        }
        this.loadMap(
          overlappingPortal.targetMapId,
          overlappingPortal.targetX,
          overlappingPortal.targetY
        );
        if (
          previousMapId === 'm1_training_meadow' &&
          overlappingPortal.targetMapId === 'town_maple_grove'
        ) {
          this.spawnFloatingText(
            this.player.x,
            this.player.y - 46,
            'Welcome to Maple Grove! Reset to Lv. 1',
            '#fde047'
          );
        }
        this.store.notify();
        return;
      }
    }

    if (interactPressed && this.currentMap.npcs?.length) {
      const nearLiveNpc = this.liveNpcs.find(
        (n) =>
          Math.abs(this.player.x - n.roam.x) < 48 &&
          Math.abs(this.player.y - n.roam.y) < 48
      );
      const nearNpc = nearLiveNpc
        ? this.currentMap.npcs.find((n) => n.id === nearLiveNpc.id)
        : undefined;
      if (nearNpc && nearLiveNpc) {
        const npcX = nearLiveNpc.roam.x;
        const npcY = nearLiveNpc.roam.y;
        const questUpdates = recordNpcTalk(char, nearNpc.id);
        if (questUpdates.length > 0) {
          this.spawnFloatingText(npcX, npcY - 82, 'Quest Updated!', '#fde047');
        }
        this.store.notify();
        if (MODAL_NPC_IDS.has(nearNpc.id) && this.npcInteractHandler) {
          this.activeInteractingNpcId = nearNpc.id;
          this.npcInteractHandler(nearNpc.id);
        } else {
          this.spawnFloatingText(npcX, npcY - 62, nearNpc.dialogue, '#bae6fd');
        }
      }
    }

    if (overlappingLadder && (upHeld || downHeld)) {
      this.isClimbing = true;
      this.player.x = overlappingLadder.x;
    } else if (!overlappingLadder) {
      this.isClimbing = false;
    }

    // Update Combat State Machine
    const targetables = this.monsters.map((m) => ({
      id: m.id,
      x: m.sprite.x,
      y: m.sprite.y,
      dead: m.dead,
    }));

    const events = this.combatFsm.update({
      dt,
      moveX,
      onGround: body.blocked.down,
      isClimbing: this.isClimbing,
      attackRange: stats.attackRange,
      attackSpeed: stats.attackSpeed,
      cooldownReduction: stats.cooldownReduction,
      currentMp: char.mp,
      enemies: targetables,
      facing: this.facing,
    });

    if (this.dashTimerSec <= 0 && this.backflipTimerSec <= 0) {
      this.facing = events.newFacing;
    }
    this.playerRig.setScale(
      this.facing < 0 ? -1 : 1,
      this.combatFsm.state === 'SkillCast' ? 0.92 : 1.0
    );

    // Handle executed manual skill
    if (events.skillExecuted) {
      char.mp = Math.max(0, char.mp - events.mpSpent);
      this.executeSkillEffect(events.skillExecuted);
      this.store.notify();
    }

    // Handle basic attack active hit frame
    if (events.basicAttackTriggered) {
      const target = this.monsters.find((m) => m.id === events.basicAttackTriggered!.id);
      if (target && !target.dead) {
        this.performBasicAttackHit(target);
      }
    }

    // Try starting automatic basic attack
    if (!this.isClimbing && !this.currentMap.isSafeZone) {
      const attackProfile = getWeaponAttackProfile(
        this.getEquippedWeaponKind(),
        'basic'
      );
      const newDir = this.combatFsm.tryStartBasicAttack(
        this.player.x,
        this.player.y,
        this.facing,
        stats.attackRange,
        stats.attackSpeed,
        targetables,
        {
          windupSec: attackProfile.hitMs / 1000,
          recoverySec: attackProfile.recoveryMs / 1000,
        }
      );
      if (newDir !== null) {
        this.facing = newDir;
        this.playerRig.setScale(this.facing < 0 ? -1 : 1, 1.0);
        this.beginWeaponAttack(attackProfile);
      }
    }

    // Apply Movement & Jumping (dash/backflip timers lock vx & prevent clobbering)
    if (this.dashTimerSec > 0) {
      this.isClimbing = false;
      body.setAllowGravity(false);
      body.setVelocityX(this.dashDir * this.dashSpeed);
      body.setVelocityY(0);
    } else if (this.backflipTimerSec > 0) {
      this.isClimbing = false;
      body.setAllowGravity(true);
      body.setVelocityX(this.backflipDir * this.backflipSpeed);
      if (
        body.blocked.down &&
        body.velocity.y >= 0 &&
        this.backflipTimerSec < 0.3
      ) {
        this.backflipTimerSec = 0;
        this.backflipTween?.stop();
        this.backflipTween = undefined;
        this.playerRig.setAngle(0);
      }
    } else if (this.isClimbing) {
      body.setAllowGravity(false);
      body.setVelocityX(0);
      if (upHeld) body.setVelocityY(-140);
      else if (downHeld) body.setVelocityY(140);
      else body.setVelocityY(0);

      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = 0;
        this.isClimbing = false;
        body.setAllowGravity(true);
        body.setVelocityY(-stats.jumpForce * 0.85);
      }
    } else {
      body.setAllowGravity(true);
      if (this.combatFsm.state !== 'SkillCast' || events.moveSpeedMultiplier === 1.0) {
        body.setVelocityX(moveX * stats.moveSpeed * events.moveSpeedMultiplier);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        if (downHeld && body.blocked.down) {
          this.dropThroughTimer = 0.22;
        } else {
          body.setVelocityY(-stats.jumpForce);
        }
      }
    }

    // Subtle visual animation state feedback on player rig
    const windupScale =
      !this.playerSheetMeta && this.combatFsm.state === 'BasicAttackWindup'
        ? 1.08
        : 1.0;
    const skillSquash =
      !this.playerSheetMeta && this.combatFsm.state === 'SkillCast' ? 0.92 : 1.0;
    this.playerRig.setScale(
      (this.facing < 0 ? -1 : 1) * windupScale,
      skillSquash
    );

    this.updatePlayerAnimation(dt, moveX, body);
    this.syncEquipmentLayerPoses();
    this.updateNpcs(dt);
    this.updateMonsters(dt);
    this.updateGroundDrops(dt);
  }

  private spawnGroundDrop(itemId: string, x: number, groundY: number): void {
    const def = ITEM_DEFINITIONS[itemId];
    if (!def) return;

    while (this.groundDrops.length >= MAX_GROUND_DROPS) {
      const oldest = this.groundDrops.find((d) => !d.collected);
      if (!oldest) return;
      const idx = this.groundDrops.indexOf(oldest);
      if (idx !== -1) this.groundDrops.splice(idx, 1);
      this.destroyGroundDropVisual(oldest);
    }

    const dropX = x + (Math.random() * 36 - 18);
    const textureKey = `drop_gem_${def.rarity}`;
    const key = this.textures.exists(textureKey) ? textureKey : 'drop_gem_common';

    const container = this.add.container(dropX, groundY).setDepth(15);
    const icon = this.add.image(0, -18, key);
    const label = this.addWorldText(0, 16, def.name, {
      fontSize: '9px',
      color: '#e2e8f0',
      backgroundColor: '#0f172a99',
      padding: { x: 3, y: 1 },
    }).setOrigin(0.5);
    container.add([icon, label]);

    const drop: LiveGroundDrop = {
      itemId,
      container,
      icon,
      x: dropX,
      groundY,
      ageSec: 0,
      despawnTimer: DROP_DESPAWN_SEC,
      bobPhase: Math.random() * Math.PI * 2,
      baseIconY: 0,
      settled: false,
      collected: false,
      destroyed: false,
      fullCooldown: 0,
    };

    this.groundDrops.push(drop);

    this.tweens.add({
      targets: icon,
      y: -62,
      duration: DROP_POP_UP_MS,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (drop.destroyed) return;
        this.tweens.add({
          targets: icon,
          y: 0,
          duration: DROP_POP_DOWN_MS,
          ease: 'Bounce.easeOut',
          onComplete: () => {
            if (drop.destroyed) return;
            drop.settled = true;
          },
        });
      },
    });
  }

  private destroyGroundDropVisual(drop: LiveGroundDrop): void {
    if (drop.destroyed) return;
    drop.destroyed = true;
    drop.collected = true;
    this.tweens.killTweensOf(drop.icon);
    this.tweens.killTweensOf(drop.container);
    if (drop.container.scene) {
      drop.container.destroy(true);
    }
  }

  private clearGroundDrops(): void {
    for (const drop of this.groundDrops) {
      this.destroyGroundDropVisual(drop);
    }
    this.groundDrops = [];
  }

  private updateGroundDrops(dt: number): void {
    const char = this.store.getActiveCharacter();

    for (let i = this.groundDrops.length - 1; i >= 0; i--) {
      const drop = this.groundDrops[i];
      if (drop.collected) continue;

      drop.ageSec += dt;
      drop.despawnTimer -= dt;
      if (drop.fullCooldown > 0) drop.fullCooldown -= dt;

      if (drop.despawnTimer <= 0) {
        drop.collected = true;
        this.tweens.killTweensOf(drop.icon);
        this.tweens.killTweensOf(drop.container);
        this.tweens.add({
          targets: drop.container,
          alpha: 0,
          duration: DROP_FADE_MS,
          onComplete: () => {
            const idx = this.groundDrops.indexOf(drop);
            if (idx !== -1) this.groundDrops.splice(idx, 1);
            this.destroyGroundDropVisual(drop);
          },
        });
        continue;
      }

      if (drop.settled) {
        drop.icon.y =
          drop.baseIconY + Math.sin(drop.ageSec * 3 + drop.bobPhase) * 3;
      }

      if (drop.ageSec < DROP_PICKUP_DELAY_SEC) continue;
      if (Math.abs(this.player.x - drop.x) > DROP_PICKUP_HALF_W) continue;
      if (Math.abs(this.player.y - drop.groundY) > DROP_PICKUP_HALF_H) continue;

      const def = ITEM_DEFINITIONS[drop.itemId];
      if (!def) {
        const idx = this.groundDrops.indexOf(drop);
        if (idx !== -1) this.groundDrops.splice(idx, 1);
        this.destroyGroundDropVisual(drop);
        continue;
      }

      const inst = createItemInstance(drop.itemId);
      if (addItemToBag(char, inst)) {
        const idx = this.groundDrops.indexOf(drop);
        if (idx !== -1) this.groundDrops.splice(idx, 1);
        this.destroyGroundDropVisual(drop);
        this.spawnFloatingText(
          drop.x,
          drop.groundY - 22,
          `Loot: ${def.name}`,
          '#c084fc'
        );
        this.store.notify();
      } else if (drop.fullCooldown <= 0) {
        drop.fullCooldown = DROP_FULL_COOLDOWN_SEC;
        this.spawnFloatingText(
          drop.x,
          drop.groundY - 22,
          'Bag Full',
          '#fca5a5'
        );
        this.tweens.killTweensOf(drop.container);
        this.tweens.add({
          targets: drop.container,
          y: drop.groundY - 8,
          duration: 110,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
    }
  }

  private performBasicAttackHit(target: LiveMonster): void {
    const profile = getWeaponAttackProfile(
      this.getEquippedWeaponKind(),
      'basic'
    );
    this.spawnBasicHitVfx(target, profile);
    this.damageMonster(target, 1.0, 35);
  }

  private spawnBasicHitVfx(target: LiveMonster, profile: WeaponAttackTiming): void {
    if (profile.impact === 'projectile') {
      this.spawnProjectileVisual(
        this.player.x,
        this.player.y - 18,
        target.sprite.x,
        target.sprite.y - 12,
        profile.kind
      );
      return;
    }

    if (profile.impact === 'stab') {
      const line = this.add
        .rectangle(
          this.player.x + this.facing * 22,
          this.player.y - 14,
          26,
          3,
          0xfef08a,
          0.9
        )
        .setDepth(20);
      this.tweens.add({
        targets: line,
        x: line.x + this.facing * 10,
        alpha: 0,
        duration: 110,
        ease: 'Quad.easeOut',
        onComplete: () => line.destroy(),
      });
      return;
    }

    const slash = this.add.arc(
      this.player.x + this.facing * 26,
      this.player.y,
      28,
      this.facing > 0 ? -60 : 120,
      this.facing > 0 ? 60 : 240,
      false,
      0xfef08a,
      0.8
    );
    this.time.delayedCall(120, () => {
      if (slash.scene) slash.destroy();
    });
  }

  private spawnProjectileVisual(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    kind: WeaponAttackTiming['kind']
  ): void {
    const color = kind === 'staff' ? 0x7dd3fc : 0xfde68a;
    const shot = this.add
      .rectangle(fromX, fromY, 12, 3, color, 0.95)
      .setDepth(20);
    shot.setAngle(
      Phaser.Math.RadToDeg(Math.atan2(toY - fromY, toX - fromX))
    );
    const dist = Phaser.Math.Distance.Between(fromX, fromY, toX, toY);
    this.tweens.add({
      targets: shot,
      x: toX,
      y: toY,
      alpha: 0,
      duration: Phaser.Math.Clamp(dist * 1.1, 70, 220),
      ease: 'Linear',
      onComplete: () => shot.destroy(),
    });
  }

  public getHotbarSkills(): SkillDefinition[] {
    const char = this.store.getActiveCharacter();
    const classSkills: SkillDefinition[] = getSkillsForClassNode(char.classNodeId)
      .filter(
        (s): s is NonNullable<ReturnType<typeof getActiveSkillById>> =>
          s.kind !== 'passive' && (char.skillRanks[s.id] ?? 0) > 0
      )
      .slice(0, 2);

    if ((char.skillRanks.tutorial_world_ender ?? 0) > 0) {
      classSkills.push(ACTIVE_CLASS_SKILLS.tutorial_world_ender);
    }
    return classSkills;
  }

  public triggerSkillById(skillId: string): void {
    const skill = getActiveSkillById(skillId);
    if (skill) this.combatFsm.queueSkill(skill);
  }

  public activateHotbarSlot(slotIndex: number): ActionResult {
    const char = this.store.getActiveCharacter();
    const hotbar = ensureCharacterHotbar(char);
    const entry = hotbar[slotIndex];
    if (!entry) {
      return { ok: false, reason: 'Hotbar slot is empty.' };
    }
    if (entry.kind === 'skill') {
      const sk = getActiveSkillById(entry.id);
      if (!sk) return { ok: false, reason: 'Unknown skill.' };
      const cd = this.combatFsm.skillCooldowns[sk.id] ?? 0;
      if (cd > 0) {
        return { ok: false, reason: `${sk.name} is on cooldown (${cd.toFixed(1)}s).` };
      }
      if (char.mp < sk.mpCost) {
        return { ok: false, reason: `Not enough MP for ${sk.name} (${sk.mpCost} MP).` };
      }
      const requirement = getSkillRequirementReason(char, sk);
      if (requirement) {
        return { ok: false, reason: `${sk.name} ${requirement.toLowerCase()}.` };
      }
      this.combatFsm.queueSkill(sk);
      return { ok: true };
    }

    const res = consumeHotbarPotion(char, entry.defId);
    if (res.ok) {
      const def = ITEM_DEFINITIONS[entry.defId];
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 36,
        def?.name ?? 'Potion!',
        '#86efac'
      );
      this.store.notify();
    }
    return res;
  }

  private getEquippedWeaponKind(): ReturnType<typeof resolveWeaponKind> {
    const char = this.store.getActiveCharacter();
    return resolveWeaponKind(char.equipment.weapon?.defId);
  }

  private getAnimClipDurationMs(key: string): number {
    const anim = this.anims.get(key);
    if (!anim || anim.frameRate <= 0) return 0;
    return (anim.frames.length / anim.frameRate) * 1000;
  }

  private beginWeaponAttack(profile: WeaponAttackTiming): void {
    this.cancelWeaponAction();
    const clipMs = this.getAnimClipDurationMs(profile.bodyAnimKey);
    this.activeAnimTimeScale = computeAnimTimeScale(clipMs, profile.totalMs);
    this.triggerPlayerOneShot(profile.bodyAnimKey, profile.totalMs / 1000);

    const layer = this.equipmentLayers?.weapon;
    if (!layer || !layer.scene || !layer.visible) return;

    // Tween an offset object, not the layer itself, so the per-frame hand
    // anchor still moves the weapon while it swings.
    const offset = this.weaponSwingOffset;
    offset.angle = profile.fromAngle;
    offset.x = profile.fromX;
    this.weaponSwinging = true;
    this.syncEquipmentLayerPoses();
    this.activeWeaponTween = this.tweens.chain({
      targets: offset,
      tweens: [
        {
          angle: profile.toAngle,
          x: profile.toX,
          duration: profile.hitMs,
          ease: 'Cubic.easeOut',
        },
        {
          angle: 0,
          x: 0,
          duration: profile.recoveryMs,
          ease: 'Sine.easeInOut',
        },
      ],
      onComplete: () => {
        this.activeWeaponTween = undefined;
        this.weaponSwinging = false;
      },
    });
  }

  private cancelWeaponAction(): void {
    if (this.activeWeaponTween) {
      this.activeWeaponTween.stop();
      this.activeWeaponTween = undefined;
    }
    if (this.pendingSkillImpact) {
      this.pendingSkillImpact.remove(false);
      this.pendingSkillImpact = undefined;
    }
    this.weaponSwinging = false;
    this.weaponSwingOffset.x = 0;
    this.weaponSwingOffset.angle = 0;
    this.activeAnimTimeScale = 1;
    this.syncEquipmentLayerPoses();
  }

  private executeSkillEffect(skill: SkillDefinition): void {
    const dashDistancePx = (skill as { dashDistancePx?: number }).dashDistancePx;
    const isBackflip =
      skill.id === 'backflip' || (dashDistancePx ?? 0) < 0;

    if (skill.kind === 'buff') {
      this.cancelWeaponAction();
      this.guardTimerSec = skill.durationSec ?? 4.0;
      this.guardDamageReduction = skill.damageReduction ?? 0;
      const aura = this.add.circle(
        this.player.x,
        this.player.y,
        34,
        0xfde68a,
        0.3
      );
      aura.setStrokeStyle(3, 0xfef08a);
      this.tweens.add({
        targets: aura,
        scale: 1.5,
        alpha: 0,
        duration: 420,
        onComplete: () => aura.destroy(),
      });
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 36,
        `${skill.name} -${Math.round(this.guardDamageReduction * 100)}% DMG`,
        '#fde68a'
      );
      return;
    }

    if (skill.type === 'mobility') {
      this.cancelWeaponAction();
      if (!isBackflip) {
        this.triggerPlayerOneShot('player_dash');
      }
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      const facingDir: 1 | -1 = this.facing < 0 ? -1 : 1;
      this.isClimbing = false;

      if (isBackflip) {
        const dist = Math.abs(dashDistancePx ?? 130);
        this.dashTimerSec = 0;
        this.backflipTimerSec = 0.4;
        this.backflipDir = facingDir === 1 ? -1 : 1;
        this.backflipSpeed = Math.max(260, dist / this.backflipTimerSec);
        this.backflipTween?.stop();
        this.playerRig.setAngle(0);
        this.backflipTween = this.tweens.add({
          targets: this.playerRig,
          angle: 360 * this.backflipDir,
          duration: Math.round(this.backflipTimerSec * 1000),
          ease: 'Linear',
          onComplete: () => {
            this.backflipTween = undefined;
            if (this.playerRig) {
              this.playerRig.setAngle(0);
            }
          },
        });
        body.setAllowGravity(true);
        body.setVelocityX(this.backflipDir * this.backflipSpeed);
        body.setVelocityY(-280);
        this.invulnTimer = Math.max(this.invulnTimer, 0.4);
      } else {
        const dist = Math.abs(dashDistancePx ?? 110);
        this.backflipTimerSec = 0;
        this.backflipTween?.stop();
        this.backflipTween = undefined;
        this.playerRig.setAngle(0);
        this.dashTimerSec = 0.2;
        this.dashDir = facingDir;
        this.dashSpeed = Math.max(420, dist / this.dashTimerSec);
        body.setAllowGravity(false);
        body.setVelocityX(this.dashDir * this.dashSpeed);
        body.setVelocityY(0);
        this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      }

      this.spawnFloatingText(this.player.x, this.player.y - 30, skill.name, '#7dd3fc');
      return;
    }

    // Active skill with a forward lunge (for example Shield Bash).
    // Keep the cast spot: the lunge can carry the player past the target, so
    // the impact must be measured from where the cast started.
    let castOrigin: { x: number; y: number; facing: number } | undefined;
    if ((dashDistancePx ?? 0) > 0) {
      castOrigin = {
        x: this.player.x,
        y: this.player.y,
        facing: this.facing,
      };
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      const facingDir: 1 | -1 = this.facing < 0 ? -1 : 1;
      this.isClimbing = false;
      this.backflipTimerSec = 0;
      this.dashTimerSec = 0.12;
      this.dashDir = facingDir;
      this.dashSpeed = Math.abs(dashDistancePx ?? 0) / this.dashTimerSec;
      body.setAllowGravity(false);
      body.setVelocityX(this.dashDir * this.dashSpeed);
      body.setVelocityY(0);
    }

    // Non-mobility skills: swing now, then apply the hit on the contact frame.
    // Cooldown/MP stay owned by CombatStateMachine; only the hit is delayed.
    const profile = getWeaponAttackProfile(
      this.getEquippedWeaponKind(),
      'skill'
    );
    this.beginWeaponAttack(profile);
    this.pendingSkillImpact = this.time.delayedCall(profile.hitMs, () => {
      this.pendingSkillImpact = undefined;
      this.applySkillImpact(skill, profile, castOrigin);
    });
  }

  private applySkillImpact(
    skill: SkillDefinition,
    profile: WeaponAttackTiming,
    castOrigin?: { x: number; y: number; facing: number }
  ): void {
    if (!this.player || !this.player.scene) return;
    const char = this.store.getActiveCharacter();

    if (skill.id === 'tutorial_world_ender') {
      this.cameras.main.shake(320, 0.015);
      this.spawnFloatingText(this.player.x, this.player.y - 44, 'WORLD ENDER!', '#f97316');
      const nova = this.add.circle(this.player.x, this.player.y, 120, 0xf97316, 0.35);
      nova.setStrokeStyle(4, 0xfef08a);
      this.tweens.add({
        targets: nova,
        scale: 12,
        alpha: 0,
        duration: 450,
        onComplete: () => nova.destroy(),
      });
      for (const m of this.monsters) {
        if (m.dead) continue;
        this.damageMonster(m, skill.damageMultiplier, skill.knockbackPx);
      }
      return;
    }

    if (skill.damageMultiplier > 0) {
      const ring = this.add.circle(
        this.player.x + this.facing * 35,
        this.player.y,
        skill.rangePx * 0.65,
        0x38bdf8,
        0.28
      );
      this.tweens.add({
        targets: ring,
        scale: 1.25,
        alpha: 0,
        duration: 240,
        onComplete: () => ring.destroy(),
      });

      const stats = computeCharacterStats(char);
      const rank = char.skillRanks[skill.id] ?? 1;
      const rankDamageMultiplier = getSkillDamageMultiplierAtRank(skill, rank);
      const attackPower = getSkillAttackPower(stats, skill);
      const hits = Math.max(1, skill.hits ?? 1);

      for (let hitIndex = 0; hitIndex < hits; hitIndex++) {
        const applyHit = () => {
          if (!this.player || !this.player.scene) return;
          const origin = castOrigin ?? {
            x: this.player.x,
            y: this.player.y,
            facing: this.facing,
          };
          if (profile.impact === 'projectile') {
            let targetX =
              origin.x +
              origin.facing *
                (skill.piercing ? skill.rangePx : Math.min(skill.rangePx, 220));
            let targetY = origin.y - 12;
            // A piercing shot flies the full lane; other shots aim at the nearest mob.
            if (!skill.piercing) {
              let bestDist = skill.rangePx;
              for (const m of this.monsters) {
                if (m.dead) continue;
                const d = Phaser.Math.Distance.Between(
                  origin.x,
                  origin.y,
                  m.sprite.x,
                  m.sprite.y
                );
                if (d <= bestDist) {
                  bestDist = d;
                  targetX = m.sprite.x;
                  targetY = m.sprite.y - 12;
                }
              }
            }
            this.spawnProjectileVisual(
              origin.x,
              origin.y - 18,
              targetX,
              targetY,
              profile.kind
            );
          }
          const targets = selectSkillTargets({
            skill,
            casterX: origin.x,
            casterY: origin.y,
            facing: origin.facing,
            targets: this.monsters.map((mon) => ({
              id: mon.id,
              x: mon.sprite.x,
              y: mon.sprite.y,
              dead: mon.dead,
            })),
          });
          for (const t of targets) {
            const m = this.monsters.find((mon) => mon.id === t.id);
            if (!m || m.dead) continue;
            this.damageMonster(
              m,
              rankDamageMultiplier,
              skill.knockbackPx,
              {
                attackPower,
                stunSec: skill.stunSec,
                slowPercent: skill.slowPercent,
                slowDurationSec: skill.slowDurationSec,
              }
            );
          }
        };
        if (hitIndex === 0) applyHit();
        else this.time.delayedCall(hitIndex * 90, applyHit);
      }
    }
  }

  private damageMonster(
    m: LiveMonster,
    multiplier: number,
    knockbackPx: number,
    options?: {
      attackPower?: number;
      stunSec?: number;
      slowPercent?: number;
      slowDurationSec?: number;
    }
  ): void {
    const char = this.store.getActiveCharacter();
    const stats = computeCharacterStats(char);
    const hit = calculateDamage(
      options?.attackPower ?? stats.attack,
      multiplier,
      m.def.defense,
      stats.critChance,
      stats.critMultiplier
    );

    m.hp = Math.max(0, m.hp - hit.damage);
    // Being hit once makes the enemy aggro permanently, regardless of distance.
    m.ai.aggroed = true;
    const kbDir = m.sprite.x >= this.player.x ? 1 : -1;
    (m.sprite.body as Phaser.Physics.Arcade.Body).setVelocityX(kbDir * knockbackPx);

    const hpOnHit = Math.max(0, stats.hpOnHit ?? 0);
    if (hpOnHit > 0 && char.hp > 0) {
      char.hp = Math.min(stats.maxHp, char.hp + hpOnHit);
      this.store.notify();
    }

    this.spawnFloatingText(
      m.sprite.x,
      m.sprite.y - 24,
      hit.isCrit ? `${hit.damage}!` : `${hit.damage}`,
      hit.isCrit ? '#fbbf24' : '#ffffff'
    );

    if (m.hp > 0) {
      if (options?.stunSec && options.stunSec > 0) {
        m.stunTimer = Math.max(m.stunTimer, options.stunSec);
        this.clearMobTelegraph(m);
        if (m.ai.state === 'telegraph') {
          m.ai.state = 'chase';
          m.ai.stateTimer = 0;
        }
        m.ai.vx = 0;
        this.spawnFloatingText(
          m.sprite.x,
          m.sprite.y - m.visualHeight - 34,
          'STUNNED',
          '#fef08a'
        );
      }
      if (options?.slowPercent && options.slowPercent > 0) {
        m.slowPercent = Math.max(m.slowPercent, options.slowPercent);
        m.slowTimer = Math.max(m.slowTimer, options.slowDurationSec ?? 0);
        this.spawnFloatingText(
          m.sprite.x,
          m.sprite.y - m.visualHeight - 34,
          'SLOWED',
          '#93c5fd'
        );
      }
      this.applyMobStatusTint(m);
    }

    if (m.hp > 0 && m.ai.state !== 'telegraph') {
      const animSet = getMobAnimSet(m.sheetId);
      if (animSet.hurt) {
        this.playMobAnimation(m, animSet.hurt, true);
        m.animLockTimer = 0.3;
      }
    }

    if (m.hp <= 0) {
      this.handleMonsterDeath(m);
    }
  }

  private clearMobTelegraph(m: LiveMonster): void {
    if (m.telegraphCircle) {
      this.tweens.killTweensOf(m.telegraphCircle);
      m.telegraphCircle.destroy();
      m.telegraphCircle = undefined;
    }
    if (m.telegraphZone) {
      this.tweens.killTweensOf(m.telegraphZone);
      m.telegraphZone.destroy();
      m.telegraphZone = undefined;
    }
  }

  /** Tint shows the strongest active status effect; elite tint returns after it ends. */
  private applyMobStatusTint(m: LiveMonster): void {
    if (m.stunTimer > 0) {
      m.sprite.setTint(0xfef08a);
    } else if (m.slowTimer > 0) {
      m.sprite.setTint(0x93c5fd);
    } else if (m.def.elite) {
      m.sprite.setTint(0xd9f99d);
    } else {
      m.sprite.clearTint();
    }
  }

  private handleMonsterDeath(m: LiveMonster): void {
    m.dead = true;
    m.respawnTimer = 6;
    m.sprite.setVisible(false);
    (m.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    m.hpBarBg.setVisible(false);
    m.hpBarFill.setVisible(false);
    m.label.setVisible(false);
    if (m.telegraphCircle) {
      m.telegraphCircle.destroy();
      m.telegraphCircle = undefined;
    }
    if (m.telegraphZone) {
      m.telegraphZone.destroy();
      m.telegraphZone = undefined;
    }

    if (this.currentMap.disableRewards) {
      this.spawnFloatingText(
        m.sprite.x,
        m.sprite.y - 40,
        'Tutorial: No XP/Drops',
        '#cbd5e1'
      );
      return;
    }

    const account = this.store.getState();
    const char = this.store.getActiveCharacter();
    account.gold += m.def.goldReward;

    const { levelsGained } = grantCharacterXp(char, m.def.xpReward);
    this.spawnFloatingText(
      m.sprite.x,
      m.sprite.y - 40,
      `+${m.def.xpReward} XP  +${m.def.goldReward}g`,
      '#a7f3d0'
    );

    if (levelsGained > 0) {
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 54,
        `LEVEL UP! Lv.${char.level}`,
        '#fde047'
      );
    }

    const drops = rollDropTable(m.def.dropTable);
    for (const itemId of drops) {
      this.spawnGroundDrop(
        itemId,
        m.sprite.x,
        m.sprite.y + m.def.height * 0.5 - 6
      );
    }

    const questUpdates = recordMonsterKill(char, m.def.id);
    if (questUpdates.length > 0) {
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 70,
        `Quest Progress: ${questUpdates[0]}`,
        '#fde047'
      );
    }

    this.store.notify();
  }

  private getMonsterBounds(m: LiveMonster): { minX: number; maxX: number } {
    const halfW = m.def.width * 0.5;
    // No spawn leash: enemies can roam the full map width.
    let minX = halfW;
    let maxX = Math.max(halfW, this.currentMap.width - halfW);

    const bottom = m.sprite.y + m.def.height * 0.5;
    for (const plat of this.currentMap.platforms) {
      if (
        Math.abs(bottom - plat.y) <= 14 &&
        m.sprite.x >= plat.x - 8 &&
        m.sprite.x <= plat.x + plat.width + 8
      ) {
        minX = Math.max(minX, plat.x + halfW + 2);
        maxX = Math.min(maxX, plat.x + plat.width - halfW - 2);
        break;
      }
    }

    if (minX > maxX) {
      const mid = (minX + maxX) * 0.5;
      minX = mid;
      maxX = mid;
    }

    return { minX, maxX };
  }

  private playMobAnimation(
    m: LiveMonster,
    animName: string,
    restart = false
  ): void {
    const spec = getMobSheetSpec(m.sheetId);
    const meta = this.mobSheetMeta.get(m.sheetId);
    const prefix = spec?.animPrefix ?? meta?.animPrefix ?? m.sheetId;
    const key = buildAnimationKey(prefix, animName);
    if (!this.anims.exists(key)) return;
    m.sprite.play(key, !restart);
  }

  private getSporePuffCenter(m: LiveMonster): { x: number; y: number } {
    return { x: m.sprite.x, y: m.sprite.y - 6 };
  }

  private spawnSporePuffTelegraph(m: LiveMonster): void {
    if (m.telegraphCircle) {
      m.telegraphCircle.destroy();
      m.telegraphCircle = undefined;
    }
    const center = this.getSporePuffCenter(m);
    const ring = this.add
      .circle(center.x, center.y, SPORE_PUFF_RADIUS, 0xa3e635, 0.16)
      .setDepth(4);
    ring.setStrokeStyle(3, 0xbef264);
    ring.setScale(0.86);
    this.tweens.add({
      targets: ring,
      scale: 1,
      duration: Math.round(SPORE_PUFF_WINDUP_SEC * 1000),
      ease: 'Sine.easeOut',
    });
    m.telegraphCircle = ring;

    // Spore dots drift inward toward the center over the windup.
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + 0.35;
      const dist = SPORE_PUFF_RADIUS * (0.55 + (i % 2) * 0.3);
      const dot = this.add
        .circle(
          center.x + Math.cos(angle) * dist,
          center.y + Math.sin(angle) * dist * 0.55,
          3,
          0x86efac,
          0.85
        )
        .setDepth(5);
      this.tweens.add({
        targets: dot,
        x: center.x,
        y: center.y,
        alpha: 0.15,
        duration: Math.round(SPORE_PUFF_WINDUP_SEC * 1000),
        ease: 'Sine.easeIn',
        onComplete: () => dot.destroy(),
      });
    }
  }

  private spawnSporePuffBurst(cx: number, cy: number): void {
    const ring = this.add
      .circle(cx, cy, SPORE_PUFF_RADIUS * 0.85, 0x86efac, 0.35)
      .setDepth(15);
    ring.setStrokeStyle(3, 0xd9f99d);
    this.tweens.add({
      targets: ring,
      scale: 1.2,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10;
      const dist = SPORE_PUFF_RADIUS * (0.45 + (i % 3) * 0.2);
      const spore = this.add
        .circle(cx, cy, 4, 0xbef264, 0.9)
        .setDepth(15);
      this.tweens.add({
        targets: spore,
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist * 0.55,
        scale: 1.4,
        alpha: 0,
        duration: 320,
        ease: 'Cubic.easeOut',
        onComplete: () => spore.destroy(),
      });
    }
  }

  private updateMonsters(dt: number): void {
    const char = this.store.getActiveCharacter();
    const stats = computeCharacterStats(char);
    const boundsById = new Map<string, { minX: number; maxX: number }>();

    for (const m of this.monsters) {
      if (m.dead) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          m.dead = false;
          m.hp = m.def.maxHp;
          m.ai = createEnemyAiRuntime(m.ai.role, 1);
          m.sprite.setPosition(m.spawnX, m.spawnY);
          m.sprite.setScale(m.baseScale, m.baseScale);
          m.sprite.setFlipX(false);
          m.sprite.setVisible(true);
          m.animLockTimer = 0;
          m.sporePuffHit = false;
          m.stunTimer = 0;
          m.slowTimer = 0;
          m.slowPercent = 0;
          this.applyMobStatusTint(m);
          this.playMobAnimation(m, getMobAnimSet(m.sheetId).idle, true);
          (m.sprite.body as Phaser.Physics.Arcade.Body).enable = true;
          m.hpBarBg.setVisible(true);
          m.hpBarFill.setVisible(true);
          m.label.setVisible(true);
        }
        continue;
      }

      const bounds = this.getMonsterBounds(m);
      boundsById.set(m.id, bounds);

      const mBody = m.sprite.body as Phaser.Physics.Arcade.Body;
      const isGroundSlamBoss = m.def.id === 'moss_golem';
      const isSporeElite = m.def.id === 'spore_mushroom_elite';

      // Stunned mobs stay rooted and cannot move, wind up, or hit.
      if (m.stunTimer > 0) {
        m.stunTimer = Math.max(0, m.stunTimer - dt);
        mBody.setVelocityX(0);
        if (m.stunTimer <= 0) {
          this.applyMobStatusTint(m);
        }
        continue;
      }
      if (m.slowTimer > 0) {
        m.slowTimer = Math.max(0, m.slowTimer - dt);
        if (m.slowTimer <= 0) {
          m.slowPercent = 0;
          this.applyMobStatusTint(m);
        }
      }

      if (m.animLockTimer > 0) {
        m.animLockTimer = Math.max(0, m.animLockTimer - dt);
      }
      const step = stepEnemyAi(m.ai, {
        dt,
        enemyX: m.sprite.x,
        enemyY: m.sprite.y,
        playerX: this.player.x,
        playerY: this.player.y,
        moveSpeed:
          m.def.moveSpeed *
          (m.slowTimer > 0 ? 1 - m.slowPercent : 1),
        spawnX: m.spawnX,
        patrolRadius: m.patrolRadius,
        minX: bounds.minX,
        maxX: bounds.maxX,
        canPlayerBeHit: this.invulnTimer <= 0,
        config: isGroundSlamBoss
          ? {
              telegraphRangePx: 145,
              telegraphDurationSec: 1.1,
              telegraphCooldownSec: 3.6,
            }
          : isSporeElite
            ? {
                telegraphRangePx: SPORE_PUFF_TRIGGER_RANGE_PX,
                telegraphDurationSec: SPORE_PUFF_WINDUP_SEC,
                telegraphCooldownSec: SPORE_PUFF_COOLDOWN_SEC,
              }
            : undefined,
      });

      // Recovery / action clips keep the mob rooted until the pose finishes.
      const actionLocked = m.animLockTimer > 0;
      mBody.setVelocityX(actionLocked ? 0 : step.vx);
      m.sprite.setFlipX(step.facing < 0);

      // Subtle squash cue during turnaround pause
      if (step.state === 'turnaround') {
        m.sprite.setScale(m.baseScale * 0.92, m.baseScale * 1.06);
      } else {
        m.sprite.setScale(m.baseScale, m.baseScale);
      }

      // Locomotion loop: Hop/Waddle/Slither while moving, Idle while still.
      // Attack/hurt/puff clips own the sprite while locked or winding up.
      if (step.state !== 'telegraph' && !actionLocked) {
        const animSet = getMobAnimSet(m.sheetId);
        const moving = Math.abs(step.vx) > 5;
        this.playMobAnimation(m, moving ? animSet.move : animSet.idle);
      }

      if (step.triggerTelegraphStart) {
        if (m.telegraphCircle) {
          m.telegraphCircle.destroy();
          m.telegraphCircle = undefined;
        }
        if (m.telegraphZone) {
          m.telegraphZone.destroy();
          m.telegraphZone = undefined;
        }
        // New cast: clear the single-hit guard.
        m.sporePuffHit = false;
        const animSet = getMobAnimSet(m.sheetId);
        if (isSporeElite) {
          // Elite Spore Mushroom: Spore Puff frames 25-27 windup while rooted.
          if (animSet.special) {
            this.playMobAnimation(m, animSet.special, true);
          }
          this.spawnSporePuffTelegraph(m);
          this.spawnFloatingText(
            m.sprite.x,
            m.sprite.y - m.visualHeight - 34,
            'SPORE PUFF — MOVE!',
            '#bef264'
          );
        } else if (isGroundSlamBoss) {
          const groundY = m.sprite.y + m.def.height * 0.5;
          m.telegraphZone = this.add.rectangle(
            m.sprite.x,
            groundY - 12,
            300,
            24,
            0xf59e0b,
            0.28
          );
          m.telegraphZone.setStrokeStyle(2, 0xfef08a);
          this.spawnFloatingText(
            m.sprite.x,
            m.sprite.y - m.visualHeight - 34,
            'GROUND SLAM — JUMP!',
            '#fbbf24'
          );
        } else {
          if (animSet.attack) {
            this.playMobAnimation(m, animSet.attack, true);
          }
          m.telegraphCircle = this.add.circle(m.sprite.x, m.sprite.y + 6, 80, 0xef4444, 0.22);
          m.telegraphCircle.setStrokeStyle(2, 0xf87171);
        }
      }

      if (step.triggerTelegraphHit) {
        if (m.telegraphCircle) {
          m.telegraphCircle.destroy();
          m.telegraphCircle = undefined;
        }
        if (m.telegraphZone) {
          m.telegraphZone.destroy();
          m.telegraphZone = undefined;
        }

        if (isSporeElite) {
          const center = this.getSporePuffCenter(m);
          this.spawnSporePuffBurst(center.x, center.y);
          this.cameras.main.shake(120, 0.004);
          if (!m.sporePuffHit) {
            m.sporePuffHit = true;
            const dist = Phaser.Math.Distance.Between(
              center.x,
              center.y,
              this.player.x,
              this.player.y - 6
            );
            if (dist <= SPORE_PUFF_RADIUS) {
              if (this.invulnTimer <= 0) {
                this.applyPlayerDamage(
                  Math.round(m.def.attack * SPORE_PUFF_ATK_MULT),
                  stats.defense,
                  stats.maxHp,
                  stats.evasion
                );
              } else {
                this.spawnFloatingText(
                  this.player.x,
                  this.player.y - 36,
                  'DODGED!',
                  '#86efac'
                );
              }
            }
          }
          // Recovery: keep rooted while frames 28-30 finish.
          m.animLockTimer = SPORE_PUFF_RECOVERY_SEC;
        } else if (isGroundSlamBoss) {
          const groundY = m.sprite.y + m.def.height * 0.5;
          const pBody = this.player.body as Phaser.Physics.Arcade.Body;
          const shockwave = this.add.rectangle(
            m.sprite.x,
            groundY - 10,
            300,
            20,
            0xf97316,
            0.55
          );
          this.tweens.add({
            targets: shockwave,
            scaleX: 1.12,
            alpha: 0,
            duration: 280,
            onComplete: () => shockwave.destroy(),
          });

          const slamHit = isHitByGroundSlam(
            m.sprite.x,
            groundY,
            this.player.x,
            pBody.bottom,
            pBody.blocked.down,
            150,
            28
          );
          if (slamHit && this.invulnTimer <= 0) {
            this.applyPlayerDamage(
              Math.round(m.def.attack * 1.6),
              stats.defense,
              stats.maxHp,
              stats.evasion
            );
          } else if (Math.abs(this.player.x - m.sprite.x) <= 150) {
            this.spawnFloatingText(this.player.x, this.player.y - 36, 'DODGED!', '#86efac');
          }
        } else {
          const distToPlayer = Phaser.Math.Distance.Between(
            m.sprite.x,
            m.sprite.y,
            this.player.x,
            this.player.y
          );
          if (distToPlayer < 85 && this.invulnTimer <= 0) {
            this.applyPlayerDamage(
              Math.round(m.def.attack * 1.4),
              stats.defense,
              stats.maxHp,
              stats.evasion
            );
          }
        }
      }

      if (step.triggerMeleeHit) {
        if (m.ai.role === 'rusher') {
          const animSet = getMobAnimSet(m.sheetId);
          if (animSet.attack) {
            this.playMobAnimation(m, animSet.attack, true);
            m.animLockTimer = 0.3;
          }
        }
        if (this.invulnTimer <= 0) {
          this.applyPlayerDamage(
            m.def.attack,
            stats.defense,
            stats.maxHp,
            stats.evasion
          );
        }
      }
    }

    // Gentle enemy-vs-enemy horizontal separation (never mutates AI facing or overshoot/turnaround state)
    for (let i = 0; i < this.monsters.length; i++) {
      const a = this.monsters[i];
      if (a.dead) continue;
      for (let j = i + 1; j < this.monsters.length; j++) {
        const b = this.monsters[j];
        if (b.dead) continue;
        if (Math.abs(a.sprite.y - b.sprite.y) > 32) continue;

        const minSep = (a.def.width + b.def.width) * 0.42;
        const dx = b.sprite.x - a.sprite.x;
        const absDx = Math.abs(dx);
        if (absDx >= minSep) continue;

        const pushDir = dx >= 0 ? 1 : -1;
        const push = Math.min(4, (minSep - absDx) * 0.5);
        const boundsA = boundsById.get(a.id);
        const boundsB = boundsById.get(b.id);

        if (a.ai.state !== 'telegraph' && boundsA) {
          a.sprite.x = Phaser.Math.Clamp(a.sprite.x - pushDir * push, boundsA.minX, boundsA.maxX);
        }
        if (b.ai.state !== 'telegraph' && boundsB) {
          b.sprite.x = Phaser.Math.Clamp(b.sprite.x + pushDir * push, boundsB.minX, boundsB.maxX);
        }
      }
    }

    // Sync HUD overlays after movement & separation
    for (const m of this.monsters) {
      if (m.dead) continue;
      const ratio = Math.max(0, m.hp / m.def.maxHp);
      m.hpBarBg.setPosition(m.sprite.x, m.sprite.y - m.visualHeight - 10);
      m.hpBarFill.setPosition(
        m.sprite.x - (40 * (1 - ratio)) / 2,
        m.sprite.y - m.visualHeight - 10
      );
      m.hpBarFill.width = 40 * ratio;
      m.label.setPosition(m.sprite.x, m.sprite.y - m.visualHeight - 22);
    }
  }

  private applyPlayerDamage(
    rawAtk: number,
    defense: number,
    maxHp: number,
    evasion: number = 0
  ): void {
    const char = this.store.getActiveCharacter();
    if (rollEvasion(evasion)) {
      this.invulnTimer = 0.6;
      this.spawnFloatingText(this.player.x, this.player.y - 30, 'EVADED!', '#86efac');
      return;
    }
    const hit = calculateDamage(rawAtk, 1.0, defense, 0, 1.5, 0.99);
    const guarded = this.guardTimerSec > 0 && this.guardDamageReduction > 0;
    const damage = guarded
      ? Math.max(1, Math.round(hit.damage * (1 - this.guardDamageReduction)))
      : hit.damage;
    char.hp = Math.max(0, char.hp - damage);
    this.invulnTimer = 0.6;
    this.resetMobilityState();
    this.combatFsm.applyHitstun(0.2);
    this.triggerPlayerOneShot('player_hurt');
    this.spawnFloatingText(
      this.player.x,
      this.player.y - 30,
      guarded ? `-${damage} GUARD` : `-${damage}`,
      '#f87171'
    );

    if (char.hp <= 0) {
      char.hp = maxHp;
      this.guardTimerSec = 0;
      this.guardDamageReduction = 0;
      this.spawnFloatingText(this.player.x, this.player.y - 46, 'Recovered at Spawn!', '#fca5a5');
      this.player.setPosition(
        this.currentMap.defaultSpawn.x,
        this.currentMap.defaultSpawn.y
      );
    }
    this.store.notify();
  }

  private playJobAdvanceSparkle(nodeId: keyof typeof CLASS_TREE): void {
    if (!this.player || !this.scene.isActive()) return;
    const node = CLASS_TREE[nodeId];
    const x = this.player.x;
    const y = this.player.y;

    this.cameras.main.flash(300, 253, 224, 71);

    const glow = this.add.circle(x, y - 10, 20, 0xfef08a, 0.75).setDepth(25);
    this.tweens.add({
      targets: glow,
      scale: 5,
      alpha: 0,
      duration: 550,
      ease: 'Cubic.easeOut',
      onComplete: () => glow.destroy(),
    });

    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12;
      const dist = 46 + (i % 3) * 12;
      const spark = this.add
        .circle(x, y - 10, 3.5, i % 2 === 0 ? 0xfde047 : 0xffffff, 1)
        .setDepth(26);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * dist,
        y: y - 10 + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.4,
        duration: 620,
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy(),
      });
    }

    this.spawnFloatingText(x, y - 62, `JOB ADVANCED: ${node.name}!`, '#fde047');
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string
  ): void {
    const t = this.addWorldText(x, y, text, {
      fontSize: '13px',
      fontStyle: 'bold',
      color,
      stroke: '#0f172a',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setDepth(30);

    this.tweens.add({
      targets: t,
      y: y - 28,
      alpha: 0,
      duration: 850,
      onComplete: () => t.destroy(),
    });
  }

  public getSkillCooldowns(): Record<string, number> {
    return this.combatFsm.skillCooldowns;
  }

  public getCombatState(): string {
    return this.combatFsm.state;
  }

  public getMapName(): string {
    return this.currentMap?.name ?? '';
  }

  public getMinimapState(): {
    mapId: string;
    mapName: string;
    isSafeZone: boolean;
    width: number;
    height: number;
    platforms: Array<{ x: number; y: number; width: number; oneWay: boolean }>;
    ladders: Array<{ x: number; topY: number; bottomY: number }>;
    portals: Array<{ x: number; y: number; label: string }>;
    npcs: Array<{ x: number; y: number; name: string }>;
    player: { x: number; y: number };
    monsters: Array<{ x: number; y: number; isBoss?: boolean }>;
  } | null {
    if (!this.currentMap || !this.player) {
      return null;
    }

    return {
      mapId: this.currentMap.id,
      mapName: this.currentMap.name,
      isSafeZone: this.currentMap.isSafeZone,
      width: this.currentMap.width,
      height: this.currentMap.height,
      platforms: this.currentMap.platforms.map((p) => ({
        x: p.x,
        y: p.y,
        width: p.width,
        oneWay: p.oneWay,
      })),
      ladders: this.currentMap.ladders.map((l) => ({
        x: l.x,
        topY: l.topY,
        bottomY: l.bottomY,
      })),
      portals: this.currentMap.portals.map((p) => ({
        x: p.x,
        y: p.y,
        label: p.label,
      })),
      npcs: (this.currentMap.npcs ?? []).map((n) => ({
        x: n.x,
        y: n.y,
        name: n.name,
      })),
      player: {
        x: this.player.x,
        y: this.player.y,
      },
      monsters: this.monsters
        .filter((m) => !m.dead)
        .map((m) => ({
          x: m.sprite.x,
          y: m.sprite.y,
          isBoss: m.def.isBoss,
        })),
    };
  }
}
