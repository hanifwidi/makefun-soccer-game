// Opponent and teammate AI for Sunset Strikers. Every player the human is
// not controlling gets an intent each frame: where to run, whether to sprint,
// and whether to pass or shoot. The same decider drives the controlled
// player in the screenshot scenes' autopilot, so those frames are real play.
import { PITCH, SHOT_RANGE, SHOT_SPEED, PASS_SPEED, TEAMS } from './config.js';
import { angleTo, clamp, dist, range } from './random.js';

// Where a player should stand when the ball is elsewhere: their formation
// spot, shifted toward the ball so the team stays compact.
export function homePosition(player, ball, team) {
  const shift = 0.22;
  const baseX = player.homeX;
  const baseY = player.homeY;
  const lean = team.id === 'azure' ? 1 : -1;
  const x = baseX + (ball.x - PITCH.width / 2) * shift * 0.35 * lean + (ball.x - PITCH.width / 2) * 0.12;
  const y = baseY + (ball.y - PITCH.height / 2) * shift;
  return { x: clamp(x, 30, PITCH.width - 30), y: clamp(y, 30, PITCH.height - 30) };
}

function moveToward(player, tx, ty, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { mx: 0, my: 0, sprint: false };
  return { mx: dx / d, my: dy / d, sprint: !!sprint };
}

function nearestTeammateTo(player, world, tx, ty) {
  let best = null;
  let bestD = Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player) continue;
    const d = dist(mate.x, mate.y, tx, ty);
    if (d < bestD) {
      bestD = d;
      best = mate;
    }
  }
  return best;
}

// The goal a player attacks, and the nearest point of its mouth to aim at.
export function attackGoal(player) {
  const team = TEAMS[player.team];
  const gx = team.attackSign === 1 ? PITCH.width : 0;
  return { x: gx, y: PITCH.height / 2 };
}

export function decidePlayer(player, world, rng) {
  const ball = world.ball;
  const team = TEAMS[player.team];
  const intent = { mx: 0, my: 0, sprint: false, pass: null, shoot: false, shootAimY: PITCH.height / 2 };
  const myGoal = attackGoal(player);
  const distToGoal = dist(player.x, player.y, myGoal.x, myGoal.y);
  const ballDist = dist(player.x, player.y, ball.x, ball.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const iHaveIt = ballSpeed < 170 && ballDist < 30;
  const myTeamHasIt = world.lastTouchTeam === player.team;

  // Goalkeepers live on their line and only rush a slow ball close by.
  if (player.role === 'gk') {
    const ownGoalX = team.goalX;
    const lineX = ownGoalX === 0 ? 34 : PITCH.width - 34;
    const guardY = clamp(ball.y, PITCH.height / 2 - 120, PITCH.height / 2 + 120);
    if (ballDist < 130 && ballSpeed < 320) {
      const m = moveToward(player, ball.x, ball.y, true);
      intent.mx = m.mx;
      intent.my = m.my;
      intent.sprint = true;
      if (ballDist < 34) {
        // Clear it upfield, away from danger.
        intent.pass = { x: PITCH.width / 2 + team.attackSign * 220, y: PITCH.height / 2 + range(rng, -120, 120) };
      }
      return intent;
    }
    const m = moveToward(player, lineX, guardY, false);
    intent.mx = m.mx;
    intent.my = m.my;
    return intent;
  }

  // Who on my team is closest to the ball? They do the chasing.
  let closest = null;
  let closestD = Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate.role === 'gk') continue;
    const d = dist(mate.x, mate.y, ball.x, ball.y);
    if (d < closestD) {
      closestD = d;
      closest = mate;
    }
  }
  const iAmClosest = closest === player;

  if (iHaveIt) {
    // With the ball: shoot if in range, pass if pressed, else dribble at goal.
    const nearestFoe = nearestFoeTo(player, world);
    const pressed = nearestFoe && dist(player.x, player.y, nearestFoe.x, nearestFoe.y) < 52;
    const aimAngle = angleTo(player.x, player.y, myGoal.x, myGoal.y);
    const facingGoal = Math.cos(aimAngle - player.facing) > Math.cos(1.4);
    if (distToGoal < SHOT_RANGE && facingGoal) {
      intent.shoot = true;
      intent.shootAimY = PITCH.height / 2 + (rng() < 0.5 ? -1 : 1) * range(rng, 30, 62);
      return intent;
    }
    if (pressed && rng() < 0.75) {
      // Pass to the teammate furthest upfield, or sideways to space.
      let best = null;
      let bestScore = -Infinity;
      for (const mate of world.players) {
        if (mate.team !== player.team || mate === player) continue;
        const forward = (mate.x - player.x) * team.attackSign;
        const foeNear = nearestFoeTo(mate, world);
        const space = foeNear ? dist(mate.x, mate.y, foeNear.x, foeNear.y) : 200;
        const score = forward * 1.2 + space;
        if (score > bestScore) {
          bestScore = score;
          best = mate;
        }
      }
      if (best) {
        intent.pass = { x: best.x + best.vx * 0.25, y: best.y + best.vy * 0.25 };
        return intent;
      }
    }
    // Dribble toward goal, steering around the nearest defender.
    let tx = myGoal.x;
    let ty = myGoal.y + (player.y > PITCH.height / 2 ? -40 : 40);
    const foe = nearestFoeTo(player, world);
    if (foe && dist(player.x, player.y, foe.x, foe.y) < 70) {
      ty += player.y < foe.y ? -70 : 70;
    }
    const m = moveToward(player, tx, ty, distToGoal > 220);
    intent.mx = m.mx;
    intent.my = m.my;
    intent.sprint = m.sprint;
    return intent;
  }

  if (!myTeamHasIt) {
    if (iAmClosest) {
      // Press the carrier: run at the ball, a step ahead of it.
      const lead = 0.18;
      const m = moveToward(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, true);
      intent.mx = m.mx;
      intent.my = m.my;
      intent.sprint = true;
      return intent;
    }
    // Everyone else falls back toward their home spot, goal-side of the ball.
    const home = homePosition(player, ball, team);
    const gx = team.goalX === 0 ? home.x : home.x;
    const m = moveToward(player, gx, home.y, false);
    intent.mx = m.mx;
    intent.my = m.my;
    return intent;
  }

  // My team has it and I don't: make a run into space upfield.
  const home = homePosition(player, ball, team);
  const aheadX = home.x + team.attackSign * 90;
  const m = moveToward(player, clamp(aheadX, 40, PITCH.width - 40), home.y, false);
  intent.mx = m.mx;
  intent.my = m.my;
  return intent;
}

function nearestFoeTo(player, world) {
  let best = null;
  let bestD = Infinity;
  for (const other of world.players) {
    if (other.team === player.team) continue;
    const d = dist(player.x, player.y, other.x, other.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

// A shot's speed and lift from how far out it is taken. goalX is the goal
// the shooter's team attacks — never inferred from the shooter's half.
export function shotParams(fromX, fromY, aimY, goalX) {
  const goal = { x: goalX, y: PITCH.height / 2 };
  const d = dist(fromX, fromY, goal.x, goal.y);
  const speed = SHOT_SPEED * (d < 200 ? 0.92 : 1);
  const hop = d > 220 ? 150 + Math.min(120, d * 0.25) : 60;
  const angle = angleTo(fromX, fromY, goal.x, aimY);
  return { speed, hop, angle };
}

export function passParams(fromX, fromY, toX, toY) {
  const d = dist(fromX, fromY, toX, toY);
  const speed = Math.min(PASS_SPEED, 320 + d * 0.9);
  return { speed, angle: angleTo(fromX, fromY, toX, toY) };
}
