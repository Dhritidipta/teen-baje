import { createRandom } from './random.js';

// What can be measured for each kind of service: a normal level, how much it
// wobbles, the unit, and the level from which the chart is worth worrying about.
// `scale` is the least a chart shows, for values that are mostly noise when all is well.
export const METRICS = {
  requests: { label: 'Requests', unit: '/min', base: 420, wobble: 0.12 },
  errors: { label: 'Errors', unit: '%', base: 0.4, wobble: 0.5, limit: 5, most: 100, scale: 6 },
  latency: { label: 'Response time', unit: ' ms', base: 120, wobble: 0.15, limit: 1000 },
  cpu: { label: 'Processor', unit: '%', base: 31, wobble: 0.14, limit: 90, most: 100 },
  memory: { label: 'Memory', unit: '%', base: 48, wobble: 0.03, limit: 90, most: 100 },
  disk: { label: 'Disk used', unit: '%', base: 61, wobble: 0.002, limit: 90, most: 100 },
  connections: { label: 'Connections', unit: ' of 200', base: 54, wobble: 0.12, limit: 190, most: 200 },
  hits: { label: 'Hit rate', unit: '%', base: 96, wobble: 0.01, floor: 60, most: 100 },
  arrived: { label: 'Arriving', unit: '/min', base: 130, wobble: 0.1 },
  processed: { label: 'Leaving', unit: '/min', base: 130, wobble: 0.1, floor: 40 },
  waiting: { label: 'Waiting', unit: '', base: 12, wobble: 0.6, limit: 500 },
};

export const METRICS_OF_KIND = {
  app: ['requests', 'errors', 'latency', 'cpu', 'memory'],
  database: ['requests', 'errors', 'latency', 'cpu', 'disk', 'connections'],
  cache: ['requests', 'hits', 'latency', 'memory'],
  partner: ['errors', 'latency'],
  queue: ['arrived', 'processed', 'waiting'],
};

/** Minutes a fault takes to reach full strength. */
const TAKES_HOLD = 4;
/** Minutes until the charts are calm again after the right fix. */
const RECOVERS = 3;

function hash(text) {
  let value = 2166136261;
  for (const letter of text) value = Math.imul(value ^ letter.charCodeAt(0), 16777619);
  return value >>> 0;
}

/** One metric of one service at one minute. The same question always gets the same answer. */
export function measure(incident, service, metric, minute, fixedAt = Infinity) {
  const { base, wobble, most = Infinity } = METRICS[metric];
  const random = createRandom(hash(`${incident.seed}/${service}/${metric}/${Math.round(minute)}`));
  const calm = base * (1 + (random.next() - 0.5) * 2 * wobble);
  const minutesIn = minute - incident.onset;
  const taken = Math.min(1, Math.max(0, minutesIn / TAKES_HOLD));
  const relief = Math.min(1, Math.max(0, (minute - fixedAt) / RECOVERS));
  const effect = incident.effects[service]?.[metric];
  // A slow build-up is visible before the onset, so effects are asked at any time.
  const troubled = effect ? effect(calm, taken, { minutesIn }) : calm;
  const jitter = effect && taken === 1 ? 1 + (random.next() - 0.5) * 0.06 : 1;
  const value = troubled * jitter * (1 - relief) + calm * relief;
  return Math.max(0, Math.min(most, value));
}

export function series(incident, service, metric, now, fixedAt, minutes = 60) {
  return Array.from({ length: minutes + 1 }, (_, i) => {
    const minute = now - minutes + i;
    return { minute, value: measure(incident, service, metric, minute, fixedAt) };
  });
}

export function isWorrying(metric, value) {
  const { limit = Infinity, floor = -Infinity } = METRICS[metric];
  return value >= limit || value <= floor;
}
