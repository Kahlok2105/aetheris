import Phaser from 'phaser';
import type { GameStore } from '../core/store/gameStore';
import { getRenderPixelRatio } from './renderScale';
import { WorldScene } from './scenes/WorldScene';

export interface PhaserAppHandle {
  game: Phaser.Game;
  getWorldScene: () => WorldScene | null;
}

export function createPhaserGame(
  parentId: string,
  store: GameStore
): PhaserAppHandle {
  const worldScene = new WorldScene();
  const dpr = getRenderPixelRatio();
  const parent =
    typeof document === 'undefined' ? null : document.getElementById(parentId);

  const measure = () => {
    const width =
      parent?.clientWidth ||
      (typeof window === 'undefined' ? 960 : window.innerWidth) ||
      960;
    const height =
      parent?.clientHeight ||
      (typeof window === 'undefined' ? 540 : window.innerHeight) ||
      540;
    return { width, height };
  };

  const initial = measure();

  // The canvas backing store matches the device pixel ratio (W * dpr), while the
  // ScaleManager zoom sets the CSS size back to the container size (W).
  // The main camera zooms by dpr in WorldScene so the world view stays the same.
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: parentId,
    width: Math.max(1, Math.round(initial.width * dpr)),
    height: Math.max(1, Math.round(initial.height * dpr)),
    backgroundColor: '#0f172a',
    render: {
      pixelArt: true,
      roundPixels: true,
      antialias: false,
    },
    scale: {
      mode: Phaser.Scale.NONE,
      zoom: 1 / dpr,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 980 },
        debug: false,
      },
    },
    scene: [worldScene],
  });

  const applySize = () => {
    const { width, height } = measure();
    if (width <= 0 || height <= 0) return;
    const backingWidth = Math.max(1, Math.round(width * dpr));
    const backingHeight = Math.max(1, Math.round(height * dpr));
    if (
      game.scale.width !== backingWidth ||
      game.scale.height !== backingHeight
    ) {
      game.scale.resize(backingWidth, backingHeight);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', applySize);
  }
  if (typeof ResizeObserver !== 'undefined' && parent) {
    const ro = new ResizeObserver(applySize);
    ro.observe(parent);
  }

  game.scene.start('WorldScene', { store });

  return {
    game,
    getWorldScene: () => {
      const s = game.scene.getScene('WorldScene');
      return s instanceof WorldScene ? s : null;
    },
  };
}
