// Sunset Cup — match: the state machine that turns physics and AI into a
// football match. Phases: title → kickoff → play ⇄ goal → halftime → play →
// full time. It owns the score, the clock, the scorers, the stats and the
// crowd's mood, and it decides who the human is controlling.

import { BALL, FORMATION, MATCH, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS } from './config.js';
import { attackGoalX, aiTarget, bestPassTarget, homeSpot, tryTackle } from './ai.js';
import { canTrap, clamp, dist, dribble, goalScored, passBall, separatePlayers, settleInNet, stepBall, stepPlayer, strikeBall, trySave } from './physics.js';

const CONFETTI_COLOURS = ['#f6a21c', '#2f8fe8', '#ffffff', '#ff5a5a', '#7ee081', '#ffd94d'];

function makePlayer(team, roleIndex) {
  return {
    team,
    roleIndex,
    role: FORMATION[roleIndex].role,
    number: FORMATION[roleIndex].number,
    x: 0, y: 0, vx: 0, vy: 0,
    facing: team === 0 ? 0 : Math.PI,
    stamina: 100,
    tackleCooldown: 0,
    saveCooldown: 0,
    runPhase: Math.random() * Math.PI * 2,
  };
}

export function createMatch() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < FORMATION.length; i++) players.push(makePlayer(team, i));
  }
  const state = {
    phase: 'title', // title | kickoff | play | goal | halftime | fulltime | paused
    phaseBeforePause: 'play',
    phaseTimer: 0,
    half: 1,
    clockSec: 0,
    score: [0, 0],
    players,
    ball: { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0 },
    owner: null,
    lastTouch: null,
    ballFreeTimer: 0,
    controlled: null,
    shots: [0, 0],
    shotsOnTarget: [0, 0],
    possessionSec: [0, 0],
    scorers: [],
    crowdExcitement: 0.35,
    confetti: [],
    goalSide: '',
    goalTeam: 0,
    goalMinute: '',
    message: '',
    frozen: false,
    elapsed: 0,
  };
  resetKickoff(state, 0);
  state.controlled = players.find((p) => p.team === 0 && p.roleIndex === 4);
  return state;
}

// Everyone back to their formation spots, ball on the centre spot, ready for
// the named team to kick off.
export function resetKickoff(state, kickingTeam) {
  for (const p of state.players) {
    const spot = homeSpot(p.team, p.roleIndex, state.half);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === kickingTeam ? (p.team === 0 ? 0 : Math.PI) : (p.team === 0 ? 0 : Math.PI);
    // Kickoff protection: the side NOT kicking off cannot tackle for the
    // first 1.2 s of play, so the taker gets a beat to move the ball on
    // instead of losing it at the centre spot.
    p.tackleCooldown = p.team === kickingTeam ? 0 : 1.2;
  }
  // The kickoff taker stands over the ball; their partner drops a step back.
  const taker = state.players.find((p) => p.team === kickingTeam && p.roleIndex === 4);
  taker.x = PITCH_CX + (kickingTeam === 0 ? -16 : 16);
  taker.y = PITCH_CY;
  const mate = state.players.find((p) => p.team === kickingTeam && p.roleIndex === 3);
  mate.x = PITCH_CX + (kickingTeam === 0 ? -70 : 70);
  mate.y = PITCH_CY + 46;
  state.ball.x = PITCH_CX;
  state.ball.y = PITCH_CY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.owner = taker;
  state.lastTouch = taker;
  state.ballFreeTimer = 0;
  state.controlled = taker;
  state.confetti = [];
}

// Which team scored in a goal, given the goal it went into and the half.
// The credit goes to the team ATTACKING that net: the side whose target the
// goal is. (Verified against attackGoalX/homeSpot: in half 1 team 0 attacks
// the right net and team 1 the left.)
function scoringTeam(goalSide, half) {
  const leftAttacker = attackGoalX(0, half) === PITCH.x ? 0 : 1;
  return goalSide === 'L' ? leftAttacker : 1 - leftAttacker;
}

