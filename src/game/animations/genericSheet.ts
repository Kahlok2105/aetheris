import type Phaser from 'phaser';

export type SpriteCategory = 'player' | 'npc' | 'mobs';

export interface GenericSheetPivot {
  x: number;
  y: number;
}

export interface GenericSheetAnimDef {
  fps: number;
  loopMode: 'loop' | 'once';
  frames: number[];
}

export interface GenericSheetAnchor {
  /** X position in frame-local pixels (right-facing, from frame top-left). */
  x: number;
  /** Y position in frame-local pixels (right-facing, from frame top-left). */
  y: number;
}

export interface GenericSheetFrameDef {
  index: number;
  animation?: string;
  frame?: number;
  x: number;
  y: number;
  w: number;
  h: number;
  durationMs?: number;
  /** Optional attachment points (for example head, handLeft, handRight). */
  anchors?: Record<string, GenericSheetAnchor>;
}

export interface GenericSheetJson {
  name: string;
  image: string;
  frameWidth: number;
  frameHeight: number;
  sheetWidth: number;
  sheetHeight: number;
  pivot: GenericSheetPivot;
  scale?: number;
  animations: Record<string, GenericSheetAnimDef>;
  frames: GenericSheetFrameDef[];
}

export interface RegisteredSheetMeta {
  name: string;
  textureKey: string;
  animPrefix: string;
  pivot: GenericSheetPivot;
  scale: number;
  frameWidth: number;
  frameHeight: number;
  animationKeys: string[];
  firstFrameRect: { x: number; y: number; w: number; h: number } | null;
  /** Attachment points per frame key (the string frame index used by animations). */
  frameAnchors: Record<string, Record<string, GenericSheetAnchor>>;
}

export interface SpriteSheetSpec {
  id: string;
  category: SpriteCategory;
  baseName: string;
  textureKey: string;
  jsonKey: string;
  animPrefix: string;
  /** Direction the sprite is drawn facing in its source PNG (1 = right, -1 = left). */
  defaultFacing?: 1 | -1;
}

export const SPRITE_SUBFOLDERS: Record<SpriteCategory, string> = {
  player: 'assets/sprites/player',
  npc: 'assets/sprites/npc',
  mobs: 'assets/sprites/mobs',
};

export function getSpriteSheetPaths(
  category: SpriteCategory,
  baseName: string
): { pngPath: string; jsonPath: string } {
  const folder = SPRITE_SUBFOLDERS[category];
  return {
    pngPath: `${folder}/${baseName}.png`,
    jsonPath: `${folder}/${baseName}.json`,
  };
}

export const PLAYER_SHEET_SPEC: SpriteSheetSpec = {
  id: 'player_base',
  category: 'player',
  baseName: 'playerbase_sheet',
  textureKey: 'player_base_sheet',
  jsonKey: 'player_base_sheet_json',
  animPrefix: 'player',
};

export const NPC_SHEET_SPECS: readonly SpriteSheetSpec[] = [
  {
    id: 'npc_blacksmith_kael',
    category: 'npc',
    baseName: 'npc_blacksmith_kael_64x64_sheet',
    textureKey: 'npc_blacksmith_kael_sheet',
    jsonKey: 'npc_blacksmith_kael_sheet_json',
    animPrefix: 'npc_blacksmith_kael',
    defaultFacing: -1,
  },
  {
    id: 'npc_elder_rowan',
    category: 'npc',
    baseName: 'npc_elder_rowan_64x64_sheet',
    textureKey: 'npc_elder_rowan_sheet',
    jsonKey: 'npc_elder_rowan_sheet_json',
    animPrefix: 'npc_elder_rowan',
    defaultFacing: -1,
  },
  {
    id: 'npc_keeper_mira',
    category: 'npc',
    baseName: 'npc_keeper_mir_64x64_sheet',
    textureKey: 'npc_keeper_mira_sheet',
    jsonKey: 'npc_keeper_mira_sheet_json',
    animPrefix: 'npc_keeper_mira',
    defaultFacing: -1,
  },
  {
    id: 'npc_merchant_lyra',
    category: 'npc',
    baseName: 'npc_merchant_lyra_64x64_sheet',
    textureKey: 'npc_merchant_lyra_sheet',
    jsonKey: 'npc_merchant_lyra_sheet_json',
    animPrefix: 'npc_merchant_lyra',
    defaultFacing: 1,
  },
];

