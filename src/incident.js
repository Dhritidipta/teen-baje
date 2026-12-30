import { clock } from './clock.js';
import { FAULTS } from './faults.js';
import { createRandom } from './random.js';
import { SERVICES, dependentsOf, pathTowards } from './system.js';

/** The pager goes off at the same time every night. */
export const PAGED_AT = 187;

const PEOPLE = ['Meera', 'Farhan', 'Tuli', 'Ishaan', 'Zoya', 'Bikram'];
const COMMITS = ['show the discount on the basket', 'tidy up the address model', 'support gift orders', 'add a note for the kitchen'];
const HARMLESS = ['fix a typo in the footer', 'update the README', 'rename a CSS class', 'add a missing translation', 'bump the icon set'];
const FIELDS = ['landmark', 'discount', 'giftNote', 'pincode'];
const FILES = ['summary.js', 'address.js', 'basket.js', 'totals.js'];
const FLAGS = ['smart-batching', 'new-tax-rules', 'one-tap-reorder', 'weather-pricing'];
const CITIES = ['Siliguri', 'Mysuru', 'Shillong', 'Kochi', 'Jaipur'];
const CAMPAIGNS = ['Midnight Biryani', 'Free Samosa Hour', 'Rainy Day Khichdi'];
const REPORTERS = ['quarterly-numbers', 'intern-laptop', 'board-slides-FINAL'];
const PHONES = ['same as before', 'ask my brother', '98300-TIFFIN'];

const CHATTER = {
  app: ['request finished in 84 ms', 'request finished in 112 ms', 'health check passed', 'request finished in 97 ms', 'saved 3 records'],
  database: ['checkpoint finished in 1.2 s', 'health check passed', 'backup copy is up to date', 'checkpoint finished in 0.9 s'],
  cache: ['health check passed', 'removed 40 old entries', 'health check passed'],
  partner: ['called with 1 retry allowed', 'answered 200 OK', 'answered 200 OK'],
  queue: ['health check passed', 'delivered a batch of 50', 'health check passed'],
};

/** Warnings that look alarming and mean nothing. */
const NOISE = {
  app: ['library "leftpad-ng" is deprecated', 'slow start: 2.1 s to load settings', 'unknown header "x-debug" ignored', 'retry 1 of 3 worked'],
  database: ['table statistics are 2 days old', 'login failed for user "admin" from the office printer'],
  cache: ['one key is larger than 1 MB'],
  partner: ['certificate of partner renews in 60 days'],
  queue: ['consumer "old-notify" has not been seen for 90 days'],
};

const REPORTS = {
  gateway: 'The app will not load for most people.',
  orders: 'Orders are failing at checkout.',
  menu: 'Kitchens show up with no dishes.',
  users: 'People cannot sign in.',
  notify: 'Nobody has had a delivery text for a while.',
};

/**
 * The incident everyone gets on a given date. Faults are dealt like a shuffled
 * pack of cards, so none comes back until all the others have had their night.
 */
export function incidentOfNight(date) {
  const night = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  const pack = Object.keys(FAULTS);
  const random = createRandom(Math.floor(night / pack.length));
  for (let i = pack.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random.next() * (i + 1));
    [pack[i], pack[j]] = [pack[j], pack[i]];
  }
  return createIncident(night, pack[night % pack.length]);
}

const ATTEMPTS = 500;

/** The number of an extra night whose kind of trouble is not in `solved`, or any night once all are. */
export function seedOfUnsolved(solved, random) {
  let seed;
  for (let i = 0; i < ATTEMPTS; i += 1) {
    seed = Math.floor(random() * 1e9);
    if (!solved.has(createIncident(seed).faultId)) break;
  }
  return seed;
}

/**
 * Builds a complete, solvable incident. The same seed always gives the same one.
 * The fault, and the service it happens to, can also be chosen.
 */
export function createIncident(seed, chosenFault, chosenRoot) {
  const random = createRandom(seed);
  const pick = (items) => items[Math.floor(random.next() * items.length)];
  const whole = (least, most) => Math.floor(random.between(least, most + 1));

  const randomFault = pick(Object.keys(FAULTS));
  const faultId = chosenFault ?? randomFault;
  const fault = FAULTS[faultId];
  const randomRoot = pick(fault.where);
  const root = chosenRoot ?? randomRoot;
  const onset = PAGED_AT - whole(...fault.onset);
  const detail = {
    version: `4.${whole(2, 40)}.${whole(0, 9)}`,
    person: pick(PEOPLE), commit: pick(COMMITS), field: pick(FIELDS), file: pick(FILES), line: whole(18, 240),
    flag: pick(FLAGS), city: pick(CITIES), campaign: pick(CAMPAIGNS), reporter: pick(REPORTERS), phone: pick(PHONES),
    heap: pick([512, 1024, 2048]), drift: whole(70, 400), minutes: PAGED_AT - onset, gigabytes: whole(180, 640),
    message: `#${whole(20000, 99999)}`, table: { 'menu-db': 'dishes', 'users-db': 'addresses' }[root] ?? 'orders',
    earlier: onset - whole(170, 400),
  };
  const context = { root, onset, detail };
  const victim = fault.victim?.(context);

  const incident = {
    seed, faultId, fault, root, onset, detail, context,
    victim: victim?.name ?? null,
    effects: { [root]: fault.measure },
    states: { [root]: 'failing' },
    logs: {},
    changes: {},
  };
  if (victim) {
    incident.effects[victim.name] = victim.measure;
    incident.states[victim.name] = 'strained';
  }
  for (const [name, steps] of dependentsOf(root)) {
    incident.states[name] = steps === 1 ? 'failing' : 'strained';
    incident.effects[name] = symptoms(fault.mode, steps);
  }
  incident.alerting = chooseAlert(root);
  for (const name of Object.keys(SERVICES)) {
    incident.logs[name] = writeLogs(incident, name, victim, random);
    incident.changes[name] = [];
  }
  const change = fault.change?.(context);
  if (change) incident.changes[root].push(change);
  incident.decoys = addDecoys(incident, random);
  incident.chat = openingChat(incident, random);
  return incident;
}

