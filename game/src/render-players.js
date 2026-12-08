// Sunset Strikers — athletes: run cycle, celebration jumps, keeper saves,
// shadows and stamina bars. Each athlete is drawn from a small motion
// description (stride, jump, reach, facing) so the pose math stays separate
// from the canvas calls that paint it.
import { GOAL_CELEBRATION_SECONDS, STAMINA_MAX, TEAMS } from './config.js';
import { clamp } from './random.js';
import { project } from './stadium-camera.js';

const SKIN = ['#efb187', '#a96b52', '#d98e6d', '#f1c495', '#8e523d'];

export function highlightedPlayer(world) {
  const shot = world.capture === 'attack' && world.lastAction?.type === 'shot';
  return shot ? world.lastAction.player : world.controlled;
}

function runPhase(player, world) {
  const velocity = Math.hypot(player.vx, player.vy);
  const cadence = velocity > 260 ? 28 : 19;
  return {
    speed: velocity,
    stride: Math.sin(world.time * cadence + player.number * 1.8),
  };
}

function celebrationLift(player, world) {
  const celebrating = world.screen === 'goal';
  const hero = celebrating && world.goalScorer === player;
  const ally = celebrating && player.team === world.goalScorerTeam;
  const goalAge = GOAL_CELEBRATION_SECONDS - world.goalTimer;
  let jump = 0;
  if (hero) jump = Math.abs(Math.sin(goalAge * 5.2)) * 12;
  else if (ally) jump = Math.abs(Math.sin(goalAge * 5.2 + player.number)) * 4;
  return { hero, ally, jump };
}

function saveStretch(player, world) {
  const reach = Math.max(0, 1 - (world.time - player.saveAt) / 0.34);
  const direction = reach > 0 ? player.saveFacing : player.facing;
  return { reach, direction };
}

function motionFor(player, world) {
  const { speed, stride } = runPhase(player, world);
  const { hero, ally, jump } = celebrationLift(player, world);
  const { reach, direction } = saveStretch(player, world);
  return {
    hero, ally, jump, reach,
    stride: stride * clamp(speed / 165, 0, 1),
    direction: Math.cos(direction),
    keeper: player.role === 'gk',
  };
}

