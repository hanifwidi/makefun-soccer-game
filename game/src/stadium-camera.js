import { PITCH } from './config.js';
import { clamp } from './random.js';

export const FRAME_W = 1280;
export const FRAME_H = 480;

const WIDE = {
  x: 500, y: 300, anchorX: 640, anchorY: 294,
  sx: 0.92, sy: 0.43, perspective: 0.26, z: 0.69,
};

export function computeLayout(canvasW, canvasH) {
  const scale = Math.max(0.001, Math.min(canvasW / FRAME_W, canvasH / FRAME_H));
  return {
    canvasW, canvasH, scale,
    left: (canvasW - FRAME_W * scale) / 2,
    top: (canvasH - FRAME_H * scale) / 2,
  };
}

export function cameraFor(world) {
  if (world.capture === 'attack' && world.lastAction?.type === 'shot') {
    const { x, y, targetX, targetY } = world.lastAction;
    const right = targetX > PITCH.width / 2;
    return {
      x: (x + targetX) / 2, y: clamp((y + targetY) / 2, 252, 350),
      anchorX: right ? 802 : 478, anchorY: 307,
      sx: 1.55, sy: 0.51, perspective: 0.27, z: 0.96,
    };
  }
  if (world.capture === 'goal') {
    const right = world.goalScorerTeam === 'azure';
    const gx = right ? PITCH.width : 0;
    return {
      x: ((world.goalScorer?.x ?? gx) + gx) / 2,
      y: clamp(world.goalScorer?.y ?? 300, 240, 360),
      anchorX: right ? 827 : 453, anchorY: 301,
      sx: 1.34, sy: 0.46, perspective: 0.37, z: 0.89,
    };
  }
  if (world.screen === 'end') {
    return { ...WIDE, x: 532, anchorX: 769, anchorY: 297, sx: 0.84 };
  }
  if (world.capture === 'kickoff') {
    return { ...WIDE, anchorY: 300, sy: 0.41, perspective: 0.35 };
  }
  const action = world.lastAction;
  if (world.screen === 'play' && action?.type === 'shot') {
    const age = world.time - action.at;
    const shake = Math.max(0, 1 - age / 0.14) * action.power / 100;
    return { ...WIDE, anchorX: WIDE.anchorX + Math.sin(age * 105) * 2.8 * shake };
  }
  return WIDE;
}

export function project(camera, x, y, z = 0) {
  const depth = (y - PITCH.height / 2) / PITCH.height;
  const sx = camera.sx * (1 + depth * camera.perspective);
  return {
    x: camera.anchorX + (x - camera.x) * sx,
    y: camera.anchorY + (y - camera.y) * camera.sy - z * camera.z,
    size: sx,
  };
}

export function screenToPitch(layout, screenX, screenY) {
  const px = (screenX - layout.left) / layout.scale;
  const py = (screenY - layout.top) / layout.scale;
  const y = WIDE.y + (py - WIDE.anchorY) / WIDE.sy;
  const atY = project(WIDE, WIDE.x, y);
  return { x: WIDE.x + (px - WIDE.anchorX) / atY.size, y };
}
