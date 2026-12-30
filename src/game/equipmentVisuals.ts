export type EquipAnchorSlot = 'hat' | 'weapon' | 'gloves' | 'offhand';

/** Attachment point names that a sprite sheet frame can provide. */
export type EquipAttachKey = 'head' | 'handRight' | 'handLeft';

export interface EquipAttachPoint {
  x: number;
  y: number;
}

/** Each equipment slot follows one body attachment point. */
export const SLOT_ATTACH_KEY: Record<EquipAnchorSlot, EquipAttachKey> = {
  hat: 'head',
  weapon: 'handRight',
  gloves: 'handLeft',
  offhand: 'handLeft',
};

/**
 * Fallback attachment points in rig-local pixels (right-facing, origin at the
 * feet). Used when a sheet has no anchors for the current frame, or when the
 * fallback box sprite is shown.
 */
export const DEFAULT_ATTACH_POINTS: Record<EquipAttachKey, EquipAttachPoint> = {
  head: { x: 0, y: -45 },
  handRight: { x: 11, y: -16 },
  handLeft: { x: -11, y: -16 },
};

export interface EquipmentAnchor {
  /** X offset from playerRig origin (feet) in local pixels (right-facing). */
  offsetX: number;
  /** Y offset from playerRig origin (feet) in local pixels. */
  offsetY: number;
  /** Texture origin (pivot) inside the item sprite. */
  originX: number;
  originY: number;
  /** Rotation in degrees in right-facing local space. Mirrored by playerRig.scaleX. */
  angle: number;
  /** Render depth relative to playerBaseSprite (higher runs above the base). */
  depthOffset: number;
  /** Layer scale relative to the chibi base sprite (not raw PNG size). */
  scaleX: number;
  scaleY: number;
}

export interface EquipmentVisualEntry extends EquipmentAnchor {
  slot: EquipAnchorSlot;
  /** Canonical presentation key, matching the item definition's visualKey. */
  visualKey: string;
  /** Item definition ID alias, used when visualKey is absent or unknown. */
  itemId: string;
  textureKey: string;
  assetPath: string;
}

interface EquipmentVisualDefinition {
  slot: EquipAnchorSlot;
  itemId: string;
  textureKey: string;
  assetPath: string;
  /** Optional per-item overrides; missing fields fall back to the slot anchor. */
  anchor?: Partial<EquipmentAnchor>;
}

/**
 * Measured from player_base_64x64.png (64x64 texture, origin 0.5/1):
 * visible body is 38x57 px; head is 38 px wide at its widest, head top sits at
 * local y = -57, brow/hairline around y = -45, and hands sit near (+-11, -16).
 */
export const PLAYER_BASE_METRICS = {
  textureSizePx: 64,
  visibleWidthPx: 38,
  visibleHeightPx: 57,
  headWidthPx: 38,
  headTopY: -57,
  browY: -45,
  handRight: { x: 11, y: -16 },
  handLeft: { x: -11, y: -16 },
} as const;

const BASE_HEIGHT = PLAYER_BASE_METRICS.visibleHeightPx;
const BASE_HEAD_WIDTH = PLAYER_BASE_METRICS.headWidthPx;

/**
 * Single source of truth for tuning paper-doll anchors.
 * offsetX/offsetY are relative to the slot's attachment point (SLOT_ATTACH_KEY),
 * which moves with the current body animation frame. Items are authored for
 * right-facing; playerRig.scaleX = -1 mirrors the whole rig for left-facing,
 * so do not negate child angles/flipX.
 * These are also the slot fallback defaults for any new visual entry.
 */
