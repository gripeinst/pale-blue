// Two derelicts, one choice card. Arriving at Ossuary or Halcyon the first time puts a structure on
// the plot that was not in the survey: docking buys fuel and samples, salvaging buys the fragment but
// costs air, leaving keeps it pending so a cautious commander can come back with a better ship.

import { RULES } from './config.js';
import { addEntry } from './log.js';
import { collectFragment } from './scan.js';

export const DERELICTS = {
  ossuary: {
    id: 'ossuary',
    title: 'DERELICT LISTENER',
    subtitle: 'PRE-SURVEY ARRAY · OSSUARY ORBIT',
    kicker: 'SIGNAL MATCH 3/5',
    match: 3,
    lines: [
      'STRUCTURE   LISTENER ARRAY, 12.4 t',
      'ORIGIN      PRE-SURVEY, NO REGISTRY',
      'POWER       RESIDUAL · BEACON LIVE',
      'PAYLOAD     1 FRAGMENT, SEALED',
    ],
    holds: true,
  },
  halcyon: {
    id: 'halcyon',
    title: 'DERELICT RELAY',
    subtitle: 'RING STATION · HALCYON ORBIT',
    kicker: 'SIGNAL MATCH 4/5',
    match: 4,
    lines: [
      'STRUCTURE   RELAY RING, 41.8 t',
      'ORIGIN      PRE-SURVEY, HESPER MARK',
      'POWER       ONE CELL, BEACON LIVE',
      'PAYLOAD     1 FRAGMENT, SEALED',
    ],
    holds: true,
  },
};

export const ENCOUNTER_CHOICES = [
  {
    key: '1',
    label: 'DOCK',
    line: 'Tie up alongside and draw from its tanks.',
    effect: `+${RULES.encounterFuel} FUEL · +${RULES.encounterSamples} SAMPLE · +1 DAY`,
  },
  {
    key: '2',
    label: 'SALVAGE',
    line: 'Cut the payload bay open and take the beacon.',
    effect: `+1 FRAGMENT · +${RULES.encounterSalvageSamples} SAMPLES · −${RULES.encounterSalvageO2} O2 · +1 DAY`,
  },
  {
    key: '3',
    label: 'LEAVE',
    line: 'Mark it on the chart and burn on. It keeps.',
    effect: 'NO CHANGE · ENCOUNTER STAYS PENDING',
  },
];

/** A fresh encounter record for a world, pending until resolved. */
export function derelictFor(planetId) {
  const def = DERELICTS[planetId];
  if (!def) return null;
  return { ...def, planetId, pending: true, docked: false, salvaged: false, t: 0 };
}

/** First arrival at a derelict world: put the structure on screen, pending until it is resolved. */
export function maybeEncounter(game, planetId) {
  const def = DERELICTS[planetId];
  if (!def) return false;
  if (game.encounterDone[planetId]) return false;
  game.encounter = derelictFor(planetId);
  game.screen = 'encounter';
  addEntry(game, `CONTACT — ${def.title} in ${game.planetName(planetId)} orbit`);
  return true;
}

/** Reopen a pending encounter while docked at its world (E). */
export function reopenEncounter(game) {
  if (!game.encounter || !game.encounter.pending) return false;
  if (game.currentId !== game.encounter.planetId) {
    game.flash = { text: 'THE DERELICT IS AT ANOTHER WORLD', color: 'amber', t: 0 };
    return false;
  }
  game.screen = 'encounter';
  return true;
}

/**
 * Resolve a choice. Docking and salvaging both cost a day; docking can be repeated once per visit
 * only, so the wreck is a stop on a route rather than a fuel fountain.
 */
export function chooseEncounter(game, index) {
  const enc = game.encounter;
  if (!enc || !enc.pending) return null;
  const choice = ENCOUNTER_CHOICES[index];
  if (!choice) return null;

  if (choice.label === 'DOCK') {
    if (enc.docked) {
      game.flash = { text: 'ALREADY DOCKED — SALVAGE OR LEAVE', color: 'amber', t: 0 };
      return null;
    }
    enc.docked = true;
    game.fuel = Math.min(100, game.fuel + RULES.encounterFuel);
    game.samples += RULES.encounterSamples;
    game.day += RULES.encounterDays;
    addEntry(game, `DOCKED — ${enc.title}: +${RULES.encounterFuel} fuel, +${RULES.encounterSamples} sample`);
  } else if (choice.label === 'SALVAGE') {
    if (enc.salvaged) return null;
    enc.salvaged = true;
    enc.pending = false;
    game.encounterDone[enc.planetId] = true;
    game.samples += RULES.encounterSalvageSamples;
    game.o2 = Math.max(0, game.o2 - RULES.encounterSalvageO2);
    game.day += RULES.encounterDays;
    if (enc.holds) collectFragment(game, enc.title);
    addEntry(game, `SALVAGED — ${enc.title}: payload bay opened, beacon taken`);
  } else {
    game.screen = 'orrery';
    addEntry(game, `LEFT PENDING — ${enc.title} marked on the chart`);
    return 'leave';
  }

  game.screen = 'orrery';
  return choice.label;
}

/** The panel's readout for a derelict, used by the encounter renderer. */
export function encounterLines(game) {
  const enc = game.encounter;
  if (!enc) return [];
  return enc.lines;
}
