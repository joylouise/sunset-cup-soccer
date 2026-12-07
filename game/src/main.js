// Sunset Cup — main: the game loop, the canvas scaling, and the screenshot
// scenes. The loop runs on requestAnimationFrame with a clamped delta so a
// slow frame never teleports the ball; the simulation freezes for a photo
// scene (?scene=play|goal|fulltime|kickoff) after a fixed number of steps, so
// a screenshot is a composed, deterministic moment of the real game.

import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { applyScene, createMatch, updateMatch } from './match.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const audio = createAudio();
const input = createInput(canvas);
const state = createMatch();

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene');
const SCENE_STEPS = 45; // fixed simulation steps before a photo freezes
let sceneStepsLeft = scene ? SCENE_STEPS : 0;
if (scene) applyScene(state, scene);

const status = document.getElementById('status');
function announce() {
  if (!status) return;
  status.textContent = `Sunset Cup: ${state.score[0]} Falcons, ${state.score[1]} Tide, ${state.phase}.`;
}

let last = performance.now();
let lastPhase = state.phase;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (scene) {
    // Photo mode: advance the scripted moment a fixed number of steps, then
    // hold it still (the crowd keeps its shimmer from the render clock).
    if (sceneStepsLeft > 0) {
      updateMatch(state, input, audio, 1 / 60);
      sceneStepsLeft -= 1;
    }
    state.elapsed += dt;
  } else {
    updateMatch(state, input, audio, dt);
  }
  drawGame(ctx, state, input.pointer);
  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    announce();
  }
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', () => audio.unlock());
announce();
requestAnimationFrame(frame);
