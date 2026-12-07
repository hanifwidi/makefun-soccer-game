// Match state for Sunset Strikers: the state machine (title, play, goal
// celebration, full time), scoring, the clock, stamina, control switching,
// passing and shooting, and the particles and crowd that celebrate a goal.
import {
  BALL_RADIUS,
  FORMATIONS,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_PAUSE_SECONDS,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH,
  PLAYER_RADIUS,
  STAMINA_DRAIN,
  STAMINA_MAX,
  STAMINA_REGEN,
  TEAMS,
  TOUCH_RADIUS,
} from './config.js';
import { decidePlayer, passParams, shotParams } from './ai.js';
import { bouncePosts, bounceWalls, kickBall, separatePlayers, stepBall, stepPlayer, touchBall } from './physics.js';
import { clamp, dist, mulberry32, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_END = 'end';

// Crowd colours for the stands: a warm mix of shirt colours and skin tones.
const CROWD_COLORS = ['#ffd9a0', '#f2c184', '#c98d5f', '#8a5a3b', '#e8e8e8', '#3a6fd8', '#d84a4a', '#f2d13c', '#4caf6d', '#ffffff'];

export function createPlayer(teamId, spot) {
  return {
    team: teamId,
    role: spot.role,
    number: spot.number,
    homeX: spot.x,
    homeY: spot.y,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    facing: TEAMS[teamId].attackSign === 1 ? 0 : Math.PI,
    stamina: STAMINA_MAX,
    controlled: false,
    kickCooldown: 0,
  };
}

export function createWorld(seed) {
  const rng = mulberry32(seed || 1);
  const players = [];
  for (const teamId of ['azure', 'crimson']) {
    for (const spot of FORMATIONS[teamId]) players.push(createPlayer(teamId, spot));
  }
  // The crowd: fixed dots in the stands, seeded so every render agrees.
  // Fans sit in four bands around the pitch: top, bottom, left and right.
  const crowd = [];
  const bandOf = (i) => (i < 0.34 ? 'top' : i < 0.68 ? 'bottom' : i < 0.84 ? 'left' : 'right');
  for (let i = 0; i < 620; i += 1) {
    crowd.push({
      band: bandOf(rng()),
      u: rng(),
      v: rng(),
      color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      phase: range(rng, 0, Math.PI * 2),
      size: range(rng, 2.2, 4.2),
    });
  }
  const world = {
    seed: seed || 1,
    rng,
    screen: SCREEN_TITLE,
    players,
    ball: { x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, trail: [], lastKickX: 0, lastKickY: 0 },
    score: { azure: 0, crimson: 0 },
    clock: MATCH_SECONDS,
    time: 0,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    // Last player of each team to touch the ball — the goal scorer comes
    // from the scoring team's entry, never from the other team's keeper.
    lastTouchByTeam: { azure: null, crimson: null },
    controlled: null,
    goalTimer: 0,
    goalScorerTeam: null,
    goalScorer: null,
    kickoffTimer: 0,
    kickoffTeam: 'azure',
    particles: [],
    crowd,
    excitement: 0,
    events: [], // { type: 'goal'|'end', team, time, score } — the self-test reads these
    stats: { shots: 0, passes: 0, touches: 0 }, // balance probe counters
    hintTimer: 7,
    autopilot: false, // when true the AI drives the player's team too (screenshots)
    message: null,
    // Sound hooks: no-ops until main.js wires them to the SoundBank.
    soundPass: () => {},
    soundKick: () => {},
    soundGoal: () => {},
    soundWhistle: () => {},
  };
  resetKickoff(world, 'azure');
  world.controlled = nearestOutfield(world, 'azure', world.ball.x, world.ball.y);
  if (world.controlled) world.controlled.controlled = true;
  return world;
}

export function nearestOutfield(world, teamId, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== teamId || p.role === 'gk') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function resetKickoff(world, teamId) {
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = STAMINA_MAX;
  }
  world.ball.x = PITCH.width / 2;
  world.ball.y = PITCH.height / 2;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.trail = [];
  world.lastTouchTeam = null;
  world.lastTouchPlayer = null;
  world.lastTouchByTeam = { azure: null, crimson: null };
  world.kickoffTeam = teamId;
  world.kickoffTimer = KICKOFF_PAUSE_SECONDS;
  // The kick-off team's forward starts on the ball.
  const fw = world.players.find((p) => p.team === teamId && p.role === 'fw');
  if (fw) {
    fw.x = PITCH.width / 2 - TEAMS[teamId].attackSign * 24;
    fw.y = PITCH.height / 2;
  }
  switchControl(world);
}

