// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over.
//
// ?seed=N fixes the map, the wind and the patrol. ?shot=cover|chart|sling|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_LAND, EVENT_LOSE, EVENT_RAM, EVENT_SCAN, EVENT_SLING, EVENT_SURGE, EVENT_WIN, EVENT_WIND } from './world.js';
import { ACTION_CHOICE_1, ACTION_CHOICE_2, ACTION_CHOICE_3, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from '../shots/director.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// A test hook, nothing more: live play tests read the world through it.
window.__atlas = world;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best chart then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart 12 sites before the supernova. 100 fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.data > best) {
      best = world.state.data;
      saveBest(best);
    }
    const ledger = world.ledger();
    announce(ledger.won ? `Chart complete. ${ledger.data} data. Rank ${ledger.rank}.` : `${ledger.reason}. ${ledger.data} data.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function choiceFrom(actions) {
    if (actions & ACTION_CHOICE_1) return 1;
    if (actions & ACTION_CHOICE_2) return 2;
    if (actions & ACTION_CHOICE_3) return 3;
    return 0;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const choice = choiceFrom(actions);
    const events = world.step(STEP, input.thrustVector(), input.braking(), choice);
    if (events & EVENT_WIN) endGame();
    else if (events & EVENT_LOSE) endGame();
    else if (events & EVENT_RAM) announce('SCRAPJACK rammed the hull.');
    else if (events & EVENT_HIT && world.state.ship.hull < 30) announce(`Hull ${Math.round(world.state.ship.hull)}.`);
    else if (events & EVENT_LAND) announce(`Landed. ${world.state.data} data.`);
    else if (events & EVENT_SCAN) announce(`Scanned. ${world.state.data} data.`);
    else if (events & EVENT_SLING) announce(world.state.lastSling);
    else if (events & EVENT_SURGE) announce('The Maw surges.');
    else if (events & EVENT_WIND) announce('Solar wind shifted.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One-shot presses are taken once per frame and shared by the screen
    // handler and the world step, so a 1/2/3 choice is never eaten by the pause key.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the Maw close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('SLINGSHOT ATLAS. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
