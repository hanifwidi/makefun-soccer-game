// The screenshot scenes behind ?shot=kickoff|attack|goal|end. Each one plays
// the real match forward from a fresh world at a fixed step, with the AI
// driving both teams (the player's team on autopilot), and freezes the exact
// frame the screenshot takes — so every screenshot is a real render of the
// game's own code, and the same seed always gives the same frame.
import { PITCH } from './config.js';
import { SCREEN_END, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, createWorld, updateWorld } from './world.js';
import { dist } from './random.js';

const STEP = 1 / 60;

// Run the world forward for `seconds`, then hand it back frozen.
function playForward(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen === SCREEN_END) break;
  }
  return world;
}

function startMatch(world) {
  world.screen = SCREEN_PLAY;
  world.autopilot = true;
  world.hintTimer = 0;
}

// Kick-off: both teams in formation, ball on the centre spot, 0-0, 02:00.
export function shotKickoff(seed) {
  const world = createWorld(seed);
  world.screen = SCREEN_PLAY;
  world.autopilot = true;
  world.hintTimer = 0;
  world.kickoffTimer = 0.2;
  return world;
}

// Attack: play forward until Azure are bearing down on Crimson's goal —
// the ball in the final third, near the goal mouth, travelling at the goal
// — then freeze mid-attack. Falls back to a fixed step count so the scene
// always lands.
export function shotAttack(seed) {
  const world = createWorld(seed);
  startMatch(world);
  const maxSteps = Math.round(60 / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen !== SCREEN_PLAY) break;
    const ball = world.ball;
    const inFinalThird = ball.x > PITCH.width * 0.76;
    const central = Math.abs(ball.y - PITCH.height / 2) < 150;
    const movingAtGoal = ball.vx > 150;
    if (inFinalThird && central && movingAtGoal) return world;
  }
  return world;
}

// Goal: play forward until a goal goes in, then freeze 0.9s into the
// celebration, confetti in the air. If no goal comes in 90 seconds of play,
// set up a shot from the edge of the box and let the real physics score it.
export function shotGoal(seed) {
  const world = createWorld(seed);
  startMatch(world);
  const maxSteps = Math.round(90 / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen === SCREEN_GOAL) {
      playForward(world, 0.9);
      return world;
    }
    if (world.screen === SCREEN_END) break;
  }
  // Fallback: put Azure's forward on the ball at the edge of the box.
  const fw = world.players.find((p) => p.team === 'azure' && p.role === 'fw');
  world.ball.x = PITCH.width - 300;
  world.ball.y = PITCH.height / 2 + 20;
  world.ball.vx = 700;
  world.ball.vy = -30;
  world.ball.vz = 120;
  if (fw) {
    fw.x = world.ball.x - 30;
    fw.y = world.ball.y;
  }
  world.lastTouchTeam = 'azure';
  world.lastTouchPlayer = fw;
  for (let i = 0; i < Math.round(3 / STEP); i += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen === SCREEN_GOAL) {
      playForward(world, 0.9);
      return world;
    }
  }
  return world;
}

// Full time: play a whole match through and freeze on the result screen.
// The loop runs until the match really ends (goal celebrations stretch the
// clock past 120 seconds of play), so the frozen score is the true final.
export function shotEnd(seed) {
  const world = createWorld(seed);
  startMatch(world);
  const maxSteps = Math.round(200 / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    updateWorld(world, null, STEP, null);
    if (world.screen === SCREEN_END) return world;
  }
  // Extremely defensive fallback: force the clock out.
  world.clock = 0;
  world.screen = SCREEN_END;
  world.events.push({ type: 'end', time: world.time, score: { ...world.score } });
  return world;
}

export function buildShotScene(name, seed) {
  const s = seed || 1;
  if (name === 'attack') return shotAttack(s);
  if (name === 'goal') return shotGoal(s);
  if (name === 'end') return shotEnd(s);
  return shotKickoff(s);
}

export function shotSceneNames() {
  return ['kickoff', 'attack', 'goal', 'end'];
}

void SCREEN_TITLE;
void dist;