function ringMark(ctx, color, point, width) {
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, width, width * 0.37, 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function shadowLength(light) {
  return (20 + light.dusk * 61) * (1 - light.lamps * 0.73);
}

function drawShadow(ctx, point, light) {
  const length = shadowLength(light);
  const shadow = ctx.createLinearGradient(point.x, point.y, point.x + length, point.y + length * 0.43);
  shadow.addColorStop(0, 'rgba(6,15,24,0.40)');
  shadow.addColorStop(1, 'rgba(6,15,24,0.04)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.moveTo(point.x - 6, point.y - 1);
  ctx.lineTo(point.x + length - 5, point.y + length * 0.35);
  ctx.lineTo(point.x + length + 6, point.y + length * 0.5);
  ctx.lineTo(point.x + 6, point.y + 3);
  ctx.closePath();
  ctx.fill();
}

function limb(ctx, pts, color, thickness) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

// --- athlete pieces -------------------------------------------------------------

function sideFrame(motion, side) {
  const { direction, stride, reach, hero, ally } = motion;
  return {
    side,
    footX: side * 4.7 + direction * stride * side * 7,
    footY: -1 - Math.max(0, stride * side * 4),
    extend: hero || ally ? 10 : 0,
    saveArm: reach * (side * direction > 0 ? 13 : 5),
  };
}

function drawLegs(ctx, frame, motion, team) {
  const { direction } = motion;
  const { footX, footY, side } = frame;
  limb(ctx, [[side * 3.8, -11], [footX, footY]], '#162436', 5.3);
  limb(ctx, [[side * 4.2, -7], [footX, footY - 1.1]], team.light, 3.2);
  limb(ctx, [[footX - 1.6, footY], [footX + direction * 3.1 + 1.6, footY]], '#0c172a', 3.8);
}

function drawArm(ctx, frame, motion, team, glove, keeper, tilt, shoulders) {
  const { direction, stride, hero, ally } = motion;
  const { side, extend, saveArm } = frame;
  const elbow = tilt + side * (10 + extend * 0.35 + saveArm * 0.7);
  const hand = tilt + side * (9 + extend * 0.6 + saveArm) + direction * stride * 4 * side;
  const handY = hero || ally ? shoulders - 12 - (hero ? 4 : 0) : -15 - saveArm * 0.37 - side * stride * 4;
  limb(ctx, [[tilt + side * 5, shoulders], [elbow, shoulders + 2 - extend * 0.8], [hand, handY]], team.dark, 5);
  limb(ctx, [[hand, handY + 0.1], [hand, handY + 0.8]], glove, keeper ? 5 : 3.5);
}

function drawJersey(ctx, player, team, tilt, shoulders) {
  const jersey = ctx.createLinearGradient(tilt - 9, -26, tilt + 8, -12);
  for (const [at, color] of [[0, team.light], [0.38, team.color], [1, team.dark]]) {
    jersey.addColorStop(at, color);
  }
  ctx.fillStyle = jersey;
  ctx.strokeStyle = '#15213a';
  ctx.lineWidth = 1.4;
  const outline = [[tilt - 8, shoulders], [tilt + 8, shoulders], [tilt * 0.5 + 6, -10], [tilt * 0.5 - 6, -10]];
  ctx.beginPath();
  outline.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f9f7e7';
  ctx.font = '900 8px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), tilt * 0.75, -16.5);
}

function disc(ctx, x, y, rx, ry, rot, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function drawHead(ctx, motion, skin, tilt, shoulders, sprint, light) {
  const { direction } = motion;
  const headX = tilt + direction * sprint * 1.9;
  const headY = shoulders - 5;
  disc(ctx, headX, headY, 5.3, 5.8, direction * 0.22, skin);
  ctx.fillStyle = '#281d31';
  ctx.beginPath();
  ctx.ellipse(headX - direction * 1.25, headY - 2.4, 4.9, 3.6, direction * 0.18, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = light.lamps > 0.5 ? '#cdf5ff' : '#ffe2a0';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(headX, headY, 5.7, Math.PI * 0.91, Math.PI * 1.58);
  ctx.stroke();
}

function drawAthlete(ctx, player, motion, point, light) {
  const { direction, jump, stride, reach, hero, ally, keeper } = motion;
  const skin = SKIN[(player.number + (player.team === 'crimson' ? 2 : 0)) % SKIN.length];
  const team = TEAMS[player.team];
  const lift = (hero ? 1.09 : 1) * clamp(0.72 + point.size * 0.40, 0.93, 1.51);
  ctx.save();
  ctx.translate(point.x, point.y - jump);
  ctx.scale(lift, lift);
  const tilt = direction * (stride * 3 + reach * 5);
  const shoulders = -23 + Math.abs(stride) * 1.1;
  const sprint = Math.abs(stride);
  for (const side of [-1, 1]) {
    const frame = sideFrame(motion, side);
    drawLegs(ctx, frame, motion, team);
    const glove = keeper ? '#f5f0d7' : skin;
    drawArm(ctx, frame, motion, team, glove, keeper, tilt, shoulders);
  }
  drawJersey(ctx, player, team, tilt, shoulders);
  drawHead(ctx, motion, skin, tilt, shoulders, sprint, light);
  ctx.restore();
}

// --- team pass ------------------------------------------------------------------

function staminaBar(ctx, point, player) {
  ctx.fillStyle = '#112031';
  ctx.fillRect(point.x - 15, point.y + 9, 30, 4);
  ctx.fillStyle = player.stamina > 30 ? '#9aead3' : '#ffb76a';
  ctx.fillRect(point.x - 15, point.y + 9, 30 * player.stamina / STAMINA_MAX, 4);
}

export function drawPlayers(ctx, camera, world, light) {
  const players = [...world.players].sort((a, b) => a.y - b.y);
  const selected = highlightedPlayer(world);
  const isPlay = world.screen === 'play';
  for (const player of players) drawShadow(ctx, project(camera, player.x, player.y), light);
  for (const player of players) {
    const point = project(camera, player.x, player.y);
    const motion = motionFor(player, world);
    if (isPlay && player === selected) ringMark(ctx, '#ffdc83', point, 17);
    if (motion.hero) ringMark(ctx, '#fff0bb', point, 24);
    drawAthlete(ctx, player, motion, point, light);
    if (isPlay && player === selected) staminaBar(ctx, point, player);
  }
}
