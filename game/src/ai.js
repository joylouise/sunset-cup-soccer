// Sunset Cup — AI: how the nine computer-controlled players think.
// Everyone has a formation home; the side with the ball pushes up, the side
// without it drops back and presses. The nearest defender chases, the
// goalkeeper guards the line and dives, and attackers make runs into space.

import { BALL, FORMATION, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS } from './config.js';
import { angleTo, clamp, dist } from './physics.js';

// Where a formation spot sits on the pitch for a team in a given half.
// Team 0 attacks right in half 1; teams swap ends at half-time.
export function homeSpot(teamId, roleIndex, half) {
  const f = FORMATION[roleIndex];
  const attacksRight = half === 1 ? teamId === 0 : teamId === 1;
  const fx = attacksRight ? f.x : 1 - f.x;
  return { x: PITCH.x + PITCH.w * fx, y: PITCH.y + PITCH.h * f.y };
}

// The goal a team is attacking this half (its x on the pitch).
export function attackGoalX(teamId, half) {
  const attacksRight = half === 1 ? teamId === 0 : teamId === 1;
  return attacksRight ? PITCH.x + PITCH.w : PITCH.x;
}

// The goal a team is defending this half.
export function defendGoalX(teamId, half) {
  return attackGoalX(1 - teamId, half);
}

// Decide where one AI player wants to run, and how fast, this frame.
// Returns { x, y, speed } — a target point and a speed in px/s.
export function aiTarget(player, state) {
  const ball = state.ball;
  const half = state.half;
  const team = TEAMS[player.team];
  const myGoalX = defendGoalX(player.team, half);
  const theirGoalX = attackGoalX(player.team, half);
  const home = homeSpot(player.team, player.roleIndex, half);
  const hasBall = state.owner === player;
  const teamHasBall = state.owner && state.owner.team === player.team;
  const ballLoose = !state.owner;

  // Goalkeeper: hold the line, shuffle with the ball, dive when it comes in.
  if (player.roleIndex === 0) {
    // With the ball in his hands the keeper does not keep it: he plays it
    // out to a teammate in space, like a goal kick. (Otherwise a trapped
    // ball stalls the match — his dive logic targets his own dribble.)
    if (hasBall) {
      const mate = bestPassTarget(player, state);
      if (mate) return { x: mate.x, y: mate.y, speed: PLAYER.walkSpeed, passTo: mate };
    }
    const ballThreat = (theirGoalX > myGoalX ? ball.vx < -60 : ball.vx > 60)
      || dist(ball.x, ball.y, myGoalX, PITCH_CY) < 260;
    const guardX = myGoalX + (theirGoalX > myGoalX ? 26 : -26);
    const guardY = clamp(PITCH_CY + (ball.y - PITCH_CY) * 0.28, PITCH_CY - 95, PITCH_CY + 95);
    if (ballThreat && dist(ball.x, ball.y, player.x, player.y) < 100) {
      // A late lunge at where the ball is going, not a long chase: lead the
      // shot by a fraction of a second, so he can only reach shots that are
      // already close to his line — well-placed shots beat him. (Measured:
      // a longer lead or a wider trigger lets him meet every shot on its
      // line and nothing scores at all.)
      const incoming = myGoalX < PITCH_CX ? ball.vx < -150 : ball.vx > 150;
      const tx = incoming ? ball.x + ball.vx * 0.12 : ball.x;
      const ty = incoming ? clamp(ball.y + ball.vy * 0.12, PITCH_CY - 95, PITCH_CY + 95) : ball.y;
      return { x: tx, y: ty, speed: PLAYER.walkSpeed * 1.05 };
    }
    return { x: guardX, y: guardY, speed: PLAYER.walkSpeed * 0.9 };
  }

  // The ball carrier never gets an AI target (the human drives them, and the
  // computer's carriers are steered by attackRun below).
  if (hasBall) return attackRun(player, state);

  // Nearest outfield player to the ball presses it when we do not have it.
  const mates = state.players.filter((p) => p.team === player.team && p.roleIndex !== 0);
  const nearest = mates.reduce((best, p) =>
    dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best, mates[0]);
  if ((!teamHasBall || ballLoose) && nearest === player) {
    const intercept = 0.22; // meet the ball slightly ahead of where it is going
    return {
      x: clamp(ball.x + ball.vx * intercept, PITCH.x, PITCH.x + PITCH.w),
      y: clamp(ball.y + ball.vy * intercept, PITCH.y, PITCH.y + PITCH.h),
      speed: PLAYER.walkSpeed * 1.18,
    };
  }

  // Everyone else: hold a shifted formation spot. The whole shape leans
  // toward the ball — up the pitch in attack, back in defence — and spreads
  // out so the team never clumps on one player.
  const lean = teamHasBall ? 0.16 : -0.13;
  const dir = theirGoalX > PITCH_CX ? 1 : -1;
  const shiftX = (ball.x - PITCH_CX) * 0.34 + dir * PITCH.w * lean;
  const shiftY = (ball.y - PITCH_CY) * 0.3;
  return {
    x: clamp(home.x + shiftX, PITCH.x + 30, PITCH.x + PITCH.w - 30),
    y: clamp(home.y + shiftY, PITCH.y + 30, PITCH.y + PITCH.h - 30),
    speed: PLAYER.walkSpeed * 0.85,
  };
}

