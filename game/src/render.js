// Sunset Cup — render: everything the eye sees. The stadium at dusk, the
// striped pitch, the kits, the ball, the crowd that bounces when a goal goes
// in, and the scoreboard, clock and banners that tell the story of the match.
// All drawing is plain canvas 2D; no images are loaded.

import { BALL, GOAL, MATCH, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS, VIEW } from './config.js';
import { clockText, halfText } from './match.js';
import { clamp } from './physics.js';

// Deterministic crowd: the same faces every match, so screenshots are stable.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLOURS = ['#e8e4d8', '#d94f4f', '#4f7ed9', '#f2c14e', '#7bc47f', '#e08ab8', '#8ad0e0', '#f2f2f2'];
let crowdDots = null;
function buildCrowd() {
  if (crowdDots) return crowdDots;
  const rng = mulberry32(20261207);
  const dots = [];
  const add = (x0, y0, x1, y1, step) => {
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        if (rng() < 0.12) continue; // gaps in the stands
        dots.push({
          x: x + (rng() - 0.5) * 6,
          y: y + (rng() - 0.5) * 4,
          r: 2.6 + rng() * 1.8,
          colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
          phase: rng() * Math.PI * 2,
          speed: 2 + rng() * 3,
        });
      }
    }
  };
  add(64, 10, 1216, 78, 13); // north stand
  add(64, 668, 1216, 712, 13); // south stand
  add(10, 104, 100, 616, 13); // west stand
  add(1180, 104, 1270, 616, 13); // east stand
  crowdDots = dots;
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStadium(ctx, state, t) {
  // Dusk sky gradient, then the concrete bowl.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#1b2340');
  sky.addColorStop(0.45, '#2a2f4a');
  sky.addColorStop(1, '#141824');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Floodlight glows in the corners.
  for (const [gx, gy] of [[70, 40], [1210, 40], [70, 680], [1210, 680]]) {
    const glow = ctx.createRadialGradient(gx, gy, 4, gx, gy, 150);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.28)');
    glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 150, gy - 150, 300, 300);
  }

  // The crowd: dots that bob with the excitement of the moment.
  const dots = buildCrowd();
  const bounce = 1.5 + state.crowdExcitement * 7;
  for (const d of dots) {
    const lift = Math.abs(Math.sin(t * d.speed + d.phase)) * bounce * state.crowdExcitement;
    ctx.fillStyle = d.colour;
    ctx.beginPath();
    ctx.arc(d.x, d.y - lift, d.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Advertising boards around the pitch.
  ctx.fillStyle = '#10131c';
  ctx.fillRect(PITCH.x - 8, PITCH.y - 14, PITCH.w + 16, 10);
  ctx.fillRect(PITCH.x - 8, PITCH.y + PITCH.h + 4, PITCH.w + 16, 10);
  ctx.fillStyle = '#f6a21c';
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VIVID FALCON FC  •  SUNSET CUP  •  MAKE.FUN', PITCH_CX, PITCH.y - 9);
  ctx.fillStyle = '#7ec8ff';
  ctx.fillText('AZURE TIDE  •  FIVE-A-SIDE UNDER THE LIGHTS', PITCH_CX, PITCH.y + PITCH.h + 9);
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#358a44';
    ctx.fillRect(PITCH.x + (PITCH.w / 10) * i, PITCH.y, PITCH.w / 10 + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';

  const { x, y, w, h } = PITCH;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, y);
  ctx.lineTo(PITCH_CX, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? x : x + w - 150, PITCH_CY - 132, 150, 264);
    ctx.strokeRect(side === 0 ? x : x + w - 62, PITCH_CY - 82, 62, 164);
    ctx.beginPath();
    ctx.arc(gx + dir * 104, PITCH_CY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(gx + dir * 104, PITCH_CY, 46, side === 0 ? -Math.PI / 3.4 : Math.PI - Math.PI / 3.4, side === 0 ? Math.PI / 3.4 : Math.PI + Math.PI / 3.4);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Goals: white posts and a net drawn as a fine grid, jutting off the pitch.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? -1 : 1;
    const nx = gx + dir * GOAL.depth;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, nx), PITCH_CY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const yy = PITCH_CY - GOAL.halfHeight + (GOAL.halfHeight * 2 * i) / 6;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(nx, yy); ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const xx = gx + dir * (GOAL.depth * i) / 3;
      ctx.beginPath(); ctx.moveTo(xx, PITCH_CY - GOAL.halfHeight); ctx.lineTo(xx, PITCH_CY + GOAL.halfHeight); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, PITCH_CY - GOAL.halfHeight);
    ctx.lineTo(nx, PITCH_CY - GOAL.halfHeight);
    ctx.lineTo(nx, PITCH_CY + GOAL.halfHeight);
    ctx.lineTo(gx, PITCH_CY + GOAL.halfHeight);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(gx, PITCH_CY - GOAL.halfHeight, GOAL.postRadius, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, PITCH_CY + GOAL.halfHeight, GOAL.postRadius, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayers(ctx, state, t) {
  for (const p of state.players) {
    const team = TEAMS[p.team];
    const bob = Math.hypot(p.vx, p.vy) > 30 ? Math.sin(t * 14 + p.runPhase) * 1.5 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Kit: a circle with a trim ring and a number.
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = team.trim;
    ctx.stroke();
    // Facing tick: where the player is looking.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob);
    ctx.lineTo(p.x + Math.cos(p.facing) * (PLAYER.radius - 2), p.y + bob + Math.sin(p.facing) * (PLAYER.radius - 2));
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.team === 0 ? '#20242c' : '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + bob + 0.5);
    // The controlled Falcon gets a ring, an arrow and a stamina bar.
    if (state.controlled === p && (state.phase === 'play' || state.phase === 'kickoff')) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y + bob, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + bob - PLAYER.radius - 16);
      ctx.lineTo(p.x - 6, p.y + bob - PLAYER.radius - 7);
      ctx.lineTo(p.x + 6, p.y + bob - PLAYER.radius - 7);
      ctx.closePath();
      ctx.fill();
      // Stamina bar under the player.
      const w = 36;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, p.x - w / 2, p.y + PLAYER.radius + 8, w, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = p.stamina > 25 ? '#7ee081' : '#ff9a3d';
      roundRect(ctx, p.x - w / 2, p.y + PLAYER.radius + 8, w * clamp(p.stamina / 100, 0, 1), 5, 2.5);
      ctx.fill();
    }
  }
}

