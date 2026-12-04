// The four staged frames. Each one is a real game state — the same objects the player moves through —
// set to a moment worth photographing. Nothing here draws; it only arranges the survey and lets the
// renderer work. `?shot=cover&seed=7` rebuilds the same frame every time.

import { HINTS } from './config.js';
import { arcControl, plotCourse } from './ship.js';
import { derelictFor } from './events.js';

// The orbit clock the cover is framed at: Ossuary on the lower right, a clean arc from Cinder, and a
// 14 ΔV / 4 day course once the ion tug is fitted.
export const COVER_TIME = 212.6;

const entry = (day, text) => ({ day, text, at: 0 });

/** Put the survey into one of the four photographed states. */
export function buildShot(game, name) {
  game.orbitTime = COVER_TIME;
  game.time = 3.2;
  if (name === 'cover') return stageCover(game);
  if (name === 'surface') return stageSurface(game);
  if (name === 'encounter') return stageEncounter(game);
  if (name === 'refit') return stageRefit(game);
  return stageCover(game);
}

/** Day 12, mid-burn to Ossuary: the plot, the scan ring, the log and the strip in one frame. */
function stageCover(game) {
  game.screen = 'orrery';
  game.day = 12;
  game.fuel = 34;
  game.o2 = 71;
  game.samples = 3;
  game.fragments = 3;
  game.upgrades.ionTug = true;
  game.hint = HINTS.orrery;
  game.visited = { cinder: true, thalassa: true, morrow: true, ossuary: true };
  game.scanned = {
    cinder: { day: 2, sites: 1 },
    morrow: { day: 8, sites: 2 },
    ossuary: { day: 12, sites: 4 },
  };
  game.fragmentTaken = { morrow: true, thalassa: true, ossuary: true };

  // Stage the burn exactly as beginTransit would, then advance it to just past halfway.
  game.currentId = 'cinder';
  game.selected = 'ossuary';
  const course = plotCourse(game, 'ossuary');
  const from = game.planetPosition('cinder');
  const to = game.planetPosition('ossuary');
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const duration = 0.9 + Math.min(0.7, distance / 520);
  game.transit = {
    fromId: 'cinder',
    toId: 'ossuary',
    from,
    control: arcControl(from, to, true),
    elapsed: duration * 0.55,
    duration,
    fuel: course.fuel,
    days: course.days,
  };
  game.currentId = null;

  game.scanPulse = { id: 'ossuary', t: 0.3, dur: 1.2 };
  game.lastScan = 'OSSUARY';
  game.log = [
    entry(12, `BURN — ${course.fuel} ΔV to OSSUARY, ${course.days} days out`),
    entry(12, 'SCANNED — Ossuary: ice world, 4 sites · SIGNAL ECHO'),
    entry(10, 'SALVAGED — Derelict Listener: payload bay opened, beacon taken'),
    entry(8, 'SCANNED — Morrow: dead rock, 2 sites · SIGNAL ECHO'),
    entry(7, 'REFIT — ion tug fitted, −25% fuel per burn'),
  ];
  return game;
}

/** Ossuary's ice plain, the cryo vent worked, two pylons still ahead. */
function stageSurface(game) {
  game.screen = 'surface';
  game.day = 12;
  game.fuel = 44;
  game.o2 = 68;
  game.samples = 4;
  game.fragments = 2;
  game.upgrades.deepScanner = true;
  game.hint = HINTS.surface;
  game.currentId = 'ossuary';
  game.selected = 'ossuary';
  game.visited = { cinder: true, thalassa: true, morrow: true, ossuary: true };
  game.scanned = {
    cinder: { day: 2, sites: 1 },
    morrow: { day: 8, sites: 2 },
    ossuary: { day: 12, sites: 4 },
  };
  game.fragmentTaken = { morrow: true, thalassa: true };

  const sites = game.sitesFor('ossuary').map((s) => ({ ...s }));
  sites[0].resolved = true;
  sites[0].reward = 3;
  sites[0].cache = 'magnetite seam';
  sites[1].resolved = true;
  sites[1].reward = 2;
  sites[1].cache = 'isotope cache';
  sites[2].resolved = false;
  sites[3].resolved = false;
  game.lastScan = 'OSSUARY';
  game.surface = {
    planetId: 'ossuary',
    roverX: 0.44,
    roverVX: 0,
    facing: 1,
    sites,
    dust: 0.15,
    landedDay: 12,
  };
  game.log = [
    entry(12, 'SITE 7: CRYO VENT — isotope cache +2'),
    entry(12, 'LANDED — Ossuary surface, 4 sites plotted'),
    entry(11, 'SCANNED — Ossuary: ice world, 4 sites · SIGNAL ECHO'),
    entry(10, 'SITE 6: ICE SCAR — magnetite seam +3'),
    entry(9, 'FRAGMENT 2/5 — recovered at Site 6 on Thalassa'),
  ];
  return game;
}

