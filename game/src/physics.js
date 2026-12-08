// Sunset Cup — physics: ball flight, dribbling, kicks, tackles and the
// goalposts. Pure functions over plain objects; no rendering or input here.

import { BALL, GOAL, PITCH, PITCH_CX, PITCH_CY, PLAYER } from './config.js';

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

// Keep a player inside the pitch (a small margin lets wingers hug the line).
export function clampToPitch(p) {
  p.x = clamp(p.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.w - PLAYER.radius);
  p.y = clamp(p.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
}

// Move one player toward a desired velocity, with acceleration and drag so
// movement feels weighty rather than teleporting.
export function stepPlayer(p, vx, vy, dt) {
  const accel = 2600;
  p.vx += clamp(vx - p.vx, -accel * dt, accel * dt);
  p.vy += clamp(vy - p.vy, -accel * dt, accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p);
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 12) p.facing = Math.atan2(p.vy, p.vx);
}

// The ball rolls with friction, bounces off the side walls and the posts, and
// rises and falls when shot (z is height above the pitch; the shadow stays on
// the ground so a rising shot still reads).
export function stepBall(ball, dt) {
  const friction = Math.pow(0.42, dt); // rolling resistance
  ball.vx *= friction;
  ball.vy *= friction;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 1500 * dt; // gravity on a shot
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }

  const cy = PITCH_CY;
  const inMouth = Math.abs(ball.y - cy) < GOAL.halfHeight - BALL.radius;
  // Side walls: the ball bounces back unless it is inside a goal mouth.
  if (ball.x < PITCH.x + BALL.radius) {
    if (inMouth && ball.z < 26) { /* into the left net: handled by the match */ }
    else { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.82; }
  }
  if (ball.x > PITCH.x + PITCH.w - BALL.radius) {
    if (inMouth && ball.z < 26) { /* into the right net */ }
    else { ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.82; }
  }
  if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.82; }
  if (ball.y > PITCH.y + PITCH.h - BALL.radius) { ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.82; }

  // Goalposts: two small circles at each mouth corner; the ball pings off them.
  for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
    for (const gy of [cy - GOAL.halfHeight, cy + GOAL.halfHeight]) {
      const d = dist(ball.x, ball.y, gx, gy);
      const min = BALL.radius + GOAL.postRadius;
      if (d > 0.01 && d < min) {
        const nx = (ball.x - gx) / d;
        const ny = (ball.y - gy) / d;
        ball.x = gx + nx * min;
        ball.y = gy + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.85;
          ball.vy *= 0.85;
        }
      }
    }
  }
}

// Which goal did the ball cross into — 'L' or 'R' — or '' for none?
// The match maps the goal to the scoring team (ends swap at half-time).
// A ball over the crossbar (z >= 26) is no goal.
export function goalScored(ball) {
  if (ball.z >= 26) return '';
  if (ball.x < PITCH.x - 2 && Math.abs(ball.y - PITCH_CY) < GOAL.halfHeight) return 'L';
  if (ball.x > PITCH.x + PITCH.w + 2 && Math.abs(ball.y - PITCH_CY) < GOAL.halfHeight) return 'R';
  return '';
}

// Keep the ball inside the net once a goal is scored, so it does not roll on.
export function settleInNet(ball, goalSide) {
  if (goalSide === 'L') ball.x = clamp(ball.x, PITCH.x - GOAL.depth + 6, PITCH.x + 4);
  else ball.x = clamp(ball.x, PITCH.x + PITCH.w - 4, PITCH.x + PITCH.w + GOAL.depth - 6);
  ball.vx *= 0.8;
  ball.vy *= 0.8;
}

// A player can trap the ball when it is close, slow and on the ground.
export function canTrap(p, ball) {
  return ball.z < 14 && Math.hypot(ball.vx, ball.vy) < 300 && dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 6;
}

// A keeper's save: when a shot is flying at his goal and reaches him, he
// catches it if it arrives slowly enough to hold, or parries it away if it
// is travelling too fast. His goal is the one he is standing in front of.
// A catch is punted straight back up the pitch; a parry deflects the ball
// back out and wide. Returns true when the save is made. (A shot from
// 300 px arrives at roughly 340–460 px/s after friction, so the 650 px/s
// catch threshold makes saves depend on the keeper's position, not luck.)
export function trySave(keeper, ball) {
  if (keeper.saveCooldown > 0) return false;
  if (ball.z >= 26) return false; // over the bar: not his to save
  const goalX = keeper.x < PITCH_CX ? PITCH.x : PITCH.x + PITCH.w;
  const towardGoal = goalX === PITCH.x ? ball.vx < 0 : ball.vx > 0;
  if (!towardGoal) return false;
  if (Math.abs(ball.y - PITCH_CY) >= GOAL.halfHeight + 30) return false; // flying wide of the mouth
  const d = dist(keeper.x, keeper.y, ball.x, ball.y);
  if (d > 70) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  const away = goalX === PITCH.x ? 1 : -1; // direction back up the pitch
  if (speed < 650 && d <= 19) {
    // Caught: smother the shot and punt it back toward halfway.
    ball.vx = away * 430;
    ball.vy = (PITCH_CY - ball.y) * 1.2;
    ball.vz = 130;
    ball.z = Math.max(ball.z, 1);
  } else if (d <= 24) {
    // Too hot to hold: parry it back out and away from the middle.
    ball.vx = -ball.vx * 0.4;
    ball.vy = ball.vy * 0.4 + (ball.y <= PITCH_CY ? -60 : 60);
    ball.vz = 90;
    ball.z = Math.max(ball.z, 1);
  } else {
    return false;
  }
  keeper.saveCooldown = 0.6;
  return true;
}

// Dribbling: the ball rides just ahead of its owner's feet.
export function dribble(owner, ball, dt) {
  const ahead = 17;
  const tx = owner.x + Math.cos(owner.facing) * ahead;
  const ty = owner.y + Math.sin(owner.facing) * ahead;
  ball.x += (tx - ball.x) * Math.min(1, dt * 14);
  ball.y += (ty - ball.y) * Math.min(1, dt * 14);
  ball.vx = owner.vx * 0.85;
  ball.vy = owner.vy * 0.85;
  ball.z = 0;
  ball.vz = 0;
}

// Strike the ball toward a target: power 0..1 sets speed and lift.
export function strikeBall(ball, tx, ty, power) {
  const a = angleTo(ball.x, ball.y, tx, ty);
  const speed = 380 + power * 380;
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  ball.vz = power > 0.55 ? 170 + power * 190 : 40; // harder shots rise
  ball.z = Math.max(ball.z, 1);
}

// A pass leads the receiver so the ball arrives at their feet.
export function passBall(ball, from, to) {
  const lead = 0.28;
  const tx = to.x + to.vx * lead;
  const ty = to.y + to.vy * lead;
  const d = dist(ball.x, ball.y, tx, ty);
  const a = angleTo(ball.x, ball.y, tx, ty);
  const speed = clamp(300 + d * 0.9, 340, 560);
  ball.vx = Math.cos(a) * speed;
  ball.vy = Math.sin(a) * speed;
  ball.vz = 30;
  ball.z = Math.max(ball.z, 1);
}

// Two players cannot occupy the same spot: push them apart gently.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a);
        clampToPitch(b);
      }
    }
  }
}

// Kickoff spots live in match.js, next to the state they reset.
