import { clock } from '../clock.js';
import { METRICS, isWorrying } from '../metrics.js';
import { draw, make } from './dom.js';

const WIDTH = 280;
const HEIGHT = 64;

function amount(metric, value) {
  const { unit } = METRICS[metric];
  const digits = value < 10 && unit === '%' ? 1 : 0;
  return `${value.toLocaleString('en-IN', { maximumFractionDigits: digits })}${unit}`;
}

/** One metric over the last hour, with its value now and a readout under the pointer. */
export function renderChart(metric, points) {
  const { label, limit, floor, base, most, scale = 0 } = METRICS[metric];
  const highest = Math.max(...points.map((point) => point.value));
  // Percentages use the full scale only when they are near it, so small wobbles stay small.
  const top = Math.max(highest * 1.15, base * 2, scale, highest > (most ?? Infinity) / 2 ? most : 0);
  const ceiling = most ? Math.min(top, most) : top;
  const x = (i) => (i / (points.length - 1)) * WIDTH;
  const y = (value) => HEIGHT - (value / ceiling) * (HEIGHT - 4) - 1;
  const last = points.at(-1);
  const line = points.map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join('');

  const cursor = draw('line', { y1: 0, y2: HEIGHT, class: 'cursor', visibility: 'hidden' });
  const mark = limit ?? floor;
  const plot = draw('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', role: 'img' },
    ...(mark && mark < ceiling ? [draw('line', { x1: 0, x2: WIDTH, y1: y(mark), y2: y(mark), class: 'limit' })] : []),
    draw('path', { d: line, class: 'line' }), cursor);
  plot.setAttribute('aria-label', `${label}: ${amount(metric, points[0].value)} an hour ago, ${amount(metric, highest)} at most, ${amount(metric, last.value)} now`);

  const isBad = isWorrying(metric, last.value);
  const value = make('b', { text: amount(metric, last.value), className: isBad ? 'bad' : '' });
  const moment = make('span', { text: isBad ? 'now, not normal' : 'now' });
  const figure = make('figure', { className: 'chart' },
    make('figcaption', {}, make('span', { text: label }), make('span', { className: 'reading' }, value, ' ', moment)),
    plot,
    make('div', { className: 'axis' }, make('span', { text: clock(points[0].minute) }), make('span', { text: clock(last.minute) })));

  plot.addEventListener('pointermove', (event) => {
    const bounds = plot.getBoundingClientRect();
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((event.clientX - bounds.left) / bounds.width) * (points.length - 1))));
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    cursor.setAttribute('visibility', 'visible');
    value.textContent = amount(metric, points[i].value);
    moment.textContent = `at ${clock(points[i].minute)}`;
  });
  plot.addEventListener('pointerleave', () => {
    cursor.setAttribute('visibility', 'hidden');
    value.textContent = amount(metric, last.value);
    moment.textContent = isBad ? 'now, not normal' : 'now';
  });
  return figure;
}
