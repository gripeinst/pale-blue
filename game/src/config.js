// Every number the plot is drawn from. The frame is a fixed 1280x720 logical sheet, scaled to
// whatever window holds it, so a screenshot at 1280x720 is exactly one sheet with no letterboxing.

export const WIDTH = 1280;
export const HEIGHT = 720;

// Mission-control ink, not neon space. One red accent for warnings only.
export const PALETTE = {
  ink: '#070a10',
  ink2: '#0d121b',
  panel: '#0b1018',
  line: '#27303e',
  cream: '#ece4cf',
  dim: '#9a9484',
  muted: '#626975',
  amber: '#e8a94b',
  amberDim: '#8a6a35',
  cyan: '#78d7d2',
  red: '#d9534f',
  green: '#a8c08a',
};

// Surface colours: each world is a place you can recognise from its own palette.
export const SURFACE = {
  cinder: '#b06a4a',
  thalassa: '#4f8f9e',
  morrow: '#8a7f6a',
  ossuary: '#9fc7c9',
  halcyon: '#c9a06a',
  'pale-blue': '#cfe0d8',
};

export const FONT_UI = 'system-ui, "Segoe UI", sans-serif';
export const FONT_MONO = '"Cascadia Mono", Consolas, monospace';

// The plot is 62% of the sheet, the log panel 38%. Nothing overlaps; everything below is absolute.
export const LAYOUT = {
  margin: 24,
  header: { x: 24, y: 0, w: 1232, h: 86 },
  plot: { x: 24, y: 98, w: 768, h: 498 },
  panel: { x: 812, y: 98, w: 444, h: 498 },
  dividerY: 600,
  strip: { x: 24, y: 604, w: 1232, h: 100 },
  footerY: 714,
};

// The star sits at the centre of the plot, which is where the orbits are measured from.
export const STAR = {
  x: LAYOUT.plot.x + LAYOUT.plot.w / 2,
  y: LAYOUT.plot.y + LAYOUT.plot.h / 2,
  name: 'HESPER',
  kind: 'G2V',
};

// Gameplay tuning, all in one place so the feel can be adjusted without hunting through the code.
export const RULES = {
  fuelStart: 100,
  o2Start: 100,
  scanDays: 1,
  scanO2: 1,
  landDays: 1,
  landO2: 3,
  siteDays: 1,
  siteSamplesMin: 2,
  siteSamplesMax: 3,
  hazardO2: 5,
  encounterDays: 1,
  encounterFuel: 12,
  encounterSamples: 1,
  encounterSalvageSamples: 2,
  encounterSalvageO2: 4,
  emergencyO2: 8,
  fragmentTotal: 5,
  // ΔV cost of a burn is the plotted distance over 16 px, never below 3 and never above 26.
  fuelPerPixel: 1 / 16,
  fuelMin: 3,
  fuelMax: 26,
  daysPerPixel: 1 / 80,
  daysMin: 1,
  daysMax: 5,
  ionTugDiscount: 0.75,
  // Refit prices in samples. Fuel and O2 are repeatable; the two modules are one-off.
  refit: [
    { id: 'fuelCell', name: 'AUX FUEL CELL', effect: '+30 FUEL', cost: 3, repeat: true },
    { id: 'o2Scrubber', name: 'O2 SCRUBBER', effect: '+25 O2', cost: 3, repeat: true },
    { id: 'deepScanner', name: 'DEEP SCANNER', effect: 'SCANS LIST SITES + ECHOES', cost: 4, repeat: false },
    { id: 'ionTug', name: 'ION TUG', effect: '−25% FUEL PER BURN', cost: 5, repeat: false },
  ],
};

export const HINTS = {
  orrery: 'CLICK A WORLD · TAB CYCLE · SPACE BURN · S SCAN · L LAND · R REFIT · D DECODE',
  surface: 'A / D DRIVE THE ROVER · SPACE SAMPLE · L RETURN TO ORBIT',
  encounter: '1 DOCK · 2 SALVAGE · 3 LEAVE · E REOPEN LATER',
  refit: '1–4 BUY WITH SAMPLES · R UNDOCK',
  victory: 'SPACE — NEW SURVEY',
  loss: 'SPACE — NEW SURVEY',
};