export function switchControl(world) {
  const next = nearestOutfield(world, 'azure', world.ball.x, world.ball.y);
  if (!next || next === world.controlled) return;
  if (world.controlled) world.controlled.controlled = false;
  world.controlled = next;
  next.controlled = true;
}

function spawnConfetti(world, goalX) {
  const colors = ['#ffd23c', '#ffffff', '#2f7bff', '#e5484d', '#4caf6d', '#ff8fd1'];
  for (let i = 0; i < 140; i += 1) {
    world.particles.push({
      kind: 'confetti',
      x: goalX + range(world.rng, -30, 30),
      y: PITCH.height / 2 + range(world.rng, -90, 90),
      vx: range(world.rng, -160, 160) + (goalX < PITCH.width / 2 ? 120 : -120),
      vy: range(world.rng, -260, -40),
      life: range(world.rng, 1.2, 2.4),
      maxLife: 2.4,
      color: colors[Math.floor(world.rng() * colors.length)],
      size: range(world.rng, 4, 9),
      spin: range(world.rng, -8, 8),
      rot: range(world.rng, 0, Math.PI * 2),
    });
  }
}

function spawnDust(world, x, y, count) {
  for (let i = 0; i < (count || 6); i += 1) {
    world.particles.push({
      kind: 'dust',
      x,
      y,
      vx: range(world.rng, -50, 50),
      vy: range(world.rng, -70, -10),
      life: range(world.rng, 0.3, 0.6),
      maxLife: 0.6,
      color: '#ffffff',
      size: range(world.rng, 3, 7),
      spin: 0,
      rot: 0,
    });
  }
}

function doPass(world, player, targetX, targetY) {
  if (player.kickCooldown > 0) return;
  world.stats.passes += 1;
  const { speed, angle } = passParams(player.x, player.y, targetX, targetY);
  kickBall(world.ball, player.x, player.y, angle, speed, 0);
  player.kickCooldown = 0.22;
  world.lastTouchTeam = player.team;
  world.lastTouchPlayer = player;
  world.lastTouchByTeam[player.team] = player;
  spawnDust(world, world.ball.x, world.ball.y, 4);
  world.soundPass();
}

function doShoot(world, player, aimY) {
  if (player.kickCooldown > 0) return;
  world.stats.shots += 1;
  const goalX = TEAMS[player.team].attackSign === 1 ? PITCH.width : 0;
  const { speed, hop, angle } = shotParams(player.x, player.y, aimY, goalX);
  kickBall(world.ball, player.x, player.y, angle, speed, hop);
  player.kickCooldown = 0.3;
  world.lastTouchTeam = player.team;
  world.lastTouchPlayer = player;
  world.lastTouchByTeam[player.team] = player;
  spawnDust(world, world.ball.x, world.ball.y, 8);
  world.soundKick(1);
}

function checkGoal(world) {
  const ball = world.ball;
  const inMouth = Math.abs(ball.y - PITCH.height / 2) < PITCH.goalHalf - BALL_RADIUS * 0.5;
  if (!inMouth) return false;
  if (ball.x < -4) return 'crimson'; // Azure's goal: Crimson scores
  if (ball.x > PITCH.width + 4) return 'azure';
  return false;
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.goalScorerTeam = scoringTeam;
  world.goalScorer = world.lastTouchByTeam[scoringTeam] || world.lastTouchPlayer;
  world.screen = SCREEN_GOAL;
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.excitement = 1;
  world.events.push({ type: 'goal', team: scoringTeam, time: world.time, score: { ...world.score } });
  const goalX = scoringTeam === 'azure' ? PITCH.width : 0;
  spawnConfetti(world, goalX);
  world.soundGoal();
}

function endMatch(world) {
  world.screen = SCREEN_END;
  world.events.push({ type: 'end', time: world.time, score: { ...world.score } });
  world.soundWhistle(3);
}

