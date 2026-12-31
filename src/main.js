import { arrangedFromHash, arrangedToHash, cleanArranged } from './arranged.js';
import { clock } from './clock.js';
import { TIME_LIMIT, applyFix, look, movesOf, ordersLost, replay, shareText, timeNow } from './game.js';
import { makeInstallable } from './install.js';
import { createArranged, createIncident, incidentOfNight, seedOfUnsolved } from './incident.js';
import {
  dateKey, loadMoves, loadNights, loadSolved, recordNight, recordSolved, saveMoves, streakOf,
} from './record.js';
import { openStorage } from './storage.js';
import { renderArrange } from './ui/arrange.js';
import { renderCasebook } from './ui/casebook.js';
import { make } from './ui/dom.js';
import { renderInspector } from './ui/inspector.js';
import { renderClock } from './ui/led.js';
import { renderMap } from './ui/map.js';
import { renderReport } from './ui/report.js';

/** Where to send friends, also from a copy of the page saved to disk. */
const WEBSITE = 'https://dhritidipta.github.io/teen-baje/';
const NIGHT_IN_LINK = /^#night=(\d{1,9})$/;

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
  const incident = incidentOfNight(today);
  const label = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  // The fault is part of the key, because a new version of the game can deal another one.
  start(incident, { isTonight: true, label, key: `${dateKey(today)}/${incident.faultId}`, link: WEBSITE });
}

/** Any night can be had again by its number, which is how friends play the same one. */
function startNumbered(seed) {
  const incident = createIncident(seed);
  start(incident, { isTonight: false, label: `extra night ${seed}`, key: `${seed}/${incident.faultId}`, link: `${WEBSITE}#night=${seed}` });
}

/** A night that somebody chose for whoever opens the link. */
function startArranged(arranged) {
  const hash = arrangedToHash(arranged);
  start(createArranged(arranged), { isTonight: false, arranged, label: `a night arranged by ${arranged.from}`, key: hash, link: WEBSITE + hash });
}

/** The night in the address, or else tonight. */
function startFromLink() {
  const arranged = arrangedFromHash(window.location.hash);
  if (arranged) {
    startArranged(arranged);
    return;
  }
  const [, seed] = NIGHT_IN_LINK.exec(window.location.hash) ?? [];
  if (seed) startNumbered(Number(seed));
  else startTonight();
}

/** A phone can keep the page open for days, so look at the date again on coming back. */
function comeBack() {
  const isBusy = game.history.length > 0 && !game.outcome;
  if (!document.hidden && !isBusy && dateKey(new Date()) !== dateKey(today)) {
    if (night.isTonight) startTonight();
    else if (!night.arranged) goTo('');
  }
}

/** Puts a night in the address, which also starts it. */
function goTo(hash) {
  window.location.hash = hash;
  // The buttons are at the end of the report, and the new night begins at the top.
  window.scrollTo(0, 0);
}

function startExtra() {
  const solved = loadSolved(storage).add(game.incident.faultId);
  goTo(`night=${seedOfUnsolved(solved, Math.random)}`);
}

const slotOf = ({ isTonight }) => (isTonight ? 'tonight' : 'extra');

function start(incident, chosenNight) {
  night = chosenNight;
  game = replay(incident, loadMoves(storage, slotOf(night), night.key));
  const last = game.history.at(-1);
  selected = game.outcome ? incident.root : last?.service ?? incident.alerting;
  notice = last?.result ?? '';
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
  saveMoves(storage, slotOf(night), night.key, movesOf(game));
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

/** Copies text and says so on the button, or shows the text where the clipboard is out of reach. */
async function copyFrom(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.replaceWith(make('p', { className: 'result', text }));
  }
}

const share = (event) => copyFrom(event.currentTarget, shareText(game, night.label, night.link));

/** The link to a night as it was filled in. The seed is new each time, so the small things differ. */
function linkTo(filledIn) {
  return arrangedToHash(cleanArranged({ ...filledIn, seed: Math.floor(Math.random() * 1e9) }));
}

const isTonightOpen = () => !night.isTonight && !(dateKey(new Date()) in loadNights(storage));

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
    $('panel').replaceChildren(...renderReport(game, {
      onAgain: startExtra, onShare: share, onTonight: isTonightOpen() ? () => goTo('') : null,
      arranged: night.arranged, standing: standing(),
    }));
  } else {
    $('panel').replaceChildren(
      ...(notice ? [make('p', { className: 'notice', text: notice })] : []),
      ...renderInspector(game, selected, { onLook: lookAt, onFix: tryFix }),
    );
  }
  $('casebook').replaceChildren(...renderCasebook(loadSolved(storage), loadNights(storage), today));
  $('status').textContent = `${clock(timeNow(game))}. ${notice}`;
}

$('arrange').replaceChildren(...renderArrange({
  onCopy: (filledIn, button) => copyFrom(button, WEBSITE + linkTo(filledIn)),
  onTry: (filledIn) => goTo(linkTo(filledIn).slice(1)),
}));
document.addEventListener('visibilitychange', comeBack);
window.addEventListener('hashchange', startFromLink);
startFromLink();
makeInstallable();