// Steer a computer ball carrier: dribble up the pitch, pass when pressed,
// shoot when the goal is close and the lane is open.
export function attackRun(player, state) {
  const ball = state.ball;
  const theirGoalX = attackGoalX(player.team, state.half);
  const goalY = PITCH_CY;
  const dGoal = dist(ball.x, ball.y, theirGoalX, goalY);
  const nearestFoe = state.players
    .filter((p) => p.team !== player.team)
    .reduce((best, p) => (dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best));
  const pressure = dist(nearestFoe.x, nearestFoe.y, ball.x, ball.y);

  // In range and not crowded: the AI takes the shot itself. The aim is not
  // perfect: the error grows with distance and with a defender closing in,
  // so long or rushed shots can fly wide of the mouth or over the bar.
  if (dGoal < 300 && pressure > 80) {
    const err = (Math.random() * 2 - 1) * (24 + dGoal * 0.12 + (pressure < 110 ? 26 : 0));
    return { x: theirGoalX, y: goalY + (player.y < PITCH_CY ? -34 : 34) + err, speed: PLAYER.walkSpeed, shoot: true, power: clamp(1 - dGoal / 700, 0.45, 0.95) };
  }
  // Pressed hard: pass sideways to a mate in space.
  if (pressure < 46) {
    const mate = bestPassTarget(player, state);
    if (mate) return { x: mate.x, y: mate.y, speed: PLAYER.walkSpeed, passTo: mate };
  }
  // Otherwise carry it: run at the goal, bending away from the nearest foe.
  const away = angleTo(nearestFoe.x, nearestFoe.y, player.x, player.y);
  const toGoal = angleTo(player.x, player.y, theirGoalX, goalY);
  const blend = pressure < 110 ? 0.45 : 0.12;
  const a = toGoal * (1 - blend) + away * blend;
  return {
    x: player.x + Math.cos(a) * 120,
    y: clamp(player.y + Math.sin(a) * 120, PITCH.y + 20, PITCH.y + PITCH.h - 20),
    speed: PLAYER.walkSpeed * 1.05,
  };
}

// Pick the teammate with the most space ahead of them, weighted toward
// forward passes: the simple rule that makes AI moves look like football.
export function bestPassTarget(player, state) {
  const mates = state.players.filter((p) => p.team === player.team && p !== player && p.roleIndex !== 0);
  if (mates.length === 0) return null;
  const theirGoalX = attackGoalX(player.team, state.half);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const foeNear = state.players
      .filter((p) => p.team !== player.team)
      .reduce((d, p) => Math.min(d, dist(p.x, p.y, m.x, m.y)), Infinity);
    const forward = (m.x - player.x) * (theirGoalX > PITCH_CX ? 1 : -1);
    const score = foeNear * 1.4 + forward * 0.9 - dist(player.x, player.y, m.x, m.y) * 0.25;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// A defender's tackle: when an opponent dribbles past, a close defender
// lunges for the ball. The lunge is a gamble, not a certainty — a beaten
// defender is left on the wrong side of the ball while he recovers.
// Returns true when the tackle lands.
export function tryTackle(defender, ball, state) {
  if (!state.owner || state.owner.team === defender.team) return false;
  if (defender.tackleCooldown > 0) return false;
  if (ball.z > 14) return false;
  if (dist(defender.x, defender.y, ball.x, ball.y) > PLAYER.radius + BALL.radius + 8) return false;
  if (Math.random() >= 0.55) {
    defender.tackleCooldown = 0.9; // whiffed: the carrier keeps the ball
    return false;
  }
  defender.tackleCooldown = 0.55;
  const a = angleTo(defender.x, defender.y, state.owner.x, state.owner.y) + Math.PI;
  ball.vx = Math.cos(a) * 190;
  ball.vy = Math.sin(a) * 190;
  ball.vz = 20;
  ball.z = 1;
  state.owner = null;
  state.lastTouch = defender;
  return true;
}
