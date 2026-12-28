import Phaser from 'phaser';

export interface VirtualTouchState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  skillPressed: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean];
}

export class InputManager {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private inputLocked = false;

  private touch: VirtualTouchState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    interactPressed: false,
    skillPressed: [false, false, false, false, false, false, false, false],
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
      four: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      five: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      six: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SIX),
      seven: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SEVEN),
      eight: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.EIGHT),
      shift: scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
    };
  }

  setInputLocked(locked: boolean): void {
    this.inputLocked = locked;
    if (locked) {
      this.touch.left = false;
      this.touch.right = false;
      this.touch.up = false;
      this.touch.down = false;
      this.touch.jumpPressed = false;
      this.touch.interactPressed = false;
      this.touch.skillPressed = [false, false, false, false, false, false, false, false];
    }
  }

  isInputLocked(): boolean {
    return this.inputLocked;
  }

  setTouchDirection(dir: 'left' | 'right' | 'up' | 'down', active: boolean): void {
    if (this.inputLocked) return;
    this.touch[dir] = active;
  }

  triggerTouchJump(): void {
    if (this.inputLocked) return;
    this.touch.jumpPressed = true;
  }

  triggerTouchInteract(): void {
    if (this.inputLocked) return;
    this.touch.interactPressed = true;
  }

  triggerTouchSkill(slot: 0 | 1 | 2 | 3): void {
    if (this.inputLocked) return;
    this.touch.skillPressed[slot] = true;
  }

  getMoveX(): number {
    if (this.inputLocked) return 0;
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
    if (this.inputLocked) return false;
    return (
      this.touch.up ||
      Boolean(this.cursors?.up.isDown) ||
      Boolean(this.keys.w?.isDown)
    );
  }

  isDownHeld(): boolean {
    if (this.inputLocked) return false;
    return (
      this.touch.down ||
      Boolean(this.cursors?.down.isDown) ||
      Boolean(this.keys.s?.isDown)
    );
  }

  consumeJumpPressed(): boolean {
    if (this.inputLocked) return false;
    const kb =
      Phaser.Input.Keyboard.JustDown(this.keys.space) ||
      (this.cursors ? Phaser.Input.Keyboard.JustDown(this.cursors.up) : false);
    const touch = this.touch.jumpPressed;
    this.touch.jumpPressed = false;
    return kb || touch;
  }

  consumeInteractPressed(): boolean {
    if (this.inputLocked) return false;
    const kb = this.keys.e ? Phaser.Input.Keyboard.JustDown(this.keys.e) : false;
    const touch = this.touch.interactPressed;
    this.touch.interactPressed = false;
    return kb || touch;
  }

  consumeSkillPressed(slot: 0 | 1 | 2 | 3): boolean {
    return this.consumeHotbarPressed(slot);
  }

  consumeHotbarPressed(slot: number): boolean {
    if (this.inputLocked || slot < 0 || slot >= 8) return false;
    const keyMap = [
      this.keys.one,
      this.keys.two,
      this.keys.three,
      this.keys.four,
      this.keys.five,
      this.keys.six,
      this.keys.seven,
      this.keys.eight,
    ];
    const key = keyMap[slot];
    const kb =
      (key ? Phaser.Input.Keyboard.JustDown(key) : false) ||
      (slot === 1 && this.keys.shift
        ? Phaser.Input.Keyboard.JustDown(this.keys.shift)
        : false);
    const touch = this.touch.skillPressed[slot] ?? false;
    this.touch.skillPressed[slot] = false;
    return kb || touch;
  }
}

export const sharedInput = new InputManager();
