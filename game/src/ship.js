// Course plotting and the burn. A route is a decision because it costs fuel you may need later and
// days you cannot get back; the ion tug makes the far map cheaper, which is why it is worth samples.

import { RULES } from './config.js';
import { plotDistance } from './orrery.js';
import { addEntry } from './log.js';

/** Distance, ΔV and days for the selected course, before anything is spent. */
export function plotCourse(game, toId, t = game.orbitTime) {
  const fromId = game.currentId ?? game.transit?.fromId;
  if (!fromId || !toId || toId === fromId) {
    return { distance: 0, fuel: 0, days: 0, valid: false };
  }
  const distance = plotDistance(game.system, fromId, toId, t);
  let fuel = Math.min(RULES.fuelMax, Math.max(RULES.fuelMin, Math.round(distance * RULES.fuelPerPixel)));
  if (game.upgrades.ionTug) fuel = Math.max(2, Math.round(fuel * RULES.ionTugDiscount));
  const days = Math.min(RULES.daysMax, Math.max(RULES.daysMin, Math.round(distance * RULES.daysPerPixel)));
  return { distance, fuel, days, valid: true };
}

/**
 * Spend the burn. With less fuel than the course needs the ship vents O2 through the manoeuvring
 * thrusters instead: a free way home that costs air, so running dry is a bad decision, not a dead end.
 */
export function burnFuel(game, cost) {
  const emergency = game.fuel < cost;
  if (emergency) {
    game.fuel = 0;
    game.o2 = Math.max(0, game.o2 - RULES.emergencyO2);
    game.flash = { text: `EMERGENCY BURN — ${RULES.emergencyO2} O2 VENTED`, color: 'red', t: 0 };
    return { spent: cost, emergency: true };
  }
  game.fuel = Math.max(0, game.fuel - cost);
  return { spent: cost, emergency: false };
}

/** The bowed control point of a course, so the arc reads as a plotted route rather than a ruler. */
export function arcControl(from, to, flip = false) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const nx = -(to.y - from.y);
  const ny = to.x - from.x;
  const nlen = Math.hypot(nx, ny) || 1;
  const bow = Math.min(120, distance * 0.22) * (flip ? -1 : 1);
  return { x: mx + (nx / nlen) * bow, y: my + (ny / nlen) * bow };
}

/** Start the arc: the ship leaves the current world and tracks the target as it moves. */
export function beginTransit(game, toId) {
  const course = plotCourse(game, toId);
  if (!course.valid) return false;
  const from = game.planetPosition(game.currentId);
  const to = game.planetPosition(toId);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  burnFuel(game, course.fuel);
  game.transit = {
    fromId: game.currentId,
    toId,
    from: { ...from },
    control: arcControl(from, to, game.transitCount % 2 !== 0),
    elapsed: 0,
    duration: 0.9 + Math.min(0.7, distance / 520),
    fuel: course.fuel,
    days: course.days,
  };
  game.transitCount += 1;
  game.currentId = null;
  game.selected = toId;
  addEntry(game, `BURN — ${course.fuel} ΔV to ${game.planetName(toId)}, ${course.days} days out`);
  return true;
}

/** Move the arc along. Returns true on the frame the ship arrives. */
export function advanceTransit(game, dt) {
  const tr = game.transit;
  if (!tr) return false;
  tr.elapsed += dt;
  if (tr.elapsed < tr.duration) return false;

  game.transit = null;
  game.currentId = tr.toId;
  game.day += tr.days;
  game.o2 = Math.max(0, game.o2 - 2);
  const first = !game.visited[tr.toId];
  game.visited[tr.toId] = true;
  const planet = game.planetById(tr.toId);
  addEntry(game, `ARRIVAL — ${planet.name}, ${planet.kind}${first ? ' · first contact' : ''}`);
  game.lastArrival = tr.toId;
  if (game.onArrive) game.onArrive(tr.toId);
  return true;
}

/** The ship's pose this frame: position, heading and whether the plume should burn. */
export function shipPose(game) {
  if (game.transit) {
    const tr = game.transit;
    const u = Math.min(1, tr.elapsed / tr.duration);
    const e = u * u * (3 - 2 * u);
    const target = game.planetPosition(tr.toId);
    const p0 = tr.from;
    const p1 = tr.control;
    const p2 = target;
    const x = (1 - e) * (1 - e) * p0.x + 2 * (1 - e) * e * p1.x + e * e * p2.x;
    const y = (1 - e) * (1 - e) * p0.y + 2 * (1 - e) * e * p1.y + e * e * p2.y;
    const dx = 2 * (1 - e) * (p1.x - p0.x) + 2 * e * (p2.x - p1.x);
    const dy = 2 * (1 - e) * (p1.y - p0.y) + 2 * e * (p2.y - p1.y);
    return { x, y, angle: Math.atan2(dy, dx), thrust: 1, transit: true, u };
  }
  if (game.currentId) {
    const planet = game.planetById(game.currentId);
    const pos = game.planetPosition(game.currentId);
    const away = Math.atan2(pos.y - game.system.star.y, pos.x - game.system.star.x);
    const orbit = away + 0.9;
    const r = planet.r + 20;
    return {
      x: pos.x + Math.cos(orbit) * r,
      y: pos.y + Math.sin(orbit) * r,
      angle: orbit + Math.PI / 2,
      thrust: 0,
      transit: false,
      dockedAt: { x: pos.x, y: pos.y, r: planet.r },
    };
  }
  return { x: game.system.star.x, y: game.system.star.y, angle: 0, thrust: 0, transit: false };
}
