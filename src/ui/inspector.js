import { clock } from '../clock.js';
import { FIX_MINUTES, LOOKS, fixesFor, timeNow } from '../game.js';
import { METRICS_OF_KIND, series } from '../metrics.js';
import { KIND_NAMES, SERVICES } from '../system.js';
import { renderChart } from './chart.js';
import { make } from './dom.js';

const minutes = (count) => `${count} min`;

/** Everything about the selected service: what it is, what you have looked at, and what you can do. */
export function renderInspector(game, service, { onLook, onFix }) {
  const { kind, about, needs } = SERVICES[service];
  const seen = game.seen[service] ?? [];
  const buttons = Object.entries(LOOKS)
    .filter(([id]) => !seen.includes(id))
    .map(([id, { label, minutes: cost }]) => {
      const button = make('button', { type: 'button', text: `${label}, ` }, make('span', { className: 'price', text: minutes(cost) }));
      button.dataset.look = id;
      button.disabled = Boolean(game.outcome);
      button.addEventListener('click', () => onLook(id));
      return button;
    });
  const views = { metrics: metricsView, changes: changesView, logs: logsView };
  return [
    make('h2', { text: service, id: 'inspector-title', tabIndex: -1 }),
    make('p', { className: 'about', text: `${KIND_NAMES[kind]}. ${about}${needs.length ? ` Needs ${needs.join(', ')}.` : ''}` }),
    ...(buttons.length ? [make('div', { className: 'looks' }, make('span', { text: 'Look at' }), ...buttons)] : []),
    ...Object.keys(LOOKS).filter((id) => seen.includes(id)).map((id) => views[id](game, service)),
    ...(game.outcome ? [] : [fixForm(service, onFix)]),
  ];
}

function metricsView(game, service) {
  const fixed = game.history.find((entry) => entry.isRight);
  return make('section', {},
    make('h3', { text: 'Metrics, last hour' }),
    make('div', { className: 'charts' }, ...METRICS_OF_KIND[SERVICES[service].kind]
      .map((metric) => renderChart(metric, series(game.incident, service, metric, timeNow(game), fixed?.at)))));
}

function changesView(game, service) {
  const changes = game.incident.changes[service];
  return make('section', {},
    make('h3', { text: 'Changes, last 24 hours' }),
    changes.length
      ? make('ul', { className: 'changes' }, ...changes.map(({ at, who, what }) => make('li', {},
        make('time', { text: clock(at) }), make('span', { text: `${what}, by ${who}` }))))
      : make('p', { text: 'Nobody has changed anything here.' }));
}

function logsView(game, service) {
  const log = make('ol', { className: 'log', tabIndex: 0 }, ...game.incident.logs[service].map(({ at, level, text }) => make('li', { className: level },
    make('time', { text: clock(Math.floor(at)) }), make('b', { text: level }), make('span', { text }))));
  log.setAttribute('aria-label', `Log of ${service}`);
  return make('section', {}, make('h3', { text: 'Logs, up to the page' }), log);
}

function fixForm(service, onFix) {
  const select = make('select', { id: 'fix' }, ...fixesFor(service).map(({ id, label }) => make('option', { value: id, text: label })));
  const form = make('form', { className: 'fix' },
    make('label', { text: 'Think it is this one?', htmlFor: 'fix' }),
    make('div', {}, select,
      make('button', { type: 'submit', className: 'primary', text: 'Do it, ' }, make('span', { className: 'price', text: minutes(FIX_MINUTES) }))));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onFix(select.value);
  });
  return form;
}
