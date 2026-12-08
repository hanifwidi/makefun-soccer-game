import { PITCH, TEAMS } from './config.js';
import { clamp } from './random.js';
import { project } from './stadium-camera.js';

export function drawLane(ctx, camera, world) {
  const action = world.lastAction;
  if (!action || world.screen !== 'play') return;
  const featured = world.capture === 'attack';
  const age = world.time - action.at;
  if (!featured && (age > 0.48 || action.blocked)) return;
  const from = project(camera, action.x, action.y);
  const to = project(camera, action.targetX, action.targetY);
  ctx.save();
  ctx.globalAlpha = featured ? 0.92 : clamp(1 - age / 0.48, 0, 1) * 0.75;
  ctx.strokeStyle = action.type === 'shot' ? '#ffd583' : '#a3f2db';
  ctx.lineWidth = featured ? 2.5 : 1.7;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(to.x, to.y, featured ? 9 : 6, featured ? 5 : 3.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawBall(ctx, camera, ball) {
  const ground = project(camera, ball.x, ball.y);
  const at = project(camera, ball.x, ball.y, ball.z);
  const radius = clamp(ground.size * 6.1, 5.5, 9.5);
  if (Math.hypot(ball.vx, ball.vy) > 205) {
    const count = Math.min(11, ball.trail.length);
    for (let i = count - 1; i > 0; i -= 1) {
      const step = ball.trail[i];
      const dot = project(camera, step.x, step.y, step.z);
      const strength = 1 - i / count;
      ctx.fillStyle = `rgba(255,241,195,${0.43 * strength})`;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, radius * (0.22 + strength * 0.48), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const shrink = clamp(1 - ball.z / 145, 0.48, 1);
  ctx.fillStyle = 'rgba(8,23,26,0.48)';
  ctx.beginPath();
  ctx.ellipse(ground.x + 3, ground.y + 2, radius * shrink, radius * 0.40 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  const ballColor = ctx.createRadialGradient(at.x - 2, at.y - 2, 0, at.x, at.y, radius);
  ballColor.addColorStop(0, '#ffffff');
  ballColor.addColorStop(1, '#dedab9');
  ctx.fillStyle = ballColor;
  ctx.strokeStyle = '#152237';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#27304a';
  for (let i = 0; i < 5; i += 1) {
    const angle = ball.spin + i * Math.PI * 0.4;
    ctx.beginPath();
    ctx.arc(at.x + Math.cos(angle) * radius * 0.57, at.y + Math.sin(angle) * radius * 0.57,
      radius * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawWinnerLight(ctx, camera, world) {
  if (world.screen !== 'end' || world.score.azure === world.score.crimson) return;
  const winner = world.score.azure > world.score.crimson ? 'azure' : 'crimson';
  ctx.save();
  ctx.strokeStyle = TEAMS[winner].light;
  ctx.lineWidth = 1.4;
  for (const player of world.players) {
    if (player.team !== winner) continue;
    const { x, y } = project(camera, player.x, player.y);
    const pool = ctx.createRadialGradient(x, y, 0, x, y, 39);
    pool.addColorStop(0, 'rgba(194,237,255,0.22)');
    pool.addColorStop(1, 'rgba(194,237,255,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(x - 39, y - 39, 78, 78);
    ctx.beginPath();
    ctx.ellipse(x, y, 17, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx, camera, world) {
  for (const particle of world.particles) {
    const point = project(camera, particle.x, particle.y, particle.z || 0);
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = particle.kind === 'ribbon' ? Math.min(1, alpha * 1.8) : alpha;
    ctx.fillStyle = particle.color;
    if (particle.kind === 'dust') {
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.arc(point.x, point.y, particle.size * alpha * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const size = particle.size * clamp(point.size, 0.72, 1.32);
      ctx.translate(point.x, point.y);
      ctx.rotate(particle.rot);
      ctx.fillRect(-size / 2, -size / 5, size, size * 0.40);
    }
    ctx.restore();
  }
}

export function drawKickoffPositions(ctx, camera, world) {
  if (world.capture !== 'kickoff') return;
  ctx.save();
  ctx.lineWidth = 1.25;
  ctx.setLineDash([3, 6]);
  for (const team of Object.values(TEAMS)) {
    const players = world.players.filter((player) => player.team === team.id);
    const keeper = project(camera, players[0].x, players[0].y);
    const left = project(camera, players[1].x, players[1].y);
    const right = project(camera, players[2].x, players[2].y);
    const mid = project(camera, players[3].x, players[3].y);
    const forward = project(camera, players[4].x, players[4].y);
    ctx.strokeStyle = team.light;
    ctx.globalAlpha = 0.50;
    ctx.beginPath();
    ctx.moveTo(keeper.x, keeper.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(mid.x, mid.y);
    ctx.lineTo(right.x, right.y);
    ctx.lineTo(keeper.x, keeper.y);
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(forward.x, forward.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function attackKeeper(world) {
  const action = world.lastAction;
  if (action?.type !== 'shot') return null;
  const side = action.targetX > PITCH.width / 2 ? 'crimson' : 'azure';
  return world.players.find((player) => player.role === 'gk' && player.team === side);
}
