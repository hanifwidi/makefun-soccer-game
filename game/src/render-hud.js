import { PITCH, STAMINA_MAX, TEAMS } from './config.js';
import { LIGHTS_ON_SECONDS, lightPhase, recoveryRate } from './last-light.js';
import { momentumReadout } from './momentum.js';
import { highlightedPlayer } from './render-players.js';
import { ROLE_NAMES } from './roster.js';
import { formatClock } from './world.js';

export const INK = '#f8f4e6';
export const MUTED = '#b9c8d8';
export const GOLD = '#ffdb92';

export function label(ctx, value, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function meter(ctx, x, y, width, value, color) {
  ctx.fillStyle = '#344153';
  ctx.fillRect(x, y, width, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * value, 4);
}

function scorebug(ctx, world) {
  ctx.fillStyle = 'rgba(9,18,36,0.94)';
  ctx.fillRect(410, 10, 460, 69);
  ctx.fillStyle = TEAMS.azure.color;
  ctx.fillRect(410, 10, 4, 50);
  ctx.fillStyle = TEAMS.crimson.color;
  ctx.fillRect(866, 10, 4, 50);
  ctx.fillStyle = '#202c42';
  ctx.fillRect(606, 16, 68, 38);

  label(ctx, 'AZURE', 431, 35, 17, TEAMS.azure.light);
  label(ctx, 'CRIMSON', 849, 35, 17, TEAMS.crimson.light, 'right');
  label(ctx, String(world.score.azure), 564, 36, 33, INK, 'center', 900);
  label(ctx, String(world.score.crimson), 716, 36, 33, INK, 'center', 900);
  label(ctx, formatClock(world.clock), 640, 36, 21, GOLD, 'center', 900);

  const momentum = momentumReadout(world);
  meter(ctx, 467, 66, 117, momentum.azure / 100, TEAMS.azure.light);
  meter(ctx, 696, 66, 117, momentum.crimson / 100, TEAMS.crimson.light);
  label(ctx, String(momentum.azure), 433, 68, 14, TEAMS.azure.light);
  label(ctx, 'MOMENTUM', 640, 68, 12, MUTED, 'center');
  label(ctx, String(momentum.crimson), 847, 68, 14, TEAMS.crimson.light, 'right');
}

function phaseContext(world, light) {
  if (world.clock <= LIGHTS_ON_SECONDS) {
    const ends = Math.round(recoveryRate(0, light));
    const midfield = Math.round(recoveryRate(PITCH.width / 2, light));
    return `ENDS +${ends}/s   /   MIDFIELD +${midfield}/s`;
  }
  return `LIGHTS IN ${formatClock(world.clock - LIGHTS_ON_SECONDS)}`;
}

function drawHeader(ctx, world, light) {
  const wash = ctx.createLinearGradient(0, 0, 0, 100);
  wash.addColorStop(0, 'rgba(9,13,30,0.87)');
  wash.addColorStop(1, 'rgba(9,13,30,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 1280, 100);

  ctx.fillStyle = GOLD;
  ctx.fillRect(28, 20, 3, 35);
  label(ctx, 'SUNSET STRIKERS', 41, 29, 21, INK, 'left', 900);
  label(ctx, 'THE LAST LIGHT MATCH', 41, 52, 13, GOLD);
  scorebug(ctx, world);
  label(ctx, lightPhase(light), 1251, 27, 20, light.lamps > 0 ? '#d4f8ff' : GOLD, 'right', 900);
  label(ctx, phaseContext(world, light), 1251, 51, 15, INK, 'right');
}

function drawFooter(ctx, world, light) {
  ctx.fillStyle = 'rgba(8,17,32,0.96)';
  ctx.fillRect(0, 439, 1280, 41);
  ctx.fillStyle = light.lamps > 0.5 ? '#8cbbd1' : '#c89f6c';
  ctx.fillRect(0, 438, 1280, 1);

  if (world.screen === 'end') {
    label(ctx, `${world.stats.shots} SHOTS  /  ${world.stats.saves} SAVES`, 31, 460, 16);
    const lastGoal = world.events.findLast((event) => event.type === 'goal');
    if (lastGoal) {
      label(ctx, `LAST GOAL   ${TEAMS[lastGoal.team].name} AT ${formatClock(lastGoal.clock)} LEFT`,
        1249, 460, 15, MUTED, 'right');
    }
    return;
  }

  const player = world.screen === 'goal' ? world.goalScorer : highlightedPlayer(world);
  if (player) {
    const stamina = Math.round(player.stamina);
    label(ctx, `NO. ${player.number}  ${ROLE_NAMES[player.role]}`, 31, 460, 15, TEAMS[player.team].light);
    label(ctx, `STAMINA  ${stamina}`, 215, 460, 16);
    meter(ctx, 339, 458, 108, player.stamina / STAMINA_MAX, stamina > 30 ? '#86e4cd' : '#ffaf78');
    if (world.capture !== 'kickoff') {
      const rate = Math.round(recoveryRate(player.x, light));
      label(ctx, `RECOVERY  +${rate}/s`, 467, 460, 14, MUTED);
    }
  }

  if (world.capture === 'kickoff') {
    label(ctx, '2 DEFENDERS  /  1 MIDFIELDER  /  1 FORWARD', 1249, 460, 15, INK, 'right');
  } else if (world.screen === 'play' && Math.abs(world.score.azure - world.score.crimson) === 1) {
    const trailing = world.score.azure > world.score.crimson ? TEAMS.crimson : TEAMS.azure;
    label(ctx, `${trailing.name} NEED 1 TO LEVEL`, 1249, 460, 15, trailing.light, 'right');
  } else if (world.screen === 'play' && world.clock <= 60) {
    label(ctx, 'LAST MINUTE', 1249, 460, 16, GOLD, 'right');
  } else if (!world.capture && world.screen === 'play' && world.hintTimer > 0) {
    label(ctx, 'SHIFT  SPRINT    /    SPACE  SHOOT    /    CLICK  PASS', 1249, 460, 14, MUTED, 'right');
  }
}

export function drawHUD(ctx, world, light) {
  drawHeader(ctx, world, light);
  drawFooter(ctx, world, light);
}