export const DEFAULT_EQUIPMENT_ANCHORS: Record<EquipAnchorSlot, EquipmentAnchor> = {
  hat: {
    offsetX: 0,
    offsetY: 0,
    originX: 30.5 / 64,
    originY: 26 / 64,
    angle: 0,
    depthOffset: 2,
    scaleX: (BASE_HEAD_WIDTH * 0.79) / 44,
    scaleY: 4 / 17,
  },
  weapon: {
    offsetX: 0,
    offsetY: 0,
    originX: 26 / 64,
    originY: 41 / 64,
    angle: 0,
    depthOffset: -1,
    scaleX: (BASE_HEIGHT * 0.65) / 54.5,
    scaleY: (BASE_HEIGHT * 0.65) / 54.5,
  },
  gloves: {
    offsetX: 0,
    offsetY: 0,
    originX: 32 / 64,
    originY: 32 / 64,
    angle: 0,
    depthOffset: -1,
    scaleX: (BASE_HEAD_WIDTH * 0.38) / 44,
    scaleY: (BASE_HEAD_WIDTH * 0.38) / 44,
  },
  offhand: {
    offsetX: 0,
    offsetY: 0,
    originX: 32 / 64,
    originY: 32 / 64,
    angle: 0,
    depthOffset: -1,
    scaleX: (BASE_HEAD_WIDTH * 0.38) / 44,
    scaleY: (BASE_HEAD_WIDTH * 0.38) / 44,
  },
};

/**
 * Presentation-only visual definitions keyed by canonical visualKey.
 * Actual files live in public/assets/items/equips/ with the _64x64 suffix.
 * Add new equipment here: visualKey -> itemId + slot + texture. Unlisted
 * items stay hidden. Anchor fields are merged over the slot defaults above.
 */
const EQUIPMENT_VISUAL_DEFINITIONS: Record<string, EquipmentVisualDefinition> = {
  'sweaty-headband': {
    slot: 'hat',
    itemId: 'eq_sweaty_headband',
    textureKey: 'equip_sweaty_headband',
    assetPath: 'assets/items/equips/eq_sweaty_headband_64x64.png',
  },
  'rusty-sword': {
    slot: 'weapon',
    itemId: 'wpn_rusty_sword',
    textureKey: 'equip_rusty_sword',
    assetPath: 'assets/items/equips/wpn_rusty_sword_64x64.png',
  },
  'leather-guards': {
    slot: 'gloves',
    itemId: 'eq_leather_guards',
    textureKey: 'equip_leather_guards',
    assetPath: 'assets/items/equips/eq_leather_guards_64x64.png',
  },
  'oak-buckler': {
    slot: 'offhand',
    itemId: 'eq_oak_buckler',
    textureKey: 'equip_oak_buckler',
    assetPath: 'assets/items/equips/eq_oak_buckler_64x64.png',
  },
};

export function getEquipmentAnchor(slot: EquipAnchorSlot): EquipmentAnchor {
  return DEFAULT_EQUIPMENT_ANCHORS[slot];
}

export const EQUIPMENT_VISUALS: Record<string, EquipmentVisualEntry> = Object.fromEntries(
  Object.entries(EQUIPMENT_VISUAL_DEFINITIONS).map(([visualKey, def]) => {
    const { anchor, ...rest } = def;
    const resolved: EquipmentVisualEntry = {
      ...rest,
      visualKey,
      ...getEquipmentAnchor(def.slot),
      ...anchor,
    };
    return [visualKey, resolved];
  })
);

const EQUIPMENT_VISUALS_BY_ITEM_ID = new Map<string, EquipmentVisualEntry>(
  Object.values(EQUIPMENT_VISUALS).map((entry) => [entry.itemId, entry])
);

export function resolveEquipmentVisual(
  defId: string | undefined,
  visualKey?: string
): EquipmentVisualEntry | undefined {
  if (visualKey && EQUIPMENT_VISUALS[visualKey]) {
    return EQUIPMENT_VISUALS[visualKey];
  }
  return defId ? EQUIPMENT_VISUALS_BY_ITEM_ID.get(defId) : undefined;
}

export function getEquipDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('equipDebug') === '1';
  } catch {
    return false;
  }
}
