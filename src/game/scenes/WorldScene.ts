import Phaser from 'phaser';
import { CLASS_TREE } from '../../core/data/classes';
import { ITEM_DEFINITIONS } from '../../core/data/items';
import {
  ACTIVE_CLASS_SKILLS,
  getActiveSkillById,
  getSkillsForClassNode,
} from '../../core/data/skills';
import {
  MAP_DEFINITIONS,
  MONSTER_DEFINITIONS,
  type MapDefinition,
  type MonsterDef,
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
import { grantCharacterXp, resetFromTutorial } from '../../core/systems/progression';
import {
  getAvailableQuestsForNpc,
  getTurnInQuestsForNpc,
  recordMonsterKill,
  recordNpcTalk,
} from '../../core/systems/quests';
import {
  calculateDamage,
  computeCharacterStats,
} from '../../core/systems/stats';
import {
  DEFAULT_EQUIPMENT_ANCHORS,
  EQUIPMENT_VISUALS,
  getEquipDebugEnabled,
  resolveEquipmentVisual,
  type EquipAnchorSlot,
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
  dead: boolean;
  respawnTimer: number;
}

const MODAL_NPC_IDS = new Set([
  'npc_elder_rowan',
  'npc_merchant_lyra',
  'npc_blacksmith_kael',
  'npc_keeper_mira',
]);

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
  private equipmentLayerBaseY = new Map<Phaser.GameObjects.Image, number>();
  private playerIdleTween?: Phaser.Tweens.Tween;
  private townBgTile?: Phaser.GameObjects.TileSprite;
  private spriteBottomPadCache = new Map<string, number>();
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private monsters: LiveMonster[] = [];
  private npcMarkers = new Map<string, Phaser.GameObjects.Text>();
  private npcInteractHandler?: (npcId: string) => void;
  private combatFsm = new CombatStateMachine();

  private facing = 1;
  private isClimbing = false;
  private dropThroughTimer = 0;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private invulnTimer = 0;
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
    this.load.image('player_base', 'assets/sprites/player_base_64x64.png');
    this.load.image('npc_elder_rowan', 'assets/sprites/npc_elder_rowan_64x64.png');
    this.load.image('npc_merchant_lyra', 'assets/sprites/npc_merchant_lyra_64x64.png');
    this.load.image('npc_blacksmith_kael', 'assets/sprites/npc_blacksmith_kael_64x64.png');
    this.load.image('npc_keeper_mira', 'assets/sprites/npc_keeper_mir_64x64.png');
    this.load.image('maple_grove_bg', 'assets/backgrounds/maple_grove_bg.png');
    for (const visual of Object.values(EQUIPMENT_VISUALS)) {
      this.load.image(visual.textureKey, visual.assetPath);
    }
  }

  create(): void {
    sharedInput.attachScene(this);
    this.generateTextures();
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

  private handleResize(gameSize?: Phaser.Structs.Size): void {
    this.layoutTownBackground(gameSize?.width, gameSize?.height);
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

  private getSpriteBottomPadding(key: string): number {
    const cached = this.spriteBottomPadCache.get(key);
    if (cached !== undefined) return cached;
    if (!this.textures.exists(key) || typeof document === 'undefined') {
      return 0;
    }

    const src = this.textures.get(key).getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | undefined;
    if (!src || !src.width || !src.height) return 0;

    const canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;

    ctx.drawImage(src, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, src.width, src.height);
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
    this.spriteBottomPadCache.set(key, pad);
    return pad;
  }

  public loadMap(mapId: string, spawnX?: number, spawnY?: number): void {
    this.children.removeAll(true);
    this.townBgTile = undefined;
    this.monsters = [];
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
      const bg = this.add.graphics();
      const topCol = Phaser.Display.Color.HexStringToColor(map.skyTopHex).color;
      const botCol = Phaser.Display.Color.HexStringToColor(map.skyBottomHex).color;
      bg.fillGradientStyle(topCol, topCol, botCol, botCol, 1);
      bg.fillRect(0, 0, map.width, map.height);

      bg.fillStyle(0x0f172a, 0.25);
      for (let x = 0; x < map.width; x += 260) {
        bg.fillTriangle(x, map.height, x + 140, map.height - 220, x + 300, map.height);
      }
    }

    // Platforms
    this.platforms = this.physics.add.staticGroup();
    const isTown = map.id === 'town_maple_grove';
    for (const p of map.platforms) {
      const platHeight = p.oneWay ? 20 : Math.max(20, map.height - p.y);
      const isTownGround = isTown && !p.oneWay;
      const platColor = p.oneWay ? 0x92400e : isTownGround ? 0x4d3f33 : 0x334155;
      const rect = this.add.rectangle(
        p.x + p.width / 2,
        p.y + platHeight / 2,
        p.width,
        platHeight,
        platColor
      );

      if (isTownGround) {
        const grassHeight = Math.min(16, platHeight);
        const groundGfx = this.add.graphics();
        // Muted sage-olive top grass lip
        groundGfx.fillStyle(0x6e8b4a, 1);
        groundGfx.fillRect(p.x, p.y, p.width, grassHeight);
        // Subtle grass underside shadow & crisp dark-espresso top edge
        groundGfx.fillStyle(0x231f1a, 1);
        groundGfx.fillRect(p.x, p.y, p.width, 2);
        if (platHeight > grassHeight + 2) {
          groundGfx.fillStyle(0x3a2f26, 0.75);
          groundGfx.fillRect(p.x, p.y + grassHeight, p.width, 3);
          // Subtle recessed soil seams
          groundGfx.lineStyle(1, 0x382d24, 0.45);
          for (let sx = p.x + 48; sx < p.x + p.width; sx += 64) {
            groundGfx.lineBetween(sx, p.y + grassHeight + 3, sx, p.y + platHeight);
          }
          for (let sy = p.y + grassHeight + 28; sy < p.y + platHeight; sy += 28) {
            groundGfx.lineBetween(p.x, sy, p.x + p.width, sy);
          }
        }
      } else {
        const trimColor = p.oneWay ? 0xd97706 : 0x475569;
        if (!p.oneWay && platHeight > 24) {
          const sub = this.add.graphics();
          sub.fillStyle(0x1e293b, 0.55);
          sub.fillRect(p.x, p.y + 22, p.width, platHeight - 22);
          sub.lineStyle(1, 0x475569, 0.25);
          for (let sx = p.x + 48; sx < p.x + p.width; sx += 64) {
            sub.lineBetween(sx, p.y + 22, sx, p.y + platHeight);
          }
        }
        this.add.rectangle(p.x + p.width / 2, p.y + 2, p.width, 4, trimColor);
      }

      this.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(p.width, platHeight);
      rect.setData('oneWay', p.oneWay);
      this.platforms.add(rect);
    }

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

      if (this.textures.exists(npc.id)) {
        const bottomPad = this.getSpriteBottomPadding(npc.id);
        this.add
          .sprite(npc.x, groundY + bottomPad, npc.id)
          .setOrigin(0.5, 1)
          .setScale(1)
          .setDepth(5);
      } else {
        this.add.rectangle(npc.x, npc.y, 24, 38, 0x38bdf8, 0.9).setDepth(5);
        this.add.circle(npc.x, npc.y - 24, 8, 0xfde68a).setDepth(5);
      }

      this.addWorldText(npc.x, groundY - 76, `${npc.name}\n[${npc.role}] (E)`, {
        fontSize: '11px',
        align: 'center',
        color: '#e0f2fe',
        backgroundColor: '#0f172ab3',
        padding: { x: 4, y: 2 },
      })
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
    const playerKey = this.textures.exists('player_base') ? 'player_base' : 'player_box';
    const playerBottomPad = this.getSpriteBottomPadding(playerKey);
    this.playerRig = this.add.container(0, 21);
    this.playerBaseSprite = this.add
      .sprite(0, playerBottomPad, playerKey)
      .setOrigin(0.5, 1);
    this.playerRig.add(this.playerBaseSprite);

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
    this.equipmentLayerBaseY.clear();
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
    this.playerIdleTween = this.tweens.add({
      targets: this,
      playerBobOffset: 1.5,
      duration: 650,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
      onUpdate: () => this.applyIdleBob(),
    });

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
    for (const slot of EQUIP_ANCHOR_SLOTS) {
      const layer = this.equipmentLayers[slot];
      const baseY = this.equipmentLayerBaseY.get(layer);
      if (baseY !== undefined) {
        layer.y = baseY - this.playerBobOffset;
      }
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
      if (visual && this.textures.exists(visual.textureKey)) {
        this.textures
          .get(visual.textureKey)
          .setFilter(Phaser.Textures.FilterMode.NEAREST);
        layer.setTexture(visual.textureKey);
        layer.setOrigin(visual.originX, visual.originY);
        layer.setAngle(visual.angle);
        layer.setFlipX(false);
        layer.setScale(visual.scaleX, visual.scaleY);
        layer.setDepth(visual.depthOffset);
        layer.setPosition(visual.offsetX, visual.offsetY);
        layer.setVisible(true);
        this.equipmentLayerBaseY.set(layer, visual.offsetY);
      } else {
        layer.setVisible(false);
        layer.setTexture('__DEFAULT');
        layer.setOrigin(fallback.originX, fallback.originY);
        layer.setAngle(fallback.angle);
        layer.setFlipX(false);
        layer.setScale(fallback.scaleX, fallback.scaleY);
        layer.setDepth(fallback.depthOffset);
        layer.setPosition(0, 0);
        this.equipmentLayerBaseY.set(layer, 0);
      }
    }

    // Containers draw children in list order, not by depth, so sort once per sync.
    this.playerRig.sort('depth');
    this.drawEquipmentDebug(activeVisuals);
    this.applyIdleBob();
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
      const visual = activeVisuals[slot];
      if (!visual) continue;
      const x = visual.offsetX;
      const y = visual.offsetY;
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
    const texKey = `mob_${def.id}`;
    if (!this.textures.exists(texKey)) {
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

    const sprite = this.physics.add.sprite(x, y, texKey);
    sprite.setCollideWorldBounds(true);
    this.physics.add.collider(sprite, this.platforms);

    const hpBarBg = this.add.rectangle(x, y - def.height / 2 - 10, 40, 5, 0x0f172a);
    const hpBarFill = this.add.rectangle(x, y - def.height / 2 - 10, 40, 5, 0xef4444);
    const label = this.addWorldText(
      x,
      y - def.height / 2 - 22,
      `Lv.${def.level} ${def.name}`,
      {
        fontSize: '11px',
        color: '#e2e8f0',
        backgroundColor: '#0f172aa6',
        padding: { x: 4, y: 1 },
      }
    ).setOrigin(0.5);

    const role =
      def.id === 'stone_boar' || Boolean(def.isBoss) ? 'telegraph' : 'rusher';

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
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.portalCooldown > 0) this.portalCooldown -= dt;

    if (body.blocked.down) {
      this.coyoteTimer = 0.1;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    // Passive MP regen
    this.mpRegenTimer += dt;
    if (this.mpRegenTimer >= 1.0) {
      this.mpRegenTimer = 0;
      char.mp = Math.min(stats.maxMp, char.mp + 3);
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
      const nearNpc = this.currentMap.npcs.find(
        (n) => Math.abs(this.player.x - n.x) < 48 && Math.abs(this.player.y - n.y) < 48
      );
      if (nearNpc) {
        const questUpdates = recordNpcTalk(char, nearNpc.id);
        if (questUpdates.length > 0) {
          this.spawnFloatingText(nearNpc.x, nearNpc.y - 82, 'Quest Updated!', '#fde047');
        }
        this.store.notify();
        if (MODAL_NPC_IDS.has(nearNpc.id) && this.npcInteractHandler) {
          this.npcInteractHandler(nearNpc.id);
        } else {
          this.spawnFloatingText(nearNpc.x, nearNpc.y - 62, nearNpc.dialogue, '#bae6fd');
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

    this.facing = events.newFacing;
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
      const newDir = this.combatFsm.tryStartBasicAttack(
        this.player.x,
        this.player.y,
        this.facing,
        stats.attackRange,
        stats.attackSpeed,
        targetables
      );
      if (newDir !== null) {
        this.facing = newDir;
        this.playerRig.setScale(this.facing < 0 ? -1 : 1, 1.0);
      }
    }

    // Apply Movement & Jumping
    if (this.isClimbing) {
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
    const windupScale = this.combatFsm.state === 'BasicAttackWindup' ? 1.08 : 1.0;
    this.playerRig.setScale(
      (this.facing < 0 ? -1 : 1) * windupScale,
      this.combatFsm.state === 'SkillCast' ? 0.92 : 1.0
    );

    this.updateMonsters(dt);
  }

  private performBasicAttackHit(target: LiveMonster): void {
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
    this.time.delayedCall(120, () => slash.destroy());
    this.damageMonster(target, 1.0, 35);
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

  private executeSkillEffect(skill: SkillDefinition): void {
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

    if (skill.type === 'mobility') {
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      body.setVelocityX(this.facing * 420);
      body.setVelocityY(-140);
      this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      this.spawnFloatingText(this.player.x, this.player.y - 30, skill.name, '#7dd3fc');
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

      const rank = char.skillRanks[skill.id] ?? 1;
      const rankBonus = 1 + (rank - 1) * 0.12;
      for (const m of this.monsters) {
        if (m.dead) continue;
        const d = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          m.sprite.x,
          m.sprite.y
        );
        if (d <= skill.rangePx) {
          this.damageMonster(m, skill.damageMultiplier * rankBonus, skill.knockbackPx);
        }
      }
    }
  }

  private damageMonster(
    m: LiveMonster,
    multiplier: number,
    knockbackPx: number
  ): void {
    const char = this.store.getActiveCharacter();
    const stats = computeCharacterStats(char);
    const hit = calculateDamage(
      stats.attack,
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

    this.spawnFloatingText(
      m.sprite.x,
      m.sprite.y - 24,
      hit.isCrit ? `${hit.damage}!` : `${hit.damage}`,
      hit.isCrit ? '#fbbf24' : '#ffffff'
    );

    if (m.hp <= 0) {
      this.handleMonsterDeath(m);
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

    for (const drop of m.def.dropTable) {
      if (Math.random() < drop.chance) {
        const def = ITEM_DEFINITIONS[drop.itemId];
        if (!def || def.category !== 'equipment') continue;
        const inst = createItemInstance(def.id);
        if (addItemToBag(char, inst)) {
          this.spawnFloatingText(m.sprite.x, m.sprite.y - 56, `Loot: ${def.name}`, '#c084fc');
        }
      }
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
          m.sprite.setScale(1, 1);
          m.sprite.setFlipX(false);
          m.sprite.setVisible(true);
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
      const step = stepEnemyAi(m.ai, {
        dt,
        enemyX: m.sprite.x,
        enemyY: m.sprite.y,
        playerX: this.player.x,
        playerY: this.player.y,
        moveSpeed: m.def.moveSpeed,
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
          : undefined,
      });

      mBody.setVelocityX(step.vx);
      m.sprite.setFlipX(step.facing < 0);

      // Subtle squash cue during turnaround pause
      if (step.state === 'turnaround') {
        m.sprite.setScale(0.92, 1.06);
      } else {
        m.sprite.setScale(1, 1);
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
        if (isGroundSlamBoss) {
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
            m.sprite.y - m.def.height * 0.5 - 34,
            'GROUND SLAM — JUMP!',
            '#fbbf24'
          );
        } else {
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

        if (isGroundSlamBoss) {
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
            this.applyPlayerDamage(Math.round(m.def.attack * 1.6), stats.defense, stats.maxHp);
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
            this.applyPlayerDamage(Math.round(m.def.attack * 1.4), stats.defense, stats.maxHp);
          }
        }
      }

      if (step.triggerMeleeHit && this.invulnTimer <= 0) {
        this.applyPlayerDamage(m.def.attack, stats.defense, stats.maxHp);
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
      m.hpBarBg.setPosition(m.sprite.x, m.sprite.y - m.def.height / 2 - 10);
      m.hpBarFill.setPosition(
        m.sprite.x - (40 * (1 - ratio)) / 2,
        m.sprite.y - m.def.height / 2 - 10
      );
      m.hpBarFill.width = 40 * ratio;
      m.label.setPosition(m.sprite.x, m.sprite.y - m.def.height / 2 - 22);
    }
  }

  private applyPlayerDamage(rawAtk: number, defense: number, maxHp: number): void {
    const char = this.store.getActiveCharacter();
    const hit = calculateDamage(rawAtk, 1.0, defense, 0, 1.5, 0.99);
    char.hp = Math.max(0, char.hp - hit.damage);
    this.invulnTimer = 0.6;
    this.combatFsm.applyHitstun(0.2);
    this.spawnFloatingText(this.player.x, this.player.y - 30, `-${hit.damage}`, '#f87171');

    if (char.hp <= 0) {
      char.hp = maxHp;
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
