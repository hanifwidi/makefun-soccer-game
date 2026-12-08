import { MATCH_SECONDS, PITCH, STAMINA_REGEN } from './config.js';
import { clamp, lerp } from './random.js';

export const LIGHTS_ON_SECONDS = 45;

export function matchLight(clock) {
  const dusk = clamp(1 - clock / MATCH_SECONDS, 0, 1);
  const lamps = clamp((LIGHTS_ON_SECONDS - clock) / 9, 0, 1);
  return { dusk, lamps, remaining: Math.max(0, clock) };
}

// The floodlit ends share one profile with the turf renderer and stamina model.
export function lightPoolAt(x) {
  const edge = Math.min(x, PITCH.width - x);
  const t = clamp((306 - edge) / 112, 0, 1);
  return t * t * (3 - 2 * t);
}

export function recoveryRate(x, light) {
  return STAMINA_REGEN + light.lamps * lerp(-3, 3, lightPoolAt(x));
}

export function lightPhase(light) {
  if (light.lamps > 0) return 'FLOODLIGHTS';
  return light.dusk < 0.35 ? 'GOLDEN HOUR' : 'LAST LIGHT';
}

export function lightColor(early, late, amount) {
  const channels = early.map((value, i) => Math.round(lerp(value, late[i], amount)));
  return `rgb(${channels.join(',')})`;
}
