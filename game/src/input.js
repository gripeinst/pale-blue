// Keyboard and mouse. The game is played with one hand on the plot and one on the keys: click a
// world to select it, click it again to burn, and use the letters for the verbs the plot cannot show.

import { LAYOUT } from './config.js';
import { planetPosition } from './orrery.js';
import { choiceRects } from './render.js';

export function attachInput(canvas, actions, size) {
  const toLogical = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * size.width,
      y: ((ev.clientY - rect.top) / rect.height) * size.height,
    };
  };

  const hitPlanet = (point) => {
    const game = actions.getGame();
    let best = null;
    for (const planet of game.system.planets) {
      const pos = planetPosition(planet, game.orbitTime);
      const d = Math.hypot(pos.x - point.x, pos.y - point.y);
      const reach = planet.r + 16;
      if (d <= reach && (!best || d < best.d)) best = { id: planet.id, d };
    }
    return best ? best.id : null;
  };

  const hitCard = (point) => {
    const game = actions.getGame();
    const rects = choiceRects(game);
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) return i;
    }
    return -1;
  };

  canvas.addEventListener('mousemove', (ev) => {
    const point = toLogical(ev);
    const card = hitCard(point);
    actions.hover(card);
    canvas.style.cursor = card >= 0 || hitPlanet(point) ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (ev) => {
    const game = actions.getGame();
    const point = toLogical(ev);
    const card = hitCard(point);
    if (card >= 0) {
      if (game.screen === 'encounter') actions.choice(card);
      else if (game.screen === 'refit') actions.buy(card);
      return;
    }
    if (game.screen !== 'orrery') return;
    const id = hitPlanet(point);
    if (!id) return;
    if (game.selected === id && game.currentId !== id) actions.burn();
    else actions.select(id);
  });

  window.addEventListener('keydown', (ev) => {
    const game = actions.getGame();
    const key = ev.key;
    const lower = key.toLowerCase();
    if (key === 'Tab') {
      ev.preventDefault();
      actions.selectNext();
      return;
    }
    if (key === ' ') {
      ev.preventDefault();
      if (game.screen === 'victory' || game.screen === 'loss') actions.restart();
      else if (game.screen === 'surface') actions.sample();
      else if (game.screen === 'refit') actions.undock();
      else actions.burn();
      return;
    }
    if (lower === 'arrowleft' || lower === 'a') actions.setKey('left', true);
    if (lower === 'arrowright' || lower === 'd') actions.setKey('right', true);
    if (ev.repeat) return;

    if (lower === 's') actions.scan();
    else if (lower === 'l') {
      if (game.screen === 'surface') actions.leave();
      else actions.land();
    } else if (lower === 'r') {
      if (game.screen === 'refit') actions.undock();
      else actions.refit();
    } else if (lower === 'd' && game.screen === 'orrery') actions.decode();
    else if (lower === 'e') actions.reopen();
    else if (key === '1' || key === '2' || key === '3' || key === '4') {
      const index = Number(key) - 1;
      if (game.screen === 'encounter') actions.choice(index);
      else if (game.screen === 'refit') actions.buy(index);
    } else if (key === 'Escape') {
      if (game.screen === 'surface') actions.leave();
      else if (game.screen === 'encounter') actions.closeEncounter();
      else if (game.screen === 'refit') actions.undock();
    }
  });

  window.addEventListener('keyup', (ev) => {
    const lower = ev.key.toLowerCase();
    if (lower === 'arrowleft' || lower === 'a') actions.setKey('left', false);
    if (lower === 'arrowright' || lower === 'd') actions.setKey('right', false);
  });
}
