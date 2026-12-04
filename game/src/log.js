// The survey log and the current order. The log is the game's memory: newest first, six kept, each
// line stamped with the mission day it happened on. The order is what the panel asks you to do next,
// derived from the fragments you hold rather than stored, so it can never drift out of date.

import { RULES } from './config.js';

const MAX_ENTRIES = 6;

export function createLog() {
  return [];
}

/** Push a dated entry, newest first, and keep the six the panel has room for. */
export function addEntry(game, text) {
  game.log.unshift({ day: game.day, text, at: game.time });
  if (game.log.length > MAX_ENTRIES) game.log.length = MAX_ENTRIES;
  game.logPulse = 0;
}

/** The order line and its two-line brief, keyed to how many beacon fragments are aboard. */
export function currentOrder(game) {
  const n = game.fragments;
  if (n >= RULES.fragmentTotal) {
    return {
      code: 'ORDER 06',
      title: 'DECODE THE SIGNAL',
      brief: 'Five fragments aboard. Press D to join them into a route home.',
    };
  }
  if (game.encounter && game.encounter.pending) {
    return {
      code: 'ORDER 05',
      title: 'BOARD THE RELAY',
      brief: `A derelict holds fragment ${n + 1}. Press E to reopen the encounter.`,
    };
  }
  const last = game.lastScan;
  if (last) {
    return {
      code: 'ORDER 04',
      title: 'TRACE THE BEACON',
      brief: `Recover signal fragments (${n}/${RULES.fragmentTotal}). ${last} is charted — land a rover and search it.`,
    };
  }
  return {
    code: 'ORDER 03',
    title: 'TRACE THE BEACON',
    brief: `Recover signal fragments (${n}/${RULES.fragmentTotal}). Scan a world, then land a rover on its sites.`,
  };
}

/** One-line status for the footer: what the ship is doing right now. */
export function shipStatus(game) {
  if (game.screen === 'surface') return `SURFACE · ${game.planetName(game.surface.planetId)}`;
  if (game.transit) return `TRANSIT · ${game.planetName(game.transit.toId)}`;
  if (game.currentId) return `DOCKED · ${game.planetName(game.currentId)}`;
  return 'HESPER STATION';
}
