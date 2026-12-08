// Sunset Strikers — match state machine, rebuilt from the design notes.
// One world object carries the whole match: players, ball, clock, score and
// the effects that hang off them. Each frame runs in a fixed order so a
// seeded match replays exactly the same way in Node and in Chrome: the
// effects tick, the screen handler runs, and only then do the players and
// the ball move. Nothing here reads the wall clock or Math.random; every
// random draw comes from the world's own seeded generators.
import { decidePlayer } from './ai.js';
import { BALL_RADIUS, GOAL_CELEBRATION_SECONDS, KICKOFF_PAUSE_SECONDS, MATCH_SECONDS, PITCH, PLAYER_RADIUS, STAMINA_DRAIN, STAMINA_MAX } from './config.js';
import { matchLight, recoveryRate } from './last-light.js';
import { doPass, doShoot, humanIntent, markTouch } from './match-actions.js';
import { createCrowd, spawnConfetti, stepEffects } from './match-effects.js';
import { rewardMomentum, stepMomentum } from './momentum.js';
import { bouncePosts, bounceWalls, separatePlayers, stepBall, stepPlayer, touchBall } from './physics.js';
import { mulberry32 } from './random.js';
import { createRoster, cycleControl, resetRoster, switchControl } from './roster.js';

export { createPlayer, nearestOutfield } from './roster.js';
export { switchControl };

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_END = 'end';

// --- fresh state -----------------------------------------------------------

function freshBall() {
  return {
    x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0,
    spin: 0, trail: [], lastKickX: 0, lastKickY: 0,
  };
}

function freshScoreboard() {
  return { azure: 0, crimson: 0 };
}

function freshTallies() {
  return { shots: 0, passes: 0, touches: 0, saves: 0 };
}

function silentAudio() {
  return { soundPass: () => {}, soundKick: () => {}, soundGoal: () => {}, soundWhistle: () => {} };
}

export function createWorld(seed = 1) {
  const matchSeed = seed || 1;
  const rng = mulberry32(matchSeed);
  const world = {
    seed: matchSeed,
    rng,
    fxRandom: mulberry32(matchSeed ^ 0x4f1bbcdc),
    screen: SCREEN_TITLE,
    players: createRoster(),
    ball: freshBall(),
    score: freshScoreboard(),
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
    stats: freshTallies(),
    hintTimer: 7,
    autopilot: false,
    capture: null,
    ...silentAudio(),
  };
  resetKickoff(world, 'azure');
  return world;
}

function clearTouches(world) {
  world.lastTouchTeam = null;
  world.lastTouchPlayer = null;
  world.lastTouchByTeam = { azure: null, crimson: null };
  world.lastAction = null;
  world.controlLock = 0;
}

// A kick-off re-centres the ball but leaves its spin and last-kick mark
// alone: the ball keeps rolling visually the way the previous play left it.
function kickoffBall() {
  return {
    x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0, trail: [],
  };
}

export function resetKickoff(world, team) {
  resetRoster(world, team);
  Object.assign(world.ball, kickoffBall());
  clearTouches(world);
  world.kickoffTeam = team;
  world.kickoffTimer = KICKOFF_PAUSE_SECONDS;
  switchControl(world);
}

// --- goals ------------------------------------------------------------------

function scoringTeam(ball) {
  const mouth = Math.abs(ball.y - PITCH.height / 2) < PITCH.goalHalf - BALL_RADIUS * 0.5;
  if (!mouth) return null;
  if (ball.x < -4) return 'crimson';
  if (ball.x > PITCH.width + 4) return 'azure';
  return null;
}

const GOAL_NOTES = { '-1': 'EQUALIZER', 0: 'TAKES THE LEAD' };

