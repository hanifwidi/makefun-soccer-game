// Rendering for Sunset Strikers: the pitch, the stands and crowd, the
// players and ball, the scoreboard, and the title, goal and full-time
// overlays. Everything is drawn with canvas paths — no image assets — so
// the game is a few static files and renders identically everywhere.
import { GAME_NAME, GAME_TAGLINE, GOAL_CELEBRATION_SECONDS, PITCH, TEAMS } from './config.js';
import { SCREEN_END, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, formatClock, winnerText } from './world.js';
import { clamp, lerp } from './random.js';

// Fit the scene (pitch plus stands) into the canvas. Returns the scale and
// the pitch origin in screen pixels, plus the HUD height.
export function computeLayout(canvasW, canvasH) {
  const hudH = Math.max(44, Math.round(canvasH * 0.11));
  const sceneW = PITCH.width + PITCH.margin * 2 + PITCH.goalDepth * 2;
  const sceneH = PITCH.height + PITCH.margin * 2;
  const scale = Math.min(canvasW / sceneW, (canvasH - hudH) / sceneH);
  const ox = (canvasW - PITCH.width * scale) / 2;
  const oy = hudH + (canvasH - hudH - PITCH.height * scale) / 2;
  return { scale, ox, oy, hudH, canvasW, canvasH };
}

function px(layout, x) {
  return layout.ox + x * layout.scale;
}

