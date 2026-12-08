import { PITCH } from './config.js';
import { lightColor } from './last-light.js';
import { FRAME_H, FRAME_W, project } from './stadium-camera.js';

const RIDGES = [
  [[0, 127], [75, 112], [128, 118], [198, 98], [278, 123], [360, 116],
    [455, 134], [564, 127], [736, 136], [871, 116], [939, 119], [1031, 92],
    [1110, 116], [1190, 103], [1280, 121]],
  [[0, 137], [83, 127], [169, 139], [237, 120], [319, 137], [441, 140],
    [561, 136], [737, 143], [865, 135], [939, 139], [1041, 122], [1134, 129], [1280, 131]],
];

function fillPolygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, light) {
  const night = Math.pow(light.dusk, 1.48);
  const sky = ctx.createLinearGradient(0, 0, 0, 191);
  sky.addColorStop(0, lightColor([58, 57, 91], [9, 16, 38], night));
  sky.addColorStop(0.38, lightColor([160, 83, 102], [19, 28, 67], night));
  sky.addColorStop(0.78, lightColor([255, 154, 104], [69, 55, 99], night));
  sky.addColorStop(1, lightColor([255, 214, 137], [123, 72, 104], night));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);

  const sunX = 276 + light.dusk * 98;
  const sunY = 103 + light.dusk * 57;
  const sunAlpha = Math.max(0, 1 - light.dusk * 1.32);
  if (sunAlpha > 0) {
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

  ctx.save();
  ctx.globalAlpha = 0.18 + night * 0.12;
  ctx.fillStyle = lightColor([255, 215, 157], [189, 140, 169], night);
  for (const [x, y, span] of [[39, 94, 207], [298, 112, 134], [487, 94, 231], [846, 105, 177], [1014, 87, 198]]) {
    ctx.fillRect(x, y, span, 1.4);
    ctx.fillRect(x + 36, y + 5, span * 0.55, 1);
  }
  ctx.restore();
  for (let i = 0; i < RIDGES.length; i += 1) {
    const fill = i === 0
      ? lightColor([102, 57, 89], [22, 28, 60], night)
      : lightColor([58, 48, 73], [14, 23, 46], night);
    fillPolygon(ctx, [...RIDGES[i], [FRAME_W, 196], [0, 196]], fill);
  }
}

function drawTerraces(ctx, world, light) {
  const tiers = [142, 151, 160, 171, 183];
  const tierColor = lightColor([54, 42, 56], [18, 27, 48], light.dusk);
  fillPolygon(ctx, [[17, 141], [1263, 141], [1280, 199], [0, 199]], tierColor);
  const rail = lightColor([135, 93, 99], [52, 68, 95], light.dusk);
  for (const y of tiers) {
    ctx.fillStyle = '#101725';
    ctx.fillRect(0, y + 2, FRAME_W, 4);
    ctx.fillStyle = rail;
    ctx.fillRect(0, y, FRAME_W, 1.25);
  }
  for (let x = 41; x < FRAME_W; x += 97) {
    fillPolygon(ctx, [[x, 142], [x + 5, 142], [x + 17, 190], [x + 5, 190]], '#161926');
  }
  ctx.save();
  for (const fan of world.crowd) {
    const tier = Math.min(3, Math.floor(fan.v * 4));
    const x = 20 + fan.u * 1240 + (fan.band === 'left' ? -13 : 0);
    const jump = world.excitement * Math.abs(Math.sin(world.time * 8 + fan.phase)) * 8;
    const y = tiers[tier] + 5 - jump;
    const size = fan.size * (0.46 + tier * 0.06);
    ctx.globalAlpha = (tier > 1 ? 0.85 : 0.62) - light.dusk * 0.27 + light.lamps * 0.14;
    ctx.fillStyle = fan.color;
    ctx.fillRect(x - size * 0.7, y, size * 1.4, size * 1.35);
    ctx.fillRect(x - size * 0.34, y - size, size * 0.68, size * 0.72);
  }
  ctx.restore();
}

function drawFloodlights(ctx, light) {
  for (const x of [110, 1170]) {
    const inward = x < FRAME_W / 2 ? 1 : -1;
    if (light.lamps > 0) {
      const wash = ctx.createRadialGradient(x, 100, 6, x, 100, 124);
      wash.addColorStop(0, `rgba(205,233,255,${0.53 * light.lamps})`);
      wash.addColorStop(1, 'rgba(205,233,255,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(x - 125, 49, 250, 172);
      const beam = ctx.createLinearGradient(0, 101, 0, 200);
      beam.addColorStop(0, `rgba(181,221,255,${0.20 * light.lamps})`);
      beam.addColorStop(1, 'rgba(181,221,255,0)');
      fillPolygon(ctx, [[x - 23, 100], [x + 23, 100], [x + inward * 250, 205], [x - inward * 35, 205]], beam);
    }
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
}

export function drawStadium(ctx, camera, world, light) {
  drawSky(ctx, light);
  drawTerraces(ctx, world, light);
  drawFloodlights(ctx, light);

  const base = [[-100, -15], [1100, -15], [1140, 710], [-140, 710]]
    .map(([x, y]) => project(camera, x, y));
  const apron = ctx.createLinearGradient(0, 145, 0, FRAME_H);
  apron.addColorStop(0, lightColor([105, 70, 68], [46, 62, 89], light.dusk));
  apron.addColorStop(1, lightColor([44, 37, 48], [12, 21, 37], light.dusk));
  ctx.fillStyle = lightColor([44, 37, 48], [12, 21, 37], light.dusk);
  ctx.fillRect(0, 190, FRAME_W, FRAME_H - 190);
  fillPolygon(ctx, base.map(({ x, y }) => [x, y]), apron);

  const rail = lightColor([174, 112, 75], [79, 103, 135], light.dusk);
  for (let x = -36; x < PITCH.width + 20; x += 75) {
    const a = project(camera, x, -18, 7);
    const b = project(camera, x + 67, -18, 7);
    ctx.strokeStyle = rail;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}