// The clock the crowd sees: 90 match minutes stretched over the real length.
export function clockText(state) {
  const minutes = (state.clockSec / (MATCH.halfSeconds * 2)) * MATCH.matchMinutes;
  const capped = Math.min(minutes, MATCH.matchMinutes);
  const mm = Math.floor(capped);
  const ss = Math.floor((capped - mm) * 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function halfText(state) {
  if (state.phase === 'fulltime') return 'FULL TIME';
  if (state.phase === 'halftime') return 'HALF TIME';
  return state.half === 1 ? '1ST HALF' : '2ND HALF';
}

function spawnConfetti(state, goalSide) {
  const gx = goalSide === 'L' ? PITCH.x : PITCH.x + PITCH.w;
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: gx + (Math.random() - 0.5) * 90,
      y: PITCH_CY + (Math.random() - 0.5) * 160,
      vx: (Math.random() - 0.5) * 260,
      vy: -80 - Math.random() * 260,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 9,
      colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
      life: 1,
    });
  }
}

function startGoal(state, goalSide, audio) {
  const team = scoringTeam(goalSide, state.half);
  state.goalSide = goalSide;
  state.goalTeam = team;
  state.score[team] += 1;
  state.goalMinute = clockText(state);
  // Credit the player who actually struck the ball, not a fixed #9. If the
  // last touch was an opponent (an own goal) or is unknown, fall back to 9.
  const scorer = state.lastTouch;
  const scorerNumber = scorer && scorer.team === team ? scorer.number : 9;
  state.scorers.push({ team, minute: state.goalMinute, name: `${TEAMS[team].short} #${scorerNumber}` });
  state.phase = 'goal';
  state.phaseTimer = MATCH.goalCelebrationSeconds;
  state.crowdExcitement = 1;
  spawnConfetti(state, goalSide);
  audio.whistle(2);
  if (team === 0) audio.cheer();
  else audio.groan();
}

// One human shot: toward the goal (SPACE) or toward the pointer (click).
function humanShoot(state, input, audio, clickPoint) {
  const shooter = state.controlled;
  if (!shooter || state.owner !== shooter) return;
  const goalX = attackGoalX(0, state.half);
  const click = clickPoint ?? input.clickShot();
  let tx;
  let ty;
  if (click) { tx = click.x; ty = click.y; }
  else {
    tx = goalX;
    ty = PITCH_CY + (shooter.y < PITCH_CY ? -38 : 38); // aim for a corner
    // Even a deliberate shot is not laser-guided: the aim error grows with
    // distance, and again when a defender is close enough to rush it. (A
    // click shot keeps the pointer's exact aim — that is the player's own
    // skill, not the engine's.)
    const dAim = dist(shooter.x, shooter.y, goalX, PITCH_CY);
    const foe = state.players
      .filter((p) => p.team !== shooter.team)
      .reduce((best, p) => (dist(p.x, p.y, shooter.x, shooter.y) < dist(best.x, best.y, shooter.x, shooter.y) ? p : best));
    const rushed = dist(foe.x, foe.y, shooter.x, shooter.y) < 60 ? 18 : 0;
    ty += (Math.random() * 2 - 1) * (18 + dAim * 0.08 + rushed);
  }
  const dGoal = dist(shooter.x, shooter.y, goalX, PITCH_CY);
  const power = clamp(1 - dGoal / 900, 0.45, 1);
  strikeBall(state.ball, tx, ty, power);
  registerShot(state, 0, tx, ty, goalX);
  state.owner = null;
  state.lastTouch = shooter;
  state.ballFreeTimer = 0.3;
  audio.kick(power);
}

function registerShot(state, team, tx, ty, goalX) {
  state.shots[team] += 1;
  const onTarget = (goalX < PITCH_CX && tx < goalX + 40) || (goalX > PITCH_CX && tx > goalX - 40);
  if (onTarget && Math.abs(ty - PITCH_CY) < 110) state.shotsOnTarget[team] += 1;
}

