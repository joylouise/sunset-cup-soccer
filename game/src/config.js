// Sunset Cup — shared constants: pitch geometry, teams, match rules.
// Every number the other modules need lives here so the pitch, the physics
// and the renderer can never disagree about where the goals are.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands; the HUD bar lives above it.
export const PITCH = { x: 116, y: 96, w: 1048, h: 520 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

// Goal mouth: centred on each end line, opening into a shallow net.
export const GOAL = { halfHeight: 72, depth: 30, postRadius: 5 };

// Ball and player sizes, in pitch pixels.
export const BALL = { radius: 9, maxSpeed: 780 };
export const PLAYER = { radius: 14, walkSpeed: 235, sprintSpeed: 325 };

// A match is two halves of 75 real seconds; the clock shows 90 match minutes.
export const MATCH = {
  halfSeconds: 75,
  matchMinutes: 90,
  goalCelebrationSeconds: 3.6,
  halftimeSeconds: 4,
  kickoffCountdownSeconds: 1.2,
};

// The two clubs. Vivid Falcons (amber) are the team you control; Azure Tide
// (blue) are the visitors. Names, colours and numbers are all original.
export const TEAMS = [
  {
    id: 0,
    name: 'Vivid Falcons',
    short: 'FALCONS',
    colour: '#f6a21c',
    dark: '#7a5200',
    trim: '#20242c',
    socks: '#f6a21c',
    attacksRight: true,
  },
  {
    id: 1,
    name: 'Azure Tide',
    short: 'TIDE',
    colour: '#2f8fe8',
    dark: '#0f4d8f',
    trim: '#eaf4ff',
    socks: '#2f8fe8',
    attacksRight: false,
  },
];

// 5-a-side roles and their home spots, as fractions of the pitch.
// Team 0's spots are written attacking right; team 1 mirrors them.
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5, number: 1 },
  { role: 'DF', x: 0.24, y: 0.28, number: 4 },
  { role: 'DF', x: 0.24, y: 0.72, number: 5 },
  { role: 'MF', x: 0.46, y: 0.5, number: 8 },
  { role: 'FW', x: 0.66, y: 0.5, number: 9 },
];

export const CONTROLS = {
  hint: 'WASD / Arrows move · SPACE shoot · X pass · SHIFT sprint · Click shoot at pointer · P pause · R restart',
};
