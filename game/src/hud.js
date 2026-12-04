// The frame's furniture: type, rules, grids, the header, the resource strip and the footer. Every
// scene in the game is drawn inside this same sheet, so the chrome is what makes the four screenshots
// look like one instrument panel rather than four different games.

import { WIDTH, HEIGHT, PALETTE as C, LAYOUT, FONT_UI, FONT_MONO, RULES } from './config.js';
import { currentOrder, shipStatus } from './log.js';

/** Set the canvas font, with the letterspacing the labels need and body copy does not. */
export function setFont(ctx, { size = 14, family = FONT_UI, weight = 400, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${family}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
}

/** One line of text. The workhorse: everything else here is built on it. */
export function text(ctx, str, x, y, opts = {}) {
  const { color = C.cream, align = 'left', baseline = 'alphabetic', alpha = 1 } = opts;
  setFont(ctx, opts);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = color;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.fillText(str, x, y);
  ctx.globalAlpha = prev;
}

/** A small uppercase instrument label: mono, wide, dim. */
export function label(ctx, str, x, y, opts = {}) {
  text(ctx, str, x, y, {
    family: FONT_MONO,
    size: 10,
    color: C.muted,
    spacing: 1.8,
    ...opts,
  });
}

/** Break a string into lines that fit `maxWidth` under the current font. */
export function wrapText(ctx, str, maxWidth) {
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A wrapped paragraph; returns the y after the last line so callers can stack blocks. */
export function paragraph(ctx, str, x, y, maxWidth, opts = {}) {
  const { size = 14, color = C.cream, lineHeight = size * 1.42, family = FONT_UI, weight = 400, spacing = 0 } = opts;
  setFont(ctx, { size, family, weight, spacing });
  const lines = wrapText(ctx, str, maxWidth);
  lines.forEach((line, i) => {
    text(ctx, line, x, y + i * lineHeight, { size, color, family, weight, spacing });
  });
  return y + lines.length * lineHeight;
}

/** A hairline. Everything is 1px except deliberate accents. */
export function rule(ctx, x1, y1, x2, y2, color = C.line, alpha = 1, width = 1) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.globalAlpha = prev;
}

/** A filled panel with a 1px edge, the base of every box on the sheet. */
export function panel(ctx, rect, { fill = C.panel, edge = C.line, alpha = 1 } = {}) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.globalAlpha = alpha;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalAlpha = 1;
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  }
}

/** Four L-shaped corner marks: the registration ticks of a plotted chart. */
export function cornerTicks(ctx, rect, len = 10, color = C.cyan, alpha = 0.45) {
  const { x, y, w, h } = rect;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const corners = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * len);
    ctx.stroke();
  }
  ctx.globalAlpha = prev;
}

/** The plot's own graph paper, at the alpha that reads as texture and not as a table. */
export function grid(ctx, rect, step = 32, color = C.cream, alpha = 0.035) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = rect.x + step; x < rect.x + rect.w; x += step) {
    ctx.moveTo(x + 0.5, rect.y);
    ctx.lineTo(x + 0.5, rect.y + rect.h);
  }
  for (let y = rect.y + step; y < rect.y + rect.h; y += step) {
    ctx.moveTo(rect.x, y + 0.5);
    ctx.lineTo(rect.x + rect.w, y + 0.5);
  }
  ctx.stroke();
  ctx.globalAlpha = prev;
}

/** Horizontal scanlines across the whole sheet. Cheap, and it settles the vector art into a screen. */
export function scanlines(ctx, rect, alpha = 0.02, step = 3) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.fillStyle = C.ink;
  for (let y = rect.y; y < rect.y + rect.h; y += step) ctx.fillRect(rect.x, y, rect.w, 1);
  ctx.globalAlpha = prev;
}

/** A measured bar: track plus fill, used under fuel and O2. */
export function bar(ctx, x, y, w, h, pct, color, { track = '#161d29' } = {}) {
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);
  const fillW = Math.max(0, Math.min(1, pct)) * w;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, fillW, h);
  // A tick every 10% keeps the bar readable as an instrument rather than a progress bar.
  ctx.fillStyle = 'rgba(7,10,16,0.55)';
  for (let i = 1; i < 10; i++) ctx.fillRect(x + (w * i) / 10, y, 1, h);
}