function humanPass(state, audio) {
  const passer = state.controlled;
  if (!passer || state.owner !== passer) return;
  const mate = bestPassTarget(passer, state);
  if (!mate) return;
  passBall(state.ball, passer, mate);
  state.owner = null;
  state.lastTouch = passer;
  state.ballFreeTimer = 0.25;
  audio.pass();
}

// Pick the human's player: the dribbler when we have the ball, otherwise the
// Falcon nearest to it (the keeper only when the ball is right on him).
function chooseControlled(state) {
  if (state.owner && state.owner.team === 0) return state.owner;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0) continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    const weighted = p.roleIndex === 0 ? d + 160 : d; // keep the keeper home
    if (weighted < bestD) { bestD = weighted; best = p; }
  }
  return best;
}

function moveToward(p, target, speed, dt) {
  const d = dist(p.x, p.y, target.x, target.y);
  if (d < 4) { stepPlayer(p, 0, 0, dt); return; }
  const sp = d < 60 ? speed * (d / 60) : speed;
  const vx = ((target.x - p.x) / d) * sp;
  const vy = ((target.y - p.y) / d) * sp;
  stepPlayer(p, vx, vy, dt);
}

// The main update. Called every animation frame with a clamped dt.
export function updateMatch(state, input, audio, dt) {
  state.elapsed += dt;

  // Confetti always falls, even between phases.
  for (const c of state.confetti) {
    c.vy += 420 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.life -= dt * 0.45;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.h + 40);

  // The crowd settles after a goal, but stays loud while the ball is near a goal.
  const nearGoal = Math.min(
    dist(state.ball.x, state.ball.y, PITCH.x, PITCH_CY),
    dist(state.ball.x, state.ball.y, PITCH.x + PITCH.w, PITCH_CY),
  );
  const targetExcitement = state.phase === 'goal' ? 1 : nearGoal < 260 ? 0.75 : 0.3;
  state.crowdExcitement += (targetExcitement - state.crowdExcitement) * Math.min(1, dt * 1.4);

  if (input.pressed('p') || input.pressed('P')) {
    if (state.phase === 'paused') state.phase = state.phaseBeforePause;
    else if (state.phase === 'play' || state.phase === 'kickoff') {
      state.phaseBeforePause = state.phase;
      state.phase = 'paused';
    }
  }
  if (input.pressed('m') || input.pressed('M')) audio.toggleMute();

  if (state.phase === 'title') {
    if (input.consumeAnyKey() || input.pointer.clicked) {
      audio.unlock();
      audio.click();
      state.phase = 'kickoff';
      state.phaseTimer = MATCH.kickoffCountdownSeconds;
    }
    return;
  }

  if (state.phase === 'paused') {
    if (input.pressed('r') || input.pressed('R')) restartMatch(state);
    return;
  }

  if (state.phase === 'fulltime') {
    if (input.pressed('r') || input.pressed('R') || input.pointer.clicked) restartMatch(state);
    return;
  }

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) state.phase = 'play';
    return;
  }

  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      resetKickoff(state, 1); // the visitors kick off the second half
      state.phase = 'kickoff';
      state.phaseTimer = MATCH.kickoffCountdownSeconds;
    }
    return;
  }

  if (state.phase === 'goal') {
    settleInNet(state.ball, state.goalSide);
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      resetKickoff(state, 1 - state.goalTeam); // the conceding team restarts
      state.phase = 'kickoff';
      state.phaseTimer = MATCH.kickoffCountdownSeconds;
    }
    return;
  }

  // ---- phase 'play' ----
  state.clockSec += dt;
  state.controlled = chooseControlled(state);

  // Human input on the controlled Falcon.
  const ctrl = state.controlled;
  if (ctrl) {
    const mv = input.moveVector();
    const tired = ctrl.stamina < 20;
    const wantSprint = input.sprinting() && ctrl.stamina > 5;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const factor = tired ? 0.82 : 1;
    stepPlayer(ctrl, mv.x * speed * factor, mv.y * speed * factor, dt);
    if (wantSprint && (mv.x !== 0 || mv.y !== 0)) ctrl.stamina = Math.max(0, ctrl.stamina - 24 * dt);
    else ctrl.stamina = Math.min(100, ctrl.stamina + 13 * dt);
    if (state.owner === ctrl) {
      if (input.shootPressed()) humanShoot(state, input, audio);
      else if (input.passPressed()) humanPass(state, audio);
      else {
        const click = input.clickShot();
        if (click) humanShoot(state, input, audio, click);
      }
    } else if (input.clickShot()) {
      // Click without the ball: shoot anyway if we win it first — here it is a
      // nudge to chase: point the controlled player at the pointer.
      ctrl.facing = Math.atan2(input.pointer.y - ctrl.y, input.pointer.x - ctrl.x);
    }
  }

  // AI: everyone who is not the controlled player or the carrier.
  for (const p of state.players) {
    if (p === ctrl) continue;
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    p.stamina = Math.min(100, p.stamina + 11 * dt);
    if (state.owner === p) {
      const run = aiTarget(p, state); // attackRun, via aiTarget's carrier branch
      if (run.shoot) {
        const goalX = attackGoalX(p.team, state.half);
        strikeBall(state.ball, goalX, run.y ?? PITCH_CY, run.power ?? 0.7);
        registerShot(state, p.team, goalX, PITCH_CY, goalX);
        state.owner = null;
        state.lastTouch = p;
        state.ballFreeTimer = 0.3;
        audio.kick(run.power ?? 0.7);
      } else if (run.passTo) {
        passBall(state.ball, p, run.passTo);
        state.owner = null;
        state.lastTouch = p;
        state.ballFreeTimer = 0.25;
        audio.pass();
      } else {
        moveToward(p, run, run.speed, dt);
      }
    } else {
      const run = aiTarget(p, state);
      moveToward(p, run, run.speed, dt);
    }
  }

  // Tackles: only the closest defender gets a lunge at the carrier each
  // frame — the whole swarm may not stab at the ball at once.
  if (state.owner) {
    let tackler = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team === state.owner.team) continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; tackler = p; }
    }
    if (tackler) tryTackle(tackler, state.ball, state);
  }

  // Trapping: a loose, slow, grounded ball is collected by the nearest player.
  if (state.ballFreeTimer > 0) state.ballFreeTimer -= dt;
  if (!state.owner && state.ballFreeTimer <= 0) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (!canTrap(p, state.ball)) continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      state.owner = best;
      state.lastTouch = best;
      state.controlled = best.team === 0 ? best : state.controlled;
    }
  }

  // The carrier dribbles; everyone else lets the ball roll.
  if (state.owner) {
    dribble(state.owner, state.ball, dt);
    state.possessionSec[state.owner.team] += dt;
  } else {
    stepBall(state.ball, dt);
  }
  separatePlayers(state.players);

  // Keeper saves: a loose shot that reaches the keeper can be caught or
  // parried before it crosses the line.
  for (const p of state.players) if (p.saveCooldown > 0) p.saveCooldown -= dt;
  if (!state.owner) {
    for (const p of state.players) {
      if (p.roleIndex !== 0) continue;
      if (trySave(p, state.ball)) {
        state.lastTouch = p;
        state.ballFreeTimer = 0.25;
        break;
      }
    }
  }

  // A goal ends the move.
  const scored = goalScored(state.ball);
  if (scored) {
    state.owner = null;
    startGoal(state, scored, audio);
    return;
  }

  // Half-time and full-time whistles.
  if (state.half === 1 && state.clockSec >= MATCH.halfSeconds) {
    state.phase = 'halftime';
    state.phaseTimer = MATCH.halftimeSeconds;
    audio.whistle(2);
  } else if (state.clockSec >= MATCH.halfSeconds * 2) {
    state.clockSec = MATCH.halfSeconds * 2;
    state.phase = 'fulltime';
    audio.whistle(3);
    if (state.score[0] > state.score[1]) audio.cheer();
  }
}