/** Trouble weakens with distance, because each service only partly depends on the next. */
function symptoms(mode, steps) {
  const share = 0.72 ** steps;
  if (mode === 'slow') {
    return {
      latency: (base, p) => base + 5200 * share * p,
      errors: (base, p) => base + 26 * share * p,
    };
  }
  return {
    errors: (base, p) => base + 58 * share * p,
    latency: (base, p) => base + 260 * share * p,
  };
}

/** The page comes from the highest service that suffers, since that is what customers touch. */
function chooseAlert(root) {
  const suffering = [root, ...dependentsOf(root).keys()];
  return ['gateway', 'notify'].find((name) => suffering.includes(name)) ?? root;
}

function writeLogs(incident, name, victim, random) {
  const { kind } = SERVICES[name];
  const pick = (items) => items[Math.floor(random.next() * items.length)];
  const { onset, root, fault, context } = incident;
  const lines = [];
  for (let i = 0; i < 7; i += 1) lines.push({ at: PAGED_AT - 30 + i * 4 + random.next() * 3, level: 'INFO', text: pick(CHATTER[kind]) });
  lines.push({ at: PAGED_AT - random.between(3, 28), level: 'WARN', text: pick(NOISE[kind]) });

  const special = name === root ? fault.logs(context) : name === victim?.name ? victim.logs : null;
  if (special) {
    // The first line can come before the trouble; the rest are during it.
    const step = (PAGED_AT - onset) / special.length;
    special.forEach(([level, text], i) => lines.push({ at: onset + i * step + random.next() * (step * 0.6), level, text }));
  } else if (incident.states[name]) {
    const culprit = pathTowards(name, root);
    const text = fault.mode === 'slow' ? `${culprit} took longer than 5000 ms, giving up` : `${culprit} answered with an error (500)`;
    for (let i = 0; i < 4; i += 1) lines.push({ at: onset + 1 + random.next() * (PAGED_AT - onset - 1), level: 'ERROR', text });
  }
  return lines.sort((a, b) => a.at - b.at);
}

/**
 * Deploys that had nothing to do with it. One is always tempting. The change
 * times tell the truth: either too late to be the cause, or on a healthy service.
 */
function addDecoys(incident, random) {
  const { root, onset, states, changes, detail, victim } = incident;
  const pick = (items) => items[Math.floor(random.next() * items.length)];
  const apps = Object.keys(SERVICES).filter((name) => SERVICES[name].kind === 'app' && name !== root && name !== victim);
  const healthy = apps.filter((name) => !states[name]);
  const suffering = apps.filter((name) => states[name]);
  const others = PEOPLE.filter((person) => person !== detail.person);
  const decoys = [];
  if (healthy.length) decoys.push({ name: pick(healthy), at: onset - 2 - Math.floor(random.next() * 5) });
  if (suffering.length) decoys.push({ name: pick(suffering), at: Math.min(PAGED_AT - 1, onset + 3 + Math.floor(random.next() * 3)) });
  return decoys.map(({ name, at }, i) => {
    const change = { at, who: others[i], what: `Deployed 4.${41 + i}.0: "${pick(HARMLESS)}"` };
    changes[name].push(change);
    return { name, ...change };
  });
}

/** An incident that somebody chose for somebody else, with their own words in it. */
export function createArranged({ seed, faultId, root, from, opening }) {
  const incident = createIncident(seed, faultId, root);
  return opening ? { ...incident, chat: [{ who: from, text: opening }, ...incident.chat] } : incident;
}

function openingChat({ alerting, decoys }, random) {
  const messages = [{ who: 'Customer care', text: REPORTS[alerting] ?? `Something is wrong with ${alerting}.` }];
  if (decoys.length) {
    const { name, at, who } = decoys[Math.floor(random.next() * decoys.length)];
    messages.push({ who, text: `Oh no. I deployed ${name} at ${clock(at)}. Is this me?` });
  }
  return messages;
}
