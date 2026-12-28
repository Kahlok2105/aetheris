import Phaser from 'phaser';
import type { GameStore } from '../core/store/gameStore';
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

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: parentId,
    width: 960,
    height: 540,
    backgroundColor: '#0f172a',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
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

  game.scene.start('WorldScene', { store });

  return {
    game,
    getWorldScene: () => {
      const s = game.scene.getScene('WorldScene');
      return s instanceof WorldScene ? s : null;
    },
  };
}