export function restartMatch(state) {
  state.score = [0, 0];
  state.half = 1;
  state.clockSec = 0;
  state.shots = [0, 0];
  state.shotsOnTarget = [0, 0];
  state.possessionSec = [0, 0];
  state.scorers = [];
  state.crowdExcitement = 0.35;
  state.goalSide = '';
  state.message = '';
  resetKickoff(state, 0);
  state.phase = 'kickoff';
  state.phaseTimer = MATCH.kickoffCountdownSeconds;
}

// ---- Screenshot scenes: deterministic set-ups so the four screenshots each
// show a different true moment of the same game, rendered by its own code. ----

export function applyScene(state, name) {
  if (name === 'play') {
    // Mid second half, 1-0 up, a Falcon driving at the Tide goal.
    state.phase = 'play';
    state.half = 2;
    state.clockSec = 111.7;
    state.score = [1, 0];
    state.scorers = [{ team: 0, minute: '23:41', name: 'FALCONS #9' }];
    state.shots = [7, 4];
    state.shotsOnTarget = [4, 2];
    state.possessionSec = [62, 48];
    const fw = state.players.find((p) => p.team === 0 && p.roleIndex === 4);
    const mf = state.players.find((p) => p.team === 0 && p.roleIndex === 3);
    const gk = state.players.find((p) => p.team === 1 && p.roleIndex === 0);
    fw.x = 872; fw.y = 318; fw.vx = 160; fw.vy = -20; fw.facing = 0;
    mf.x = 700; mf.y = 430; mf.vx = 120; mf.vy = 0;
    gk.x = PITCH.x + PITCH.w - 34; gk.y = PITCH_CY + 26;
    state.ball.x = 830; state.ball.y = 306; state.ball.z = 12; state.ball.vx = 190; state.ball.vy = -40; state.ball.vz = 90;
    state.owner = null;
    state.lastTouch = fw;
    state.ballFreeTimer = 0.4;
    state.controlled = fw;
    state.crowdExcitement = 0.85;
  } else if (name === 'goal') {
    // The moment after the second goal: banner, confetti, roaring crowd.
    state.phase = 'goal';
    state.half = 2;
    state.clockSec = 129.4;
    state.score = [2, 0];
    state.goalSide = 'R';
    state.goalTeam = 0;
    state.goalMinute = clockText(state);
    state.scorers = [
      { team: 0, minute: '23:41', name: 'FALCONS #9' },
      { team: 0, minute: '77:52', name: 'FALCONS #9' },
    ];
    state.shots = [9, 5];
    state.shotsOnTarget = [5, 2];
    state.possessionSec = [78, 51];
    state.phaseTimer = 1.9;
    state.ball.x = PITCH.x + PITCH.w + 12;
    state.ball.y = PITCH_CY - 18;
    state.ball.z = 0; state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.owner = null;
    state.crowdExcitement = 1;
    spawnConfetti(state, 'R');
    for (const c of state.confetti) { c.y += 120; c.vy = 40; c.life = 0.8; }
    const fw = state.players.find((p) => p.team === 0 && p.roleIndex === 4);
    fw.x = 1010; fw.y = PITCH_CY - 60;
    const mf = state.players.find((p) => p.team === 0 && p.roleIndex === 3);
    mf.x = 930; mf.y = PITCH_CY + 90;
  } else if (name === 'fulltime') {
    // The final whistle: 2-1, Falcons lift the Sunset Cup.
    state.phase = 'fulltime';
    state.half = 2;
    state.clockSec = MATCH.halfSeconds * 2;
    state.score = [2, 1];
    state.scorers = [
      { team: 0, minute: '23:41', name: 'FALCONS #9' },
      { team: 1, minute: '58:12', name: 'TIDE #9' },
      { team: 0, minute: '77:52', name: 'FALCONS #9' },
    ];
    state.shots = [11, 8];
    state.shotsOnTarget = [6, 4];
    state.possessionSec = [84, 66];
    state.crowdExcitement = 0.9;
  } else if (name === 'kickoff') {
    // The title screen: both teams lined up, waiting for the whistle.
    state.phase = 'title';
  }
}
