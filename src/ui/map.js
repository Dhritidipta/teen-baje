import { healthOf } from '../game.js';
import { KIND_NAMES, SERVICES } from '../system.js';
import { draw, make } from './dom.js';

const HEALTH = {
  unknown: { sign: '?', words: 'not checked yet' },
  fine: { sign: '✓', words: 'looks fine' },
  bad: { sign: '!', words: 'in trouble' },
};

/** The services as buttons, joined by lines from each one to what it needs. */
export function renderMap(game, selected, onSelect) {
  const lines = draw('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  for (const [name, { x, y, needs }] of Object.entries(SERVICES)) {
    for (const need of needs) {
      const target = SERVICES[need];
      const isKnownBad = healthOf(game, name) === 'bad' && healthOf(game, need) === 'bad';
      const isNear = selected === name || selected === need;
      lines.append(draw('path', {
        d: `M${x} ${y}C${x} ${(y + target.y) / 2} ${target.x} ${(y + target.y) / 2} ${target.x} ${target.y}`,
        class: isKnownBad ? 'bad' : isNear ? 'near' : '',
      }));
    }
  }
  const nodes = Object.entries(SERVICES).map(([name, { x, y, kind }]) => {
    const { sign, words } = HEALTH[healthOf(game, name)];
    const isPaging = name === game.incident.alerting;
    const button = make('button', { type: 'button', className: `node ${kind} ${healthOf(game, name)}` },
      make('span', { className: 'sign', text: sign, ariaHidden: 'true' }), make('span', { text: name }));
    button.dataset.service = name;
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.setAttribute('aria-pressed', String(name === selected));
    button.title = `${KIND_NAMES[kind]}, ${words}`;
    if (isPaging) button.append(make('span', { className: 'paging', text: 'paged you' }));
    button.addEventListener('click', () => onSelect(name));
    return button;
  });
  return [lines, ...nodes];
}
