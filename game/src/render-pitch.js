// Sunset Strikers — the pitch: striped grass, chalk markings and 3D nets.
// All geometry is projected through the stadium camera, so the same code
// paints the wide kick-off view and the tight attack close-up. The only
// thing that changes between shots is the camera.
import { PITCH } from './config.js';
import { lightColor, lightPoolAt } from './last-light.js';
import { project } from './stadium-camera.js';

function polyline(ctx, points, close = false) {
  ctx.beginPath();
  points.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  if (close) ctx.closePath();
}

function corners(camera, x, y, w, h) {
  return [project(camera, x, y), project(camera, x + w, y),
    project(camera, x + w, y + h), project(camera, x, y + h)];
}

function arcPoints(camera, x, y, radius, start, end) {
  const pts = [];
  for (let i = 0; i < 33; i += 1) {
    const angle = start + (end - start) * i / 32;
    pts.push(project(camera, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius));
  }
  return pts;
}

function stripeGradient(ctx, top, bottom, odd, dusk) {
  const grass = ctx.createLinearGradient(0, top, 0, bottom);
  const dayTop = odd ? [52, 115, 82] : [61, 129, 88];
  const dayBottom = odd ? [30, 83, 66] : [38, 97, 73];
  grass.addColorStop(0, lightColor(dayTop, [23, 66, 77], dusk * 0.8));
  grass.addColorStop(1, lightColor(dayBottom, [13, 43, 54], dusk * 0.7));
  return grass;
}

function paintStripe(ctx, camera, i, stripWidth, height, top, bottom, light) {
  const odd = i % 2 === 1;
  const pool = light.lamps * lightPoolAt((i + 0.5) * stripWidth);
  const last = i === 11;
  polyline(ctx, corners(camera, i * stripWidth, 0, stripWidth + (last ? 0 : 0.6), height), true);
  ctx.fillStyle = stripeGradient(ctx, top, bottom, odd, light.dusk);
  ctx.fill();
  if (pool > 0) {
    ctx.fillStyle = `rgba(164,241,238,${0.25 * pool})`;
    ctx.fill();
  }
}

function sunGlow(ctx, camera, light, top, bottom) {
  const sun = project(camera, -110, -120);
  const glow = ctx.createRadialGradient(sun.x, sun.y, 40, sun.x, sun.y, 820);
  glow.addColorStop(0, `rgba(255,217,121,${0.35 * (1 - light.dusk)})`);
  glow.addColorStop(1, 'rgba(255,217,121,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, top, 1280, bottom - top);
}

function mowLines(ctx, camera, height, width) {
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = 'rgba(229,255,227,0.085)';
  for (let y = 22; y < height; y += 24) {
    polyline(ctx, [project(camera, 0, y), project(camera, width, y)]);
    ctx.stroke();
  }
}

function drawGrass(ctx, camera, light) {
  const { width, height } = PITCH;
  polyline(ctx, corners(camera, -18, -14, width + 36, height + 28), true);
  ctx.fillStyle = lightColor([32, 66, 57], [17, 44, 49], light.dusk);
  ctx.fill();

  const stripes = 12;
  const stripWidth = width / stripes;
  const top = project(camera, 0, 0).y;
  const bottom = project(camera, 0, height).y;
  for (let i = 0; i < stripes; i += 1) {
    paintStripe(ctx, camera, i, stripWidth, height, top, bottom, light);
  }
  ctx.save();
  polyline(ctx, corners(camera, 0, 0, width, height), true);
  ctx.clip();
  sunGlow(ctx, camera, light, top, bottom);
  mowLines(ctx, camera, height, width);
  ctx.restore();
}

// --- markings ---------------------------------------------------------------

function boxLeft(side, width, depth) {
  return side === -1 ? 0 : width - depth;
}

function drawBoxSide(ctx, camera, side, width, middle) {
  const x = side === -1 ? 0 : width;
  polyline(ctx, corners(camera, boxLeft(side, width, 155), middle - 159, 155, 318), true);
  ctx.stroke();
  polyline(ctx, corners(camera, boxLeft(side, width, 55), middle - 94, 55, 188), true);
  ctx.stroke();
  const arcCenter = side === -1 ? 0 : Math.PI;
  polyline(ctx, arcPoints(camera, x - side * 108, middle, 75, arcCenter - 0.89, arcCenter + 0.89));
  ctx.stroke();
  const spot = project(camera, x - side * 108, middle);
  ctx.fillRect(spot.x - 2, spot.y - 1, 4, 2);
}

function drawMarkings(ctx, camera, light) {
  const { width, height } = PITCH;
  const middle = height / 2;
  const chalk = lightColor([247, 238, 191], [164, 209, 205], light.dusk);
  ctx.strokeStyle = chalk;
  ctx.fillStyle = chalk;
  ctx.lineWidth = 1.65;
  polyline(ctx, corners(camera, 0, 0, width, height), true);
  ctx.stroke();
  polyline(ctx, [project(camera, width / 2, 0), project(camera, width / 2, height)]);
  ctx.stroke();
  polyline(ctx, arcPoints(camera, width / 2, middle, 82, 0, Math.PI * 2), true);
  ctx.stroke();
  for (const side of [-1, 1]) drawBoxSide(ctx, camera, side, width, middle);
  const spot = project(camera, width / 2, middle);
  ctx.fillRect(spot.x - 2.5, spot.y - 1.25, 5, 2.5);
}

// --- nets ---------------------------------------------------------------------

function netFrame(camera, side) {
  const gx = side < 0 ? 0 : PITCH.width;
  const back = gx + side * PITCH.goalDepth;
  const middle = PITCH.height / 2;
  return {
    gx, back,
    start: middle - PITCH.goalHalf,
    end: middle + PITCH.goalHalf,
    frontHeight: 50,
    backHeight: 35,
    mouth: (y, z) => project(camera, gx, y, z),
    rear: (y, z) => project(camera, back, y, z),
  };
}

function drawNet(ctx, camera, side) {
  const net = netFrame(camera, side);
  const { mouth, rear, start, end, frontHeight, backHeight, gx, back } = net;

  polyline(ctx, [mouth(start, 0), rear(start, 0), rear(end, 0), mouth(end, 0)], true);
  ctx.fillStyle = 'rgba(6,20,28,0.63)';
  ctx.fill();
  polyline(ctx, [mouth(start, frontHeight), rear(start, backHeight),
    rear(end, backHeight), mouth(end, frontHeight)], true);
  ctx.fillStyle = 'rgba(184,226,221,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(215,250,238,0.48)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i <= 8; i += 1) {
    const y = start + (end - start) * i / 8;
    polyline(ctx, [mouth(y, frontHeight), rear(y, backHeight), rear(y, 0)]);
    ctx.stroke();
  }
  for (let i = 0; i <= 4; i += 1) {
    const mix = i / 4;
    const x = gx + (back - gx) * mix;
    const z = frontHeight + (backHeight - frontHeight) * mix;
    polyline(ctx, [project(camera, x, start, z), project(camera, x, end, z)]);
    ctx.stroke();
    polyline(ctx, [rear(start, backHeight * mix), rear(end, backHeight * mix)]);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f7f4df';
  polyline(ctx, [mouth(start, 0), mouth(start, frontHeight),
    mouth(end, frontHeight), mouth(end, 0)]);
  ctx.stroke();
}

export function drawPitch(ctx, camera, light) {
  drawGrass(ctx, camera, light);
  drawMarkings(ctx, camera, light);
  drawNet(ctx, camera, -1);
  drawNet(ctx, camera, 1);
}
