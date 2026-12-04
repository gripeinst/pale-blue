// The four scenes and the panel that frames them. Everything here draws from the game's own state, so
// a screenshot is a real frame of a real survey: no separate "shot mode" art, no compositing.

import { PALETTE as C, LAYOUT, FONT_MONO, FONT_UI, RULES, STAR } from './config.js';
import { orbitShape, planetPosition } from './orrery.js';
import { plotCourse, shipPose } from './ship.js';
import { ENCOUNTER_CHOICES, encounterLines } from './events.js';
import { siteProgress } from './sites.js';
import {
  bar,
  chip,
  cornerTicks,
  drawBackdrop,
  drawFooter,
  drawHeader,
  drawPlotCaption,
  drawPlotFrame,
  drawResourceStrip,
  keyCap,
  label,
  panel,
  paragraph,
  rule,
  setFont,
  stamp,
  text,
  wrapText,
} from './hud.js';
import { currentOrder } from './log.js';

const TAU = Math.PI * 2;

/** Draw one whole frame of the game. Screens differ only in the scene and the panel's content. */
export function renderFrame(ctx, game) {
  drawBackdrop(ctx);
  drawHeader(ctx, game);
  if (game.screen === 'victory') {
    renderVictory(ctx, game);
    return;
  }
  if (game.screen === 'loss') {
    renderLoss(ctx, game);
    return;
  }
  drawScene(ctx, game);
  drawPanel(ctx, game);
  drawResourceStrip(ctx, game);
  drawFooter(ctx, game);
  drawFlash(ctx, game);
}

function drawScene(ctx, game) {
  if (game.screen === 'surface') renderSurface(ctx, game);
  else if (game.screen === 'encounter') renderEncounter(ctx, game);
  else if (game.screen === 'refit') renderRefit(ctx, game);
  else renderOrrery(ctx, game);
}

/** The one-line alert that appears when an action is refused or something goes wrong. */
function drawFlash(ctx, game) {
  const f = game.flash;
  if (!f || f.t > 2.6) return;
  const alpha = Math.min(1, Math.max(0, 2.6 - f.t) / 0.5);
  const color = f.color === 'red' ? C.red : f.color === 'green' ? C.green : C.amber;
  setFont(ctx, { family: FONT_MONO, size: 11, spacing: 1.4 });
  const w = ctx.measureText(f.text).width + 28;
  const x = LAYOUT.plot.x + LAYOUT.plot.w / 2 - w / 2;
  const y = LAYOUT.plot.y + 44;
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = '#0b1018';
  ctx.fillRect(x, y, w, 26);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 25);
  ctx.globalAlpha = alpha;
  text(ctx, f.text, x + w / 2, y + 17, { family: FONT_MONO, size: 11, color, spacing: 1.4, align: 'center' });
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- the orrery

/** The plot: star, six orbits, six worlds, the plotted course and the ship flying it. */
export function renderOrrery(ctx, game) {
  drawPlotFrame(ctx, 'HESPER · ORRERY PLOT', `EPOCH DAY ${game.day} · SCALE 1 AU ≈ 120 PX`);
  drawStarfield(ctx, game);
  drawStar(ctx);

  // Orbits first, so a planet always sits on top of its own line.
  for (const planet of game.system.planets) {
    const shape = orbitShape(planet);
    const active = game.selected === planet.id;
    const here = game.currentId === planet.id;
    ctx.save();
    ctx.setLineDash(here ? [] : [3, 5]);
    ctx.strokeStyle = active ? C.cyan : here ? C.amberDim : C.cyan;
    ctx.globalAlpha = active ? 0.5 : here ? 0.4 : 0.16;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(shape.x, shape.y, shape.rx, shape.ry, shape.rot, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  const pose = shipPose(game);

  // The course is drawn before the ship so the plume reads over it.
  if (game.transit) drawTransitRoute(ctx, game, pose);
  else if (game.selected && game.currentId && game.selected !== game.currentId) drawCourse(ctx, game, pose);

  for (const planet of game.system.planets) {
    const pos = planetPosition(planet, game.orbitTime);
    drawPlanet(ctx, planet, pos, game);
  }

  if (game.scanPulse) {
    const pulse = game.scanPulse;
    const planet = game.planetById(pulse.id);
    if (planet) {
      const pos = planetPosition(planet, game.orbitTime);
      drawScanRing(ctx, pos, planet.r, pulse.t / pulse.dur);
    }
  }

  drawSelection(ctx, game);
  drawShip(ctx, pose, { scale: 1.7, thrust: pose.thrust, docked: Boolean(pose.dockedAt) });

  // Labels last: they must never be hidden by an orbit or a route.
  for (const planet of game.system.planets) {
    const pos = planetPosition(planet, game.orbitTime);
    drawPlanetLabel(ctx, game, planet, pos);
  }
  drawStarLabel(ctx);
}

function drawStarfield(ctx, game) {
  const p = LAYOUT.plot;
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
  for (let i = 0; i < 90; i++) {
    const x = p.x + ((i * 137.51 + 13) % p.w);
    const y = p.y + ((i * 61.73 + 7) % p.h);
    const s = i % 11 === 0 ? 1.6 : 1;
    ctx.globalAlpha = 0.12 + ((i * 37) % 23) / 100;
    ctx.fillStyle = C.cream;
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}

function drawStar(ctx) {
  const { x, y } = STAR;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 46);
  glow.addColorStop(0, 'rgba(232,169,75,0.55)');
  glow.addColorStop(0.35, 'rgba(232,169,75,0.14)');
  glow.addColorStop(1, 'rgba(232,169,75,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 46, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = C.amberDim;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = C.amber;
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, TAU);
  ctx.fill();

  // Cross hairs: the plot is measured from here.
  rule(ctx, x - 20, y, x - 14, y, C.amberDim, 0.8);
  rule(ctx, x + 14, y, x + 20, y, C.amberDim, 0.8);
  rule(ctx, x, y - 20, x, y - 14, C.amberDim, 0.8);
  rule(ctx, x, y + 14, x, y + 20, C.amberDim, 0.8);
}

function drawStarLabel(ctx) {
  text(ctx, STAR.name, STAR.x, STAR.y + 32, {
    family: FONT_MONO,
    size: 10,
    color: C.amber,
    spacing: 2.4,
    align: 'center',
  });
  text(ctx, `${STAR.kind} · PRIMARY`, STAR.x, STAR.y + 46, {
    family: FONT_MONO,
    size: 8,
    color: C.amberDim,
    spacing: 1.4,
    align: 'center',
  });
}

/** A world: a halftone disc with a terminator, a ring if it has one, and a state mark. */
function drawPlanet(ctx, planet, pos, game) {
  const { x, y } = pos;
  const r = planet.r;
  const scanned = Boolean(game.scanned[planet.id]);
  const visited = Boolean(game.visited[planet.id]);

  if (planet.ring) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.36);
    ctx.strokeStyle = C.cream;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.0, r * 0.5, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = planet.color;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Halftone: flat vector with a printed texture, not a gradient ball.
  ctx.fillStyle = 'rgba(7,10,16,0.13)';
  for (let by = -r; by < r; by += 3) ctx.fillRect(x - r, y + by, r * 2, 1.2);
  const shade = ctx.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.15, x, y, r * 1.3);
  shade.addColorStop(0, 'rgba(236,228,207,0.24)');
  shade.addColorStop(0.5, 'rgba(7,10,16,0)');
  shade.addColorStop(1, 'rgba(7,10,16,0.75)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = scanned ? C.cyan : planet.color;
  ctx.globalAlpha = scanned ? 0.8 : 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r + 0.5, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (visited) {
    ctx.fillStyle = C.cream;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.globalAlpha = 1;
  }
  if (planet.station) drawStationMark(ctx, x, y, r);
}

/** Hesper Station: a small docked ring riding Cinder, so the refit has a visible home. */
function drawStationMark(ctx, x, y, r) {
  const sx = x + r + 9;
  const sy = y - r - 8;
  rule(ctx, x + r * 0.7, y - r * 0.7, sx - 3, sy + 3, C.amberDim, 0.7);
  ctx.strokeStyle = C.amber;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx, sy, 3.5, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  text(ctx, 'HESPER STN', sx + 7, sy + 3, { family: FONT_MONO, size: 8, color: C.amberDim, spacing: 1.2 });
}

/** Name and kind, on the side of the planet with room for them, on a backing so a scan ring or a
 * route never cuts through the letters. */
function drawPlanetLabel(ctx, game, planet, pos) {
  const r = planet.r;
  const name = planet.name;
  const kind = planet.kind.toUpperCase();
  const scanned = game.scanned[planet.id];
  setFont(ctx, { family: FONT_MONO, size: 12, spacing: 1.4 });
  const nameW = ctx.measureText(name).width;
  setFont(ctx, { family: FONT_MONO, size: 8, spacing: 1 });
  const kindW = ctx.measureText(kind).width;
  const sitesW = scanned ? ctx.measureText(`${scanned.sites} SITES`).width : 0;
  const width = Math.max(nameW, kindW, sitesW);

  let right = pos.x >= STAR.x;
  if (right && pos.x + r + 12 + width > LAYOUT.plot.x + LAYOUT.plot.w - 10) right = false;
  if (!right && pos.x - r - 12 - width < LAYOUT.plot.x + 10) right = true;

  const lx = right ? pos.x + r + 20 : pos.x - r - 20;
  const align = right ? 'left' : 'right';
  const ly = pos.y + 4;
  rule(ctx, right ? pos.x + r + 3 : pos.x - r - 3, pos.y, right ? lx - 4 : lx + 4, ly - 4, C.muted, 0.6);

  // Backing plate: the plot is busy, and a label has to win.
  ctx.fillStyle = 'rgba(7,10,16,0.82)';
  ctx.fillRect(right ? lx - 4 : lx - width - 4, ly - 11, width + 8, scanned ? 36 : 25);

  const selected = game.selected === planet.id;
  text(ctx, name, lx, ly, {
    family: FONT_MONO,
    size: 12,
    spacing: 1.4,
    color: selected ? C.cyan : C.cream,
    align,
  });
  text(ctx, kind, lx, ly + 12, { family: FONT_MONO, size: 8, spacing: 1, color: C.muted, align });

  if (scanned) {
    text(ctx, `${scanned.sites} ${scanned.sites === 1 ? 'SITE' : 'SITES'}`, lx, ly + 23, {
      family: FONT_MONO,
      size: 8,
      spacing: 1,
      color: C.green,
      align,
    });
  }
}

/** A reticle around the selected world: four corner brackets, drawn outside the orbit line. */
function drawSelection(ctx, game) {
  if (!game.selected) return;
  const planet = game.planetById(game.selected);
  if (!planet) return;
  const pos = planetPosition(planet, game.orbitTime);
  const r = planet.r + 9;
  const arm = 6;
  ctx.strokeStyle = C.cyan;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(pos.x + sx * r, pos.y + sy * (r - arm));
    ctx.lineTo(pos.x + sx * r, pos.y + sy * r);
    ctx.lineTo(pos.x + sx * (r - arm), pos.y + sy * r);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The expanding dashed ring a scan leaves behind. */
function drawScanRing(ctx, pos, r, u) {
  const t = Math.max(0, Math.min(1, u));
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const k = Math.min(1, Math.max(0, t * 1.5 - i * 0.18));
    if (k <= 0) continue;
    const radius = r + 10 + k * 62 + i * 5;
    ctx.globalAlpha = (1 - k) * 0.9 + 0.15;
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, TAU);
    ctx.stroke();
  }
  // Four bearing ticks on the outermost ring, so the pulse reads as an instrument sweep.
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.7;
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + t * 1.2;
    const r0 = r + 10;
    const r1 = r + 16;
    rule(ctx, pos.x + Math.cos(a) * r0, pos.y + Math.sin(a) * r0, pos.x + Math.cos(a) * r1, pos.y + Math.sin(a) * r1, C.cyan, 0.7);
  }
  ctx.restore();
}

