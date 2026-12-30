import { ITEM_DEFINITIONS } from '../../core/data/items';
import type { WeaponKind } from '../../core/models/types';

export type WeaponAttackMode = 'basic' | 'skill';
export type WeaponImpactStyle = 'slash' | 'stab' | 'projectile';

interface WeaponSwingDef {
  /** Local right-facing rotation offset in degrees at the start (windup) pose. */
  fromAngle: number;
  /** Local right-facing rotation offset in degrees at the contact pose. */
  toAngle: number;
  /** Local right-facing X offset in px at the start pose. */
  fromX: number;
  /** Local right-facing X offset in px at the contact pose. */
  toX: number;
  hitMs: number;
  recoveryMs: number;
  skill: { hitMs: number; recoveryMs: number };
  impact: WeaponImpactStyle;
}

export interface WeaponAttackTiming {
  kind: WeaponKind;
  mode: WeaponAttackMode;
  bodyAnimKey: 'player_attack' | 'player_skill';
  fromAngle: number;
  toAngle: number;
  fromX: number;
  toX: number;
  /** Time from swing start to the contact frame (damage lands here). */
  hitMs: number;
  /** Time from the contact frame back to the rest pose. */
  recoveryMs: number;
  totalMs: number;
  impact: WeaponImpactStyle;
}

export const DEFAULT_WEAPON_KIND: WeaponKind = 'sword';

/**
 * Swing profiles in right-facing local space. The weapon layer pivots on its
 * grip origin (weapon anchor), and playerRig.scaleX mirrors the whole rig for
 * left-facing, so angles and offsets here are never negated for facing.
 */
export const WEAPON_SWING_PROFILES: Record<WeaponKind, WeaponSwingDef> = {
  sword: {
    fromAngle: -55,
    toAngle: 70,
    fromX: 0,
    toX: 2,
    hitMs: 110,
    recoveryMs: 110,
    skill: { hitMs: 170, recoveryMs: 250 },
    impact: 'slash',
  },
  greatsword: {
    // Two-handed: wider arc and slower windup/recovery than a one-handed sword.
    fromAngle: -80,
    toAngle: 95,
    fromX: -3,
    toX: 6,
    hitMs: 190,
    recoveryMs: 210,
    skill: { hitMs: 280, recoveryMs: 380 },
    impact: 'slash',
  },
  axe: {
    fromAngle: -85,
    toAngle: 95,
    fromX: 0,
    toX: 2,
    hitMs: 170,
    recoveryMs: 170,
    skill: { hitMs: 240, recoveryMs: 320 },
    impact: 'slash',
  },
  greataxe: {
    // Two-handed: heavier and slower than a one-handed axe.
    fromAngle: -100,
    toAngle: 110,
    fromX: -3,
    toX: 5,
    hitMs: 240,
    recoveryMs: 250,
    skill: { hitMs: 320, recoveryMs: 420 },
    impact: 'slash',
  },
  dagger: {
    fromAngle: -10,
    toAngle: 18,
    fromX: -4,
    toX: 16,
    hitMs: 60,
    recoveryMs: 90,
    skill: { hitMs: 110, recoveryMs: 220 },
    impact: 'stab',
  },
  spear: {
    // Long forward thrust with a deeper lunge than the dagger.
    fromAngle: -6,
    toAngle: 4,
    fromX: -10,
    toX: 26,
    hitMs: 95,
    recoveryMs: 120,
    skill: { hitMs: 150, recoveryMs: 240 },
    impact: 'stab',
  },
  bow: {
    fromAngle: -8,
    toAngle: 10,
    fromX: -5,
    toX: 1,
    hitMs: 190,
    recoveryMs: 150,
    skill: { hitMs: 230, recoveryMs: 280 },
    impact: 'projectile',
  },
  staff: {
    fromAngle: -25,
    toAngle: 35,
    fromX: -2,
    toX: 3,
    hitMs: 220,
    recoveryMs: 180,
    skill: { hitMs: 280, recoveryMs: 300 },
    impact: 'projectile',
  },
};

const WEAPON_KINDS: readonly WeaponKind[] = [
  'greatsword',
  'greataxe',
  'sword',
  'axe',
  'spear',
  'bow',
  'dagger',
  'staff',
];

export function getWeaponAttackProfile(
  kind: WeaponKind,
  mode: WeaponAttackMode = 'basic'
): WeaponAttackTiming {
  const def = WEAPON_SWING_PROFILES[kind] ?? WEAPON_SWING_PROFILES[DEFAULT_WEAPON_KIND];
  const timing =
    mode === 'skill'
      ? def.skill
      : { hitMs: def.hitMs, recoveryMs: def.recoveryMs };
  return {
    kind,
    mode,
    bodyAnimKey: mode === 'skill' ? 'player_skill' : 'player_attack',
    fromAngle: def.fromAngle,
    toAngle: def.toAngle,
    fromX: def.fromX,
    toX: def.toX,
    hitMs: timing.hitMs,
    recoveryMs: timing.recoveryMs,
    totalMs: timing.hitMs + timing.recoveryMs,
    impact: def.impact,
  };
}

export function resolveWeaponKind(defId: string | undefined): WeaponKind {
  if (!defId) return DEFAULT_WEAPON_KIND;
  const def = ITEM_DEFINITIONS[defId];
  if (def?.weaponKind) return def.weaponKind;
  const haystack = `${defId} ${def?.name ?? ''}`.toLowerCase();
  for (const kind of WEAPON_KINDS) {
    if (kind === 'sword') continue;
    if (haystack.includes(kind)) return kind;
  }
  return DEFAULT_WEAPON_KIND;
}

/**
 * Playback rate for a fixed body clip so it finishes near the swing profile
 * duration. Clamped so clips never become unreadable or near-instant.
 */
export function computeAnimTimeScale(
  clipDurationMs: number,
  targetDurationMs: number
): number {
  if (
    !Number.isFinite(clipDurationMs) ||
    !Number.isFinite(targetDurationMs) ||
    clipDurationMs <= 0 ||
    targetDurationMs <= 0
  ) {
    return 1;
  }
  const raw = clipDurationMs / targetDurationMs;
  return Math.min(3, Math.max(0.5, raw));
}