function drawBall(ctx, state) {
  const b = state.ball;
  // Shadow stays on the grass; the ball lifts above it when shot.
  const lift = b.z * 0.55;
  const scale = 1 + b.z / 260;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + BALL.radius * 0.9, BALL.radius * 0.9, BALL.radius * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - lift;
  ctx.fillStyle = '#f8f8f2';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#22242c';
  ctx.stroke();
  // Pentagons and seams, so the ball reads at speed.
  ctx.fillStyle = '#22242c';
  ctx.beginPath();
  ctx.arc(b.x, by, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.6;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 6 * scale, by + Math.sin(a) * 6 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAim(ctx, state, pointer) {
  const ctrl = state.controlled;
  if (!ctrl || state.owner !== ctrl || state.phase !== 'play') return;
  if (!pointer.inside) return;
  const dx = pointer.x - state.ball.x;
  const dy = pointer.y - state.ball.y;
  if (Math.hypot(dx, dy) < 30) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(state.ball.x, state.ball.y);
  ctx.lineTo(state.ball.x + dx * 0.55, state.ball.y + dy * 0.55);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const w = 560;
  const h = 52;
  const x = VIEW.width / 2 - w / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(10, 13, 22, 0.88)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';

  // Home chip, score, away chip.
  ctx.fillStyle = TEAMS[0].colour;
  roundRect(ctx, x + 10, y + 10, 118, h - 20, 6);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(TEAMS[0].short, x + 69, y + h / 2 + 1);
  ctx.fillStyle = TEAMS[1].colour;
  roundRect(ctx, x + w - 128, y + 10, 118, h - 20, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS[1].short, x + w - 69, y + h / 2 + 1);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, VIEW.width / 2, y + h / 2 - 7);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`${clockText(state)}   ·   ${halfText(state)}`, VIEW.width / 2, y + h - 11);
}

function drawHint(ctx, state) {
  if (state.phase !== 'play' && state.phase !== 'kickoff') return;
  ctx.fillStyle = 'rgba(10, 13, 22, 0.72)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hint = state.phase === 'kickoff'
    ? 'KICK-OFF — get ready…'
    : 'WASD / Arrows move · SPACE shoot · X pass · SHIFT sprint · Click shoot at pointer · P pause';
  ctx.fillText(hint, VIEW.width / 2, VIEW.height - 12);
}

function drawCentreText(ctx, big, small, colour) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour || '#ffffff';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText(big, VIEW.width / 2, VIEW.height / 2 - 30);
  ctx.shadowBlur = 0;
  if (small) {
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(small, VIEW.width / 2, VIEW.height / 2 + 36);
  }
}

function drawGoalBanner(ctx, state) {
  const age = MATCH_GOAL_AGE(state);
  const pop = age < 0.25 ? 0.6 + (age / 0.25) * 0.4 : 1;
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2 - 30);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = state.goalTeam === 0 ? TEAMS[0].colour : TEAMS[1].colour;
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 22;
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const scorer = state.scorers[state.scorers.length - 1];
  ctx.fillText(
    `${TEAMS[state.goalTeam].name} — ${scorer ? scorer.name : ''} · ${state.goalMinute} · ${state.score[0]}–${state.score[1]}`,
    VIEW.width / 2, VIEW.height / 2 + 52,
  );
}

