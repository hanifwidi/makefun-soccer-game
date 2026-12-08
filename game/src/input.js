// Keyboard and mouse input for Sunset Strikers. The game reads movement as
// an axis each frame and actions as edge-triggered "just pressed" flags that
// the world consumes once, so a held key never double-fires a pass or a shot.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last frame was consumed
    this.mouseX = 0;
    this.mouseY = 0;
    this.pointerReady = false;
    this.mouseClicked = false; // a click since the last frame was consumed
    this.mouseDown = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.consumeFrame();
      this.mouseDown = false;
    });
    const readPointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = event.clientX - rect.left;
      this.mouseY = event.clientY - rect.top;
      this.pointerReady = true;
    };
    canvas.addEventListener('pointermove', readPointer);
    canvas.addEventListener('pointerdown', (event) => {
      readPointer(event);
      this.mouseDown = true;
      this.mouseClicked = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  isDown(key) {
    return this.keys.has(key);
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  // Movement axis from WASD or the arrow keys, normalised to length 1.
  moveAxis() {
    let x = 0;
    let y = 0;
    if (this.isDown('a') || this.isDown('arrowleft')) x -= 1;
    if (this.isDown('d') || this.isDown('arrowright')) x += 1;
    if (this.isDown('w') || this.isDown('arrowup')) y -= 1;
    if (this.isDown('s') || this.isDown('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.sqrt(2);
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  get sprint() {
    return this.isDown('shift');
  }

  // Call once per frame after the world has read the input.
  consumeFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}
