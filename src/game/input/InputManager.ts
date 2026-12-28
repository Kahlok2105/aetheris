import Phaser from 'phaser';

export interface VirtualTouchState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  skillPressed: [boolean, boolean, boolean, boolean];
}

export class InputManager {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};

  private touch: VirtualTouchState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    interactPressed: false,
    skillPressed: [false, false, false, false],
  };

  attachScene(scene: Phaser.Scene): void {
    if (!scene.input.keyboard) return;
    this.cursors = scene.input.keyboard.createCursorKeys();
    this.keys = {
      a: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      d: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      w: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      s: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      space: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      e: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      one: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      two: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      three: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      shift: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
    };
  }

  setTouchDirection(dir: 'left' | 'right' | 'up' | 'down', active: boolean): void {
    this.touch[dir] = active;
  }

  triggerTouchJump(): void {
    this.touch.jumpPressed = true;
  }

  triggerTouchInteract(): void {
    this.touch.interactPressed = true;
  }

  triggerTouchSkill(slot: 0 | 1 | 2 | 3): void {
    this.touch.skillPressed[slot] = true;
  }

  getMoveX(): number {
    const left =
      this.touch.left ||
      Boolean(this.cursors?.left.isDown) ||
      Boolean(this.keys.a?.isDown);
    const right =
      this.touch.right ||
      Boolean(this.cursors?.right.isDown) ||
      Boolean(this.keys.d?.isDown);
    if (left && !right) return -1;
    if (right && !left) return 1;
    return 0;
  }

  isUpHeld(): boolean {
    return (
      this.touch.up ||
      Boolean(this.cursors?.up.isDown) ||
      Boolean(this.keys.w?.isDown)
    );
  }

  isDownHeld(): boolean {
    return (
      this.touch.down ||
      Boolean(this.cursors?.down.isDown) ||
      Boolean(this.keys.s?.isDown)
    );
  }

  consumeJumpPressed(): boolean {
    const kb =
      Phaser.Input.Keyboard.JustDown(this.keys.space) ||
      (this.cursors ? Phaser.Input.Keyboard.JustDown(this.cursors.up) : false);
    const touch = this.touch.jumpPressed;
    this.touch.jumpPressed = false;
    return kb || touch;
  }

  consumeInteractPressed(): boolean {
    const kb = this.keys.e ? Phaser.Input.Keyboard.JustDown(this.keys.e) : false;
    const touch = this.touch.interactPressed;
    this.touch.interactPressed = false;
    return kb || touch;
  }

  consumeSkillPressed(slot: 0 | 1 | 2 | 3): boolean {
    const keyMap = [this.keys.one, this.keys.two, this.keys.three, this.keys.shift];
    const key = keyMap[slot];
    const kb = key ? Phaser.Input.Keyboard.JustDown(key) : false;
    const touch = this.touch.skillPressed[slot];
    this.touch.skillPressed[slot] = false;
    return kb || touch;
  }
}

export const sharedInput = new InputManager();
