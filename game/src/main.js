// Boot and the game's own state machine. One canvas, one loop, one game object; the scenes in
// render.js read it, the actions below change it, and the input module only calls these.

import { WIDTH, HEIGHT, RULES, HINTS } from './config.js';
import { generateSystem, planetPosition } from './orrery.js';
import { addEntry, createLog } from './log.js';
import { advanceTransit, beginTransit, plotCourse } from './ship.js';
import { decodeSignal, scanPlanet } from './scan.js';
import { landRover, leaveSurface, moveRover, siteUnderRover } from './rover.js';
import { generateSites, resolveSite } from './sites.js';
import { maybeEncounter, chooseEncounter, reopenEncounter } from './events.js';
import { renderFrame } from './render.js';
import { attachInput } from './input.js';
import { buildShot } from './shots.js';

/** A fresh survey: docked at Hesper Station, six worlds on the plot, five fragments out there. */
export function createGame(seed = 7) {
  const system = generateSystem(seed);
  const game = {
    seed,
    system,
    day: 3,
    fuel: RULES.fuelStart,
    o2: RULES.o2Start,
    samples: 1,
    fragments: 0,
    scanned: {},
    visited: { cinder: true },
    fragmentTaken: {},
    encounterDone: {},
    encounter: null,
    log: createLog(),
    sites: {},
    selected: 'thalassa',
    currentId: 'cinder',
    transit: null,
    transitCount: 0,
    scanPulse: null,
    surfacePulse: null,
    upgrades: { deepScanner: false, ionTug: false },
    surface: null,
    screen: 'orrery',
    orbitTime: 0,
    time: 0,
    flash: null,
    hoverChoice: -1,
    hint: HINTS.orrery,
    lastScan: null,
  };

  game.planetById = (id) => system.byId[id] ?? null;
  game.planetName = (id) => (system.byId[id] ? system.byId[id].name : 'UNKNOWN');
  game.planetPosition = (id) => {
    const planet = system.byId[id];
    return planet ? planetPosition(planet, game.orbitTime) : { x: 0, y: 0 };
  };
  game.sitesFor = (id) => {
    if (!game.sites[id]) game.sites[id] = generateSites(seed, id);
    return game.sites[id];
  };
  game.siteUnderRover = () => siteUnderRover(game);
  game.onArrive = (id) => {
    maybeEncounter(game, id);
  };

  game.scanned.cinder = { day: 2, sites: system.byId.cinder.sites };
  addEntry(game, 'DOCKED — Hesper Station, Cinder orbit. Refit available.');
  addEntry(game, 'SURVEY OPEN — six worlds charted, one beacon unaccounted.');
  addEntry(game, 'ORDER — recover five signal fragments and decode the route home.');
  return game;
}

// ---------------------------------------------------------------- actions

export function selectPlanet(game, id) {
  if (!game.system.byId[id]) return;
  game.selected = id;
}

export function selectNext(game) {
  const ids = game.system.planets.map((p) => p.id);
  const i = ids.indexOf(game.selected);
  game.selected = ids[(i + 1) % ids.length];
}

/** Burn to the selected world, or refuse with a reason the player can read. */
export function burnToSelected(game) {
  if (game.screen !== 'orrery') return false;
  if (game.transit) return false;
  if (!game.selected) return false;
  if (game.selected === game.currentId) {
    game.flash = { text: 'ALREADY IN ORBIT', color: 'amber', t: 0 };
    return false;
  }
  return beginTransit(game, game.selected);
}

export function scanHere(game) {
  if (game.screen !== 'orrery') return false;
  const result = scanPlanet(game);
  if (!result.ok) {
    game.flash = { text: result.why.toUpperCase(), color: 'amber', t: 0 };
    return false;
  }
  return true;
}

export function landHere(game) {
  if (game.screen !== 'orrery') return false;
  const result = landRover(game);
  if (!result.ok) return false;
  game.hint = HINTS.surface;
  return true;
}

export function sampleHere(game) {
  if (game.screen !== 'surface') return false;
  const site = siteUnderRover(game);
  if (!site) {
    game.flash = { text: 'NO SITE IN RANGE — DRIVE CLOSER', color: 'amber', t: 0 };
    return false;
  }
  resolveSite(game, site);
  return true;
}

export function leaveHere(game) {
  if (game.screen === 'surface') {
    leaveSurface(game);
    game.hint = HINTS.orrery;
    return true;
  }
  return false;
}

export function openRefit(game) {
  if (game.screen !== 'orrery') return false;
  if (game.currentId !== 'cinder') {
    game.flash = { text: 'REFIT ONLY AT HESPER STATION — CINDER', color: 'amber', t: 0 };
    return false;
  }
  game.screen = 'refit';
  game.hint = HINTS.refit;
  return true;
}

