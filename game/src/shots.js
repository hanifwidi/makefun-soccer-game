import { GOAL_CELEBRATION_SECONDS, PITCH, TEAMS } from './config.js';
import { SCREEN_END, SCREEN_GOAL, SCREEN_PLAY, createWorld, updateWorld } from './world.js';

const STEP = 1 / 60;
const LIMIT = 60 * 210;
const NAMES = ['kickoff', 'attack', 'goal', 'end'];

function start(seed) {
  const world = createWorld(seed);
  world.screen = SCREEN_PLAY;
  world.autopilot = true;
  world.hintTimer = 0;
  return world;
}

function freeze(world, name) {
  world.capture = name;
  return world;
}

// Scan a real match, then replay the selected frame with the same RNG stream.
function findFrame(seed, rate) {
  const world = start(seed);
  let bestFrame = 0;
  let bestScore = -Infinity;
  for (let frame = 1; frame <= LIMIT; frame += 1) {
    updateWorld(world, null, STEP, null);
    const score = rate(world);
    if (score > bestScore) {
      bestFrame = frame;
      bestScore = score;
    }
    if (world.screen === SCREEN_END) break;
  }
  if (!bestFrame) return null;
  const picked = start(seed);
  for (let frame = 0; frame < bestFrame; frame += 1) updateWorld(picked, null, STEP, null);
  return picked;
}

function rateAttack(world) {
  const action = world.lastAction;
  if (world.screen !== SCREEN_PLAY || action?.type !== 'shot' || action.blocked) return -Infinity;
  const age = world.time - action.at;
  if (age < 0.04 || age > 0.30) return -Infinity;
  const attack = TEAMS[action.player.team].attackSign;
  if ((world.ball.x - action.x) * attack < 16) return -Infinity;
  return (action.player.team === 'azure' ? 12 : 0)
    + Math.min(34, world.ball.z) * 0.8
    - Math.abs(age - 0.18) * 45
    - Math.abs(world.clock - 80) * 0.13
    - Math.abs(world.ball.y - PITCH.height / 2) * 0.024;
}

function rateGoal(world) {
  if (world.screen !== SCREEN_GOAL) return -Infinity;
  const age = GOAL_CELEBRATION_SECONDS - world.goalTimer;
  if (age < 0.48 || age > 0.88) return -Infinity;
  const gap = Math.abs(world.score.azure - world.score.crimson);
  return (world.goalScorer ? 16 : 0)
    + (world.goalScorerTeam === 'azure' ? 12 : 0)
    + (world.goalDetail ? 9 : 0)
    - gap * 3
    - Math.abs(world.clock - 38) * 0.46
    - Math.abs(age - 0.67) * 35;
}

function selectedScene(seed, name, rate) {
  for (const candidate of new Set([seed, 1, 7, 12])) {
    const world = findFrame(candidate, rate);
    if (world) return freeze(world, name);
  }
  throw new Error(`No ${name} frame found in the review seeds.`);
}

export function shotKickoff(seed) {
  return freeze(start(seed), 'kickoff');
}

export function shotAttack(seed) {
  return selectedScene(seed, 'attack', rateAttack);
}

export function shotGoal(seed) {
  return selectedScene(seed, 'goal', rateGoal);
}

export function shotEnd(seed) {
  const world = start(seed);
  for (let frame = 0; frame < LIMIT; frame += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen === SCREEN_END) return freeze(world, 'end');
  }
  throw new Error('The review match did not finish.');
}

export function buildShotScene(name, seed = 1) {
  const value = seed || 1;
  if (name === 'attack') return shotAttack(value);
  if (name === 'goal') return shotGoal(value);
  if (name === 'end') return shotEnd(value);
  return shotKickoff(value);
}

export function shotSceneNames() {
  return [...NAMES];
}