/** A signal tick: filled when the fragment is aboard, an empty frame when it is still out there. */
export function tickBox(ctx, x, y, size, filled, color = C.amber) {
  ctx.lineWidth = 1;
  ctx.strokeStyle = filled ? color : C.muted;
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  if (filled) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
  }
}

/** A key cap for the prompt lines and the choice card. */
export function keyCap(ctx, x, y, glyph, { w = 20, h = 20, color = C.cream, edge = C.line, size = 11 } = {}) {
  ctx.fillStyle = '#141b26';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, glyph, x + w / 2, y + h / 2 + 1, { family: FONT_MONO, size, color, align: 'center', baseline: 'middle' });
}

/** A small outlined chip of text, for status words such as SCANNED or PENDING. */
export function chip(ctx, str, x, y, { color = C.green, size = 9, padX = 6, h = 16 } = {}) {
  setFont(ctx, { family: FONT_MONO, size, spacing: 1.2 });
  const w = ctx.measureText(str).width + padX * 2;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.globalAlpha = 1;
  text(ctx, str, x + padX, y + h / 2 + 1, { family: FONT_MONO, size, color, spacing: 1.2, baseline: 'middle' });
  return w;
}

/** A rotated warning stamp: the one place red is allowed to shout. */
export function stamp(ctx, str, x, y, { angle = -0.09, color = C.red, size = 12 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  setFont(ctx, { family: FONT_MONO, size, weight: 700, spacing: 3 });
  const w = ctx.measureText(str).width + 22;
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -14, w, 28);
  ctx.globalAlpha = 1;
  text(ctx, str, 0, 1, { family: FONT_MONO, size, weight: 700, spacing: 3, color, align: 'center', baseline: 'middle' });
  ctx.restore();
}

/** The sheet's base: ink, grid, scanlines and a soft vignette that keeps the eye inside the frame. */
export function drawBackdrop(ctx) {
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  grid(ctx, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, 32, C.cream, 0.028);
  const g = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 240, WIDTH / 2, HEIGHT / 2, 760);
  g.addColorStop(0, 'rgba(7,10,16,0)');
  g.addColorStop(1, 'rgba(4,6,10,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  scanlines(ctx, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, 0.02, 3);
}

/** Header: the ship's name, the current order, and the beacon count on the right. */
export function drawHeader(ctx, game) {
  const order = currentOrder(game);
  text(ctx, 'PALE BLUE', 24, 42, { size: 24, weight: 500, spacing: 4, color: C.cream });
  label(ctx, 'HESPER SURVEY · DEEP RANGE', 25, 62, { color: C.amberDim, spacing: 1.6 });

  text(ctx, `${order.code} — ${order.title}`, WIDTH / 2, 44, {
    family: FONT_MONO,
    size: 12,
    color: C.amber,
    spacing: 1.4,
    align: 'center',
  });

  label(ctx, 'SIGNAL', 1092, 24, { color: C.muted });
  const startX = 1092;
  for (let i = 0; i < RULES.fragmentTotal; i++) {
    tickBox(ctx, startX + i * 24, 32, 16, i < game.fragments, C.amber);
  }
  text(ctx, `${game.fragments}/${RULES.fragmentTotal}`, 1256, 46, {
    family: FONT_MONO,
    size: 22,
    color: C.cream,
    align: 'right',
  });

  rule(ctx, 24, 86.5, 1256, 86.5, C.line);
  rule(ctx, 24, 86.5, 24, 86.5, C.line);
}