function py(layout, y) {
  return layout.oy + y * layout.scale;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx, layout, time) {
  const s = layout.scale;
  // Mowing stripes: alternating light and dark green bands.
  const stripes = 10;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33f' : '#359636';
    ctx.fillRect(px(layout, (PITCH.width / stripes) * i), py(layout, 0), (PITCH.width / stripes) * s + 1, PITCH.height * s);
  }
  // A soft light from the floodlights, brighter at the centre.
  const glow = ctx.createRadialGradient(
    px(layout, PITCH.width / 2), py(layout, PITCH.height / 2), 40,
    px(layout, PITCH.width / 2), py(layout, PITCH.height / 2), PITCH.width * s * 0.62,
  );
  glow.addColorStop(0, 'rgba(255,255,220,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = glow;
  ctx.fillRect(px(layout, 0), py(layout, 0), PITCH.width * s, PITCH.height * s);

  // Chalk lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(px(layout, 0), py(layout, 0), PITCH.width * s, PITCH.height * s);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(px(layout, PITCH.width / 2), py(layout, 0));
  ctx.lineTo(px(layout, PITCH.width / 2), py(layout, PITCH.height));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px(layout, PITCH.width / 2), py(layout, PITCH.height / 2), 80 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(px(layout, PITCH.width / 2), py(layout, PITCH.height / 2), 4 * s, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      px(layout, side === 0 ? 0 : PITCH.width - 150), py(layout, PITCH.height / 2 - 165),
      150 * s, 330 * s,
    );
    ctx.strokeRect(
      px(layout, side === 0 ? 0 : PITCH.width - 58), py(layout, PITCH.height / 2 - 92),
      58 * s, 184 * s,
    );
    ctx.beginPath();
    ctx.arc(px(layout, x0 + dir * 110), py(layout, PITCH.height / 2), 72 * s, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(px(layout, x0 + dir * 110), py(layout, PITCH.height / 2), 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [0, PITCH.height]) {
      ctx.beginPath();
      ctx.arc(px(layout, x0), py(layout, cy), 14 * s, side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : (cy === 0 ? Math.PI / 2 : Math.PI), side === 0 ? (cy === 0 ? Math.PI / 2 : 0) : (cy === 0 ? Math.PI : Math.PI * 1.5));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx, layout) {
  const s = layout.scale;
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? -1 : 1;
    const x0 = px(layout, gx);
    const y0 = py(layout, PITCH.height / 2 - PITCH.goalHalf);
    const w = PITCH.goalDepth * s;
    const h = PITCH.goalHalf * 2 * s;
    // Net: a translucent box behind the line with a grid.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(dir < 0 ? x0 - w : x0, y0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1, 1 * s);
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(dir < 0 ? x0 - (w / 5) * i : x0 + (w / 5) * i, y0);
      ctx.lineTo(dir < 0 ? x0 - (w / 5) * i : x0 + (w / 5) * i, y0 + h);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(dir < 0 ? x0 - w : x0, y0 + (h / 6) * i);
      ctx.lineTo(dir < 0 ? x0 : x0 + w, y0 + (h / 6) * i);
      ctx.stroke();
    }
    // Frame: white posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 5 * s);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dir * w, y0);
    ctx.lineTo(x0 + dir * w, y0 + h);
    ctx.lineTo(x0, y0 + h);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const pyEnd of [y0, y0 + h]) {
      ctx.beginPath();
      ctx.arc(x0, pyEnd, Math.max(2.5, 5 * s), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStands(ctx, layout, world, time) {
  const { canvasW, canvasH, scale } = layout;
  // The ground around the pitch: dark green, with the crowd as dots in
  // four stands bands around it.
  ctx.fillStyle = '#1d5c26';
  ctx.fillRect(0, 0, canvasW, canvasH);
  const bounce = world.excitement;
  const topBandH = Math.max(8, layout.oy - layout.hudH - 6);
  const bottomBandH = Math.max(8, canvasH - py(layout, PITCH.height) - 6);
  const sideW = Math.max(10, layout.ox - 12);
  for (const fan of world.crowd) {
    let fx;
    let fy;
    if (fan.band === 'top') {
      fx = px(layout, fan.u * PITCH.width);
      fy = layout.hudH + 4 + fan.v * topBandH;
    } else if (fan.band === 'bottom') {
      fx = px(layout, fan.u * PITCH.width);
      fy = py(layout, PITCH.height) + 4 + fan.v * bottomBandH;
    } else if (fan.band === 'left') {
      fx = 6 + fan.u * sideW;
      fy = layout.oy + fan.v * PITCH.height * scale;
    } else {
      fx = canvasW - 6 - fan.u * sideW;
      fy = layout.oy + fan.v * PITCH.height * scale;
    }
    const jump = bounce * Math.abs(Math.sin(time * 9 + fan.phase)) * 7;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fx, fy - jump, fan.size * Math.min(1.4, scale + 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards between the stands and the pitch.
  ctx.fillStyle = '#0f2f16';
  ctx.fillRect(0, layout.oy - 8 * scale, canvasW, 5 * scale);
  ctx.fillRect(0, py(layout, PITCH.height) + 3 * scale, canvasW, 5 * scale);
}

function drawPlayer(ctx, layout, player, time, isControlled) {
  const s = layout.scale;
  const team = TEAMS[player.team];
  const x = px(layout, player.x);
  const y = py(layout, player.y);
  const r = 14 * s;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.85, r * 0.95, r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring, pulsing gently.
  if (isControlled) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.35 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Little arrow above the controlled player.
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2.05);
    ctx.lineTo(x - 5 * s, y - r * 1.55);
    ctx.lineTo(x + 5 * s, y - r * 1.55);
    ctx.closePath();
    ctx.fill();
  }
  // Body: team colour with a darker rim and a white number.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = Math.max(1.5, 2.5 * s);
  ctx.stroke();
  // Facing tick: a small white nose showing which way the player runs.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, 2.5 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(player.facing) * r * 0.95, y + Math.sin(player.facing) * r * 0.95);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(9, 12 * s)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y + 0.5);
  // Stamina bar under the controlled player.
  if (isControlled) {
    const w = 30 * s;
    const h = 4 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - w / 2, y + r + 4 * s, w, h);
    ctx.fillStyle = player.stamina > 30 ? '#7dff8a' : '#ffb03a';
    ctx.fillRect(x - w / 2, y + r + 4 * s, w * clamp(player.stamina / 100, 0, 1), h);
  }
}

function drawBall(ctx, layout, ball) {
  const s = layout.scale;
  // Trail: a fading ribbon behind a fast ball.
  for (let i = ball.trail.length - 1; i >= 1; i -= 1) {
    const t = ball.trail[i];
    const alpha = (1 - i / ball.trail.length) * 0.25;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px(layout, t.x), py(layout, t.y) - (t.z || 0) * s, 7 * s * (1 - i / ball.trail.length * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  const x = px(layout, ball.x);
  const y = py(layout, ball.y) - ball.z * s;
  // Shadow stays on the grass, shrinking as the ball rises.
  const shadowScale = clamp(1 - ball.z / 220, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(px(layout, ball.x), py(layout, ball.y) + 6 * s, 8 * s * shadowScale, 3.5 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball: white with black patches that spin, so it reads at speed.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.stroke();
  ctx.fillStyle = '#222222';
  for (let i = 0; i < 5; i += 1) {
    const a = ball.spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 4.2 * s, y + Math.sin(a) * 4.2 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, layout, world) {
  const s = layout.scale;
  for (const p of world.particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'confetti') {
      ctx.translate(px(layout, p.x), py(layout, p.y));
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * s / 2, -p.size * s / 3, p.size * s, p.size * s * 0.66);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(px(layout, p.x), py(layout, p.y), p.size * s * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawHUD(ctx, layout, world) {
  const { canvasW, hudH } = layout;
  const s = layout.scale;
  // Top bar: translucent dark, full width.
  ctx.fillStyle = 'rgba(8,20,12,0.88)';
  ctx.fillRect(0, 0, canvasW, hudH);
  ctx.fillStyle = '#ffd23c';
  ctx.fillRect(0, hudH - 3, canvasW, 3);
  const cy = hudH / 2;
  const fontBig = `bold ${Math.max(16, 24 * s + 6)}px Arial, sans-serif`;
  const fontSmall = `bold ${Math.max(10, 13 * s + 2)}px Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  // Azure chip (left).
  const chipW = Math.max(96, 150 * s + 30);
  ctx.fillStyle = TEAMS.azure.color;
  rr(ctx, 14, cy - hudH * 0.32, chipW, hudH * 0.64, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = fontSmall;
  ctx.textAlign = 'left';
  ctx.fillText('AZURE', 26, cy + 0.5);
  // Crimson chip (right).
  ctx.fillStyle = TEAMS.crimson.color;
  rr(ctx, canvasW - 14 - chipW, cy - hudH * 0.32, chipW, hudH * 0.64, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText('CRIMSON', canvasW - 26, cy + 0.5);
  // Score, big and centred around the clock.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = fontBig;
  const scoreText = `${world.score.azure}  :  ${world.score.crimson}`;
  ctx.fillText(scoreText, canvasW / 2, cy - hudH * 0.14);
  // Clock under the score.
  ctx.fillStyle = '#ffd23c';
  ctx.font = fontSmall;
  ctx.fillText(`⏱ ${formatClock(world.clock)}`, canvasW / 2, cy + hudH * 0.26);
}

function drawGoalBanner(ctx, layout, world) {
  const { canvasW, canvasH } = layout;
  const team = TEAMS[world.goalScorerTeam];
  const pop = 1 + Math.sin(Math.min(1, (GOAL_CELEBRATION_SECONDS - world.goalTimer) * 4)) * 0.08;
  ctx.save();
  ctx.translate(canvasW / 2, canvasH * 0.42);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(canvasH * 0.22)}px Arial, sans-serif`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd23c';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = `bold ${Math.round(canvasH * 0.075)}px Arial, sans-serif`;
  ctx.fillStyle = '#ffffff';
  const scorer = world.goalScorer ? `No. ${world.goalScorer.number} scores for ${team.name}` : `${team.name} score!`;
  ctx.fillText(scorer, 0, canvasH * 0.16);
  ctx.restore();
}

function panel(ctx, canvasW, canvasH, w, h) {
  const x = (canvasW - w) / 2;
  const y = (canvasH - h) / 2;
  ctx.fillStyle = 'rgba(6,18,10,0.82)';
  rr(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23c';
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 18);
  ctx.stroke();
  return { x, y, w, h };
}

function drawTitle(ctx, layout, world) {
  const { canvasW, canvasH } = layout;
  ctx.fillStyle = 'rgba(4,12,7,0.55)';
  ctx.fillRect(0, 0, canvasW, canvasH);
  const p = panel(ctx, canvasW, canvasH, Math.min(680, canvasW * 0.62), Math.min(330, canvasH * 0.78));
  const cx = p.x + p.w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23c';
  ctx.font = `900 ${Math.round(p.h * 0.2)}px Arial, sans-serif`;
  ctx.fillText(GAME_NAME.toUpperCase(), cx, p.y + p.h * 0.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(p.h * 0.075)}px Arial, sans-serif`;
  ctx.fillText(GAME_TAGLINE, cx, p.y + p.h * 0.38);
  ctx.font = `bold ${Math.round(p.h * 0.068)}px Arial, sans-serif`;
  ctx.fillStyle = '#cfe8cf';
  ctx.fillText('WASD / Arrows — move    •    Click — pass to a teammate', cx, p.y + p.h * 0.55);
  ctx.fillText('SPACE — shoot (aim with the mouse)    •    SHIFT — sprint', cx, p.y + p.h * 0.65);
  ctx.fillText('TAB — switch player    •    P — pause    •    M — mute', cx, p.y + p.h * 0.75);
  const blink = Math.sin(world.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23c';
    ctx.font = `bold ${Math.round(p.h * 0.085)}px Arial, sans-serif`;
    ctx.fillText('CLICK OR PRESS ENTER TO KICK OFF', cx, p.y + p.h * 0.9);
  }
}

function drawEnd(ctx, layout, world) {
  const { canvasW, canvasH } = layout;
  ctx.fillStyle = 'rgba(4,12,7,0.6)';
  ctx.fillRect(0, 0, canvasW, canvasH);
  const p = panel(ctx, canvasW, canvasH, Math.min(620, canvasW * 0.58), Math.min(300, canvasH * 0.72));
  const cx = p.x + p.w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23c';
  ctx.font = `900 ${Math.round(p.h * 0.2)}px Arial, sans-serif`;
  ctx.fillText('FULL TIME', cx, p.y + p.h * 0.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(p.h * 0.26)}px Arial, sans-serif`;
  ctx.fillText(`${world.score.azure}  :  ${world.score.crimson}`, cx, p.y + p.h * 0.48);
  ctx.font = `bold ${Math.round(p.h * 0.085)}px Arial, sans-serif`;
  ctx.fillStyle = '#cfe8cf';
  ctx.fillText(winnerText(world), cx, p.y + p.h * 0.68);
  const blink = Math.sin(world.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23c';
    ctx.font = `bold ${Math.round(p.h * 0.075)}px Arial, sans-serif`;
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', cx, p.y + p.h * 0.86);
  }
}

function drawHint(ctx, layout, world) {
  if (world.hintTimer <= 0 || world.screen !== SCREEN_PLAY) return;
  const { canvasW, canvasH } = layout;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.max(11, 13 * layout.scale + 2)}px Arial, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Move with WASD or arrows — click a teammate to pass — SPACE to shoot', canvasW / 2, canvasH - 14);
}

function drawPaused(ctx, layout) {
  const { canvasW, canvasH } = layout;
  ctx.fillStyle = 'rgba(4,12,7,0.55)';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(canvasH * 0.12)}px Arial, sans-serif`;
  ctx.fillText('PAUSED', canvasW / 2, canvasH / 2 - 10);
  ctx.font = `${Math.round(canvasH * 0.05)}px Arial, sans-serif`;
  ctx.fillStyle = '#cfe8cf';
  ctx.fillText('Press P to resume', canvasW / 2, canvasH / 2 + canvasH * 0.08);
}

// The whole frame: stands, pitch, goals, players, ball, particles, HUD,
// then whichever overlay the match state asks for.
export function draw(ctx, layout, world, time, paused) {
  const { canvasW, canvasH } = layout;
  ctx.clearRect(0, 0, canvasW, canvasH);
  drawStands(ctx, layout, world, time);
  drawPitch(ctx, layout, time);
  drawGoals(ctx, layout);
  // Players sorted by y so lower ones overlap upper ones, like depth.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const player of sorted) {
    drawPlayer(ctx, layout, player, time, player === world.controlled && world.screen === SCREEN_PLAY);
  }
  drawBall(ctx, layout, world.ball);
  drawParticles(ctx, layout, world);
  drawHUD(ctx, layout, world);
  drawHint(ctx, layout, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, layout, world);
  else if (world.screen === SCREEN_GOAL) drawGoalBanner(ctx, layout, world);
  else if (world.screen === SCREEN_END) drawEnd(ctx, layout, world);
  if (paused && world.screen === SCREEN_PLAY) drawPaused(ctx, layout);
}
