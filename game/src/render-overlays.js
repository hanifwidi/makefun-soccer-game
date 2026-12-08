// PITCH is imported: drawAttack reads PITCH.width to decide the attack
// side. (Round-2 fix by Muse — the handover version omitted it, so the
// attack overlay threw ReferenceError and never drew.)
import { GAME_NAME, PITCH, TEAMS } from './config.js';
import { clamp } from './random.js';
import { attackKeeper } from './render-effects.js';
import { GOLD, INK, MUTED, label } from './render-hud.js';
import { ROLE_NAMES } from './roster.js';
import { FRAME_H, FRAME_W, project } from './stadium-camera.js';

function sideWash(ctx, left, opacity, color) {
  const x = left ? 0 : FRAME_W;
  const bleed = left ? 546 : -546;
  const tint = ctx.createLinearGradient(x, 0, x + bleed, 0);
  tint.addColorStop(0, `rgba(${color},${opacity})`);
  tint.addColorStop(0.56, `rgba(${color},${opacity * 0.95})`);
  tint.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = tint;
  ctx.fillRect(left ? 0 : FRAME_W + bleed, 118, Math.abs(bleed), 320);
}

function marker(ctx, camera, player, text, color, direction) {
  const point = project(camera, player.x, player.y);
  const x = clamp(point.x + 27 * direction, 52, 1224);
  const y = clamp(point.y + 27, 205, 421);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(point.x, point.y + 6);
  ctx.lineTo(x, y);
  ctx.stroke();
  const width = text.length * 8.5 + 18;
  const left = clamp(direction > 0 ? x : x - width, 7, FRAME_W - width - 7);
  ctx.fillStyle = '#101e32';
  ctx.fillRect(left, y - 11, width, 23);
  label(ctx, text, left + width / 2, y + 1, 13, color, 'center');
}

function drawAttack(ctx, camera, world) {
  const action = world.lastAction;
  if (action?.type !== 'shot') return;
  const right = action.targetX > PITCH.width / 2;
  const team = TEAMS[action.player.team];
  sideWash(ctx, right, 0.93, '11,20,34');
  const x = right ? 54 : 1226;
  const align = right ? 'left' : 'right';
  label(ctx, `${team.name} ATTACK`, x, 206, 22, team.light, align, 900);
  label(ctx, `${action.power}%`, x, 261, 84, INK, align, 900);
  label(ctx, 'SHOT POWER', x, 319, 21, GOLD, align, 900);
  label(ctx, 'DASHED LINE MARKS AIM', x, 349, 14, MUTED, align);

  marker(ctx, camera, action.player, `NO. ${action.player.number}`, team.light, right ? -1 : 1);
  const keeper = attackKeeper(world);
  if (keeper) marker(ctx, camera, keeper, 'KEEPER', GOLD, right ? 1 : -1);
}

function drawGoal(ctx, world) {
  const team = TEAMS[world.goalScorerTeam];
  const left = world.goalScorerTeam === 'azure';
  sideWash(ctx, left, 0.92, '13,21,35');
  const x = left ? 51 : 1229;
  const align = left ? 'left' : 'right';
  const player = world.goalScorer;
  label(ctx, team.name, x, 204, 30, team.light, align, 900);
  label(ctx, 'GOAL!', x, 264, 104, GOLD, align, 900);
  if (player) label(ctx, `NO. ${player.number}  ${ROLE_NAMES[player.role]}`, x, 329, 22, INK, align);
  if (world.goalDetail) label(ctx, world.goalDetail, x, 361, 16, GOLD, align);
}

function drawEnd(ctx, world) {
  sideWash(ctx, true, 0.94, '6,15,33');
  const { azure, crimson } = world.score;
  const winner = azure === crimson ? null : TEAMS[azure > crimson ? 'azure' : 'crimson'];
  label(ctx, 'FULL TIME', 51, 195, 20, '#a9d9ec', 'left', 900);
  label(ctx, `${azure}–${crimson}`, 48, 263, 104, INK, 'left', 900);
  label(ctx, winner ? `${winner.name} WIN` : 'DRAW', 51, 329, 37, winner?.light ?? GOLD, 'left', 900);
  if (!world.capture) label(ctx, 'CLICK OR PRESS R FOR A REMATCH', 52, 377, 15, INK);
}

function drawKickoff(ctx) {
  label(ctx, 'KICK-OFF', 640, 116, 40, INK, 'center', 900);
}

function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(6,13,28,0.62)';
  ctx.fillRect(0, 80, FRAME_W, 357);
  label(ctx, GAME_NAME.toUpperCase(), 640, 185, 65, INK, 'center', 900);
  label(ctx, 'THE LAST LIGHT MATCH', 640, 234, 23, GOLD, 'center', 900);
  label(ctx, 'WASD / ARROWS MOVE    •    CLICK PASS    •    SPACE SHOOT', 640, 280, 17, INK, 'center');
  label(ctx, 'SHIFT SPRINT    •    TAB SWITCH    •    P PAUSE    •    M MUTE', 640, 310, 16, INK, 'center');
  ctx.fillStyle = GOLD;
  ctx.fillRect(510, 342, 260, 43);
  label(ctx, 'CLICK OR ENTER TO KICK OFF', 640, 365, 14, '#192336', 'center', 900);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,13,28,0.69)';
  ctx.fillRect(0, 80, FRAME_W, FRAME_H - 122);
  label(ctx, 'PAUSED', 640, 233, 60, INK, 'center', 900);
  label(ctx, 'PRESS P TO RESUME', 640, 288, 19, GOLD, 'center');
}

export function drawOverlay(ctx, camera, world, paused) {
  if (paused && world.screen === 'play') drawPause(ctx);
  else if (world.screen === 'title') drawTitle(ctx);
  else if (world.screen === 'end') drawEnd(ctx, world);
  else if (world.screen === 'goal') drawGoal(ctx, world);
  else if (world.capture === 'attack') drawAttack(ctx, camera, world);
  else if (world.capture === 'kickoff') drawKickoff(ctx);
}