/** The relay over Halcyon, one fragment sealed in its payload bay. */
function stageEncounter(game) {
  game.screen = 'encounter';
  game.day = 14;
  game.fuel = 28;
  game.o2 = 64;
  game.samples = 5;
  game.fragments = 3;
  game.currentId = 'halcyon';
  game.selected = 'halcyon';
  game.visited = { cinder: true, thalassa: true, morrow: true, ossuary: true, halcyon: true };
  game.scanned = {
    cinder: { day: 2, sites: 1 },
    morrow: { day: 8, sites: 2 },
    ossuary: { day: 12, sites: 4 },
    halcyon: { day: 14, sites: 2 },
  };
  game.lastScan = 'HALCYON';
  game.encounter = derelictFor('halcyon');
  game.encounterDone = {};
  game.hoverChoice = 1;
  game.hint = HINTS.encounter;
  game.log = [
    entry(14, 'CONTACT — DERELICT RELAY in Halcyon orbit'),
    entry(14, 'SCANNED — Halcyon: gas giant, 2 sites · SIGNAL ECHO'),
    entry(12, 'SALVAGED — Derelict Listener: payload bay opened, beacon taken'),
    entry(11, 'FRAGMENT 2/5 — recovered at Site 6 on Thalassa'),
    entry(9, 'REFIT — deep scanner fitted, −4 samples'),
  ];
  return game;
}

/** The dock at Hesper Station, samples in hand, the signal chart three-fifths closed. */
function stageRefit(game) {
  game.screen = 'refit';
  game.day = 16;
  game.fuel = 62;
  game.o2 = 88;
  game.samples = 7;
  game.fragments = 3;
  game.currentId = 'cinder';
  game.selected = 'thalassa';
  game.upgrades.deepScanner = true;
  game.upgrades.ionTug = false;
  game.lastScan = 'HALCYON';
  game.visited = { cinder: true, thalassa: true, morrow: true, ossuary: true, halcyon: true };
  game.scanned = {
    cinder: { day: 2, sites: 1 },
    morrow: { day: 8, sites: 2 },
    ossuary: { day: 12, sites: 4 },
    halcyon: { day: 14, sites: 2 },
  };
  game.hint = HINTS.refit;
  game.log = [
    entry(16, 'DOCKED — Hesper Station, Cinder orbit. Refit available.'),
    entry(14, 'SCANNED — Halcyon: gas giant, 2 sites · SIGNAL ECHO'),
    entry(12, 'SALVAGED — Derelict Listener: payload bay opened, beacon taken'),
    entry(10, 'SITE 6: ICE SCAR — magnetite seam +3'),
    entry(8, 'SCANNED — Morrow: dead rock, 2 sites · SIGNAL ECHO'),
  ];
  return game;
}

/** Used by the title line in shot mode; harmless in play. */
export function shotCaption(name) {
  return {
    cover: 'PALE BLUE · HESPER SURVEY',
    surface: 'PALE BLUE · SURFACE SURVEY',
    encounter: 'PALE BLUE · DERELICT CONTACT',
    refit: 'PALE BLUE · REFIT BAY',
  }[name] ?? 'PALE BLUE';
}
