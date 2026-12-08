// Sunset Strikers — stadium backdrop: dusk sky, ridges, terraces, floodlights.
// Everything is painted from the match light (dusk + lamps), so the same
// scene slides from golden hour into a floodlit night as the clock runs
// down. The pitch itself lives in render-pitch.js; this file only paints
// the world around it.
import { PITCH } from './config.js';
import { lightColor } from './last-light.js';
import { FRAME_H, FRAME_W, project } from './stadium-camera.js';

// Two ridge lines on the horizon, each with its day and night tint. The
// closing points drop both ridges to the same baseline under the stands.
const HORIZON_RIDGES = [
  {
    points: [[0, 127], [75, 112], [128, 118], [198, 98], [278, 123], [360, 116],
      [455, 134], [564, 127], [736, 136], [871, 116], [939, 119], [1031, 92],
      [1110, 116], [1190, 103], [1280, 121]],
    day: [102, 57, 89],
    night: [22, 28, 60],
  },
  {
    points: [[0, 137], [83, 127], [169, 139], [237, 120], [319, 137], [441, 140],
      [561, 136], [737, 143], [865, 135], [939, 139], [1041, 122], [1134, 129], [1280, 131]],
    day: [58, 48, 73],
    night: [14, 23, 46],
  },
];

// Sky gradient stops: [position, day rgb, night rgb].
const SKY_STOPS = [
  [0, [58, 57, 91], [9, 16, 38]],
  [0.38, [160, 83, 102], [19, 28, 67]],
  [0.78, [255, 154, 104], [69, 55, 99]],
  [1, [255, 214, 137], [123, 72, 104]],
];

// Thin cloud streaks: [x, y, length].
const CLOUD_STREAKS = [[39, 94, 207], [298, 112, 134], [487, 94, 231], [846, 105, 177], [1014, 87, 198]];

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function skyGradient(ctx, night) {
  const sky = ctx.createLinearGradient(0, 0, 0, 191);
  for (const [at, day, dark] of SKY_STOPS) sky.addColorStop(at, lightColor(day, dark, night));
  return sky;
}

