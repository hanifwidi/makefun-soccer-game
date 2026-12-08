import {
  BALL_RADIUS, GOAL_CELEBRATION_SECONDS, KICKOFF_PAUSE_SECONDS, MATCH_SECONDS, PITCH,
  PLAYER_RADIUS, STAMINA_DRAIN, STAMINA_MAX,
} from './config.js';
import { decidePlayer } from './ai.js';
import { matchLight, recoveryRate } from './last-light.js';
import { doPass, doShoot, humanIntent, markTouch } from './match-actions.js';
import { createCrowd, spawnConfetti, stepEffects } from './match-effects.js';
import { rewardMomentum, stepMomentum } from './momentum.js';
import { bouncePosts, bounceWalls, separatePlayers, stepBall, stepPlayer, touchBall } from './physics.js';
import { mulberry32 } from './random.js';
import { createRoster, cycleControl, resetRoster, switchControl } from './roster.js';

export { createPlayer, nearestOutfield, switchControl } from './roster.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_END = 'end';

export function createWorld(seed = 1) {
  const matchSeed = seed || 1;
  const rng = mulberry32(matchSeed);
  const world = {
    seed: matchSeed,
    rng,
    fxRandom: mulberry32(matchSeed ^ 0x4f1bbcdc),
    screen: SCREEN_TITLE,
    players: createRoster(),
    ball: {
      x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0,
      spin: 0, trail: [], lastKickX: 0, lastKickY: 0,
    },
    score: { azure: 0, crimson: 0 },
    clock: MATCH_SECONDS,
    time: 0,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    lastTouchByTeam: { azure: null, crimson: null },
    controlled: null,
    controlLock: 0,
    goalTimer: 0,
    goalScorerTeam: null,
    goalScorer: null,
    goalDetail: null,
    kickoffTimer: 0,
    kickoffTeam: 'azure',
    lastAction: null,
    momentum: 0,
    particles: [],
    crowd: createCrowd(rng),
    excitement: 0,
    events: [],
    stats: { shots: 0, passes: 0, touches: 0, saves: 0 },
    hintTimer: 7,
    autopilot: false,
    capture: null,
    soundPass: () => {},
    soundKick: () => {},
    soundGoal: () => {},
    soundWhistle: () => {},
  };
  resetKickoff(world, 'azure');
  return world;
}

export function resetKickoff(world, team) {
  resetRoster(world, team);
  Object.assign(world.ball, {
    x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0, trail: [],
  });
  world.lastTouchTeam = null;
  world.lastTouchPlayer = null;
  world.lastTouchByTeam = { azure: null, crimson: null };
  world.lastAction = null;
  world.controlLock = 0;
  world.kickoffTeam = team;
  world.kickoffTimer = KICKOFF_PAUSE_SECONDS;
  switchControl(world);
}

function checkGoal(ball) {
  const inMouth = Math.abs(ball.y - PITCH.height / 2) < PITCH.goalHalf - BALL_RADIUS * 0.5;
  if (!inMouth) return null;
  if (ball.x < -4) return 'crimson';
  if (ball.x > PITCH.width + 4) return 'azure';
  return null;
}

function scoreGoal(world, team) {
  const opponent = team === 'azure' ? 'crimson' : 'azure';
  const before = world.score[team] - world.score[opponent];
  world.score[team] += 1;
  world.goalScorerTeam = team;
  world.goalScorer = world.lastTouchByTeam[team];
  world.goalDetail = before === -1 ? 'EQUALIZER' : before === 0 ? 'TAKES THE LEAD' : '';
  world.screen = SCREEN_GOAL;
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.excitement = 1;
  rewardMomentum(world, team, 22);
  world.events.push({
    type: 'goal', team, time: world.time, clock: world.clock, score: { ...world.score },
  });
  spawnConfetti(world, team === 'azure' ? PITCH.width : 0);
  world.soundGoal();
}

function endMatch(world) {
  world.clock = 0;
  world.screen = SCREEN_END;
  world.events.push({ type: 'end', time: world.time, score: { ...world.score } });
  world.soundWhistle(3);
}

