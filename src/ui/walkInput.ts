export interface WalkInputBindings {
  isActive(): boolean;
  onLook(deltaYaw: number, deltaPitch: number): void;
  onStepTap(vx: number, vy: number): void;
}

export function bindWalkInputs(canvas: HTMLCanvasElement, hooks: WalkInputBindings) {
  const stickZone = document.querySelector<HTMLElement>('#stickZone')!;
  const stickKnob = document.querySelector<HTMLElement>('#stickKnob')!;
  const lookLeft = document.querySelector<HTMLButtonElement>('#lookLeft')!;
  const lookRight = document.querySelector<HTMLButtonElement>('#lookRight')!;

  let stickVec: [number, number] = [0, 0];
  let buttonVec: [number, number] = [0, 0];
  const keys = new Set<string>();
  let stickPointer: number | null = null;
  let lookPointer: number | null = null;
  let lookPrev: [number, number] = [0, 0];

  function updateStick(clientX: number, clientY: number) {
    const rect = stickZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    stickVec = [dx / maxR, -dy / maxR];
  }

  stickZone.addEventListener('pointerdown', e => {
    if (!hooks.isActive()) return;
    stickPointer = e.pointerId;
    stickZone.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });
  stickZone.addEventListener('pointermove', e => {
    if (e.pointerId === stickPointer) updateStick(e.clientX, e.clientY);
  });
  function releaseStick(e: PointerEvent) {
    if (e.pointerId !== stickPointer) return;
    stickPointer = null;
    stickKnob.style.transform = '';
    stickVec = [0, 0];
  }
  stickZone.addEventListener('pointerup', releaseStick);
  stickZone.addEventListener('pointercancel', releaseStick);

  function bindDpad(selector: string, vx: number, vy: number) {
    const btn = document.querySelector<HTMLButtonElement>(selector)!;
    btn.addEventListener('pointerdown', () => { buttonVec = [vx, vy]; });
    btn.addEventListener('pointerup', () => { buttonVec = [0, 0]; });
    btn.addEventListener('pointerleave', () => { buttonVec = [0, 0]; });
    btn.addEventListener('click', () => hooks.onStepTap(vx, vy));
  }
  bindDpad('#stepFwd', 0, 1);
  bindDpad('#stepBack', 0, -1);
  bindDpad('#stepLeft', -1, 0);
  bindDpad('#stepRight', 1, 0);

  canvas.addEventListener('pointerdown', e => {
    if (!hooks.isActive() || lookPointer !== null) return;
    lookPointer = e.pointerId;
    lookPrev = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!hooks.isActive() || e.pointerId !== lookPointer) return;
    const dx = e.clientX - lookPrev[0];
    const dy = e.clientY - lookPrev[1];
    lookPrev = [e.clientX, e.clientY];
    hooks.onLook(-dx * 0.007, -dy * 0.006);
  });
  function releaseLook(e: PointerEvent) {
    if (e.pointerId === lookPointer) lookPointer = null;
  }
  canvas.addEventListener('pointerup', releaseLook);
  canvas.addEventListener('pointercancel', releaseLook);

  lookLeft.onclick = () => hooks.onLook(Math.PI / 6, 0);
  lookRight.onclick = () => hooks.onLook(-Math.PI / 6, 0);

  window.addEventListener('keydown', e => {
    if (hooks.isActive()) keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));

  return {
    reset() {
      keys.clear();
      stickVec = [0, 0];
      buttonVec = [0, 0];
      stickKnob.style.transform = '';
      stickPointer = null;
      lookPointer = null;
    },
    readAxes(dt: number): { moveX: number; moveY: number; turnDelta: number } {
      let turnDelta = 0;
      if (keys.has('ArrowLeft')) turnDelta += 1.8 * dt;
      if (keys.has('ArrowRight')) turnDelta -= 1.8 * dt;
      let moveX = stickVec[0] || buttonVec[0];
      let moveY = stickVec[1] || buttonVec[1];
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveY += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveY -= 1;
      if (keys.has('KeyA')) moveX -= 1;
      if (keys.has('KeyD')) moveX += 1;
      return { moveX, moveY, turnDelta };
    },
  };
}