/** The dashed course to the selected world, with its ΔV and days labelled at the midpoint. */
function drawCourse(ctx, game, pose) {
  const target = game.planetPosition(game.selected);
  const course = plotCourse(game, game.selected);
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = C.cyan;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pose.x, pose.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.restore();

  // Arrow heads every 60px point the way the ship will travel.
  const dx = target.x - pose.x;
  const dy = target.y - pose.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = C.cyan;
  ctx.globalAlpha = 0.5;
  for (let d = 46; d < len - 20; d += 62) {
    const ax = pose.x + ux * d;
    const ay = pose.y + uy * d;
    ctx.beginPath();
    ctx.moveTo(ax - ux * 5 - uy * 4, ay - uy * 5 + ux * 4);
    ctx.lineTo(ax, ay);
    ctx.lineTo(ax - ux * 5 + uy * 4, ay - uy * 5 - ux * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const mx = (pose.x + target.x) / 2;
  const my = (pose.y + target.y) / 2;
  const tag = `ΔV ${course.fuel} · ${course.days} DAYS`;
  setFont(ctx, { family: FONT_MONO, size: 10, spacing: 1.2 });
  const w = ctx.measureText(tag).width + 16;
  ctx.fillStyle = 'rgba(7,10,16,0.85)';
  ctx.fillRect(mx - w / 2, my - 19, w, 20);
  ctx.strokeStyle = C.amberDim;
  ctx.globalAlpha = 0.7;
  ctx.strokeRect(mx - w / 2 + 0.5, my - 18.5, w - 1, 19);
  ctx.globalAlpha = 1;
  text(ctx, tag, mx, my - 5, { family: FONT_MONO, size: 10, color: C.amber, spacing: 1.2, align: 'center' });
}

/** While burning: the flown arc in cyan, the rest of the arc dashed, the ship riding the front. */
function drawTransitRoute(ctx, game, pose) {
  const tr = game.transit;
  const target = game.planetPosition(tr.toId);
  ctx.save();
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 1;
  // The whole planned arc, faint but legible: this is the course, not a leftover line.
  ctx.setLineDash([3, 6]);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(tr.from.x, tr.from.y);
  ctx.quadraticCurveTo(tr.control.x, tr.control.y, target.x, target.y);
  ctx.stroke();
  // The part already flown, solid and brighter.
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * pose.u;
    const e = u * u * (3 - 2 * u);
    const x = (1 - e) * (1 - e) * tr.from.x + 2 * (1 - e) * e * tr.control.x + e * e * target.x;
    const y = (1 - e) * (1 - e) * tr.from.y + 2 * (1 - e) * e * tr.control.y + e * e * target.y;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // A wake of dots behind the ship.
  ctx.fillStyle = C.cyan;
  for (let i = 1; i <= 5; i++) {
    const u = Math.max(0, pose.u - i * 0.035);
    const e = u * u * (3 - 2 * u);
    const x = (1 - e) * (1 - e) * tr.from.x + 2 * (1 - e) * e * tr.control.x + e * e * target.x;
    const y = (1 - e) * (1 - e) * tr.from.y + 2 * (1 - e) * e * tr.control.y + e * e * target.y;
    ctx.globalAlpha = 0.35 - i * 0.05;
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The Meridian: a long cream hull, two pods on pylons, a dish, and a plume when she is burning. */
export function drawShip(ctx, pose, { scale = 1, thrust = 0, docked = false } = {}) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.scale(scale, scale);

  if (thrust > 0) {
    const flicker = 0.78 + 0.22 * Math.sin(pose.x * 0.7 + pose.y * 0.3);
    // Outer plume, then two hotter cores: the ship is visibly pushing.
    for (let i = 0; i < 3; i++) {
      const len = (26 + i * 7) * flicker;
      ctx.globalAlpha = 0.42 - i * 0.1;
      ctx.fillStyle = i === 0 ? C.cream : i === 1 ? C.amber : C.cyan;
      ctx.beginPath();
      ctx.moveTo(-15, -4.4 + i * 4.4);
      ctx.lineTo(-15 - len, 0);
      ctx.lineTo(-15, 4.4 - i * 4.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Pod pylons and fuel pods.
  ctx.strokeStyle = C.muted;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.lineTo(-4, -8);
  ctx.moveTo(-4, 4);
  ctx.lineTo(-4, 8);
  ctx.stroke();
  for (const sy of [-1, 1]) {
    ctx.fillStyle = '#8d8778';
    ctx.fillRect(-11, sy * 8.6 - 2.2, 14, 4.4);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(-11, sy * 8.6 - 2.2, 14, 4.4);
    ctx.fillStyle = C.amberDim;
    ctx.fillRect(-11, sy * 8.6 - 1, 2.4, 2);
  }

  // Hull: a tapered survey hull with a blunt nose and a flat engine deck.
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.moveTo(-15, -3.2);
  ctx.lineTo(-9, -5.4);
  ctx.lineTo(2, -5.8);
  ctx.lineTo(10, -4.2);
  ctx.lineTo(15, -1.2);
  ctx.lineTo(15, 1.2);
  ctx.lineTo(10, 4.2);
  ctx.lineTo(2, 5.8);
  ctx.lineTo(-9, 5.4);
  ctx.lineTo(-15, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Panel lines: a hull that has been in service.
  ctx.strokeStyle = 'rgba(7,10,16,0.45)';
  ctx.lineWidth = 0.6;
  for (const px of [-8, -1, 7]) {
    ctx.beginPath();
    ctx.moveTo(px, -5.4);
    ctx.lineTo(px, 5.4);
    ctx.stroke();
  }

  // Cockpit: one cyan window, forward.
  ctx.fillStyle = C.cyan;
  ctx.beginPath();
  ctx.moveTo(7.5, -2.6);
  ctx.lineTo(12.4, -1);
  ctx.lineTo(12.4, 1);
  ctx.lineTo(7.5, 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Engine deck and three nozzles.
  ctx.fillStyle = '#c9c0a8';
  ctx.fillRect(-15.4, -3.4, 2.6, 6.8);
  ctx.fillStyle = C.amberDim;
  for (const ny of [-2.1, 0, 2.1]) ctx.fillRect(-16.4, ny - 0.8, 1.6, 1.6);

  // Dish antenna on a short mast, the survey ship's tell.
  ctx.strokeStyle = C.cream;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -5.6);
  ctx.lineTo(-8, -11.4);
  ctx.stroke();
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.ellipse(-9.6, -12.8, 4.2, 2.5, -0.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // RCS thruster nubs, so the silhouette is not a plain lozenge.
  ctx.fillStyle = C.dim;
  ctx.fillRect(1, -7.2, 2.6, 1.4);
  ctx.fillRect(1, 5.8, 2.6, 1.4);

  ctx.restore();

  if (docked) {
    ctx.strokeStyle = C.amberDim;
    ctx.setLineDash([2, 3]);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(pose.x, pose.y);
    ctx.lineTo(pose.dockedAt.x, pose.dockedAt.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- the right panel

function drawPanel(ctx, game) {
  const p = LAYOUT.panel;
  panel(ctx, p, { fill: C.panel, edge: C.line });
  if (game.screen === 'encounter') drawEncounterPanel(ctx, game, p);
  else if (game.screen === 'refit') drawRefitPanel(ctx, game, p);
  else if (game.screen === 'surface') drawSurfacePanel(ctx, game, p);
  else drawOrreryPanel(ctx, game, p);
}

const INNER = 16;
const innerW = (p) => p.w - INNER * 2;

// Vertical rhythm of the right column, in offsets from the panel's top edge. One table, so the order,
// the target, the log and the prompt can never collide on a 498px column.
const SEC = { order: 48, target: 136, log: 248, logH: 198, prompt: 452 };

function drawPanelHead(ctx, p, title, sub) {
  label(ctx, title, p.x + INNER, p.y + 24, { color: C.dim, size: 9 });
  if (sub) {
    text(ctx, sub, p.x + p.w - INNER, p.y + 24, {
      family: FONT_MONO,
      size: 9,
      color: C.muted,
      spacing: 1.2,
      align: 'right',
    });
  }
  rule(ctx, p.x + INNER, p.y + 38, p.x + p.w - INNER, p.y + 38, C.line);
}

function drawOrderBox(ctx, game, p, y) {
  const order = currentOrder(game);
  label(ctx, 'CURRENT ORDER', p.x + INNER, y + 10, { color: C.muted });
  text(ctx, order.code, p.x + p.w - INNER, y + 10, {
    family: FONT_MONO,
    size: 10,
    color: C.amber,
    spacing: 1.4,
    align: 'right',
  });
  text(ctx, order.title, p.x + INNER, y + 34, { size: 16, weight: 500, color: C.cream });
  paragraph(ctx, order.brief, p.x + INNER, y + 52, innerW(p), { size: 12, color: C.dim, lineHeight: 15 });
}

/** The target block: name, kind, the course numbers and the scan state. */
function drawTargetBox(ctx, game, p, y, target) {
  label(ctx, target.label ?? 'TARGET', p.x + INNER, y + 10, { color: C.muted });
  text(ctx, target.name, p.x + INNER, y + 36, { size: 24, weight: 500, color: C.cream, spacing: 0.4 });
  text(ctx, target.kind, p.x + INNER, y + 54, { family: FONT_MONO, size: 10, color: C.muted, spacing: 1.4 });
  if (target.stats) {
    text(ctx, target.stats, p.x + INNER, y + 72, { family: FONT_MONO, size: 11, color: C.amberDim, spacing: 1.2 });
  }
  if (target.status) {
    chip(ctx, target.status, p.x + INNER, y + 80, { color: target.statusColor ?? C.green });
  }
}

/** The log: five dated lines, newest first, the newest flagged with a cyan rule. */
export function drawLog(ctx, game, rect) {
  label(ctx, 'SURVEY LOG', rect.x, rect.y + 10, { color: C.muted });
  text(ctx, 'NEWEST FIRST', rect.x + rect.w, rect.y + 10, {
    family: FONT_MONO,
    size: 8,
    color: C.muted,
    spacing: 1,
    align: 'right',
  });
  rule(ctx, rect.x, rect.y + 20, rect.x + rect.w, rect.y + 20, C.line, 0.8);

  let y = rect.y + 36;
  const entries = game.log.slice(0, 5);
  entries.forEach((entry, i) => {
    const newest = i === 0;
    const textX = rect.x + 34;
    const width = rect.w - 34;
    setFont(ctx, { size: 13 });
    const lines = wrapText(ctx, entry.text, width);
    const blockH = lines.length * 16 + 4;
    if (y + blockH > rect.y + rect.h) return;

    if (newest) {
      ctx.fillStyle = C.cyan;
      ctx.fillRect(rect.x - 10, y - 10, 2, blockH - 2);
    }
    text(ctx, `D${entry.day}`, rect.x, y, {
      family: FONT_MONO,
      size: 10,
      color: newest ? C.amber : C.amberDim,
      spacing: 1,
    });
    lines.forEach((line, li) => {
      text(ctx, line, textX, y + li * 16, { size: 13, color: newest ? C.cream : C.dim });
    });
    y += blockH;
  });
}

function drawPrompt(ctx, p, lines, top = p.y + SEC.prompt) {
  rule(ctx, p.x + INNER, top, p.x + p.w - INNER, top, C.line, 0.7);
  lines.forEach((line, i) => {
    text(ctx, line, p.x + INNER, top + 15 + i * 16, {
      family: FONT_MONO,
      size: 10,
      color: i === 0 ? C.amber : C.muted,
      spacing: 1.2,
    });
  });
}

/** The fitted modules: two chips under the log, so a refit bought ten days ago is still visible. */
function drawModules(ctx, game, p, y) {
  label(ctx, 'MODULES', p.x + INNER, y, { color: C.muted });
  text(ctx, 'REFIT AT CINDER · R', p.x + p.w - INNER, y, {
    family: FONT_MONO,
    size: 9,
    color: C.muted,
    spacing: 1.2,
    align: 'right',
  });
  const mods = [
    ['ION TUG', game.upgrades.ionTug, '−25% FUEL PER BURN'],
    ['DEEP SCANNER', game.upgrades.deepScanner, 'SITES + ECHOES'],
  ];
  mods.forEach(([name, on, note], i) => {
    const bx = p.x + INNER + i * 200;
    const by = y + 12;
    ctx.fillStyle = on ? 'rgba(168,192,138,0.12)' : '#0d141d';
    ctx.fillRect(bx, by, 190, 32);
    ctx.strokeStyle = on ? C.green : C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, 189, 31);
    text(ctx, name, bx + 10, by + 14, {
      family: FONT_MONO,
      size: 9,
      color: on ? C.green : C.muted,
      spacing: 1.2,
    });
    text(ctx, on ? note : 'NOT FITTED', bx + 10, by + 25, {
      family: FONT_MONO,
      size: 8,
      color: on ? C.dim : C.muted,
      spacing: 0.8,
    });
  });
}

function drawOrreryPanel(ctx, game, p) {
  drawPanelHead(ctx, p, 'HESPER SURVEY', 'MERIDIAN · 07');
  drawOrderBox(ctx, game, p, p.y + SEC.order);

  const planet = game.selected ? game.planetById(game.selected) : null;
  const atTarget = game.selected && game.currentId === game.selected;
  const scanned = planet ? game.scanned[planet.id] : null;
  let target;
  if (!planet) {
    target = { name: 'NO TARGET', kind: 'PLOT A COURSE', stats: 'CLICK A WORLD TO SELECT' };
  } else {
    const flying = game.transit && game.transit.toId === planet.id;
    const course = atTarget || flying ? null : plotCourse(game, planet.id);
    const targetPos = game.planetPosition(planet.id);
    const au = flying
      ? Math.hypot(targetPos.x - game.transit.from.x, targetPos.y - game.transit.from.y) / 120
      : (course?.distance ?? 0) / 120;
    const stats = atTarget
      ? 'DOCKED · 0 ΔV'
      : flying
        ? `${au.toFixed(2)} AU · ΔV ${game.transit.fuel} · ${game.transit.days} DAYS · BURNING`
        : `${au.toFixed(2)} AU · ΔV ${course.fuel} · ${course.days} DAYS`;
    target = {
      name: planet.name,
      kind: `${planet.kind.toUpperCase()}${planet.station ? ' · STATION' : ''}`,
      stats,
      status: scanned ? `SCANNED · ${scanned.sites} SITES` : 'UNRESOLVED',
      statusColor: scanned ? C.green : C.amber,
    };
  }
  drawTargetBox(ctx, game, p, p.y + SEC.target, target);
  drawLog(ctx, game, { x: p.x + INNER + 10, y: p.y + SEC.log, w: innerW(p) - 10, h: SEC.logH });
  drawModules(ctx, game, p, p.y + 396);

  const lines = [];
  if (game.transit) {
    lines.push(`BURNING — ${game.planetName(game.transit.toId)} · ${game.transit.days} DAYS OUT`);
  } else if (planet && !atTarget) {
    lines.push(`SPACE — BURN TO ${planet.name} · S — SCAN`);
  } else if (planet && atTarget) {
    lines.push(`S — SCAN · L — LAND${planet.station ? ' · R — REFIT' : ''}`);
  } else {
    lines.push('CLICK A WORLD TO PLOT A COURSE');
  }
  lines.push('TAB CYCLE · D DECODE AT 5/5');
  drawPrompt(ctx, p, lines);
}

function drawSurfacePanel(ctx, game, p) {
  const surface = game.surface;
  const planet = game.planetById(surface.planetId);
  drawPanelHead(ctx, p, 'SURFACE SURVEY', siteProgress(surface));
  drawOrderBox(ctx, game, p, p.y + SEC.order);

  const site = game.siteUnderRover ? game.siteUnderRover() : null;
  const worked = surface.sites.filter((s) => s.resolved).length;
  const target = site
    ? {
        label: 'SITE IN RANGE',
        name: `SITE ${site.number}`,
        kind: site.name.toUpperCase(),
        stats: `+${site.reward} SAMPLES${site.hazard ? ` · HAZARD −${site.hazard} O2` : ''}`,
        status: 'READY TO SAMPLE',
        statusColor: C.amber,
      }
    : {
        label: 'SURFACE',
        name: planet.name,
        kind: `${planet.kind.toUpperCase()} · ${worked}/${surface.sites.length} WORKED`,
        stats: `DAY ${game.day} · ROVER ${Math.round(surface.roverX * 100)}% TRAVERSE`,
        status: worked === surface.sites.length ? 'ALL SITES WORKED' : 'DRIVE TO A PYLON',
        statusColor: worked === surface.sites.length ? C.green : C.amber,
      };
  drawTargetBox(ctx, game, p, p.y + SEC.target, target);
  drawLog(ctx, game, { x: p.x + INNER + 10, y: p.y + SEC.log, w: innerW(p) - 10, h: SEC.logH });
  drawPrompt(ctx, p, ['A / D — DRIVE · SPACE — SAMPLE', 'L — RETURN TO ORBIT']);
}


// ---------------------------------------------------------------- encounter

/** The derelict over the planet's limb, with the decision card beside it. */
export function renderEncounter(ctx, game) {
  drawPlotFrame(ctx, 'CONTACT · DERELICT IN ORBIT', game.encounter?.kicker ?? 'SIGNAL MATCH');
  const enc = game.encounter;
  if (!enc) return;
  const p = LAYOUT.plot;

  // The planet's limb fills the bottom of the frame: the wreck is close, the world is closer.
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
  ctx.fillStyle = '#080c14';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  drawStarfield(ctx, game);

  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h + 470;
  const apex = cy - 600;
  const limb = ctx.createLinearGradient(0, apex, 0, p.y + p.h);
  limb.addColorStop(0, '#35505b');
  limb.addColorStop(0.28, '#22343d');
  limb.addColorStop(0.7, '#101a22');
  limb.addColorStop(1, '#0a1017');
  ctx.fillStyle = limb;
  ctx.beginPath();
  ctx.arc(cx, cy, 600, 0, TAU);
  ctx.fill();

  // Halftone bands over the limb, the same printed texture the planets use.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 600, 0, TAU);
  ctx.clip();
  ctx.fillStyle = 'rgba(7,10,16,0.10)';
  for (let y = apex; y < p.y + p.h; y += 4) ctx.fillRect(p.x, y, p.w, 1);
  // Cloud bands: curved strokes that follow the surface, so the planet has a body and not just a rim.
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = C.cream;
    ctx.globalAlpha = 0.05 - i * 0.012;
    ctx.lineWidth = 9 + i * 9;
    ctx.beginPath();
    ctx.arc(cx, cy, 560 - i * 36, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  ctx.strokeStyle = C.cyan;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 600, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  drawRelay(ctx, p.x + p.w * 0.46, p.y + p.h * 0.42, game);
  drawReticle(ctx, p.x + p.w * 0.46, p.y + p.h * 0.42, 118);
  drawEncounterReadout(ctx, game, p);
  ctx.restore();
  drawPlotCaption(ctx, 'CONTACT · DERELICT IN ORBIT', enc.kicker);
}

/** The relay ring: a segmented wheel with a lit core, drifting slowly against the planet. */
function drawRelay(ctx, x, y, game) {
  const t = game.time;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.06);

  ctx.strokeStyle = C.cream;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a0 = (i * TAU) / 8 + 0.08;
    const a1 = a0 + TAU / 8 - 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, 62, a0, a1);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    rule(ctx, Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a) * 62, Math.sin(a) * 62, C.cream, 0.35);
  }
  // The core and its beacon.
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#141c26';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = C.amberDim;
  ctx.stroke();
  ctx.restore();

  const blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.4));
  ctx.fillStyle = C.red;
  ctx.globalAlpha = blink;
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = blink * 0.35;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Signal arcs leaving the ring.
  ctx.strokeStyle = C.cyan;
  for (let i = 0; i < 3; i++) {
    const u = ((t * 0.35 + i / 3) % 1);
    ctx.globalAlpha = (1 - u) * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, 80 + u * 90, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Scan brackets around the wreck, with a bearing scale. */
function drawReticle(ctx, x, y, r) {
  ctx.strokeStyle = C.cyan;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1;
  const arm = 22;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(x + sx * r, y + sy * (r - arm));
    ctx.lineTo(x + sx * r, y + sy * r);
    ctx.lineTo(x + sx * (r - arm), y + sy * r);
    ctx.stroke();
  }
  ctx.setLineDash([2, 4]);
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.arc(x, y, r + 10, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  text(ctx, 'CONTACT', x, y - r - 18, { family: FONT_MONO, size: 9, color: C.cyan, spacing: 2, align: 'center' });
}

/** The instrument block at the bottom-left of the plot: the wreck's numbers, in mono. */
function drawEncounterReadout(ctx, game, p) {
  const enc = game.encounter;
  if (!enc) return;
  const x = p.x + 22;
  const y = p.y + p.h - 132;
  ctx.fillStyle = 'rgba(7,10,16,0.72)';
  ctx.fillRect(x - 10, y - 18, 340, 122);
  ctx.strokeStyle = C.line;
  ctx.strokeRect(x - 9.5, y - 17.5, 339, 121);
  label(ctx, enc.kicker, x, y - 2, { color: C.amber, size: 10 });
  let ly = y + 20;
  for (const line of encounterLines(game)) {
    const [key, ...rest] = line.split(/\s{2,}/);
    text(ctx, key, x, ly, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1.2 });
    text(ctx, rest.join('  '), x + 92, ly, { family: FONT_MONO, size: 9, color: C.cream, spacing: 0.8 });
    ly += 17;
  }
}

function drawEncounterPanel(ctx, game, p) {
  const enc = game.encounter;
  drawPanelHead(ctx, p, 'ENCOUNTER', enc ? `${enc.match}/5 MATCH` : '');
  if (!enc) return;

  text(ctx, enc.title, p.x + INNER, p.y + 74, { size: 22, weight: 500, color: C.cream, spacing: 0.6 });
  text(ctx, enc.subtitle, p.x + INNER, p.y + 94, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1.4 });

  paragraph(ctx, 'A structure the survey did not chart. Its beacon is still transmitting a piece of the route home.', p.x + INNER, p.y + 120, innerW(p), {
    size: 12.5,
    color: C.dim,
    lineHeight: 17,
  });

  const top = p.y + 176;
  ENCOUNTER_CHOICES.forEach((choice, i) => {
    const y = top + i * 80;
    const hover = game.hoverChoice === i;
    const rect = { x: p.x + INNER, y, w: innerW(p), h: 72 };
    ctx.fillStyle = hover ? '#131c29' : '#0d141d';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = hover ? C.amber : C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

    keyCap(ctx, rect.x + 12, y + 12, choice.key, { w: 22, h: 22, color: hover ? C.amber : C.cream });
    text(ctx, choice.label, rect.x + 46, y + 29, { family: FONT_MONO, size: 14, color: hover ? C.amber : C.cream, spacing: 2 });
    text(ctx, choice.line, rect.x + 12, y + 50, { size: 11.5, color: C.dim });
    text(ctx, choice.effect, rect.x + 12, y + 65, { family: FONT_MONO, size: 9, color: C.amberDim, spacing: 0.8 });
  });

  drawPrompt(ctx, p, ['1–3 — CHOOSE · E — CLOSE', 'THE WRECK KEEPS UNTIL YOU COME BACK']);
}

// ---------------------------------------------------------------- refit

/** Hesper Station: the Meridian in her cradle, four module slots, and the signal chart below. */
export function renderRefit(ctx, game) {
  drawPlotFrame(ctx, 'HESPER STATION · REFIT BAY', 'DOCK 02 · PRESSURISED');
  const p = LAYOUT.plot;
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();

  // The bay floor: a top-down grid with gantry rails either side of the hull.
  const bay = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
  bay.addColorStop(0, '#0b111a');
  bay.addColorStop(1, '#070b11');
  ctx.fillStyle = bay;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.strokeStyle = C.cream;
  ctx.globalAlpha = 0.06;
  for (let x = p.x; x < p.x + p.w; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, p.y);
    ctx.lineTo(x, p.y + p.h);
    ctx.stroke();
  }
  for (let y = p.y; y < p.y + p.h; y += 40) {
    ctx.beginPath();
    ctx.moveTo(p.x, y);
    ctx.lineTo(p.x + p.w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const shipX = p.x + p.w * 0.44;
  const shipY = p.y + 196;

  // A shadow on the bay floor, so the hull sits on something.
  ctx.fillStyle = 'rgba(4,7,11,0.55)';
  ctx.beginPath();
  ctx.ellipse(shipX + 8, shipY + 14, 74, 26, 0, 0, TAU);
  ctx.fill();

  // Cradle: a lit platform under the hull, two rails and four clamps holding her down.
  ctx.fillStyle = 'rgba(232,169,75,0.035)';
  ctx.beginPath();
  ctx.ellipse(shipX, shipY, 214, 84, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = C.amberDim;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(shipX, shipY, 214, 84, 0, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  rule(ctx, p.x + 80, shipY - 96, p.x + p.w - 80, shipY - 96, C.amberDim, 0.45, 2);
  rule(ctx, p.x + 80, shipY + 96, p.x + p.w - 80, shipY + 96, C.amberDim, 0.45, 2);
  for (const side of [-1, 1]) {
    for (const dx of [-120, 0, 120]) {
      const ax = shipX + dx;
      const ay = shipY + side * 74;
      rule(ctx, ax, shipY + side * 96, ax, ay, C.amberDim, 0.55, 1);
      ctx.beginPath();
      ctx.arc(ax, ay, 3.5, 0, TAU);
      ctx.fillStyle = C.amberDim;
      ctx.fill();
    }
  }
  // Four clamps brought up against the hull.
  for (const sx of [-42, 42]) {
    for (const sy of [-18, 18]) {
      ctx.fillStyle = C.amber;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(shipX + sx - 2, shipY + sy - 2, 5, 5);
      ctx.globalAlpha = 1;
    }
  }

  // The hull itself, big enough to read as the ship from the plot.
  drawShip(ctx, { x: shipX, y: shipY, angle: 0 }, { scale: 4.4, thrust: 0 });

  // Four module slots, two each side of the hull, lit when owned and tied to the hull by a lead.
  const owned = [true, true, game.upgrades.deepScanner, game.upgrades.ionTug];
  const slotNames = ['FUEL', 'O2', 'SCAN', 'TUG'];
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1;
    const sx = shipX + (i % 2 === 0 ? -96 : 96);
    const sy = shipY + side * 62;
    const lit = owned[i];
    rule(ctx, shipX + (i % 2 === 0 ? -40 : 40), shipY + side * 26, sx, sy, lit ? C.amberDim : C.line, 0.7);
    ctx.fillStyle = lit ? 'rgba(232,169,75,0.85)' : '#101720';
    ctx.fillRect(sx - 18, sy - 10, 36, 20);
    ctx.strokeStyle = lit ? C.amber : C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 17.5, sy - 9.5, 35, 19);
    text(ctx, slotNames[i], sx, sy + 3, {
      family: FONT_MONO,
      size: 8,
      color: lit ? C.ink : C.muted,
      spacing: 1.2,
      align: 'center',
    });
  }

  // Hull callout, set just above the chart so it never fights the plot's own caption.
  text(ctx, 'MERIDIAN 07 · HULL 94% · CRADLE LOCKED', p.x + p.w - 20, p.y + p.h - 190, {
    family: FONT_MONO,
    size: 9,
    color: C.muted,
    spacing: 1.2,
    align: 'right',
  });

  drawSignalChart(ctx, game, { x: p.x + 24, y: p.y + p.h - 176, w: p.w - 48, h: 152 });
  ctx.restore();
  drawPlotCaption(ctx, 'HESPER STATION · REFIT BAY', 'DOCK 02 · PRESSURISED');
}

/** The signal chart: five fragment cells, the joins between them, and the route home once they close. */
function drawSignalChart(ctx, game, rect) {
  ctx.fillStyle = 'rgba(7,10,16,0.8)';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = C.line;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

  label(ctx, 'SIGNAL CHART', rect.x + 14, rect.y + 20, { color: C.muted });
  text(ctx, `${game.fragments}/5 FRAGMENTS`, rect.x + rect.w - 14, rect.y + 20, {
    family: FONT_MONO,
    size: 10,
    color: game.fragments >= 5 ? C.green : C.amber,
    spacing: 1.2,
    align: 'right',
  });

  const cellW = 78;
  const gap = 18;
  const totalW = 5 * cellW + 4 * gap;
  const startX = rect.x + (rect.w - totalW) / 2;
  const y = rect.y + 44;
  for (let i = 0; i < 5; i++) {
    const x = startX + i * (cellW + gap);
    const filled = i < game.fragments;
    ctx.fillStyle = filled ? 'rgba(120,215,210,0.16)' : 'rgba(39,48,62,0.2)';
    ctx.fillRect(x, y, cellW, 42);
    ctx.strokeStyle = filled ? C.cyan : C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, 41);
    text(ctx, `F${i + 1}`, x + 8, y + 16, { family: FONT_MONO, size: 9, color: filled ? C.cyan : C.muted, spacing: 1 });
    // A little waveform in each cell, so a fragment reads as data rather than a checkbox.
    ctx.strokeStyle = filled ? C.cyan : C.muted;
    ctx.globalAlpha = filled ? 0.9 : 0.35;
    ctx.beginPath();
    for (let k = 0; k < cellW - 16; k++) {
      const wx = x + 8 + k;
      const wy = y + 29 + Math.sin((k + i * 9) * 0.55) * 4 * Math.sin(k * 0.13 + i);
      if (k === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (i < 4) {
      const jx = x + cellW;
      const jy = y + 21;
      ctx.strokeStyle = i < game.fragments - 1 ? C.cyan : C.line;
      ctx.globalAlpha = i < game.fragments - 1 ? 0.8 : 0.5;
      ctx.beginPath();
      ctx.moveTo(jx + 3, jy);
      ctx.lineTo(jx + gap - 3, jy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  const ready = game.fragments >= 5;
  text(
    ctx,
    ready ? 'ROUTE RESOLVED → PALE BLUE · PRESS D' : `ROUTE INCOMPLETE — ${5 - game.fragments} FRAGMENTS UNACCOUNTED`,
    rect.x + 14,
    rect.y + rect.h - 16,
    {
      family: FONT_MONO,
      size: 10,
      color: ready ? C.green : C.amberDim,
      spacing: 1.2,
    },
  );

  // The outer route, drawn as a dotted arc toward the far world once the chart closes.
  const ax = rect.x + rect.w - 54;
  const ay = rect.y + rect.h - 46;
  ctx.strokeStyle = ready ? C.cyan : C.amberDim;
  ctx.globalAlpha = ready ? 0.9 : 0.35;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(rect.x + rect.w - 150, rect.y + rect.h - 46);
  ctx.quadraticCurveTo(rect.x + rect.w - 100, rect.y + rect.h - 76, ax, ay);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ready ? C.cyan : C.muted;
  ctx.beginPath();
  ctx.arc(ax, ay, 4, 0, TAU);
  ctx.fill();
  text(ctx, 'PALE BLUE', ax, ay - 12, { family: FONT_MONO, size: 8, color: ready ? C.cyan : C.muted, spacing: 1, align: 'center' });
}

function drawRefitPanel(ctx, game, p) {
  drawPanelHead(ctx, p, 'REFIT BAY', 'HESPER STATION');
  text(ctx, 'SAMPLES', p.x + INNER, p.y + 68, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1.6 });
  text(ctx, String(game.samples), p.x + INNER, p.y + 104, { family: FONT_MONO, size: 34, color: C.green });
  text(ctx, 'SPEND ON REFIT', p.x + INNER + 56, p.y + 100, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1.2 });
  rule(ctx, p.x + INNER, p.y + 118, p.x + p.w - INNER, p.y + 118, C.line);

  RULES.refit.forEach((item, i) => {
    const y = p.y + 120 + i * 82;
    const owned = !item.repeat && game.upgrades[item.id];
    const affordable = game.samples >= item.cost && !owned;
    const hover = game.hoverChoice === i;
    const rect = { x: p.x + INNER, y, w: innerW(p), h: 76 };
    ctx.fillStyle = hover && affordable ? '#131c29' : '#0d141d';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = owned ? C.green : affordable ? (hover ? C.amber : C.amberDim) : C.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

    keyCap(ctx, rect.x + 12, y + 12, String(i + 1), { w: 22, h: 22, color: owned ? C.green : C.cream });
    text(ctx, item.name, rect.x + 46, y + 22, { family: FONT_MONO, size: 12.5, color: owned ? C.green : C.cream, spacing: 1.6 });
    text(ctx, item.effect, rect.x + 46, y + 38, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1 });
    text(ctx, owned ? 'INSTALLED' : `${item.cost} SAMPLES`, rect.x + 12, y + 62, {
      family: FONT_MONO,
      size: 10,
      color: owned ? C.green : affordable ? C.amber : C.red,
      spacing: 1.2,
    });
    if (item.repeat) {
      text(ctx, 'REPEATABLE', rect.x + rect.w - 12, y + 62, { family: FONT_MONO, size: 8, color: C.muted, spacing: 1, align: 'right' });
    }
  });

  drawPrompt(ctx, p, ['1–4 — BUY · R — UNDOCK', 'FUEL AND O2 COME BACK FULL AT DOCK']);
}

/** Where the decision cards sit, so the mouse and the renderer agree on one set of rectangles. */
export function choiceRects(game) {
  const p = LAYOUT.panel;
  if (game.screen === 'encounter') {
    return [0, 1, 2].map((i) => ({ x: p.x + INNER, y: p.y + 176 + i * 80, w: p.w - INNER * 2, h: 72 }));
  }
  if (game.screen === 'refit') {
    return RULES.refit.map((_, i) => ({ x: p.x + INNER, y: p.y + 120 + i * 82, w: p.w - INNER * 2, h: 76 }));
  }
  return [];
}

// ---------------------------------------------------------------- the end

export function renderVictory(ctx, game) {
  const cx = 640;
  const cy = 300;
  ctx.fillStyle = 'rgba(7,10,16,0.72)';
  ctx.fillRect(0, 0, 1280, 720);

  label(ctx, 'FIVE FRAGMENTS JOINED · ROUTE PLOTTED', cx, cy - 150, { color: C.cyan, size: 11, align: 'center' });
  text(ctx, 'ROUTE HOME FOUND', cx, cy - 92, { size: 46, weight: 500, spacing: 6, color: C.cream, align: 'center' });
  rule(ctx, cx - 210, cy - 66, cx + 210, cy - 66, C.amberDim, 0.8);

  // The chart: five fragment nodes on an arc, joined, ending at the pale world.
  const nodes = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.12 - i * 0.14);
    nodes.push({ x: cx - 150 + i * 66, y: cy + 10 + Math.sin(i * 1.1) * 26 });
  }
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  nodes.forEach((n, i) => (i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y)));
  ctx.stroke();
  nodes.forEach((n, i) => {
    ctx.fillStyle = C.cyan;
    ctx.beginPath();
    ctx.arc(n.x, n.y, 4, 0, TAU);
    ctx.fill();
    text(ctx, `F${i + 1}`, n.x, n.y - 12, { family: FONT_MONO, size: 9, color: C.cyan, spacing: 1, align: 'center' });
  });
  const end = { x: cx + 210, y: cy - 6 };
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(nodes[4].x, nodes[4].y);
  ctx.quadraticCurveTo(cx + 90, cy - 60, end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#cfe0d8';
  ctx.beginPath();
  ctx.arc(end.x, end.y, 9, 0, TAU);
  ctx.fill();
  text(ctx, 'PALE BLUE', end.x, end.y + 28, { family: FONT_MONO, size: 9, color: C.cream, spacing: 1.6, align: 'center' });

  const totals = [
    ['MISSION DAY', String(game.day)],
    ['SAMPLES', String(game.samples)],
    ['FRAGMENTS', `${game.fragments}/5`],
    ['WORLDS', String(Object.keys(game.visited).length)],
  ];
  totals.forEach(([k, v], i) => {
    const x = cx - 330 + i * 220;
    label(ctx, k, x, cy + 96, { color: C.muted, size: 9 });
    text(ctx, v, x, cy + 136, { family: FONT_MONO, size: 34, color: C.cream });
  });

  text(ctx, 'SPACE — NEW SURVEY', cx, cy + 200, { family: FONT_MONO, size: 11, color: C.amber, spacing: 2, align: 'center' });
  text(ctx, 'MERIDIAN · DEEP SURVEY 07 · HESPER SYSTEM', cx, 690, { family: FONT_MONO, size: 9, color: C.muted, spacing: 1.4, align: 'center' });
}

export function renderLoss(ctx, game) {
  ctx.fillStyle = 'rgba(7,10,16,0.8)';
  ctx.fillRect(0, 0, 1280, 720);
  stamp(ctx, 'SURVEY LOST', 640, 250, { size: 20, angle: -0.03 });
  text(ctx, 'O2 EXHAUSTED', 640, 320, { size: 40, weight: 500, spacing: 6, color: C.cream, align: 'center' });
  paragraph(ctx, 'The Meridian goes dark over ' + game.planetName(game.currentId) + '. The beacon stays where it was.', 400, 356, 480, {
    size: 14,
    color: C.dim,
    align: 'center',
    lineHeight: 20,
  });
  const totals = [
    ['DAY', String(game.day)],
    ['SAMPLES', String(game.samples)],
    ['FRAGMENTS', `${game.fragments}/5`],
  ];
  totals.forEach(([k, v], i) => {
    const x = 480 + i * 160;
    label(ctx, k, x, 430, { color: C.muted, size: 9 });
    text(ctx, v, x, 468, { family: FONT_MONO, size: 30, color: C.cream });
  });
  text(ctx, 'SPACE — NEW SURVEY', 640, 540, { family: FONT_MONO, size: 11, color: C.amber, spacing: 2, align: 'center' });
}

// ---------------------------------------------------------------- the surface

/** A world's surface: sky, ridge, plain, pylons, and the rover working it. */
export function renderSurface(ctx, game) {
  const p = LAYOUT.plot;
  const surface = game.surface;
  const planet = game.planetById(surface.planetId);
  const groundY = p.y + p.h - 84;
  const horizonY = p.y + 250;

  drawPlotFrame(ctx, `${planet.name} · SURFACE SURVEY`, `${surface.sites.length} SITES PLOTTED · DAY ${game.day}`);

  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();

  // Sky.
  const sky = ctx.createLinearGradient(p.x, p.y, p.x, horizonY);
  sky.addColorStop(0, '#060a11');
  sky.addColorStop(0.65, '#0b141d');
  sky.addColorStop(1, '#182530');
  ctx.fillStyle = sky;
  ctx.fillRect(p.x, p.y, p.w, horizonY - p.y);
  drawSurfaceStars(ctx, p, horizonY);

  // Two moons, one near, one far: scale for a plain that has no other landmarks.
  drawMoon(ctx, p.x + p.w * 0.78, p.y + 108, 26, planet.color);
  drawMoon(ctx, p.x + p.w * 0.24, p.y + 168, 11, '#8fa3a6');

  // Two ridges: a pale far line and a darker near one, so the plain has distance.
  const ridge = (baseY, height, color, alpha, phase) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(p.x, horizonY);
    for (let x = 0; x <= p.w; x += 16) {
      const h = height + Math.sin(x * 0.011 + phase) * height * 0.7 + Math.sin(x * 0.029 + phase * 2) * height * 0.3;
      ctx.lineTo(p.x + x, baseY - h);
    }
    ctx.lineTo(p.x + p.w, horizonY);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  ridge(horizonY - 1, 30, '#16232d', 0.85, 0.7);
  ridge(horizonY + 6, 13, '#0e1820', 1, 2.4);

  // The horizon itself, lit by the world's own sky.
  ctx.fillStyle = planet.color;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(p.x, horizonY - 1, p.w, 1.5);
  ctx.globalAlpha = 1;

  const ground = ctx.createLinearGradient(p.x, horizonY, p.x, p.y + p.h);
  ground.addColorStop(0, '#141f28');
  ground.addColorStop(1, '#1b2731');
  ctx.fillStyle = ground;
  ctx.fillRect(p.x, horizonY, p.w, p.y + p.h - horizonY);

  // A tint of the world's own colour on the plain, so Ossuary reads as ice and Cinder as rust.
  ctx.fillStyle = planet.color;
  ctx.globalAlpha = 0.13;
  ctx.fillRect(p.x, horizonY, p.w, p.y + p.h - horizonY);
  ctx.globalAlpha = 1;

  // Perspective ground lines.
  ctx.strokeStyle = C.cream;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(p.x + p.w / 2 + i * 40, horizonY);
    ctx.lineTo(p.x + p.w / 2 + i * 190, p.y + p.h);
    ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const y = horizonY + Math.pow(i / 7, 1.8) * (p.y + p.h - horizonY);
    ctx.beginPath();
    ctx.moveTo(p.x, y);
    ctx.lineTo(p.x + p.w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Craters and rocks: a plain with nothing on it would read as a blank panel.
  for (let i = 0; i < 7; i++) {
    const cx2 = p.x + 50 + ((i * 137) % (p.w - 100));
    const cy2 = horizonY + 46 + ((i * 53) % (p.y + p.h - horizonY - 90));
    const rx = 16 + (i % 3) * 13;
    const ry = rx * 0.26;
    ctx.fillStyle = 'rgba(7,10,16,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx2, cy2 + 1.5, rx * 0.92, ry * 0.85, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(236,228,207,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx2, cy2, rx, ry, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(236,228,207,0.10)';
  for (let i = 0; i < 14; i++) {
    const rx2 = p.x + 24 + ((i * 89) % (p.w - 48));
    const ry2 = horizonY + 70 + ((i * 31) % (p.y + p.h - horizonY - 90));
    const w = 3 + (i % 3) * 2;
    ctx.beginPath();
    ctx.moveTo(rx2, ry2);
    ctx.lineTo(rx2 + w, ry2 - w * 0.7);
    ctx.lineTo(rx2 + w * 1.6, ry2);
    ctx.closePath();
    ctx.fill();
  }

  // Dust haze at the horizon.
  const haze = ctx.createLinearGradient(p.x, horizonY - 30, p.x, horizonY + 60);
  haze.addColorStop(0, 'rgba(159,199,201,0)');
  haze.addColorStop(0.5, 'rgba(159,199,201,0.10)');
  haze.addColorStop(1, 'rgba(159,199,201,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(p.x, horizonY - 30, p.w, 90);

  for (const site of surface.sites) drawPylon(ctx, game, site, groundY);
  drawRover(ctx, game, groundY);

  // Site in range: the prompt is the only thing that tells a player the rover is close enough.
  const site = game.siteUnderRover ? game.siteUnderRover() : null;
  if (site) drawSamplePrompt(ctx, site, p.x + p.w * surface.roverX, groundY - 96);

  drawForeground(ctx, p);
  drawSurfaceScale(ctx, p, groundY);
  ctx.restore();
  drawPlotCaption(ctx, `${planet.name} · SURFACE SURVEY`, `${surface.sites.length} SITES PLOTTED · DAY ${game.day}`);
}

/** Near-field shards along the bottom edge: the plain continues past the frame. */
function drawForeground(ctx, p) {
  const baseY = p.y + p.h;
  for (let i = 0; i < 7; i++) {
    const x = p.x + 250 + ((i * 131) % (p.w - 290));
    const h = 18 + ((i * 37) % 26);
    const w = 26 + ((i * 17) % 34);
    ctx.fillStyle = 'rgba(6,10,14,0.75)';
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x + w * 0.35, baseY - h);
    ctx.lineTo(x + w, baseY - h * 0.25);
    ctx.lineTo(x + w * 0.8, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(236,228,207,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.35, baseY - h);
    ctx.lineTo(x + w, baseY - h * 0.25);
    ctx.stroke();
  }
}

function drawSurfaceStars(ctx, p, horizonY) {
  ctx.fillStyle = C.cream;
  for (let i = 0; i < 70; i++) {
    const x = p.x + ((i * 97.3 + 31) % p.w);
    const y = p.y + 24 + ((i * 43.7 + 11) % (horizonY - p.y - 40));
    ctx.globalAlpha = 0.15 + ((i * 29) % 40) / 100;
    ctx.fillRect(x, y, i % 9 === 0 ? 1.8 : 1, i % 9 === 0 ? 1.8 : 1);
  }
  ctx.globalAlpha = 1;
}

function drawMoon(ctx, x, y, r, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.6;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = C.ink;
  for (let by = -r; by < r; by += 3) ctx.fillRect(x - r, y + by, r * 2, 1);
  const shade = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r * 1.25);
  shade.addColorStop(0, 'rgba(236,228,207,0.16)');
  shade.addColorStop(0.5, 'rgba(7,10,16,0)');
  shade.addColorStop(1, 'rgba(7,10,16,0.82)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A site pylon: mast, canister, light, and a label on the ground. */
function drawPylon(ctx, game, site, groundY) {
  const p = LAYOUT.plot;
  const x = p.x + p.w * site.x;
  const h = 64;
  const resolved = site.resolved;
  const near = game.surface && Math.abs(site.x - game.surface.roverX) <= 0.1;

  ctx.strokeStyle = resolved ? C.green : near ? C.amber : C.cream;
  ctx.globalAlpha = resolved ? 0.55 : 0.9;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x, groundY - h);
  ctx.stroke();

  // Canister.
  ctx.fillStyle = resolved ? 'rgba(168,192,138,0.25)' : 'rgba(236,228,207,0.14)';
  ctx.fillRect(x - 7, groundY - h - 14, 14, 18);
  ctx.strokeStyle = resolved ? C.green : C.cream;
  ctx.globalAlpha = resolved ? 0.7 : 0.9;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 6.5, groundY - h - 13.5, 13, 17);

  // Beacon light.
  ctx.fillStyle = resolved ? C.green : C.amber;
  ctx.globalAlpha = resolved ? 0.7 : 0.6 + 0.4 * Math.abs(Math.sin(game.time * 2 + site.index));
  ctx.beginPath();
  ctx.arc(x, groundY - h - 18, 2.6, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Base and tripod legs.
  ctx.strokeStyle = C.muted;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(x, groundY - 6);
  ctx.lineTo(x - 10, groundY + 2);
  ctx.moveTo(x, groundY - 6);
  ctx.lineTo(x + 10, groundY + 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Ground label.
  text(ctx, `SITE ${site.number}`, x, groundY + 22, {
    family: FONT_MONO,
    size: 10,
    color: resolved ? C.green : near ? C.amber : C.dim,
    spacing: 1.2,
    align: 'center',
  });
  text(ctx, site.name.toUpperCase(), x, groundY + 34, {
    family: FONT_MONO,
    size: 8,
    color: resolved ? 'rgba(168,192,138,0.7)' : C.muted,
    spacing: 1,
    align: 'center',
  });
  if (resolved) {
    text(ctx, `+${site.reward}`, x, groundY - h - 26, {
      family: FONT_MONO,
      size: 10,
      color: C.green,
      spacing: 1,
      align: 'center',
    });
  }
}

/** The rover, side on: six wheels, a pressurised cab, a dish, and a headlight. */
function drawRover(ctx, game, groundY) {
  const surface = game.surface;
  const p = LAYOUT.plot;
  const x = p.x + p.w * surface.roverX;
  const y = groundY;
  const facing = surface.facing >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * 1.2, 1.2);

  // Dust.
  if (surface.dust > 0.05) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = C.dim;
      ctx.globalAlpha = surface.dust * (0.22 - i * 0.04);
      ctx.beginPath();
      ctx.arc(-22 - i * 9, -6 - i * 2, 5 + i * 2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Headlight cone.
  ctx.fillStyle = C.cream;
  ctx.globalAlpha = 0.07;
  ctx.beginPath();
  ctx.moveTo(24, -18);
  ctx.lineTo(120, -46);
  ctx.lineTo(120, 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Wheels.
  ctx.fillStyle = '#151d26';
  ctx.strokeStyle = C.dim;
  ctx.lineWidth = 1;
  for (const wx of [-15, -4, 7]) {
    ctx.beginPath();
    ctx.arc(wx, -5, 7, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // Chassis and cab.
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.moveTo(-22, -12);
  ctx.lineTo(16, -12);
  ctx.lineTo(22, -20);
  ctx.lineTo(22, -34);
  ctx.lineTo(-6, -34);
  ctx.lineTo(-16, -22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = C.cyan;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(2, -30, 12, 7);
  ctx.globalAlpha = 1;

  // Dish and mast.
  ctx.strokeStyle = C.cream;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8, -34);
  ctx.lineTo(-14, -46);
  ctx.stroke();
  ctx.fillStyle = C.cream;
  ctx.beginPath();
  ctx.ellipse(-17, -49, 7, 4, -0.5, 0, TAU);
  ctx.fill();

  // Sample rack: a canister on the back when samples have been taken.
  if (game.samples > 0) {
    ctx.fillStyle = C.green;
    ctx.fillRect(-24, -24, 6, 10);
    ctx.strokeStyle = C.ink;
    ctx.strokeRect(-24, -24, 6, 10);
  }
  ctx.restore();

  text(ctx, 'ROVER', x + 28, y + 24, {
    family: FONT_MONO,
    size: 8,
    color: C.muted,
    spacing: 1.2,
  });
}

function drawSamplePrompt(ctx, site, x, y) {
  const tag = `SPACE — SAMPLE · SITE ${site.number}`;
  setFont(ctx, { family: FONT_MONO, size: 10, spacing: 1.2 });
  const w = ctx.measureText(tag).width + 24;
  const bx = Math.max(LAYOUT.plot.x + 8, Math.min(LAYOUT.plot.x + LAYOUT.plot.w - w - 8, x - w / 2));
  ctx.fillStyle = 'rgba(7,10,16,0.9)';
  ctx.fillRect(bx, y, w, 26);
  ctx.strokeStyle = C.amber;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, y + 0.5, w - 1, 25);
  text(ctx, tag, bx + w / 2, y + 17, { family: FONT_MONO, size: 10, color: C.amber, spacing: 1.2, align: 'center' });
}

function drawSurfaceScale(ctx, p, groundY) {
  const x = p.x + 22;
  const y = p.y + p.h - 18;
  rule(ctx, x, y, x + 90, y, C.cream, 0.5);
  rule(ctx, x, y - 4, x, y + 4, C.cream, 0.5);
  rule(ctx, x + 90, y - 4, x + 90, y + 4, C.cream, 0.5);
  text(ctx, '100 M', x + 96, y + 4, { family: FONT_MONO, size: 8, color: C.muted, spacing: 1 });
  text(ctx, 'SURFACE SURVEY · DUST 0.4', x, y - 12, { family: FONT_MONO, size: 8, color: C.muted, spacing: 1 });
}
