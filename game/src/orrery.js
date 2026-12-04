// The Hesper system: six worlds on rotated ellipses around one star. The orbits are hand-charted
// rather than generated, because a survey map should look like someone drew it, but every planet's
// place at a moment is a pure function of the clock, so a screenshot is always the same frame.

import { STAR, SURFACE } from './config.js';
import { makeRng } from './rng.js';

// Semi-major axes are in plot pixels. The outermost orbit's short axis has to stay inside the plot.
const PLANET_SPECS = [
  { id: 'cinder', name: 'CINDER', kind: 'cinder world', sites: 1, a: 88, b: 0.62, rot: -0.30, phase: 2.30, speed: 1.10, r: 8 },
  { id: 'thalassa', name: 'THALASSA', kind: 'ocean world', sites: 3, a: 128, b: 0.70, rot: 0.14, phase: 0.55, speed: 0.86, r: 10, fragment: true },
  { id: 'morrow', name: 'MORROW', kind: 'dead rock', sites: 2, a: 172, b: 0.55, rot: -0.52, phase: 3.62, speed: 0.62, r: 6, fragment: true },
  { id: 'ossuary', name: 'OSSUARY', kind: 'ice world', sites: 4, a: 220, b: 0.66, rot: 0.30, phase: 5.22, speed: 0.48, r: 9, fragment: true },
  { id: 'halcyon', name: 'HALCYON', kind: 'gas giant', sites: 2, a: 272, b: 0.58, rot: -0.16, phase: 1.10, speed: 0.34, r: 16, ring: true, fragment: true },
  { id: 'pale-blue', name: 'PALE BLUE', kind: 'pale world', sites: 3, a: 330, b: 0.70, rot: 0.44, phase: 2.86, speed: 0.26, r: 11, fragment: true },
];

/** The whole system for a seed: one star, six planets, and the station riding Cinder. */
export function generateSystem(seed = 7) {
  const rng = makeRng(`hesper-${seed}`);
  const planets = PLANET_SPECS.map((spec) => {
    // A small seeded wobble per seed keeps replays from being pixel-identical clones of each other,
    // while staying inside the hand-charted layout.
    const jitter = rng.range(-0.08, 0.08);
    return {
      ...spec,
      phase: spec.phase + jitter,
      color: SURFACE[spec.id],
      label: spec.name,
      fragment: Boolean(spec.fragment),
      station: spec.id === 'cinder',
    };
  });
  return {
    star: { ...STAR },
    planets,
    byId: Object.fromEntries(planets.map((p) => [p.id, p])),
    seeded: seed,
  };
}

/**
 * Where a planet stands at time `t`. The ellipse is described once (a, b ratio, rotation) and the
 * angle advances with the planet's own speed, so orbits never cross and the map stays readable.
 */
export function planetPosition(planet, t) {
  const angle = planet.phase + t * planet.speed;
  const ex = Math.cos(angle) * planet.a;
  const ey = Math.sin(angle) * planet.a * planet.b;
  const cos = Math.cos(planet.rot);
  const sin = Math.sin(planet.rot);
  return {
    x: STAR.x + ex * cos - ey * sin,
    y: STAR.y + ex * sin + ey * cos,
    angle,
  };
}

/** The orbit's ellipse in canvas terms, for drawing the path itself. */
export function orbitShape(planet) {
  return { x: STAR.x, y: STAR.y, rx: planet.a, ry: planet.a * planet.b, rot: planet.rot };
}

export function planetById(system, id) {
  return system.byId[id] ?? null;
}

/** Straight-line plot distance between two worlds, which is what the ΔV budget is charged on. */
export function plotDistance(system, fromId, toId, t) {
  const a = planetById(system, fromId);
  const b = planetById(system, toId);
  if (!a || !b) return 0;
  const pa = planetPosition(a, t);
  const pb = planetPosition(b, t);
  return Math.hypot(pb.x - pa.x, pb.y - pa.y);
}

/** An astronomical-unit reading for the target box, from the same plot distance the burn uses. */
export function auReading(pixels) {
  return (pixels / 120).toFixed(2);
}
