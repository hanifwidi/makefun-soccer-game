// Sunset Strikers — boot, game loop, and the headless self-test.
// Opens game/index.html in desktop Chrome and plays offline: no network
// requests, no build step, just this module and its siblings under src/.
import { GAME_NAME } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { SCREEN_END, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, createWorld, updateWorld } from './world.js';
import { buildShotScene } from './shots.js';
import { computeLayout, draw } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const sounds = new SoundBank();
const input = new Input(canvas);

let layout = computeLayout(window.innerWidth, window.innerHeight);
let paused = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = computeLayout(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// The world, wired to real sounds. The sound hooks are no-ops until the
// first user gesture lets the browser open an audio context.
const world = createWorld(20261207);
world.soundPass = () => sounds.pass();
world.soundKick = (power) => sounds.kick(power);
world.soundGoal = () => sounds.goalCheer();
world.soundWhistle = (blasts) => sounds.whistle(blasts);

// A screenshot scene (?shot=kickoff|attack|goal|end) replaces the live
// world with a frozen frame the real match produced.
const shotName = params.get('shot');
if (shotName) {
  const scene = buildShotScene(shotName, Number(params.get('seed') || 1));
  // Swap the scene in place so the loop below keeps rendering it.
  Object.keys(world).forEach((key) => delete world[key]);
  Object.assign(world, scene);
  world.soundPass = () => {};
  world.soundKick = () => {};
  world.soundGoal = () => {};
  world.soundWhistle = () => {};
}

// Exposed for debugging and headless probes; the game never reads it.
window.__world = world;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startMatch() {
  sounds.ensure();
  sounds.click();
  if (world.screen === SCREEN_TITLE) {
    world.screen = SCREEN_PLAY;
    world.autopilot = false;
    sounds.whistle(1);
    announce(`${GAME_NAME}: kick-off, Azure versus Crimson.`);
  }
}

function restartMatch() {
  sounds.ensure();
  const fresh = createWorld(20261207 + Math.floor(Math.random() * 1000));
  fresh.soundPass = world.soundPass;
  fresh.soundKick = world.soundKick;
  fresh.soundGoal = world.soundGoal;
  fresh.soundWhistle = world.soundWhistle;
  Object.keys(world).forEach((key) => delete world[key]);
  Object.assign(world, fresh);
  world.screen = SCREEN_PLAY;
  sounds.whistle(1);
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'enter' && (world.screen === SCREEN_TITLE || world.screen === SCREEN_END)) {
    if (world.screen === SCREEN_TITLE) startMatch();
    else restartMatch();
  } else if (key === 'r' && world.screen === SCREEN_END) {
    restartMatch();
  } else if (key === 'p' && world.screen === SCREEN_PLAY) {
    paused = !paused;
  } else if (key === 'm') {
    sounds.ensure();
    const muted = sounds.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
});
canvas.addEventListener('pointerdown', () => {
  sounds.ensure();
  if (world.screen === SCREEN_TITLE) startMatch();
  else if (world.screen === SCREEN_END) restartMatch();
});

// Fixed-step loop with a clamped frame delta, so a slow frame never jumps
// the physics. One frame is drawn synchronously first, so the game is
// never a blank canvas while the first animation frame is pending.
let last = performance.now();
draw(ctx, layout, world, performance.now() / 1000, paused);
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotName && !paused) {
    updateWorld(world, input, dt, layout);
  }
  draw(ctx, layout, world, now / 1000, paused);
  input.consumeFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless self-test (?selftest=1): simulate a full match with the AI
// driving both teams, then report PASS/FAIL in the document title and the
// status line, where a headless browser run can read it.
if (params.get('selftest') === '1') {
  runSelfTest();
}

function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${name}:${ok ? 'PASS' : 'FAIL'}`);
  try {
    const testWorld = createWorld(7);
    testWorld.soundPass = () => {};
    testWorld.soundKick = () => {};
    testWorld.soundGoal = () => {};
    testWorld.soundWhistle = () => {};
    testWorld.screen = SCREEN_PLAY;
    testWorld.autopilot = true;
    testWorld.hintTimer = 0;
    const step = 1 / 60;
    let nanFound = false;
    let outOfBounds = false;
    for (let i = 0; i < Math.round(150 / step); i += 1) {
      updateWorld(testWorld, null, step, null);
      for (const p of testWorld.players) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nanFound = true;
        if (p.x < -80 || p.x > 1080 || p.y < -40 || p.y > 640) outOfBounds = true;
      }
      if (!Number.isFinite(testWorld.ball.x) || !Number.isFinite(testWorld.ball.y)) nanFound = true;
      if (testWorld.screen === SCREEN_END) break;
    }
    check('no-nan', !nanFound);
    check('in-bounds', !outOfBounds);
    check('match-ends', testWorld.screen === SCREEN_END);
    check('clock-zero', testWorld.clock === 0);
    const goals = testWorld.events.filter((e) => e.type === 'goal');
    check('score-matches-events', testWorld.score.azure + testWorld.score.crimson === goals.length);
    check('events-logged', testWorld.events.some((e) => e.type === 'end'));
    // A shot scene must build without throwing, for every scene name.
    let scenesOk = true;
    for (const name of ['kickoff', 'attack', 'goal', 'end']) {
      try {
        const scene = buildShotScene(name, 1);
        if (!scene || !scene.players || scene.players.length !== 10) scenesOk = false;
      } catch {
        scenesOk = false;
      }
    }
    check('shot-scenes', scenesOk);
    // A goal scene must actually show a goal celebration.
    const goalScene = buildShotScene('goal', 1);
    check('goal-scene-celebrates', goalScene.screen === SCREEN_GOAL);
    // An end scene must show the full-time screen.
    const endScene = buildShotScene('end', 1);
    check('end-scene-fulltime', endScene.screen === SCREEN_END);
  } catch (error) {
    results.push(`exception:FAIL:${String(error && error.message ? error.message : error)}`);
  }
  const failed = results.some((r) => r.includes(':FAIL'));
  const summary = `SELFTEST ${failed ? 'FAIL' : 'PASS'} ${results.join(' ')}`;
  document.title = summary;
  announce(summary);
}
