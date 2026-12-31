import { FIXES } from './faults.js';
import { PAGED_AT } from './incident.js';
import { METRICS_OF_KIND, isWorrying, measure } from './metrics.js';
import { SERVICES } from './system.js';

// The rules. Every function takes a game and returns a new one.

/** What each way of looking costs, in minutes. */
export const LOOKS = {
  metrics: { label: 'Metrics', minutes: 1, sign: '📈' },
  changes: { label: 'Changes', minutes: 1, sign: '📝' },
  logs: { label: 'Logs', minutes: 2, sign: '📜' },
};
export const FIX_MINUTES = 5;
export const TIME_LIMIT = 60;
const ORDERS_PER_MINUTE = 23;

const HINTS = [
  { after: 18, text: () => 'Awake too, sorry. My rule: follow the red downwards. The sick one with only healthy things below it did it. Mostly.' },
  { after: 34, text: ({ root }) => `I keep looking at ${root}. What do its logs say?` },
];

export function startGame(incident) {
  return {
    incident,
    elapsed: 0,
    seen: {},
    history: [],
    chat: incident.chat,
    hintsGiven: 0,
    outcome: null,
  };
}

export const timeNow = (game) => PAGED_AT + game.elapsed;
export const ordersLost = (game) => Math.round(game.elapsed * ORDERS_PER_MINUTE);
export const fixesFor = (service) => Object.entries(FIXES)
  .filter(([, fix]) => fix.kinds.includes(SERVICES[service].kind))
  .map(([id, fix]) => ({ id, label: fix.label }));

function spend(game, minutes) {
  const elapsed = Math.min(TIME_LIMIT, game.elapsed + minutes);
  const due = HINTS.slice(game.hintsGiven).filter((hint) => elapsed >= hint.after);
  const next = {
    ...game,
    elapsed,
    hintsGiven: game.hintsGiven + due.length,
    chat: [...game.chat, ...due.map((hint) => ({ who: 'Tuli', text: hint.text(game.incident) }))],
  };
  return elapsed >= TIME_LIMIT ? { ...next, outcome: 'escalated' } : next;
}

/** Opens metrics, changes or logs of a service. Looking again is free. */
export function look(game, service, kind) {
  if (game.outcome || game.seen[service]?.includes(kind)) return game;
  const at = timeNow(game);
  const next = spend(game, LOOKS[kind].minutes);
  return {
    ...next,
    seen: { ...game.seen, [service]: [...(game.seen[service] ?? []), kind] },
    history: [...game.history, { at, type: 'look', service, kind }],
  };
}

/** Tries a fix. The right one ends the game; a wrong one says something about why. */
export function applyFix(game, service, fixId) {
  if (game.outcome) return game;
  const { root, victim, fault } = game.incident;
  const at = timeNow(game);
  const isRight = service === root && fault.fixes.includes(fixId);
  const entry = { at, type: 'fix', service, fixId, isRight };
  const next = spend(game, FIX_MINUTES);
  if (isRight) return { ...next, outcome: 'fixed', history: [...game.history, entry] };
  let result = `${service} is no different. That was not it.`;
  if (service === root) result = `${service} got better for a moment, then went bad again. Right place, wrong fix.`;
  else if (service === victim) result = `${service} was calm for a minute, then filled up again. Something else is doing this to it.`;
  return { ...next, history: [...game.history, { ...entry, result }] };
}

/** How a service looks on its own charts: 'fine' or 'bad'. Known only once metrics are seen. */
export function healthOf(game, service) {
  if (!game.seen[service]?.includes('metrics')) return 'unknown';
  if (game.outcome === 'fixed') return 'fine';
  const now = timeNow(game);
  const isBad = METRICS_OF_KIND[SERVICES[service].kind]
    .some((metric) => isWorrying(metric, measure(game.incident, service, metric, now)));
  return isBad ? 'bad' : 'fine';
}

const VERDICTS = [
  { within: 10, title: 'You barely woke up', text: 'By morning you will wonder if you dreamt it.' },
  { within: 17, title: 'Clean work', text: 'The kettle had not even boiled.' },
  { within: 28, title: 'Solid shift', text: 'Fixed before anyone important noticed.' },
  { within: 44, title: 'You got there', text: 'The sky is still dark. Just about.' },
  { within: Infinity, title: 'Fixed, eventually', text: 'Take the morning off. Nobody will argue.' },
];

export function verdictOf(game) {
  if (game.outcome === 'escalated') {
    return { title: 'Your manager is awake now', text: 'An hour went by, so the whole team was called in. It happens to everyone once.' };
  }
  return VERDICTS.find((verdict) => game.elapsed <= verdict.within);
}

/** The moves of a game, small enough to store. */
export const movesOf = (game) => game.history
  .map(({ type, service, kind, fixId }) => [type, service, type === 'look' ? kind : fixId]);

/** Plays moves again from the start. Anything that isn't a possible move is skipped. */
export function replay(incident, moves) {
  return moves.reduce((game, move) => {
    const [type, service, choice] = Array.isArray(move) ? move : [];
    if (!Object.hasOwn(SERVICES, service)) return game;
    if (type === 'look' && Object.hasOwn(LOOKS, choice)) return look(game, service, choice);
    if (type === 'fix' && fixesFor(service).some(({ id }) => id === choice)) return applyFix(game, service, choice);
    return game;
  }, startGame(incident));
}

const signOf = ({ type, kind, isRight }) => (type === 'look' ? LOOKS[kind].sign : isRight ? '✅' : '❌');

/** A result to share. The trail shows how the night went, but not where. */
export function shareText(game, label, link) {
  const result = game.outcome === 'fixed' ? `fixed in ${game.elapsed} min` : 'had to wake the manager';
  const trail = game.history.map(signOf).join('') + (game.outcome === 'fixed' ? '' : '⏰');
  return `Teen Baje, ${label}: ${result}\n${trail}\n${link}`;
}