/** The resource strip: four cells, four numbers big enough to read at a glance, two measured bars. */
export function drawResourceStrip(ctx, game) {
  const s = LAYOUT.strip;
  panel(ctx, { x: s.x, y: s.y, w: s.w, h: s.h }, { fill: '#080c13', edge: C.line });
  const cells = [
    { x: 24, w: 316, key: 'FUEL', value: Math.round(game.fuel), unit: '%', color: game.fuel < 15 ? C.red : C.amber, pct: game.fuel / 100 },
    { x: 340, w: 320, key: 'O2', value: Math.round(game.o2), unit: '%', color: game.o2 < 20 ? C.red : C.cyan, pct: game.o2 / 100 },
    { x: 660, w: 220, key: 'DAY', value: game.day, unit: '', color: C.cream },
    { x: 880, w: 376, key: 'SAMPLES', value: game.samples, unit: '', color: game.samples > 0 ? C.green : C.cream },
  ];
  for (let i = 1; i < cells.length; i++) rule(ctx, cells[i].x, s.y, cells[i].x, s.y + s.h, C.line, 0.9);

  for (const cell of cells) {
    label(ctx, cell.key, cell.x + 16, s.y + 26, { color: C.muted });
    text(ctx, String(cell.value), cell.x + 16, s.y + 74, {
      family: FONT_MONO,
      size: 40,
      color: cell.color,
      weight: 400,
    });
    if (cell.unit) {
      setFont(ctx, { family: FONT_MONO, size: 40 });
      const w = ctx.measureText(String(cell.value)).width;
      text(ctx, cell.unit, cell.x + 20 + w, s.y + 74, { family: FONT_MONO, size: 16, color: C.dim });
    }
    if (cell.pct !== undefined) bar(ctx, cell.x + 16, s.y + 84, cell.w - 32, 5, cell.pct, cell.color);
  }

  // The right of the strip carries where the ship is and what it is doing: the map's caption.
  text(ctx, shipStatus(game), 1248, s.y + 26, {
    family: FONT_MONO,
    size: 10,
    color: C.dim,
    spacing: 1.2,
    align: 'right',
  });
  const route = game.transit
    ? `COURSE → ${game.planetName(game.transit.toId)}`
    : game.currentId && game.selected && game.selected !== game.currentId
      ? `COURSE → ${game.planetName(game.selected)}`
      : 'COURSE — NONE PLOTTED';
  text(ctx, route, 1248, s.y + 84, {
    family: FONT_MONO,
    size: 10,
    color: game.selected && game.selected !== game.currentId ? C.amberDim : C.muted,
    spacing: 1.2,
    align: 'right',
  });
}

/** Footer: the hint line, and the mission clock on the right. */
export function drawFooter(ctx, game) {
  const hint = game.hint ?? 'CLICK A WORLD · SPACE BURN';
  text(ctx, hint, WIDTH / 2, 716, { family: FONT_MONO, size: 10, color: C.muted, spacing: 1.4, align: 'center' });
  text(ctx, 'MERIDIAN · DEEP SURVEY 07', 24, 716, { family: FONT_MONO, size: 10, color: C.muted, spacing: 1.2 });
  const clock = `T+ ${String(Math.floor(game.day / 30)).padStart(2, '0')}:${String(game.day % 30).padStart(2, '0')}`;
  text(ctx, clock, 1256, 716, { family: FONT_MONO, size: 10, color: C.muted, spacing: 1.2, align: 'right' });
}

/** The plot's frame and its caption line: drawn under every scene that uses the left sheet. */
export function drawPlotFrame(ctx, caption, right) {
  const p = LAYOUT.plot;
  panel(ctx, p, { fill: C.ink2, edge: C.line });
  cornerTicks(ctx, p, 12, C.cyan, 0.5);
  drawPlotCaption(ctx, caption, right);
}

/** The caption and the frame edge are drawn again over a scene's own fill, so neither is buried. */
export function drawPlotCaption(ctx, caption, right) {
  const p = LAYOUT.plot;
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
  cornerTicks(ctx, p, 12, C.cyan, 0.5);
  if (caption) label(ctx, caption, p.x + 14, p.y + 20, { color: C.muted, size: 9 });
  if (right) label(ctx, right, p.x + p.w - 14, p.y + 20, { color: C.muted, size: 9, align: 'right' });
}
