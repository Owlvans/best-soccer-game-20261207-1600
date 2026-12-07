// input.js — keyboard + mouse, edge-triggered actions. The game never reads
// keys anywhere else, so rebinding or adding touch later touches one file.
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';
export const ACTION_SPRINT = 'sprint';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const KEYMAP = {
  pass: [' ', 'z', 'Z'],
  shoot: ['x', 'X'],
  sprint: ['Shift', 'c', 'C'],
  confirm: ['Enter'],
  pause: ['p', 'P', 'Escape'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const move = { x: 0, y: 0 };
  let mouse = { x: 0, y: 0, clicked: false, rightClicked: false };

  function codeOf(e) { return e.key.length === 1 ? e.key : e.key; }

  function onKeyDown(e) {
    const k = codeOf(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (!held.has(k)) pressed.add(k);
    held.add(k);
  }
  function onKeyUp(e) { held.delete(codeOf(e)); }
  function onBlur() { held.clear(); pressed.clear(); }

  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 1280;
    mouse.y = ((e.clientY - r.top) / r.height) * 720;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    if (e.button === 0) mouse.clicked = true;
    if (e.button === 2) mouse.rightClicked = true;
  }
  function onContext(e) { e.preventDefault(); }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContext);

  function anyHeld(action) {
    return KEYMAP[action].some((k) => held.has(k));
  }
  function anyPressed(action) {
    return KEYMAP[action].some((k) => pressed.has(k));
  }

  return {
    // Read once per frame; call after the world has consumed the frame.
    update() {
      let x = 0; let y = 0;
      if (held.has('ArrowLeft') || held.has('a') || held.has('A')) x -= 1;
      if (held.has('ArrowRight') || held.has('d') || held.has('D')) x += 1;
      if (held.has('ArrowUp') || held.has('w') || held.has('W')) y -= 1;
      if (held.has('ArrowDown') || held.has('s') || held.has('S')) y += 1;
      const len = Math.hypot(x, y) || 1;
      move.x = x / len; move.y = y / len;
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
      mouse.rightClicked = false;
    },
    move,
    get mouse() { return mouse; },
    get anyKey() { return held.size > 0 || pressed.size > 0; },
    passPressed() { return anyPressed(ACTION_PASS) || mouse.clicked; },
    shootPressed() { return anyPressed(ACTION_SHOOT) || mouse.rightClicked; },
    shootHeld() { return anyHeld(ACTION_SHOOT); },
    sprintHeld() { return anyHeld(ACTION_SPRINT); },
    confirmPressed() { return anyPressed(ACTION_CONFIRM) || mouse.clicked; },
    pausePressed() { return anyPressed(ACTION_PAUSE); },
    wasPressed(action) { return anyPressed(action); },
  };
}
