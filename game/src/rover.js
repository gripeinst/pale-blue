// Landing and driving. The surface is the same 768x498 sheet as the plot, so stepping out of orbit
// is a change of scene rather than a change of frame: the resource strip, the log and the order stay
// where they were, and the rover is a small warm dot on a very large plain.

import { RULES, LAYOUT } from './config.js';
import { addEntry } from './log.js';
import { generateSites, nearestSite } from './sites.js';

const ROVER_SPEED = 0.35; // widths per second, as the plan asks: crossing the plain takes ~3 s

/** Put the rover down on a scanned world. Refused before a scan, because you land where you looked. */
export function landRover(game) {
  if (game.transit) return { ok: false, why: 'Cannot land in transit.' };
  if (!game.currentId) return { ok: false, why: 'No world under the ship.' };
  const id = game.currentId;
  if (!game.scanned[id]) {
    game.flash = { text: 'SCAN THE WORLD BEFORE LANDING — S', color: 'amber', t: 0 };
    return { ok: false, why: 'Unscanned.' };
  }
  game.day += RULES.landDays;
  game.o2 = Math.max(0, game.o2 - RULES.landO2);
  // The surface works the same site objects the plot generated, so a site stays worked after a
  // return to orbit and a second landing.
  const sites = game.sitesFor(id);
  game.surface = {
    planetId: id,
    roverX: 0.12,
    roverVX: 0,
    facing: 1,
    sites,
    dust: 0,
    landedDay: game.day,
  };
  game.screen = 'surface';
  addEntry(game, `LANDED — ${game.planetName(id)} surface, ${sites.length} sites plotted`);
  return { ok: true };
}

/** Leave the surface for orbit. No cost: the lander is already fuelled for the hop. */
export function leaveSurface(game) {
  if (!game.surface) return false;
  const id = game.surface.planetId;
  game.surface = null;
  game.screen = 'orrery';
  addEntry(game, `ORBIT — back aboard Meridian over ${game.planetName(id)}`);
  return true;
}

/** Drive the rover: A/D or the arrow keys, with a little inertia so the dust trail has a reason. */
export function moveRover(game, dt, left, right) {
  const s = game.surface;
  if (!s) return;
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const target = dir * ROVER_SPEED;
  s.roverVX += (target - s.roverVX) * Math.min(1, dt * 9);
  if (Math.abs(s.roverVX) < 0.002) s.roverVX = 0;
  s.roverX = Math.min(0.94, Math.max(0.06, s.roverX + s.roverVX * dt));
  if (dir !== 0) s.facing = dir;
  s.dust = Math.min(1, s.dust + Math.abs(s.roverVX) * dt * 2.2);
  s.dust = Math.max(0, s.dust - dt * 0.55);
}

/** The site under the rover's nose, ready to be sampled with SPACE. */
export function siteUnderRover(game) {
  if (!game.surface) return null;
  return nearestSite(game.surface);
}

/** Surface coordinates in sheet pixels, shared by the renderer and the input hit test. */
export function roverPixel(game) {
  const s = game.surface;
  if (!s) return null;
  const groundY = LAYOUT.plot.y + LAYOUT.plot.h - 74;
  return {
    x: LAYOUT.plot.x + LAYOUT.plot.w * s.roverX,
    y: groundY,
  };
}
