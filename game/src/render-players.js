import { GOAL_CELEBRATION_SECONDS, STAMINA_MAX, TEAMS } from './config.js';
import { clamp } from './random.js';
import { project } from './stadium-camera.js';

const SKIN = ['#efb187', '#a96b52', '#d98e6d', '#f1c495', '#8e523d'];

export function highlightedPlayer(world) {
  if (world.capture === 'attack' && world.lastAction?.type === 'shot') return world.lastAction.player;
  return world.controlled;
}

function pose(player, world) {
  const velocity = Math.hypot(player.vx, player.vy);
  const stride = Math.sin(world.time * (velocity > 260 ? 28 : 19) + player.number * 1.8);
  const celebrating = world.screen === 'goal';
  const hero = celebrating && world.goalScorer === player;
  const ally = celebrating && player.team === world.goalScorerTeam;
  const goalAge = GOAL_CELEBRATION_SECONDS - world.goalTimer;
  const jump = hero ? Math.abs(Math.sin(goalAge * 5.2)) * 12
    : ally ? Math.abs(Math.sin(goalAge * 5.2 + player.number)) * 4 : 0;
  const reach = Math.max(0, 1 - (world.time - player.saveAt) / 0.34);
  const direction = reach > 0 ? player.saveFacing : player.facing;
  return {
    hero, ally, jump, reach, stride: stride * clamp(velocity / 165, 0, 1),
    direction: Math.cos(direction), keeper: player.role === 'gk',
  };
}

function groundMark(ctx, point, width, color) {
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, width, width * 0.37, 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawShadow(ctx, point, light) {
  const length = (20 + light.dusk * 61) * (1 - light.lamps * 0.73);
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

function limb(ctx, color, thickness, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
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
    const footX = side * 4.7 + direction * stride * side * 7;
    const footY = -1 - Math.max(0, stride * side * 4);
    limb(ctx, '#162436', 5.3, [[side * 3.8, -11], [footX, footY]]);
    limb(ctx, team.light, 3.2, [[side * 4.2, -7], [footX, footY - 1.1]]);
    limb(ctx, '#0c172a', 3.8, [[footX - 1.6, footY], [footX + direction * 3.1 + 1.6, footY]]);
    const extend = hero || ally ? 10 : 0;
    const glove = keeper ? '#f5f0d7' : skin;
    const saveArm = reach * (side * direction > 0 ? 13 : 5);
    const elbow = tilt + side * (10 + extend * 0.35 + saveArm * 0.7);
    const hand = tilt + side * (9 + extend * 0.6 + saveArm) + direction * stride * 4 * side;
    const handY = hero || ally ? shoulders - 12 - (hero ? 4 : 0) : -15 - saveArm * 0.37 - side * stride * 4;
    limb(ctx, team.dark, 5, [[tilt + side * 5, shoulders], [elbow, shoulders + 2 - extend * 0.8], [hand, handY]]);
    limb(ctx, glove, keeper ? 5 : 3.5, [[hand, handY + 0.1], [hand, handY + 0.8]]);
  }

  const jersey = ctx.createLinearGradient(tilt - 9, -26, tilt + 8, -12);
  jersey.addColorStop(0, team.light);
  jersey.addColorStop(0.38, team.color);
  jersey.addColorStop(1, team.dark);
  ctx.fillStyle = jersey;
  ctx.strokeStyle = '#15213a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(tilt - 8, shoulders);
  ctx.lineTo(tilt + 8, shoulders);
  ctx.lineTo(tilt * 0.5 + 6, -10);
  ctx.lineTo(tilt * 0.5 - 6, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f9f7e7';
  ctx.font = '900 8px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), tilt * 0.75, -16.5);

  const headX = tilt + direction * sprint * 1.9;
  const headY = shoulders - 5;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 5.3, 5.8, direction * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#281d31';
  ctx.beginPath();
  ctx.ellipse(headX - direction * 1.25, headY - 2.4, 4.9, 3.6, direction * 0.18, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = light.lamps > 0.5 ? '#cdf5ff' : '#ffe2a0';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(headX, headY, 5.7, Math.PI * 0.91, Math.PI * 1.58);
  ctx.stroke();
  ctx.restore();
}

export function drawPlayers(ctx, camera, world, light) {
  const players = [...world.players].sort((a, b) => a.y - b.y);
  const selected = highlightedPlayer(world);
  const isPlay = world.screen === 'play';
  for (const player of players) drawShadow(ctx, project(camera, player.x, player.y), light);
  for (const player of players) {
    const point = project(camera, player.x, player.y);
    const motion = pose(player, world);
    if (isPlay && player === selected) groundMark(ctx, point, 17, '#ffdc83');
    if (motion.hero) groundMark(ctx, point, 24, '#fff0bb');
    drawAthlete(ctx, player, motion, point, light);
    if (isPlay && player === selected) {
      ctx.fillStyle = '#112031';
      ctx.fillRect(point.x - 15, point.y + 9, 30, 4);
      ctx.fillStyle = player.stamina > 30 ? '#9aead3' : '#ffb76a';
      ctx.fillRect(point.x - 15, point.y + 9, 30 * player.stamina / STAMINA_MAX, 4);
    }
  }
}
