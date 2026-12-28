export const MAX_RENDER_PIXEL_RATIO = 3;

/**
 * Pixel ratio used for the Phaser canvas backing store and world text textures.
 * Rendering at the device ratio keeps the world and its labels sharp on
 * high-density screens without letting memory use grow without limit.
 */
export function getRenderPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  return Math.min(
    MAX_RENDER_PIXEL_RATIO,
    Math.max(1, window.devicePixelRatio || 1)
  );
}
