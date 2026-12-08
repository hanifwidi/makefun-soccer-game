// Sunset Strikers — every number the game balances on, in one place.
// The pitch is 1000 x 600 logical units; the renderer scales it to the window.
export const GAME_NAME = 'Sunset Strikers';
export const GAME_TAGLINE = 'Five-a-side arcade soccer under the floodlights';

export const PITCH = {
  width: 1000,
  height: 600,
  goalDepth: 52, // how deep the net sits behind each goal line
  goalHalf: 82, // half the width of the goal mouth
  postRadius: 5,
  margin: 46, // stands space around the pitch, in pitch units
};

export const MATCH_SECONDS = 120; // one 2-minute half, arcade style
export const PLAYER_RADIUS = 14;
export const BALL_RADIUS = 8;
export const PLAYER_MAX_SPEED = 258;
export const PLAYER_SPRINT_MULT = 1.42;
export const PLAYER_ACCEL = 1500;
export const PLAYER_FRICTION = 6.5; // per-second damping when no input
export const BALL_FRICTION = 0.5; // exponential damping per second
export const BALL_MAX_SPEED = 940;
export const PASS_SPEED = 580;
export const SHOT_SPEED = 830;
export const SHOT_RANGE = 300; // inside this, AI players try to shoot (tuned 310 -> 300 in Round 2: balance probe seeds 1-8 then 6/8 in 1-6, no scoreless game)
export const DRIBBLE_SPEED = 150; // ball sticks to a slow carrier below this
export const TOUCH_RADIUS = 26; // carrier picks the ball up inside this
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34; // per second of sprinting
export const STAMINA_REGEN = 15; // per second while not sprinting
export const GOAL_CELEBRATION_SECONDS = 2.8;
export const KICKOFF_PAUSE_SECONDS = 0.6;

// Teams. Azure (blue) is the player's team and attacks to the right;
// Crimson (red) attacks to the left. attackSign is the x direction they shoot.
export const TEAMS = {
  azure: {
    id: 'azure',
    name: 'AZURE',
    short: 'AZU',
    color: '#2f7bff',
    dark: '#1c4fd6',
    light: '#93b6ff',
    trim: '#ffffff',
    attackSign: 1,
    goalX: 0, // the goal Azure defends
  },
  crimson: {
    id: 'crimson',
    name: 'CRIMSON',
    short: 'CRI',
    color: '#e5484d',
    dark: '#a92a30',
    light: '#ff9d9f',
    trim: '#ffffff',
    attackSign: -1,
    goalX: PITCH.width, // the goal Crimson defends
  },
};

// Starting spots, in pitch coordinates, for a 5-a-side side:
// [goalkeeper, defender, defender, midfielder, forward].
// The numbers are the shirt numbers.
export const FORMATIONS = {
  azure: [
    { role: 'gk', number: 1, x: 62, y: 300 },
    { role: 'df', number: 2, x: 245, y: 165 },
    { role: 'df', number: 3, x: 245, y: 435 },
    { role: 'mf', number: 4, x: 430, y: 300 },
    { role: 'fw', number: 5, x: 610, y: 300 },
  ],
  crimson: [
    { role: 'gk', number: 1, x: 938, y: 300 },
    { role: 'df', number: 2, x: 755, y: 165 },
    { role: 'df', number: 3, x: 755, y: 435 },
    { role: 'mf', number: 4, x: 570, y: 300 },
    { role: 'fw', number: 5, x: 390, y: 300 },
  ],
};
