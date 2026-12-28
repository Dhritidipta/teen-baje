import { clock } from './clock.js';
import { TIME_LIMIT, applyFix, look, ordersLost, shareText, startGame, timeNow } from './game.js';
import { FAULTS } from './faults.js';
import { createIncident, incidentOfNight } from './incident.js';
import { dateKey, loadNights, loadSolved, recordNight, recordSolved, streakOf } from './record.js';
import { openStorage } from './storage.js';
import { renderCasebook } from './ui/casebook.js';
import { make } from './ui/dom.js';
import { renderInspector } from './ui/inspector.js';
import { renderClock } from './ui/led.js';
import { renderMap } from './ui/map.js';
import { renderReport } from './ui/report.js';

const $ = (id) => document.getElementById(id);

const storage = openStorage();
let today = new Date();
let night = null;
let game = null;
let selected = null;
let notice = '';

const ALERTS = {
  gateway: 'The app is failing for customers.',
  notify: 'Delivery texts have stopped going out.',
};

/** The date decides, so everyone who plays tonight gets the same incident. */
function startTonight() {
  today = new Date();
  const label = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  start(incidentOfNight(today), { isTonight: true, label });
}

/** A phone can keep the page open for days, so look at the date again on coming back. */
function comeBack() {
  const isBusy = game.history.length > 0 && !game.outcome;
  if (!document.hidden && !isBusy && dateKey(new Date()) !== dateKey(today)) startTonight();
}

function startExtra() {
  const seed = Math.floor(Math.random() * 1e9);
  const solved = loadSolved(storage);
  const unsolved = Object.keys(FAULTS).filter((id) => !solved.has(id) && id !== game.incident.faultId);
  start(createIncident(seed, unsolved[seed % unsolved.length]), { isTonight: false, label: `extra night ${seed}` });
  // The button is at the end of the report, and the new night begins at the top.
  window.scrollTo(0, 0);
}

function start(incident, chosenNight) {
  night = chosenNight;
  game = startGame(incident);
  selected = game.incident.alerting;
  notice = '';
  render();
}

function select(service) {
  selected = service;
  notice = '';
  render();
  document.querySelector(`[data-service="${service}"]`).focus();
  // On a phone the details are below the map, so bring them into view.
  if (matchMedia('(max-width: 62rem)').matches) $('panel').scrollIntoView({ block: 'nearest' });
}

function lookAt(kind) {
  game = look(game, selected, kind);
  afterMove();
  if (!game.outcome) $('inspector-title').focus({ preventScroll: true });
}

function tryFix(fixId) {
  game = applyFix(game, selected, fixId);
  notice = game.history.at(-1).result ?? '';
  afterMove();
}

function afterMove() {
  if (game.outcome && night.isTonight) recordNight(storage, dateKey(today), game.outcome === 'fixed' ? game.elapsed : null);
  if (game.outcome === 'fixed') recordSolved(storage, game.incident.faultId);
  if (game.outcome) selected = game.incident.root;
  render();
  if (game.outcome) {
    $('report-title').focus({ preventScroll: true });
    $('panel').scrollIntoView({ block: 'nearest' });
  }
}

function standing() {
  const nights = loadNights(storage);
  const times = Object.values(nights).filter(Number.isFinite);
  if (!times.length) return 'A new incident arrives every night.';
  const streak = streakOf(nights, today);
  return `Your best night: ${Math.min(...times)} minutes. ${streak > 1 ? `${streak} nights fixed in a row. ` : ''}A new incident arrives every night.`;
}

async function share(event) {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(shareText(game, night.label));
    button.textContent = 'Copied';
  } catch {
    button.replaceWith(make('p', { text: shareText(game, night.label) }));
  }
}

function render() {
  const { alerting } = game.incident;
  $('clock').replaceChildren(renderClock(clock(timeNow(game))));
  $('alert').textContent = game.outcome === 'fixed' ? 'All services are healthy again.'
    : game.outcome ? 'The whole team is on a call.'
      : ALERTS[alerting] ?? `${alerting} is failing.`;
  $('lost').textContent = ordersLost(game).toLocaleString('en-IN');
  $('left').textContent = `${TIME_LIMIT - game.elapsed} min`;
  $('map').replaceChildren(...renderMap(game, selected, select));
  $('chat').replaceChildren(...game.chat.map(({ who, text }) => make('li', {}, make('b', { text: who }), text)));

  if (game.outcome) {
    $('panel').replaceChildren(...renderReport(game, { onAgain: startExtra, onShare: share, standing: standing() }));
  } else {
    $('panel').replaceChildren(
      ...(notice ? [make('p', { className: 'notice', text: notice })] : []),
      ...renderInspector(game, selected, { onLook: lookAt, onFix: tryFix }),
    );
  }
  $('casebook').replaceChildren(...renderCasebook(loadSolved(storage)));
  $('status').textContent = `${clock(timeNow(game))}. ${notice}`;
}

document.addEventListener('visibilitychange', comeBack);
startTonight();