export function buyRefit(game, index) {
  if (game.screen !== 'refit') return false;
  const item = RULES.refit[index];
  if (!item) return false;
  if (!item.repeat && game.upgrades[item.id]) {
    game.flash = { text: 'ALREADY INSTALLED', color: 'amber', t: 0 };
    return false;
  }
  if (game.samples < item.cost) {
    game.flash = { text: `NEED ${item.cost} SAMPLES — HAVE ${game.samples}`, color: 'red', t: 0 };
    return false;
  }
  game.samples -= item.cost;
  if (item.id === 'fuelCell') game.fuel = Math.min(100, game.fuel + 30);
  else if (item.id === 'o2Scrubber') game.o2 = Math.min(100, game.o2 + 25);
  else game.upgrades[item.id] = true;
  addEntry(game, `REFIT — ${item.name} fitted, −${item.cost} samples`);
  return true;
}

export function closeRefit(game) {
  if (game.screen !== 'refit') return false;
  game.screen = 'orrery';
  game.hint = HINTS.orrery;
  addEntry(game, 'UNDOCKED — Hesper Station, course plotted');
  return true;
}

export function decodeHere(game) {
  if (game.screen !== 'orrery') return false;
  return decodeSignal(game);
}

export function encounterChoice(game, index) {
  if (game.screen !== 'encounter') return false;
  const result = chooseEncounter(game, index);
  if (result) game.hint = HINTS.orrery;
  return Boolean(result);
}

export function reopen(game) {
  if (game.screen !== 'orrery') return false;
  return reopenEncounter(game);
}

export function closeEncounter(game) {
  if (game.screen !== 'encounter') return false;
  game.screen = 'orrery';
  game.hint = HINTS.orrery;
  return true;
}

// ---------------------------------------------------------------- the loop

/** Advance the clock, the orbits, the burn and the rover. Nothing here draws. */
export function update(game, dt, keys) {
  game.time += dt;
  if (game.screen === 'orrery' || game.screen === 'encounter') game.orbitTime += dt * 0.05;
  if (game.flash) {
    game.flash.t += dt;
    if (game.flash.t > 2.8) game.flash = null;
  }
  if (game.scanPulse) {
    game.scanPulse.t += dt;
    if (game.scanPulse.t > game.scanPulse.dur + 0.4) game.scanPulse = null;
  }
  if (game.transit) advanceTransit(game, dt);
  if (game.screen === 'surface' && game.surface) {
    moveRover(game, dt, keys.left, keys.right);
    if (game.surface.dust > 0) game.surface.dust = Math.max(0, game.surface.dust - dt * 0.4);
  }
  if (game.o2 <= 0 && game.screen !== 'loss' && game.screen !== 'victory') {
    game.screen = 'loss';
    game.lossReason = 'O2 EXHAUSTED';
  }
  game.hint = HINTS[game.screen] ?? HINTS.orrery;
}

// ---------------------------------------------------------------- boot

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

let game = createGame(seed);
const keys = { left: false, right: false };

function fitCanvas() {
  // The design is a 1280x720 sheet, but the backing store follows the size the window actually shows
  // and the display's pixel ratio: text and hairlines then rasterise at the screen's own resolution
  // instead of being stretched up from 720p. The logical coordinates never change.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const fit = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  const cssW = Math.max(320, Math.floor(WIDTH * fit));
  const cssH = Math.max(180, Math.floor(HEIGHT * fit));
  const renderScale = Math.min(3, Math.max(0.5, fit * dpr));
  canvas.width = Math.round(WIDTH * renderScale);
  canvas.height = Math.round(HEIGHT * renderScale);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
}

function paint() {
  const sx = canvas.width / WIDTH;
  const sy = canvas.height / HEIGHT;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  renderFrame(ctx, game);
}

const actions = {
  select: (id) => selectPlanet(game, id),
  selectNext: () => selectNext(game),
  burn: () => burnToSelected(game),
  scan: () => scanHere(game),
  land: () => landHere(game),
  sample: () => sampleHere(game),
  leave: () => leaveHere(game),
  refit: () => openRefit(game),
  buy: (i) => buyRefit(game, i),
  undock: () => closeRefit(game),
  decode: () => decodeHere(game),
  choice: (i) => encounterChoice(game, i),
  reopen: () => reopen(game),
  closeEncounter: () => closeEncounter(game),
  restart: () => {
    game = createGame(seed);
    keys.left = false;
    keys.right = false;
  },
  setKey: (name, down) => {
    keys[name] = down;
  },
  getGame: () => game,
  hover: (i) => {
    game.hoverChoice = i;
  },
};

fitCanvas();
window.addEventListener('resize', fitCanvas);

if (shotName) {
  // Shot mode: build the staged frame, paint it twice synchronously and hand the capture the flag.
  // No rAF loop, so a headless browser can never race the first frame.
  buildShot(game, shotName);
  paint();
  paint();
  window.__shotReady = true;
  document.body.dataset.shot = shotName;
} else {
  attachInput(canvas, actions, { width: WIDTH, height: HEIGHT });
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    update(game, dt, keys);
    paint();
    window.__game = game;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__game = game;
}

export { game, keys, actions };
