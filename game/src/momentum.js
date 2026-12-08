import { clamp } from './random.js';

export function stepMomentum(world, possession, dt) {
  const target = possession === 'azure' ? 42 : possession === 'crimson' ? -42 : 0;
  world.momentum += (target - world.momentum) * (1 - Math.exp(-dt / 4));
}

export function rewardMomentum(world, team, amount) {
  const direction = team === 'azure' ? 1 : -1;
  world.momentum = clamp(world.momentum + direction * amount, -50, 50);
}

export function momentumReadout(world) {
  const azure = Math.round(50 + world.momentum);
  return { azure, crimson: 100 - azure };
}
