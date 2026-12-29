import { clock } from './clock.js';
import { SERVICES } from './system.js';

// Everything a player can do to a service. `past` is used in the incident report.
export const FIXES = {
  rollback: { label: 'Roll back the last deploy', past: 'rolled back', kinds: ['app'] },
  flag: { label: 'Turn off the new feature flag', past: 'turned off the flag on', kinds: ['app'] },
  restart: { label: 'Restart it', past: 'restarted', kinds: ['app', 'database', 'cache', 'queue'] },
  scale: { label: 'Add more servers', past: 'added servers to', kinds: ['app'] },
  certificate: { label: 'Renew the certificate', past: 'renewed the certificate of', kinds: ['app'] },
  time: { label: 'Correct the clock', past: 'corrected the clock of', kinds: ['app'] },
  query: { label: 'Stop the longest query', past: 'stopped the longest query on', kinds: ['database'] },
  disk: { label: 'Free up disk space', past: 'freed disk space on', kinds: ['database'] },
  warm: { label: 'Refill the cache slowly', past: 'refilled', kinds: ['cache'] },
  evict: { label: 'Clear out old entries', past: 'cleared out', kinds: ['cache'] },
  skip: { label: 'Set the stuck message aside', past: 'set aside the stuck message in', kinds: ['queue'] },
  failover: { label: 'Switch to the backup partner', past: 'switched away from', kinds: ['partner'] },
};

const ramp = (from, to, amount) => from + (to - from) * amount;

/**
 * What can go wrong. For each fault:
 *
 *   title     its name in the casebook, once solved
 *   where     services it can happen to
 *   onset     how long before the page it began, in minutes [least, most]
 *   mode      whether those who depend on it see 'errors' or 'slow' answers
 *   measure   changes to its own metrics; `p` runs from 0 to 1 as it takes hold
 *   logs      lines only this fault writes, oldest first
 *   change    an entry in its change history, or null
 *   fixes     the actions that end it
 *   story, clue, lesson   the report at the end
 */
