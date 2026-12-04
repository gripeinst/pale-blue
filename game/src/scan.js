// Scanning is the survey's first real answer: before it a world is a dot on the plot, after it the
// world has a kind, a site count and — if a beacon fragment fell there — an echo worth landing for.

import { RULES } from './config.js';
import { addEntry } from './log.js';

/**
 * Scan the world the ship is at. Costs a day and a little air, and is refused in transit or twice.
 * The deep scanner turns the answer into a list of sites, which is what makes the refit worth buying.
 */
export function scanPlanet(game) {
  if (game.transit) return { ok: false, why: 'Cannot scan in transit.' };
  if (!game.currentId) return { ok: false, why: 'No world under the ship.' };
  const id = game.currentId;
  if (game.scanned[id]) return { ok: false, why: 'Already scanned.' };

  game.day += RULES.scanDays;
  game.o2 = Math.max(0, game.o2 - RULES.scanO2);
  game.scanned[id] = { day: game.day, sites: game.planetById(id).sites };
  game.scanPulse = { id, t: 0, dur: 1.2 };
  const planet = game.planetById(id);
  game.lastScan = planet.name;

  const sites = game.sitesFor(id);
  if (planet.fragment && !game.fragmentTaken[id]) {
    addEntry(game, `SCANNED — ${planet.name}: ${planet.kind}, ${planet.sites} sites · SIGNAL ECHO`);
    if (game.upgrades.deepScanner) addEntry(game, `ECHO — fragment is at ${sites[0].name}`);
  } else {
    addEntry(game, `SCANNED — ${planet.name}: ${planet.kind}, ${planet.sites} sites · no echo`);
  }
  return { ok: true, planet };
}

/** True when the fifth fragment is aboard and the route home can be drawn. */
export function canDecode(game) {
  return game.fragments >= RULES.fragmentTotal;
}

/**
 * Join the five fragments into a chart. This is the win, so it stops the clock and hands the screen
 * to the victory renderer with the survey's totals.
 */
export function decodeSignal(game) {
  if (!canDecode(game)) {
    game.flash = { text: `SIGNAL INCOMPLETE — ${game.fragments}/${RULES.fragmentTotal}`, color: 'amber', t: 0 };
    return false;
  }
  game.screen = 'victory';
  game.decodedAt = game.day;
  addEntry(game, 'DECODED — five fragments joined: route home to Pale Blue');
  return true;
}

/** Give the ship a fragment, and log it as the survey's headline discovery. */
export function collectFragment(game, source) {
  if (game.fragments >= RULES.fragmentTotal) return false;
  game.fragments += 1;
  game.fragmentSources = game.fragmentSources ?? [];
  game.fragmentSources.push(source);
  addEntry(game, `FRAGMENT ${game.fragments}/${RULES.fragmentTotal} — recovered at ${source}`);
  return true;
}