/**
 * Staged mob sheets under public/assets/sprites/mobs/.
 * Unlisted mobs remain on procedural placeholder textures until their sheets land.
 */
export const MOB_SHEET_SPECS: readonly SpriteSheetSpec[] = [
  {
    id: 'forest_rabbit',
    category: 'mobs',
    baseName: 'forest_rabbit_sheet',
    textureKey: 'mob_forest_rabbit_sheet',
    jsonKey: 'mob_forest_rabbit_sheet_json',
    animPrefix: 'forest_rabbit',
  },
  {
    id: 'spore_mushroom',
    category: 'mobs',
    baseName: 'spore_mushroom_sheet',
    textureKey: 'mob_spore_mushroom_sheet',
    jsonKey: 'mob_spore_mushroom_sheet_json',
    animPrefix: 'spore_mushroom',
  },
  {
    id: 'moss_slime',
    category: 'mobs',
    baseName: 'moss_slime_sheet',
    textureKey: 'mob_moss_slime_sheet',
    jsonKey: 'mob_moss_slime_sheet_json',
    animPrefix: 'moss_slime',
  },
  {
    id: 'moss_slime_king',
    category: 'mobs',
    baseName: 'moss_slime_king_sheet',
    textureKey: 'mob_moss_slime_king_sheet',
    jsonKey: 'mob_moss_slime_king_sheet_json',
    animPrefix: 'moss_slime_king',
  },
  {
    id: 'dew_slime',
    category: 'mobs',
    baseName: 'dew_slime_sheet',
    textureKey: 'mob_dew_slime_sheet',
    jsonKey: 'mob_dew_slime_sheet_json',
    animPrefix: 'dew_slime',
  },
  {
    id: 'dandy_puff',
    category: 'mobs',
    baseName: 'dandy_puff_sheet',
    textureKey: 'mob_dandy_puff_sheet',
    jsonKey: 'mob_dandy_puff_sheet_json',
    animPrefix: 'dandy_puff',
  },
  {
    id: 'pebble_beetle',
    category: 'mobs',
    baseName: 'pebble_beetle_sheet',
    textureKey: 'mob_pebble_beetle_sheet',
    jsonKey: 'mob_pebble_beetle_sheet_json',
    animPrefix: 'pebble_beetle',
  },
];

/**
 * Wired animation names per mob sheet. Clips that are not listed stay
 * registered from the manifest but are not driven by enemy AI.
 */
export interface MobAnimSet {
  idle: string;
  move: string;
  attack?: string;
  hurt?: string;
  /** Reserved for the Elite variant only (for example Spore Puff). */
  special?: string;
}

export const MOB_ANIM_SETS: Record<string, MobAnimSet> = {
  forest_rabbit: {
    idle: 'Idle',
    move: 'Hop',
    attack: 'Headbutt',
    hurt: 'Hurt',
  },
  spore_mushroom: {
    idle: 'Idle',
    move: 'Waddle',
    attack: 'Headbonk',
    hurt: 'Hurt',
    special: 'Spore Puff',
  },
  moss_slime: {
    idle: 'Idle',
    move: 'Hop',
    hurt: 'Hurt',
  },
  moss_slime_king: {
    idle: 'Idle',
    move: 'Slither',
    attack: 'Ground Slam',
    hurt: 'Hurt',
  },
  // New sheets have no Hurt clip; hits show damage and knockback only.
  dew_slime: {
    idle: 'Idle',
    move: 'Hop',
    attack: 'Gel Bump',
  },
  dandy_puff: {
    idle: 'Idle',
    move: 'Hop',
    attack: 'Leaf Slap',
  },
  pebble_beetle: {
    idle: 'Idle',
    move: 'Hop',
    attack: 'Horn Butt',
  },
};

