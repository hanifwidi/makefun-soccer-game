// Ball and player physics for Sunset Strikers: acceleration, friction,
// dribbling, kicks, wall and post bounces, and the little hop a shot takes.
// Pure functions over plain state objects, so the screenshot scenes can run
// the same physics headlessly at a fixed step.
import {
  BALL_FRICTION,
  BALL_MAX_SPEED,
  BALL_RADIUS,
  PITCH,
  PLAYER_ACCEL,
  PLAYER_FRICTION,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPRINT_MULT,
} from './config.js';
import { clamp, dist } from './random.js';

// One player step: accelerate toward the move axis, cap speed, apply
// friction when idle, and keep the player inside the pitch (goalkeepers
// may step a little behind their own line, into the goal mouth).
export function stepPlayer(player, moveX, moveY, sprint, dt) {
  const maxSpeed = PLAYER_MAX_SPEED * (sprint && player.stamina > 1 ? PLAYER_SPRINT_MULT : 1);
  player.vx += moveX * PLAYER_ACCEL * dt;
  player.vy += moveY * PLAYER_ACCEL * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > maxSpeed) {
    player.vx = (player.vx / speed) * maxSpeed;
    player.vy = (player.vy / speed) * maxSpeed;
  }
  if (moveX === 0 && moveY === 0) {
    const damp = Math.max(0, 1 - PLAYER_FRICTION * dt);
    player.vx *= damp;
    player.vy *= damp;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const margin = player.role === 'gk' ? PITCH.goalDepth - 6 : 0;
  player.x = clamp(player.x, PLAYER_RADIUS - margin, PITCH.width - PLAYER_RADIUS + margin);
  player.y = clamp(player.y, PLAYER_RADIUS, PITCH.height - PLAYER_RADIUS);
  if (speed > 20) player.facing = Math.atan2(player.vy, player.vx);
}

// One ball step: friction, motion, and the arc of a shot. The ball has a
// height z (0 on the grass); while it is high, outfield boots cannot reach
// it, which is what lets a well-struck shot fly over a defender.
export function stepBall(ball, dt) {
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt; // gravity on the hop
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  ball.spin += speed * dt * 0.02;
  // Trail for the renderer: a fading ribbon behind a fast ball.
  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.pop();
}

// The touchlines bounce the ball back (arcade rules: no throw-ins, the
// game never stalls). The goal lines bounce too, except inside the goal
// mouth, where the goal check runs first. Returns 'bounce' when it hit.
export function bounceWalls(ball) {
  let hit = false;
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.72;
    hit = true;
  } else if (ball.y > PITCH.height - BALL_RADIUS) {
    ball.y = PITCH.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.72;
    hit = true;
  }
  const inMouth = Math.abs(ball.y - PITCH.height / 2) < PITCH.goalHalf - BALL_RADIUS;
  if (!inMouth) {
    if (ball.x < BALL_RADIUS) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.72;
      hit = true;
    } else if (ball.x > PITCH.width - BALL_RADIUS) {
      ball.x = PITCH.width - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.72;
      hit = true;
    }
  }
  return hit;
}

// The posts are small hard circles; a ball clipping one pings away.
export function bouncePosts(ball) {
  let hit = false;
  for (const gx of [0, PITCH.width]) {
    for (const sign of [-1, 1]) {
      const py = PITCH.height / 2 + sign * PITCH.goalHalf;
      const d = dist(ball.x, ball.y, gx, py);
      const min = BALL_RADIUS + PITCH.postRadius;
      if (d > 0.01 && d < min) {
        const nx = (ball.x - gx) / d;
        const ny = (ball.y - py) / d;
        ball.x = gx + nx * min;
        ball.y = py + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.85;
          ball.vy *= 0.85;
          hit = true;
        }
      }
    }
  }
  return hit;
}

// A player meeting the ball: a slow ball is dribbled along or cushioned, a
// fast ball is blocked and parried away — a shot that meets a body does not
// just slow down and carry on into the net. Returns true on a touch.
export function touchBall(player, ball, dt, rng) {
  const d = dist(player.x, player.y, ball.x, ball.y);
  const reach = PLAYER_RADIUS + BALL_RADIUS + 4;
  if (d > reach) return false;
  // A high ball sails over outfield boots; goalkeepers can still reach it.
  if (ball.z > 26 && player.role !== 'gk') return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 170) {
    // Dribble: carry the ball just ahead of the run.
    const nx = d > 0.01 ? (ball.x - player.x) / d : Math.cos(player.facing);
    const ny = d > 0.01 ? (ball.y - player.y) / d : Math.sin(player.facing);
    ball.x = player.x + nx * reach * 0.92;
    ball.y = player.y + ny * reach * 0.92;
    ball.vx = player.vx * 0.95 + nx * 30;
    ball.vy = player.vy * 0.95 + ny * 30;
    return true;
  }
  // Block: reflect the ball off the player, damp it, and scatter it a
  // little so a parry never returns straight to the shooter.
  const nx = d > 0.01 ? (ball.x - player.x) / d : Math.cos(player.facing);
  const ny = d > 0.01 ? (ball.y - player.y) / d : Math.sin(player.facing);
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
  }
  const scatter = (rng ? rng() : Math.random()) * 0.5 - 0.25;
  const cos = Math.cos(scatter);
  const sin = Math.sin(scatter);
  const vx = ball.vx * cos - ball.vy * sin;
  const vy = ball.vx * sin + ball.vy * cos;
  const keep = player.role === 'gk' ? 0.42 : 0.55;
  ball.vx = vx * keep;
  ball.vy = vy * keep;
  if (player.role === 'gk') ball.vz = Math.max(ball.vz, 110); // a parried ball pops up
  ball.x = player.x + nx * reach;
  ball.y = player.y + ny * reach;
  return true;
}

// Launch the ball from a kick: direction, speed, and an optional hop so a
// shot rises off the grass. Returns the kick's power (0..1) for sound.
export function kickBall(ball, fromX, fromY, angle, speed, hop) {
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0;
  ball.vz = hop || 0;
  ball.lastKickX = fromX;
  ball.lastKickY = fromY;
  return Math.min(1, speed / 900);
}

// Keep two players from standing inside each other.
export function separatePlayers(a, b) {
  const d = dist(a.x, a.y, b.x, b.y);
  const min = PLAYER_RADIUS * 2 - 2;
  if (d >= min || d < 0.01) return;
  const nx = (b.x - a.x) / d;
  const ny = (b.y - a.y) / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}
