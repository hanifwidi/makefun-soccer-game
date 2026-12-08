import { PITCH, SHOT_SPEED, TEAMS, TOUCH_RADIUS } from './config.js';
import { passParams, shotParams } from './ai.js';
import { kickBall } from './physics.js';
import { spawnDust } from './match-effects.js';
import { rewardMomentum } from './momentum.js';
import { clamp, dist } from './random.js';
import { screenToPitch } from './stadium-camera.js';

export function humanIntent(world, player, input, layout) {
  const axis = input ? input.moveAxis() : { x: 0, y: 0 };
  const intent = { mx: axis.x, my: axis.y, sprint: input?.sprint };
  const ball = world.ball;
  if (!input || !player || ball.z > 26 || dist(player.x, player.y, ball.x, ball.y) >= TOUCH_RADIUS + 14) {
    return intent;
  }

  const pointer = layout && input.pointerReady !== false
    ? screenToPitch(layout, input.mouseX, input.mouseY) : null;
  if (input.mouseClicked && pointer) {
    let closest = null;
    let closestDistance = Infinity;
    for (const mate of world.players) {
      if (mate.team !== player.team || mate === player) continue;
      const distance = dist(mate.x, mate.y, pointer.x, pointer.y);
      if (distance < closestDistance) {
        closestDistance = distance;
        closest = mate;
      }
    }
    if (closest) {
      intent.pass = { x: closest.x + closest.vx * 0.25, y: closest.y + closest.vy * 0.25 };
      return intent;
    }
  }
  if (input.wasPressed(' ') || input.wasPressed('x')) {
    intent.shoot = true;
    const center = PITCH.height / 2;
    intent.shootAimY = clamp(pointer?.y ?? center, center - 66, center + 66);
  }
  return intent;
}

export function markTouch(world, player) {
  world.lastTouchTeam = player.team;
  world.lastTouchPlayer = player;
  world.lastTouchByTeam[player.team] = player;
}

export function doPass(world, player, target) {
  if (player.kickCooldown > 0) return;
  world.stats.passes += 1;
  const { speed, angle } = passParams(player.x, player.y, target.x, target.y);
  const ball = world.ball;
  world.lastAction = {
    type: 'pass', player, x: ball.x, y: ball.y, targetX: target.x, targetY: target.y, at: world.time,
  };
  kickBall(ball, player.x, player.y, angle, speed, 0);
  player.kickCooldown = 0.22;
  markTouch(world, player);
  spawnDust(world, ball.x, ball.y, 4);
  world.soundPass();
}

export function doShoot(world, player, aimY) {
  if (player.kickCooldown > 0) return;
  world.stats.shots += 1;
  const goalX = TEAMS[player.team].attackSign === 1 ? PITCH.width : 0;
  const { speed, hop, angle } = shotParams(player.x, player.y, aimY, goalX);
  const ball = world.ball;
  world.lastAction = {
    type: 'shot', player, x: ball.x, y: ball.y, targetX: goalX, targetY: aimY,
    at: world.time, power: Math.round(speed / SHOT_SPEED * 100), blocked: false,
  };
  kickBall(ball, player.x, player.y, angle, speed, hop);
  player.kickCooldown = 0.3;
  markTouch(world, player);
  rewardMomentum(world, player.team, 8);
  spawnDust(world, ball.x, ball.y, 8);
  world.soundKick(1);
}
