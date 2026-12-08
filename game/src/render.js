import { matchLight } from './last-light.js';
import { drawBall, drawKickoffPositions, drawLane, drawParticles, drawWinnerLight } from './render-effects.js';
import { drawHUD } from './render-hud.js';
import { drawOverlay } from './render-overlays.js';
import { drawPitch } from './render-pitch.js';
import { drawPlayers } from './render-players.js';
import { drawStadium } from './render-stadium.js';
import { FRAME_H, FRAME_W, cameraFor, computeLayout } from './stadium-camera.js';

export { computeLayout };

export function draw(ctx, layout, world, paused) {
  const { canvasW, canvasH, left, top, scale } = layout;
  const camera = cameraFor(world);
  const light = matchLight(world.clock);
  ctx.fillStyle = light.dusk > 0.62 ? '#091329' : '#151929';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.save();
  ctx.translate(left, top);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, FRAME_W, FRAME_H);
  ctx.clip();

  drawStadium(ctx, camera, world, light);
  drawPitch(ctx, camera, light);
  drawWinnerLight(ctx, camera, world);
  drawKickoffPositions(ctx, camera, world);
  drawLane(ctx, camera, world);
  drawPlayers(ctx, camera, world, light);
  drawBall(ctx, camera, world.ball);
  drawParticles(ctx, camera, world);
  drawOverlay(ctx, camera, world, paused);
  drawHUD(ctx, world, light);
  ctx.restore();
}