export function getMobAnimSet(sheetId: string): MobAnimSet {
  return MOB_ANIM_SETS[sheetId] ?? { idle: 'Idle', move: 'Walk' };
}

export function getNpcSheetSpec(npcId: string): SpriteSheetSpec | undefined {
  return NPC_SHEET_SPECS.find((s) => s.id === npcId);
}

export function getMobSheetSpec(monsterId: string): SpriteSheetSpec | undefined {
  return MOB_SHEET_SPECS.find((s) => s.id === monsterId);
}

export function buildAnimationKey(animPrefix: string, animName: string): string {
  return `${animPrefix}_${animName.toLowerCase()}`;
}

/**
 * Converts a frame-local anchor pixel into sprite-local pixels (for example
 * rig-local space where the sprite origin sits at the feet).
 */
export function resolveFrameAnchorLocal(
  anchor: GenericSheetAnchor,
  sheet: {
    pivot: GenericSheetPivot;
    frameWidth: number;
    frameHeight: number;
    scale: number;
  },
  spriteX: number,
  spriteY: number
): { x: number; y: number } {
  return {
    x: spriteX + (anchor.x - sheet.frameWidth * sheet.pivot.x) * sheet.scale,
    y: spriteY + (anchor.y - sheet.frameHeight * sheet.pivot.y) * sheet.scale,
  };
}

export function parseGenericSheetJson(raw: unknown): GenericSheetJson | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.name !== 'string' ||
    typeof obj.image !== 'string' ||
    typeof obj.frameWidth !== 'number' ||
    typeof obj.frameHeight !== 'number' ||
    !Array.isArray(obj.frames) ||
    !obj.animations ||
    typeof obj.animations !== 'object'
  ) {
    return null;
  }

  const rawPivot = obj.pivot as Record<string, unknown> | undefined;
  const pivot: GenericSheetPivot = {
    x: typeof rawPivot?.x === 'number' ? rawPivot.x : 0.5,
    y: typeof rawPivot?.y === 'number' ? rawPivot.y : 1,
  };

  const frames: GenericSheetFrameDef[] = [];
  for (const f of obj.frames) {
    if (!f || typeof f !== 'object') continue;
    const fr = f as Record<string, unknown>;
    if (
      typeof fr.index === 'number' &&
      typeof fr.x === 'number' &&
      typeof fr.y === 'number' &&
      typeof fr.w === 'number' &&
      typeof fr.h === 'number'
    ) {
      const anchors: Record<string, GenericSheetAnchor> | undefined = {};
      if (fr.anchors && typeof fr.anchors === 'object') {
        for (const [anchorName, rawAnchor] of Object.entries(
          fr.anchors as Record<string, unknown>
        )) {
          if (!rawAnchor || typeof rawAnchor !== 'object') continue;
          const a = rawAnchor as Record<string, unknown>;
          if (typeof a.x === 'number' && typeof a.y === 'number') {
            anchors[anchorName] = { x: a.x, y: a.y };
          }
        }
      }
      frames.push({
        index: fr.index,
        animation: typeof fr.animation === 'string' ? fr.animation : undefined,
        frame: typeof fr.frame === 'number' ? fr.frame : undefined,
        x: fr.x,
        y: fr.y,
        w: fr.w,
        h: fr.h,
        durationMs: typeof fr.durationMs === 'number' ? fr.durationMs : undefined,
        anchors: anchors && Object.keys(anchors).length > 0 ? anchors : undefined,
      });
    }
  }

  if (frames.length === 0) return null;

  const animations: Record<string, GenericSheetAnimDef> = {};
  for (const [animName, rawDef] of Object.entries(
    obj.animations as Record<string, unknown>
  )) {
    if (!rawDef || typeof rawDef !== 'object') continue;
    const def = rawDef as Record<string, unknown>;
    if (
      typeof def.fps === 'number' &&
      (def.loopMode === 'loop' || def.loopMode === 'once') &&
      Array.isArray(def.frames)
    ) {
      const indices = def.frames.filter((n): n is number => typeof n === 'number');
      if (indices.length > 0) {
        animations[animName] = {
          fps: def.fps,
          loopMode: def.loopMode,
          frames: indices,
        };
      }
    }
  }

  return {
    name: obj.name,
    image: obj.image,
    frameWidth: obj.frameWidth,
    frameHeight: obj.frameHeight,
    sheetWidth: typeof obj.sheetWidth === 'number' ? obj.sheetWidth : 0,
    sheetHeight: typeof obj.sheetHeight === 'number' ? obj.sheetHeight : 0,
    pivot,
    scale: typeof obj.scale === 'number' ? obj.scale : 1,
    animations,
    frames,
  };
}