export const FAULTS = {
  deploy: {
    title: 'The bad deploy',
    where: ['orders', 'menu', 'users', 'payments', 'riders'],
    onset: [9, 24],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 46, p) },
    logs: ({ detail }) => [
      ['INFO', `started version ${detail.version}`],
      ['ERROR', `TypeError: cannot read "${detail.field}" of undefined (${detail.file}:${detail.line})`],
      ['ERROR', `TypeError: cannot read "${detail.field}" of undefined (${detail.file}:${detail.line})`],
    ],
    change: ({ detail, onset }) => ({ at: onset - 1, who: detail.person, what: `Deployed ${detail.version}: "${detail.commit}"` }),
    fixes: ['rollback'],
    story: ({ root, detail }) => `Version ${detail.version} of ${root} expected every record to have "${detail.field}". Old records don't.`,
    clue: ({ onset }) => `The errors began at ${clock(onset)}, one minute after a deploy, and the log named a line of code.`,
    lesson: 'Release to a small share of traffic first, and let a rising error rate stop the rollout by itself.',
  },
  flag: {
    title: 'The flag for everyone',
    where: ['orders', 'menu', 'users', 'payments', 'riders'],
    onset: [8, 22],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 38, p), cpu: (base, p) => ramp(base, base + 12, p) },
    logs: ({ detail }) => [
      ['INFO', `flag "${detail.flag}" is now on for everyone`],
      ['ERROR', `${detail.flag}: no rule for city "${detail.city}"`],
      ['ERROR', `${detail.flag}: no rule for city "${detail.city}"`],
    ],
    change: ({ detail, onset }) => ({ at: onset - 1, who: detail.person, what: `Flag "${detail.flag}" from 5% to 100%` }),
    fixes: ['flag'],
    story: ({ root, detail }) => `The flag "${detail.flag}" on ${root} went from 5% to everyone. The 5% never included ${detail.city}, which had no rules set up.`,
    clue: () => 'No deploy, but a flag had changed a minute before the errors, and every error named it.',
    lesson: 'Treat a flag like a deploy: raise it in steps and watch each one. Configuration is code that skipped review.',
  },
  leak: {
    title: 'The memory that only grew',
    where: ['gateway', 'orders', 'menu', 'riders', 'notify'],
    onset: [10, 20],
    mode: 'errors',
    measure: {
      memory: (base, p, { minutesIn }) => (minutesIn < 0 ? ramp(98, base, Math.min(1, -minutesIn / 150)) : 72 + ((minutesIn * 9) % 28)),
      errors: (base, p) => ramp(base, 29, p),
    },
    logs: ({ detail }) => [
      ['WARN', 'garbage collection took 4.1 s'],
      ['FATAL', `out of memory: ${detail.heap} MB of ${detail.heap} MB used, process killed`],
      ['INFO', 'started again after a crash (restart 7)'],
    ],
    change: ({ detail }) => ({ at: detail.earlier, who: detail.person, what: `Deployed ${detail.version}: "keep recent results in memory"` }),
    fixes: ['restart', 'rollback'],
    story: ({ root, detail }) => `A change from ${clock(detail.earlier)} made ${root} remember every result and forget none. It took hours to fill the memory, and then it crashed again and again.`,
    clue: () => 'Memory climbed for hours before anything failed, then went up and down like a saw as it crashed and restarted.',
    lesson: 'Anything kept in memory needs a limit. Alert on the slope of memory, not only on the ceiling.',
  },
  pool: {
    title: 'The borrowed connections',
    where: ['menu', 'orders', 'users'],
    onset: [8, 18],
    mode: 'slow',
    measure: { latency: (base, p) => ramp(base, 8200, p), errors: (base, p) => ramp(base, 17, p) },
    logs: ({ root }) => [
      ['WARN', 'returned early from a handler without releasing its database connection'],
      ['ERROR', `no free connection to ${root}-db after 8000 ms (pool 180 of 180 in use)`],
      ['ERROR', `no free connection to ${root}-db after 8000 ms (pool 180 of 180 in use)`],
    ],
    /** The database looks ill, but it is only being held on to. */
    victim: ({ root }) => ({
      name: `${root}-db`,
      measure: { connections: (base, p) => ramp(base, 200, p) },
      logs: [
        ['WARN', 'connection limit reached: 200 of 200'],
        ['INFO', `connections by client: ${root} 180 (174 idle), backup 12, reports 8`],
      ],
    }),
    change: ({ detail }) => ({ at: detail.earlier, who: detail.person, what: `Deployed ${detail.version}: "return early when the list is empty"` }),
    fixes: ['restart', 'rollback'],
    story: ({ root }) => `${root} took database connections and, on one path, never gave them back. ${root}-db had none left for anybody.`,
    clue: ({ root }) => `${root}-db looked guilty, but its own log said ${root} held 180 connections and 174 of them were idle.`,
    lesson: 'Release what you borrow in a "finally" block, and give every client a smaller limit than the database has.',
  },
  traffic: {
    title: 'The 3 am rush',
    where: ['gateway'],
    onset: [7, 15],
    mode: 'slow',
    measure: {
      requests: (base, p) => base * ramp(1, 6.4, p), cpu: (base, p) => ramp(base, 99, p),
      latency: (base, p) => ramp(base, 6100, p), errors: (base, p) => ramp(base, 22, p),
    },
    logs: ({ detail }) => [
      ['INFO', `requests from the "${detail.campaign}" link: 71% of traffic`],
      ['WARN', 'all 64 workers are busy, 2,310 requests are waiting'],
      ['WARN', 'all 64 workers are busy, 2,988 requests are waiting'],
    ],
    change: null,
    fixes: ['scale'],
    story: ({ detail }) => `Marketing scheduled "${detail.campaign}" for 3 pm and the tool read it as 3 am. Half the city's night shift tapped it at once.`,
    clue: () => 'Requests had jumped to six times normal and the processors were flat out. Nothing was broken, just crowded.',
    lesson: 'Add servers automatically on load, and ask marketing to share their calendar.',
  },
  certificate: {
    title: 'The certificate that ran out',
    where: ['gateway', 'users', 'payments'],
    onset: [7, 7],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 88, Math.min(1, p * 4)), requests: (base, p) => ramp(base, base * 0.8, p) },
    logs: () => [
      ['WARN', 'certificate expires today'],
      ['ERROR', 'TLS handshake failed: certificate has expired (not after 03:00:00)'],
      ['ERROR', 'TLS handshake failed: certificate has expired (not after 03:00:00)'],
    ],
    change: null,
    fixes: ['certificate'],
    story: ({ root }) => `The certificate of ${root} ran out at exactly 03:00. The reminder went to someone who left in June.`,
    clue: () => 'Everything failed at once, on the hour, with no change by anyone. That is what an expiry date looks like.',
    lesson: 'Renew certificates automatically, and send the warning to a team rather than a person.',
  },
  time: {
    title: 'The clock from the future',
    where: ['users', 'payments'],
    onset: [10, 24],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 57, p) },
    logs: ({ detail }) => [
      ['WARN', `time server unreachable, clock is ${detail.drift} s ahead`],
      ['ERROR', `token rejected: issued ${detail.drift} s in the future`],
      ['ERROR', `token rejected: issued ${detail.drift} s in the future`],
    ],
    change: null,
    fixes: ['time'],
    story: ({ root, detail }) => `The clock of ${root} had drifted ${detail.drift} seconds ahead. Every token it met seemed to come from the future.`,
    clue: () => 'The rejected tokens were "issued in the future". Either someone invented time travel or a clock was wrong.',
    lesson: 'Monitor clock drift like disk space, and allow a few seconds of difference when checking tokens.',
  },
  query: {
    title: 'The endless report',
    where: ['menu-db', 'orders-db', 'users-db'],
    onset: [9, 20],
    mode: 'slow',
    measure: { cpu: (base, p) => ramp(base, 99, p), latency: (base, p) => ramp(base, 4800, p) },
    logs: ({ detail }) => [
      ['INFO', `new session from "${detail.reporter}"`],
      ['WARN', `slow query, ${detail.minutes} min and running: SELECT * FROM ${detail.table} a, ${detail.table} b (reads 41,000,000 rows)`],
      ['WARN', 'other queries are waiting for processor time'],
    ],
    change: null,
    fixes: ['query', 'restart'],
    story: ({ root, detail }) => `"${detail.reporter}" ran a report on ${root} that joined a table to itself without a condition. It was trying to read 41 million rows.`,
    clue: () => 'The processor was at 99% while the number of queries stayed normal: one of them had to be enormous.',
    lesson: 'Send reports to a copy of the database, and give every query a time limit.',
  },
  disk: {
    title: 'The full disk',
    where: ['menu-db', 'orders-db', 'users-db'],
    onset: [7, 14],
    mode: 'errors',
    measure: {
      disk: (base, p, { minutesIn }) => Math.min(100, 100 + Math.min(0, minutesIn) * 0.16),
      errors: (base, p) => ramp(base, 64, p),
    },
    logs: ({ detail }) => [
      ['WARN', `old log files take ${detail.gigabytes} GB, clean-up job last ran 41 days ago`],
      ['ERROR', 'could not write: no space left on device'],
      ['ERROR', 'could not write: no space left on device'],
    ],
    change: null,
    fixes: ['disk'],
    story: ({ root, detail }) => `The clean-up job on ${root} stopped 41 days ago. ${detail.gigabytes} GB of old logs later, there was no room left to write an order.`,
    clue: () => 'The disk filled in a straight line and touched 100% at the minute the errors began.',
    lesson: 'Alert when a disk will be full in a week, and alert when a scheduled job does not run.',
  },
  cold: {
    title: 'The empty cache',
    where: ['menu-cache'],
    onset: [8, 18],
    mode: 'slow',
    measure: { hits: (base, p) => ramp(base, 4, Math.min(1, p * 3)), memory: (base, p) => ramp(base, 6, Math.min(1, p * 3)) },
    logs: () => [
      ['INFO', 'restarted for a security update, starting empty'],
      ['WARN', 'hit rate 3%, normally 96%'],
      ['WARN', '1,900 requests are all asking the database for the same menu'],
    ],
    /** The database takes the whole load that the cache used to absorb. */
    victim: () => ({
      name: 'menu-db',
      measure: { requests: (base, p) => base * ramp(1, 21, p), cpu: (base, p) => ramp(base, 97, p), latency: (base, p) => ramp(base, 3900, p) },
      logs: [
        ['WARN', '21 times the usual number of queries, almost all the same one'],
        ['INFO', 'no slow queries found, there are just too many'],
      ],
    }),
    change: ({ onset }) => ({ at: onset - 1, who: 'patch-bot', what: 'Installed a security update and restarted' }),
    fixes: ['warm'],
    story: () => 'menu-cache restarted empty, so every request for a menu went straight to menu-db, all at the same time.',
    clue: () => 'menu-db was drowning in small identical queries, and the cache in front of it had a hit rate of 4%.',
    lesson: 'Let only one request refill a missing entry while the others wait. Restart caches one part at a time.',
  },
  stuck: {
    title: 'The message that would not leave',
    where: ['queue'],
    onset: [15, 35],
    mode: 'slow',
    measure: {
      waiting: (base, p, { minutesIn }) => (minutesIn < 0 ? base : base + minutesIn * 130),
      processed: (base, p) => ramp(base, 0, Math.min(1, p * 5)),
    },
    logs: ({ detail }) => [
      ['WARN', `message ${detail.message} failed, putting it back at the front (attempt 1)`],
      ['WARN', `message ${detail.message} failed, putting it back at the front (attempt 412)`],
      ['ERROR', `message ${detail.message}: phone number is "${detail.phone}"`],
    ],
    change: null,
    fixes: ['skip'],
    story: ({ detail }) => `Someone gave "${detail.phone}" as a phone number. Message ${detail.message} failed, went back to the front of the line and failed again, 412 times.`,
    clue: () => 'Messages kept arriving but none left, and the same message number appeared in every line of the log.',
    lesson: 'After a few attempts, move a failing message to a side queue and carry on with the rest.',
  },
  partner: {
    title: 'The partner who said all was well',
    where: ['paynow', 'maps'],
    onset: [9, 25],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 91, p), latency: (base, p) => ramp(base, 9400, p) },
    logs: ({ root, onset }) => [
      ['INFO', `${root} status page: all systems operational`],
      ['ERROR', `${root} answered 503 Service Unavailable`],
      ['INFO', `${root} status page, updated ${clock(onset + 6)}: "We are looking into raised error rates."`],
    ],
    change: null,
    fixes: ['failover'],
    story: ({ root }) => `${root} went down. Nothing at Dabba Dash was wrong, except that it had only one of them switched on.`,
    clue: () => 'Every service of ours was healthy apart from its calls to the partner, and their status page admitted it in the end.',
    lesson: 'Put a circuit breaker around every partner, and rehearse the switch to the backup in daylight.',
  },
  lock: {
    title: 'The table under repair',
    where: ['menu-db', 'orders-db', 'users-db'],
    onset: [7, 16],
    mode: 'slow',
    measure: {
      latency: (base, p) => ramp(base, 6900, p), connections: (base, p) => ramp(base, 200, p),
      cpu: (base, p) => ramp(base, base * 0.25, p),
    },
    logs: ({ detail }) => [
      ['INFO', `session 4412 began: ALTER TABLE ${detail.table} ADD COLUMN ${detail.field}`],
      ['WARN', `session 4412 holds a lock on "${detail.table}", 118 queries are waiting for it`],
      ['WARN', `session 4412 holds a lock on "${detail.table}", 163 queries are waiting for it`],
    ],
    change: ({ detail, onset }) => ({ at: onset - 1, who: detail.person, what: `Ran a migration: "add ${detail.field} to ${detail.table}"` }),
    fixes: ['query', 'restart'],
    story: ({ root, detail }) => `A migration locked "${detail.table}" on ${root} while it rewrote every row. Nobody else could read the table until it was done, so they queued.`,
    clue: () => 'The database was slow with its processor almost idle. It was not working hard, it was waiting, and the log said for whom.',
    lesson: 'Give migrations a lock timeout, add columns without rewriting the table, and rehearse on a copy of real size.',
  },
  quota: {
    title: 'The limit nobody read',
    where: ['payments', 'riders'],
    onset: [8, 20],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 52, p) },
    logs: ({ root }) => [
      ['INFO', `asking ${partnerOf(root)} again for something it answered a second ago`],
      ['ERROR', `${partnerOf(root)} refused: 429 Too Many Requests, more than 10,000 this hour`],
      ['ERROR', `${partnerOf(root)} refused: 429 Too Many Requests, more than 10,000 this hour`],
    ],
    /** The partner turns us away, which looks like an outage from here. */
    victim: ({ root }) => ({
      name: partnerOf(root),
      measure: { errors: (base, p) => ramp(base, 61, p) },
      logs: [
        ['WARN', 'Dabba Dash has used its 10,000 calls for this hour'],
        ['INFO', 'every other customer is being served normally'],
      ],
    }),
    change: ({ detail, onset }) => ({ at: onset - 21, who: detail.person, what: `Deployed ${detail.version}: "stop caching answers, they were sometimes stale"` }),
    fixes: ['rollback'],
    story: ({ root, detail }) => `Version ${detail.version} of ${root} asked ${partnerOf(root)} for everything, every time. The hour's calls were used up in twenty minutes.`,
    clue: ({ root }) => `${partnerOf(root)} looked broken, but its log said that only we were being refused. A 429 is an answer about the caller.`,
    lesson: 'Count your calls to every partner against its limit, and alert at 70%, long before they start to refuse.',
  },
  secret: {
    title: 'The changed password',
    where: ['menu', 'orders', 'users'],
    onset: [7, 18],
    mode: 'errors',
    measure: { errors: (base, p) => ramp(base, 74, Math.min(1, p * 2)) },
    logs: ({ root }) => [
      ['INFO', 'running for 41 days, settings and passwords were read at the start'],
      ['ERROR', `${root}-db refused the login: wrong password for "${root}"`],
      ['ERROR', `${root}-db refused the login: wrong password for "${root}"`],
    ],
    change: ({ onset }) => ({ at: onset - 1, who: 'vault-bot', what: 'Changed the database password, as every 90 days' }),
    fixes: ['restart'],
    story: ({ root }) => `A robot changed the password of ${root}-db on schedule. ${root} had read the old one 41 days ago and kept using it.`,
    clue: ({ root }) => `${root}-db was perfectly healthy and only ${root} was refused, a minute after its password had changed.`,
    lesson: 'Let the old and new password both work for a while, and have services read secrets again without a restart.',
  },
  hoard: {
    title: 'The cache that never forgot',
    where: ['menu-cache'],
    onset: [7, 16],
    mode: 'errors',
    measure: {
      memory: (base, p, { minutesIn }) => Math.max(base, Math.min(100, 100 + Math.min(0, minutesIn) * 0.6)),
      hits: (base, p) => ramp(base, 38, p),
    },
    logs: () => [
      ['WARN', '0 of 2,400,000 entries have an expiry time'],
      ['ERROR', 'write refused: memory is full and nothing may be removed'],
      ['ERROR', 'write refused: memory is full and nothing may be removed'],
    ],
    change: ({ detail }) => ({ at: detail.earlier, who: detail.person, what: 'Changed a setting: entries no longer expire' }),
    fixes: ['evict'],
    story: ({ detail }) => `Since ${clock(detail.earlier)}, menu-cache had kept every menu for ever, including last week's. When the memory was full, it refused new ones.`,
    clue: () => 'Memory rose in a straight line to 100% and the hit rate fell at that very minute. A restart would have emptied it and drowned the database instead.',
    lesson: 'Every cache entry needs an expiry time, and every cache needs a rule for what to drop when it is full.',
  },
  workers: {
    title: 'One worker on the night shift',
    where: ['notify'],
    onset: [12, 28],
    mode: 'slow',
    measure: { cpu: (base, p) => ramp(base, 99, p) },
    logs: () => [
      ['INFO', 'stopping 11 of 12 workers'],
      ['WARN', 'the only worker is busy, the next text has waited 4 min'],
      ['WARN', 'the only worker is busy, the next text has waited 9 min'],
    ],
    /** Texts pile up in the queue, although nothing is wrong with it. */
    victim: () => ({
      name: 'queue',
      measure: {
        waiting: (base, p, { minutesIn }) => (minutesIn < 0 ? base : base + minutesIn * 115),
        processed: (base, p) => ramp(base, 11, p),
      },
      logs: [
        ['WARN', 'messages arrive twelve times faster than notify collects them'],
        ['INFO', 'no message has failed, they are only waiting their turn'],
      ],
    }),
    change: ({ onset }) => ({ at: onset - 1, who: 'autoscaler', what: 'Workers from 12 to 1, "nothing to do for 10 minutes"' }),
    fixes: ['scale'],
    story: () => 'The autoscaler saw ten quiet minutes and sent eleven of the twelve workers home. Then the night shift ordered dinner.',
    clue: () => 'The queue was long but still moving, slowly, and no message had failed. The one worker left was at 99%.',
    lesson: 'Scale on how long messages wait, not on how busy workers look, and never go below two.',
  },
};

/** The outside company that a service calls. */
function partnerOf(service) {
  return SERVICES[service].needs.find((need) => SERVICES[need].kind === 'partner');
}