function celebrateGoal(world, team) {
  const other = team === 'azure' ? 'crimson' : 'azure';
  const gapBefore = world.score[team] - world.score[other];
  world.score[team] += 1;
  world.goalScorerTeam = team;
  world.goalScorer = world.lastTouchByTeam[team];
  world.goalDetail = GOAL_NOTES[String(gapBefore)] ?? '';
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

function finishMatch(world) {
  world.clock = 0;
  world.screen = SCREEN_END;
  world.events.push({ type: 'end', time: world.time, score: { ...world.score } });
  world.soundWhistle(3);
}

// --- goal celebration -------------------------------------------------------

function netBackX(scoringRight) {
  const depth = PITCH.goalDepth - BALL_RADIUS;
  return scoringRight ? PITCH.width + depth : -depth;
}

function keepBallInNet(ball, scoringRight) {
  const back = netBackX(scoringRight);
  if (scoringRight ? ball.x > back : ball.x < back) {
    ball.x = back;
    ball.vx *= -0.16;
    ball.vy *= 0.52;
  }
  const middle = PITCH.height / 2;
  const edge = PITCH.goalHalf - BALL_RADIUS / 2;
  if (Math.abs(ball.y - middle) > edge) {
    ball.y = middle + Math.sign(ball.y - middle) * edge;
    ball.vy *= -0.28;
  }
}

function updateCelebration(world, dt) {
  stepBall(world.ball, dt);
  keepBallInNet(world.ball, world.goalScorerTeam === 'azure');
  world.goalTimer -= dt;
  if (world.goalTimer > 0) return;
  const conceding = world.goalScorerTeam === 'azure' ? 'crimson' : 'azure';
  resetKickoff(world, conceding);
  world.screen = SCREEN_PLAY;
}

// --- players -----------------------------------------------------------------

function staminaStep(player, intent, light, dt) {
  const moving = intent.mx !== 0 || intent.my !== 0;
  const sprinting = intent.sprint && player.stamina > 1 && moving;
  if (sprinting) {
    player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
  } else {
    player.stamina = Math.min(STAMINA_MAX, player.stamina + recoveryRate(player.x, light) * dt);
  }
  return sprinting;
}

function actOnIntent(world, player, intent) {
  if (intent.pass) doPass(world, player, intent.pass);
  if (intent.shoot) doShoot(world, player, intent.shootAimY);
}

function resolveIntent(world, player, human) {
  if (player === world.controlled && !world.autopilot) return human;
  return decidePlayer(player, world, world.rng);
}

function drivePlayers(world, input, dt, layout) {
  const light = matchLight(world.clock);
  world.controlLock = Math.max(0, world.controlLock - dt);
  if (input && !world.autopilot) {
    if (input.wasPressed('tab')) cycleControl(world);
    else if (world.controlLock === 0) switchControl(world);
  }
  const human = humanIntent(world, world.controlled, input, layout);
  for (const player of world.players) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    const intent = resolveIntent(world, player, human);
    const sprinting = staminaStep(player, intent, light, dt);
    stepPlayer(player, intent.mx, intent.my, sprinting, dt);
    actOnIntent(world, player, intent);
  }
}

// --- ball ---------------------------------------------------------------------

function resolveTouches(world, dt) {
  const ball = world.ball;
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
  return { possession, touched };
}

function updateBall(world, dt) {
  const ball = world.ball;
  stepBall(ball, dt);
  const { possession, touched } = resolveTouches(world, dt);
  if (touched && world.controlLock === 0) switchControl(world);
  stepMomentum(world, possession, dt);
  bouncePosts(ball);
  const scored = scoringTeam(ball);
  if (scored) {
    celebrateGoal(world, scored);
    return;
  }
  bounceWalls(ball);
}

// --- separation + main tick ----------------------------------------------------

function clampOutfieldToPitch(player) {
  if (player.role === 'gk' || Math.abs(player.y - PITCH.height / 2) >= PITCH.goalHalf) return;
  player.x = Math.max(PLAYER_RADIUS, Math.min(PITCH.width - PLAYER_RADIUS, player.x));
}

function keepPlayersApart(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) separatePlayers(players[i], players[j]);
  }
  for (const player of players) clampOutfieldToPitch(player);
}

function playTick(world, input, dt, layout) {
  if (world.kickoffTimer > 0) {
    world.kickoffTimer -= dt;
    return;
  }
  world.clock -= dt;
  if (world.clock <= 0) {
    finishMatch(world);
    return;
  }
  drivePlayers(world, input, dt, layout);
  updateBall(world, dt);
  if (world.screen === SCREEN_PLAY) keepPlayersApart(world.players);
}

const SCREEN_HANDLERS = {
  [SCREEN_GOAL]: (_world, _input, dt, _layout) => updateCelebration(_world, dt),
  [SCREEN_PLAY]: (world, input, dt, layout) => playTick(world, input, dt, layout),
};

export function updateWorld(world, input, dt, layout) {
  world.time += dt;
  world.hintTimer = Math.max(0, world.hintTimer - dt);
  stepEffects(world, dt);
  const handler = SCREEN_HANDLERS[world.screen];
  if (handler) handler(world, input, dt, layout);
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const remainder = String(total % 60).padStart(2, '0');
  return minutes + ':' + remainder;
}

export function winnerText(world) {
  const lead = world.score.azure - world.score.crimson;
  if (lead === 0) return "IT'S A DRAW!";
  return lead > 0 ? 'AZURE WIN THE MATCH!' : 'CRIMSON WIN THE MATCH!';
}