export function getAnimationConfigs(
  data: GenericSheetJson,
  animPrefix: string
): Array<{
  key: string;
  frameIndices: number[];
  frameRate: number;
  repeat: number;
}> {
  return Object.entries(data.animations).map(([animName, def]) => ({
    key: buildAnimationKey(animPrefix, animName),
    frameIndices: def.frames,
    frameRate: def.fps,
    repeat: def.loopMode === 'loop' ? -1 : 0,
  }));
}

const warnedMissingSheets = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (warnedMissingSheets.has(key)) return;
  warnedMissingSheets.add(key);
  console.warn(message);
}

/**
 * Idempotently slices exact frame rectangles onto a Phaser texture and
 * registers animations from a generic spritesheet JSON manifest.
 */
export function registerGenericSheet(
  scene: Phaser.Scene,
  textureKey: string,
  jsonKey: string,
  animPrefix: string
): RegisteredSheetMeta | null {
  if (!scene.textures.exists(textureKey)) {
    warnOnce(
      `tex:${textureKey}`,
      `[genericSheet] Missing texture "${textureKey}" for "${animPrefix}"; using fallback visuals.`
    );
    return null;
  }

  if (!scene.cache.json.exists(jsonKey)) {
    warnOnce(
      `json:${jsonKey}`,
      `[genericSheet] Missing JSON "${jsonKey}" for "${animPrefix}"; using fallback visuals.`
    );
    return null;
  }

  const data = parseGenericSheetJson(scene.cache.json.get(jsonKey));
  if (!data) {
    warnOnce(
      `parse:${jsonKey}`,
      `[genericSheet] Invalid spritesheet JSON "${jsonKey}" for "${animPrefix}"; using fallback visuals.`
    );
    return null;
  }

  const tex = scene.textures.get(textureKey);
  tex.setFilter(0 as Phaser.Textures.FilterMode); // Phaser.Textures.FilterMode.NEAREST

  for (const f of data.frames) {
    const frameKey = String(f.index);
    if (!tex.has(frameKey)) {
      tex.add(frameKey, 0, f.x, f.y, f.w, f.h);
    }
  }

  const animationKeys: string[] = [];
  for (const cfg of getAnimationConfigs(data, animPrefix)) {
    animationKeys.push(cfg.key);
    if (!scene.anims.exists(cfg.key)) {
      const frames = cfg.frameIndices
        .filter((idx) => tex.has(String(idx)))
        .map((idx) => ({ key: textureKey, frame: String(idx) }));
      if (frames.length > 0) {
        scene.anims.create({
          key: cfg.key,
          frames,
          frameRate: cfg.frameRate,
          repeat: cfg.repeat,
        });
      }
    }
  }

  const frameAnchors: Record<string, Record<string, GenericSheetAnchor>> = {};
  for (const f of data.frames) {
    if (f.anchors && Object.keys(f.anchors).length > 0) {
      frameAnchors[String(f.index)] = f.anchors;
    }
  }

  const first = data.frames[0];
  return {
    name: data.name,
    textureKey,
    animPrefix,
    pivot: data.pivot,
    scale: data.scale ?? 1,
    frameWidth: data.frameWidth,
    frameHeight: data.frameHeight,
    animationKeys,
    firstFrameRect: first
      ? { x: first.x, y: first.y, w: first.w, h: first.h }
      : null,
    frameAnchors,
  };
}
