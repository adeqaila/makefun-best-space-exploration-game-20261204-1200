// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses
// (confirm, pause, the 1/2/3 trade-off choices) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost or counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CHOICE_1 = 4;
export const ACTION_CHOICE_2 = 8;
export const ACTION_CHOICE_3 = 16;

const KEYS = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let brake = false;

  window.addEventListener('keydown', (event) => {
    if (KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      brake = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter' && !event.repeat) { actions |= ACTION_CONFIRM; return; }
    if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) { actions |= ACTION_PAUSE; return; }
    if (event.code === 'Digit1' && !event.repeat) { actions |= ACTION_CHOICE_1; return; }
    if (event.code === 'Digit2' && !event.repeat) { actions |= ACTION_CHOICE_2; return; }
    if (event.code === 'Digit3' && !event.repeat) { actions |= ACTION_CHOICE_3; return; }
  });
  window.addEventListener('keyup', (event) => {
    if (KEYS[event.code]) held.delete(event.code);
    if (event.code === 'Space') brake = false;
  });
  window.addEventListener('blur', () => { held.clear(); brake = false; });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  return {
    /** Unit thrust vector from the held keys, or null when nothing is held. */
    thrustVector() {
      let x = 0, y = 0;
      for (const code of held) { x += KEYS[code][0]; y += KEYS[code][1]; }
      if (x === 0 && y === 0) return null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    braking() { return brake; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
