// The sites on a surface: pylons planted along the ground, each with a name, a reward and a chance of
// something going wrong. The names are hand-written per world because a survey report should say
// "cryo vent", not "resource node 3".

import { RULES } from './config.js';
import { makeRng } from './rng.js';
import { addEntry } from './log.js';
import { collectFragment } from './scan.js';

// What a world's surface offers. Index 1 of a fragment world is where the beacon fragment sits, so a
// player who scans and lands in order always finds it.
const SITE_NAMES = {
  cinder: ['obsidian field'],
  thalassa: ['salt flat', 'geyser field', 'relay wreck'],
  morrow: ['impact basin', 'dust sea'],
  ossuary: ['ice scar', 'cryo vent', 'sinkhole', 'monolith'],
  halcyon: ['relay wreck', 'dust sea'],
  'pale-blue': ['salt flat', 'monolith', 'impact basin'],
};

// Site numbers are survey-wide, not per world, so a log line can name a site the map remembers.
const SITE_BASE = { cinder: 2, thalassa: 3, morrow: 5, ossuary: 6, halcyon: 10, 'pale-blue': 12 };

/** Lay out a world's sites across the surface, left to right, with seeded spacing. */
export function generateSites(seed, planetId) {
  const names = SITE_NAMES[planetId] ?? ['dust sea'];
  const rng = makeRng(`sites-${seed}-${planetId}`);
  const base = SITE_BASE[planetId] ?? 1;
  return names.map((name, i) => {
    // Sites run left to right across the plain, so a drive always has somewhere to go.
    const x = 0.18 + (names.length > 1 ? (i * 0.66) / (names.length - 1) : 0.32) + rng.range(-0.025, 0.025);
    return {
      index: i,
      number: base + i,
      name,
      x: Math.min(0.9, x),
      resolved: false,
      reward: rng.int(RULES.siteSamplesMin, RULES.siteSamplesMax),
      hazard: rng.chance(0.3) ? RULES.hazardO2 : 0,
      fragment: Boolean(i === 1 && ['morrow', 'thalassa', 'pale-blue'].includes(planetId)),
      cache: rng.pick(['isotope cache', 'cryo sample', 'magnetite seam', 'sealed core', 'salvage crate']),
    };
  });
}

/** The nearest unresolved site within reach of the rover, or null. */
export function nearestSite(surface) {
  let best = null;
  for (const site of surface.sites) {
    if (site.resolved) continue;
    const d = Math.abs(site.x - surface.roverX);
    if (d <= 0.1 && (!best || d < best.d)) best = { site, d };
  }
  return best ? best.site : null;
}

/**
 * Work a site. Two or three samples, a day gone, sometimes air lost to the hazard, and on the three
 * fragment worlds the beacon piece the survey came for.
 */
export function resolveSite(game, site) {
  if (!site || site.resolved) return null;
  site.resolved = true;
  game.samples += site.reward;
  game.day += RULES.siteDays;
  if (site.hazard > 0) game.o2 = Math.max(0, game.o2 - site.hazard);

  const label = `SITE ${site.number}: ${site.name.toUpperCase()}`;
  let line = `${label} — ${site.cache} +${site.reward}`;
  if (site.hazard > 0) line += ` · hazard −${site.hazard} O2`;
  addEntry(game, line);

  let fragment = false;
  if (site.fragment && !game.fragmentTaken[game.surface.planetId]) {
    game.fragmentTaken[game.surface.planetId] = true;
    fragment = collectFragment(game, `Site ${site.number} on ${game.planetName(game.surface.planetId)}`);
  }
  game.surfacePulse = { t: 0, site };
  return { samples: site.reward, hazard: site.hazard, fragment };
}

/** A short line for the panel: how much of this world has been worked. */
export function siteProgress(surface) {
  const done = surface.sites.filter((s) => s.resolved).length;
  return `${done}/${surface.sites.length} SITES WORKED`;
}