function drawSun(ctx, light) {
  const sunX = 98 * light.dusk + 276;
  const sunY = 57 * light.dusk + 103;
  const sunAlpha = Math.max(0, 1 - light.dusk * 1.32);
  if (sunAlpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = sunAlpha;
  const halo = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 170);
  halo.addColorStop(0, 'rgba(255,225,148,0.88)');
  halo.addColorStop(0.4, 'rgba(255,170,88,0.33)');
  halo.addColorStop(1, 'rgba(255,155,70,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 170, 0, 340, 245);
  ctx.fillStyle = '#ffe9a9';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 37, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawClouds(ctx, light, night) {
  ctx.save();
  ctx.globalAlpha = 0.18 + night * 0.12;
  ctx.fillStyle = lightColor([255, 215, 157], [189, 140, 169], night);
  for (const [x, y, span] of CLOUD_STREAKS) {
    ctx.fillRect(x, y, span, 1.4);
    ctx.fillRect(x + 36, y + 5, span * 0.55, 1);
  }
  ctx.restore();
}

function drawSky(ctx, light) {
  const night = Math.pow(light.dusk, 1.48);
  ctx.fillStyle = skyGradient(ctx, night);
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  drawSun(ctx, light);
  drawClouds(ctx, light, night);
  HORIZON_RIDGES.forEach((ridge) => {
    poly(ctx, [...ridge.points, [FRAME_W, 196], [0, 196]], lightColor(ridge.day, ridge.night, night));
  });
}

// --- terraces ---------------------------------------------------------------

const TERRACE_TIERS = [142, 151, 160, 171, 183];

function fanAlpha(tier, light) {
  return (tier > 1 ? 0.85 : 0.62) - light.dusk * 0.27 + light.lamps * 0.14;
}

function drawTerraces(ctx, world, light) {
  const tierColor = lightColor([54, 42, 56], [18, 27, 48], light.dusk);
  poly(ctx, [[17, 141], [1263, 141], [1280, 199], [0, 199]], tierColor);
  const rail = lightColor([135, 93, 99], [52, 68, 95], light.dusk);
  TERRACE_TIERS.forEach((y) => {
    ctx.fillStyle = '#101725';
    ctx.fillRect(0, y + 2, FRAME_W, 4);
    ctx.fillStyle = rail;
    ctx.fillRect(0, y, FRAME_W, 1.25);
  });
  for (let x = 41; x < FRAME_W; x += 97) {
    poly(ctx, [[x, 142], [x + 5, 142], [x + 17, 190], [x + 5, 190]], '#161926');
  }
  ctx.save();
  world.crowd.forEach((fan) => {
    const tier = Math.min(3, Math.floor(fan.v * 4));
    const x = 20 + fan.u * 1240 + (fan.band === 'left' ? -13 : 0);
    const jump = world.excitement * Math.abs(Math.sin(world.time * 8 + fan.phase)) * 8;
    const y = TERRACE_TIERS[tier] + 5 - jump;
    const size = fan.size * (0.46 + tier * 0.06);
    ctx.globalAlpha = fanAlpha(tier, light);
    ctx.fillStyle = fan.color;
    ctx.fillRect(x - size * 0.7, y, size * 1.4, size * 1.35);
    ctx.fillRect(x - size * 0.34, y - size, size * 0.68, size * 0.72);
  });
  ctx.restore();
}

// --- floodlights --------------------------------------------------------------

function lampWash(ctx, x, light) {
  const wash = ctx.createRadialGradient(x, 100, 6, x, 100, 124);
  wash.addColorStop(0, `rgba(205,233,255,${0.53 * light.lamps})`);
  wash.addColorStop(1, 'rgba(205,233,255,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(x - 125, 49, 250, 172);
}

function lampBeam(ctx, x, light) {
  const inward = x < FRAME_W / 2 ? 1 : -1;
  const beam = ctx.createLinearGradient(0, 101, 0, 200);
  beam.addColorStop(0, `rgba(181,221,255,${0.20 * light.lamps})`);
  beam.addColorStop(1, 'rgba(181,221,255,0)');
  poly(ctx, [[x - 23, 100], [x + 23, 100], [x + inward * 250, 205], [x - inward * 35, 205]], beam);
}

function lampPost(ctx, x, light) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#20283d';
  ctx.beginPath();
  ctx.moveTo(x - 7, 158);
  ctx.lineTo(x - 3, 108);
  ctx.moveTo(x + 7, 158);
  ctx.lineTo(x + 3, 108);
  for (let y = 113; y < 157; y += 9) {
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y + 8);
    ctx.lineTo(x - 5, y + 8);
  }
  ctx.stroke();
  ctx.fillStyle = '#1a2236';
  ctx.fillRect(x - 29, 90, 58, 21);
  ctx.fillStyle = lightColor([128, 106, 128], [241, 252, 255], light.lamps);
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      ctx.fillRect(x - 24 + column * 8.3, 94 + row * 7.2, 6.1, 5.3);
    }
  }
}

function drawFloodlights(ctx, light) {
  for (const x of [110, 1170]) {
    if (light.lamps > 0) {
      lampWash(ctx, x, light);
      lampBeam(ctx, x, light);
    }
    lampPost(ctx, x, light);
  }
}

// --- apron + rail --------------------------------------------------------------

const APRON_STOPS = [
  [0, [105, 70, 68], [46, 62, 89]],
  [1, [44, 37, 48], [12, 21, 37]],
];

function paintApron(ctx, camera, light) {
  const corners = [[-100, -15], [1100, -15], [1140, 710], [-140, 710]]
    .map(([x, y]) => project(camera, x, y));
  const apron = ctx.createLinearGradient(0, 145, 0, FRAME_H);
  for (const [at, day, dark] of APRON_STOPS) apron.addColorStop(at, lightColor(day, dark, light.dusk));
  ctx.fillStyle = lightColor([44, 37, 48], [12, 21, 37], light.dusk);
  ctx.fillRect(0, 190, FRAME_W, FRAME_H - 190);
  poly(ctx, corners.map(({ x, y }) => [x, y]), apron);
}

function paintRail(ctx, camera, light) {
  const rail = lightColor([174, 112, 75], [79, 103, 135], light.dusk);
  ctx.strokeStyle = rail;
  ctx.lineWidth = 2;
  for (let x = -36; x < PITCH.width + 20; x += 75) {
    const a = project(camera, x, -18, 7);
    const b = project(camera, x + 67, -18, 7);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

export function drawStadium(ctx, camera, world, light) {
  drawSky(ctx, light);
  drawTerraces(ctx, world, light);
  drawFloodlights(ctx, light);
  paintApron(ctx, camera, light);
  paintRail(ctx, camera, light);
}