function updateCelebration(world, dt) {
  const ball = world.ball;
  stepBall(ball, dt);
  const right = world.goalScorerTeam === 'azure';
  const netDepth = PITCH.goalDepth - BALL_RADIUS;
  const back = right ? PITCH.width + netDepth : -netDepth;
  if (right ? ball.x > back : ball.x < back) {
    ball.x = back;
    ball.vx *= -0.16;
    ball.vy *= 0.52;
  }
  const center = PITCH.height / 2;
  const side = PITCH.goalHalf - BALL_RADIUS / 2;
  if (Math.abs(ball.y - center) > side) {
    ball.y = center + Math.sign(ball.y - center) * side;
    ball.vy *= -0.28;
  }
  world.goalTimer -= dt;
  if (world.goalTimer > 0) return;
  const conceding = world.goalScorerTeam === 'azure' ? 'crimson' : 'azure';
  resetKickoff(world, conceding);
  world.screen = SCREEN_PLAY;
}

function drivePlayers(world, input, dt, layout) {
  const light = matchLight(world.clock);
  world.controlLock = Math.max(0, world.controlLock - dt);
  if (input && !world.autopilot) {
    if (input.wasPressed('tab')) cycleControl(world);
    else if (world.controlLock === 0) switchControl(world);
  }
  const controlled = world.controlled;
  const human = humanIntent(world, controlled, input, layout);
  for (const player of world.players) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    const intent = player === controlled && !world.autopilot
      ? human : decidePlayer(player, world, world.rng);
    const moving = intent.mx !== 0 || intent.my !== 0;
    const sprinting = intent.sprint && player.stamina > 1 && moving;
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
    } else {
      player.stamina = Math.min(STAMINA_MAX, player.stamina + recoveryRate(player.x, light) * dt);
    }
    stepPlayer(player, intent.mx, intent.my, sprinting, dt);
    if (intent.pass) doPass(world, player, intent.pass);
    if (intent.shoot) doShoot(world, player, intent.shootAimY);
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  stepBall(ball, dt);
  let possession = null;
  let touched = false;
  for (const player of world.players) {
    const speed = Math.hypot(ball.vx, ball.vy);
    const saveFacing = Math.atan2(ball.y - player.y, ball.x - player.x);
    if (!touchBall(player, ball, dt, world.rng)) continue;
    touched = true;
    world.stats.touches += 1;
    markTouch(world, player);
    possession = speed < 170 ? player.team : null;
    const action = world.lastAction;
    if (action?.type === 'shot' && player.team !== action.player.team && speed >= 170) {
      if (!action.blocked && world.time - action.at < 1.2 && player.role === 'gk') {
        player.saveAt = world.time;
        player.saveFacing = saveFacing;
        world.stats.saves += 1;
      }
      action.blocked = true;
    }
  }
  if (touched && world.controlLock === 0) switchControl(world);
  stepMomentum(world, possession, dt);
  bouncePosts(ball);
  const scored = checkGoal(ball);
  if (scored) {
    scoreGoal(world, scored);
    return;
  }
  bounceWalls(ball);
}

function keepPlayersApart(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) separatePlayers(players[i], players[j]);
  }
  for (const player of players) {
    if (player.role === 'gk' || Math.abs(player.y - PITCH.height / 2) >= PITCH.goalHalf) continue;
    player.x = Math.max(PLAYER_RADIUS, Math.min(PITCH.width - PLAYER_RADIUS, player.x));
  }
}

export function updateWorld(world, input, dt, layout) {
  world.time += dt;
  world.hintTimer = Math.max(0, world.hintTimer - dt);
  stepEffects(world, dt);
  if (world.screen === SCREEN_GOAL) {
    updateCelebration(world, dt);
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  if (world.kickoffTimer > 0) {
    world.kickoffTimer -= dt;
    return;
  }
  world.clock -= dt;
  if (world.clock <= 0) {
    endMatch(world);
    return;
  }
  drivePlayers(world, input, dt, layout);
  updateBall(world, dt);
  if (world.screen === SCREEN_PLAY) keepPlayersApart(world.players);
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function winnerText(world) {
  if (world.score.azure > world.score.crimson) return 'AZURE WIN THE MATCH!';
  if (world.score.crimson > world.score.azure) return 'CRIMSON WIN THE MATCH!';
  return "IT'S A DRAW!";
}