function MATCH_GOAL_AGE(state) {
  return MATCH.goalCelebrationSeconds - state.phaseTimer;
}

function drawStatsPanel(ctx, state, title, subtitle) {
  // Cap the scorers list so a goal-heavy match cannot push the stats rows
  // off the card: at most six names, then one summary line. The card grows
  // taller only when the list is long; a short list keeps the old size and
  // layout exactly.
  const MAX_SCORERS = 6;
  const allLines = state.scorers.map((s) => `${s.minute}   ${s.name}`);
  const lines = allLines.slice(0, MAX_SCORERS);
  if (allLines.length > MAX_SCORERS) lines.push(`… and ${allLines.length - MAX_SCORERS} more`);
  const w = 620;
  const h = lines.length <= 4 ? 352 : 182 + lines.length * 22 + 16 + 48 + 34;
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height / 2 - h / 2 + 10;
  ctx.fillStyle = 'rgba(10, 13, 22, 0.93)';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = TEAMS[0].colour;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, y + 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(subtitle, VIEW.width / 2, y + 82);
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].short}  ${state.score[0]} – ${state.score[1]}  ${TEAMS[1].short}`, VIEW.width / 2, y + 138);

  // Scorers (already capped above, with a summary line when truncated).
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#dfe6f2';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 182 + i * 22));

  // Stats rows.
  const totalPoss = state.possessionSec[0] + state.possessionSec[1];
  const poss0 = totalPoss > 0 ? Math.round((state.possessionSec[0] / totalPoss) * 100) : 50;
  const rows = [
    ['Shots', `${state.shots[0]}`, `${state.shots[1]}`],
    ['On target', `${state.shotsOnTarget[0]}`, `${state.shotsOnTarget[1]}`],
    ['Possession', `${poss0}%`, `${100 - poss0}%`],
  ];
  ctx.font = 'bold 15px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 182 + lines.length * 22 + 16 + i * 24;
    ctx.fillStyle = '#9fb0c8';
    ctx.fillText(row[0], VIEW.width / 2, ry);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(row[1], VIEW.width / 2 - 90, ry);
    ctx.textAlign = 'left';
    ctx.fillText(row[2], VIEW.width / 2 + 90, ry);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#9fb0c8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press R or click to play again', VIEW.width / 2, y + h - 16);
}

function drawTitle(ctx, state, t) {
  ctx.fillStyle = 'rgba(8, 10, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pulse = 0.75 + Math.sin(t * 2.4) * 0.25;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6a21c';
  ctx.font = '900 88px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(246, 162, 28, 0.5)';
  ctx.shadowBlur = 30;
  ctx.fillText('SUNSET CUP', VIEW.width / 2, 218);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('Vivid Falcons  vs  Azure Tide', VIEW.width / 2, 292);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillText('Five-a-side under the lights · two 45-minute halves · first to the final whistle', VIEW.width / 2, 330);
  ctx.fillStyle = '#dfe6f2';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD / Arrows — move     SPACE — shoot     X — pass     SHIFT — sprint', VIEW.width / 2, 400);
  ctx.fillText('Click anywhere to shoot at the pointer  ·  P — pause  ·  M — mute', VIEW.width / 2, 428);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 500);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#9fb0c8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('An original game built for the make.fun best-soccer-game bounty', VIEW.width / 2, 566);
}

// The one entry point: draw the whole frame for this state.
export function drawGame(ctx, state, pointer) {
  const t = state.elapsed;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStadium(ctx, state, t);
  drawPitch(ctx);
  drawPlayers(ctx, state, t);
  drawAim(ctx, state, pointer);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  drawHint(ctx, state);

  if (state.phase === 'title') drawTitle(ctx, state, t);
  else if (state.phase === 'goal') drawGoalBanner(ctx, state);
  else if (state.phase === 'halftime') {
    drawCentreText(ctx, 'HALF TIME', `${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short}`);
  } else if (state.phase === 'paused') {
    ctx.fillStyle = 'rgba(8, 10, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawCentreText(ctx, 'PAUSED', 'P to resume · R to restart the match');
  } else if (state.phase === 'fulltime') {
    const winner = state.score[0] > state.score[1] ? 0 : state.score[0] < state.score[1] ? 1 : -1;
    const subtitle = winner === 0
      ? 'Vivid Falcons win the Sunset Cup!'
      : winner === 1
        ? 'Azure Tide take it — the Falcons will be back.'
        : 'All square under the lights — a draw!';
    drawStatsPanel(ctx, state, 'FULL TIME', subtitle);
  }
}