// One fixed step of the match. `input` is the human input (or null in
// headless scenes); `layout` converts mouse pixels to pitch units.
export function updateWorld(world, input, dt, layout) {
  world.time += dt;
  world.excitement = Math.max(0, world.excitement - dt * 0.35);
  if (world.hintTimer > 0) world.hintTimer -= dt;

  // Particles always animate, even on the title screen.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    if (p.kind === 'confetti') p.vy += 300 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }

  if (world.screen === SCREEN_TITLE) {
    // Idle sway behind the title: the teams hold their kick-off shape and
    // the ball sits at the centre spot.
    return;
  }

  if (world.screen === SCREEN_GOAL) {
    stepBall(world.ball, dt);
    bounceWalls(world.ball);
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      const conceding = world.goalScorerTeam === 'azure' ? 'crimson' : 'azure';
      resetKickoff(world, conceding);
      world.screen = SCREEN_PLAY;
    }
    return;
  }

  if (world.screen === SCREEN_END) return;

  // SCREEN_PLAY
  if (world.kickoffTimer > 0) {
    world.kickoffTimer -= dt;
    return;
  }
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    endMatch(world);
    return;
  }

  const ball = world.ball;
  const controlled = world.controlled;

  // --- Human input for the controlled player ---
  let moveX = 0;
  let moveY = 0;
  let sprint = false;
  let wantPass = null;
  let wantShoot = false;
  let shootAimY = PITCH.height / 2;
  if (input && !world.autopilot) {
    const axis = input.moveAxis();
    moveX = axis.x;
    moveY = axis.y;
    sprint = input.sprint;
    const ballNear = controlled && dist(controlled.x, controlled.y, ball.x, ball.y) < TOUCH_RADIUS + 14;
    if (input.mouseClicked && layout) {
      const wx = (input.mouseX - layout.ox) / layout.scale;
      const wy = (input.mouseY - layout.oy) / layout.scale;
      if (ballNear) {
        // Pass toward the click: to the teammate nearest the clicked spot.
        let best = null;
        let bestD = Infinity;
        for (const mate of world.players) {
          if (mate.team !== 'azure' || mate === controlled) continue;
          const d = dist(mate.x, mate.y, wx, wy);
          if (d < bestD) {
            bestD = d;
            best = mate;
          }
        }
        if (best) wantPass = { x: best.x + best.vx * 0.25, y: best.y + best.vy * 0.25 };
      }
    }
    if (input.wasPressed(' ') || input.wasPressed('x')) {
      wantShoot = true;
      // Aim the shot with the mouse: up the pitch aims at the far post.
      if (layout) {
        const wy = (input.mouseY - layout.oy) / layout.scale;
        shootAimY = clamp(wy, PITCH.height / 2 - 66, PITCH.height / 2 + 66);
      }
    }
    if (input.wasPressed('tab')) switchControl(world);
  }

  // --- Drive every player ---
  for (const player of world.players) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    const isControlled = player === controlled && !world.autopilot;
    let intent;
    if (isControlled) {
      intent = { mx: moveX, my: moveY, sprint, pass: wantPass, shoot: wantShoot, shootAimY };
    } else {
      intent = decidePlayer(player, world, world.rng);
    }
    const sprinting = intent.sprint && player.stamina > 1 && (intent.mx !== 0 || intent.my !== 0);
    if (sprinting) player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
    else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
    stepPlayer(player, intent.mx, intent.my, sprinting, dt);
    if (intent.pass) doPass(world, player, intent.pass.x, intent.pass.y);
    if (intent.shoot) doShoot(world, player, intent.shootAimY);
  }

  // --- Ball: touches, walls, posts, goals ---
  stepBall(ball, dt);
  let touched = false;
  for (const player of world.players) {
    if (touchBall(player, ball, dt, world.rng)) {
      touched = true;
      world.lastTouchTeam = player.team;
      world.lastTouchPlayer = player;
      world.lastTouchByTeam[player.team] = player;
    }
  }
  if (touched && world.screen === SCREEN_PLAY) switchControl(world);
  bouncePosts(ball);
  const scored = checkGoal(world);
  if (scored) {
    onGoal(world, scored);
    return;
  }
  bounceWalls(ball);

  // Keep players out of each other.
  for (let i = 0; i < world.players.length; i += 1) {
    for (let j = i + 1; j < world.players.length; j += 1) {
      separatePlayers(world.players[i], world.players[j]);
    }
  }
  // And out of the goal frames themselves.
  for (const player of world.players) {
    if (player.role === 'gk') continue;
    if (player.x < PLAYER_RADIUS && Math.abs(player.y - PITCH.height / 2) < PITCH.goalHalf) {
      player.x = PLAYER_RADIUS;
    }
    if (player.x > PITCH.width - PLAYER_RADIUS && Math.abs(player.y - PITCH.height / 2) < PITCH.goalHalf) {
      player.x = PITCH.width - PLAYER_RADIUS;
    }
  }
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function winnerText(world) {
  if (world.score.azure > world.score.crimson) return 'AZURE WIN THE MATCH!';
  if (world.score.crimson > world.score.azure) return 'CRIMSON WIN THE MATCH!';
  return "IT'S A DRAW!";
}
