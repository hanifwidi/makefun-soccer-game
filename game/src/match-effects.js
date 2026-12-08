import { PITCH, TEAMS } from './config.js';
import { range } from './random.js';

const CROWD_COLORS = ['#ffd9a0', '#f2c184', '#c98d5f', '#8a5a3b', '#e8e8e8', '#3a6fd8', '#d84a4a', '#f2d13c', '#4caf6d', '#ffffff'];

export function createCrowd(rng) {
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
  return crowd;
}

export function spawnConfetti(world, goalX) {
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
  const { fxRandom: rng, goalScorer, goalScorerTeam } = world;
  const x = goalScorer?.x ?? goalX;
  const y = goalScorer?.y ?? PITCH.height / 2;
  const ribbonColors = [TEAMS[goalScorerTeam].light, '#fff3ca', '#f7a55a', '#ffe293'];
  for (let i = 0; i < 74; i += 1) {
    world.particles.push({
      kind: 'ribbon',
      x: x + range(rng, -24, 24),
      y: y + range(rng, -20, 20),
      vx: range(rng, -200, 200),
      vy: range(rng, -100, 100),
      z: range(rng, 16, 55),
      vz: range(rng, 100, 260),
      life: range(rng, 1.2, 2.1),
      maxLife: 2.1,
      color: ribbonColors[i % ribbonColors.length],
      size: range(rng, 4, 11),
      spin: range(rng, -9, 9),
      rot: range(rng, 0, Math.PI * 2),
    });
  }
}

export function spawnDust(world, x, y, count) {
  for (let i = 0; i < count; i += 1) {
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

export function stepEffects(world, dt) {
  world.excitement = Math.max(0, world.excitement - dt * 0.35);
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const particle = world.particles[i];
    particle.life -= dt;
    if (particle.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    if (particle.kind === 'confetti') particle.vy += 300 * dt;
    if (particle.kind === 'ribbon') {
      particle.vz -= 300 * dt;
      particle.z = Math.max(0, particle.z + particle.vz * dt);
    }
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.rot += particle.spin * dt;
  }
}
