import { FORMATIONS, PITCH, STAMINA_MAX, TEAMS } from './config.js';
import { dist } from './random.js';

export const ROLE_NAMES = { gk: 'KEEPER', df: 'DEFENDER', mf: 'MIDFIELDER', fw: 'FORWARD' };

export function createPlayer(team, spot) {
  return {
    team,
    role: spot.role,
    number: spot.number,
    homeX: spot.x,
    homeY: spot.y,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    facing: TEAMS[team].attackSign === 1 ? 0 : Math.PI,
    stamina: STAMINA_MAX,
    controlled: false,
    kickCooldown: 0,
    saveAt: -Infinity,
    saveFacing: 0,
  };
}

export function createRoster() {
  return Object.entries(FORMATIONS).flatMap(([team, spots]) =>
    spots.map((spot) => createPlayer(team, spot)));
}

export function nearestOutfield(world, team, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== team || player.role === 'gk') continue;
    const distance = dist(player.x, player.y, x, y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = player;
    }
  }
  return best;
}

function setControl(world, player) {
  if (!player || player === world.controlled) return;
  if (world.controlled) world.controlled.controlled = false;
  world.controlled = player;
  player.controlled = true;
}

export function switchControl(world) {
  setControl(world, nearestOutfield(world, 'azure', world.ball.x, world.ball.y));
}

export function cycleControl(world) {
  const outfield = world.players.filter((player) => player.team === 'azure' && player.role !== 'gk');
  const next = (outfield.indexOf(world.controlled) + 1) % outfield.length;
  setControl(world, outfield[next]);
  world.controlLock = 1.2;
}

export function resetRoster(world, kickoffTeam) {
  for (const player of world.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.stamina = STAMINA_MAX;
    player.saveAt = -Infinity;
  }
  const forward = world.players.find((player) => player.team === kickoffTeam && player.role === 'fw');
  forward.x = PITCH.width / 2 - TEAMS[kickoffTeam].attackSign * 24;
  forward.y = PITCH.height / 2;
}
