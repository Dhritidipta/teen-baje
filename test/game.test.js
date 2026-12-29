import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock } from '../src/clock.js';
import { FAULTS, FIXES } from '../src/faults.js';
import {
  TIME_LIMIT, applyFix, fixesFor, healthOf, look, movesOf, ordersLost, replay, shareText, startGame, timeNow, verdictOf,
} from '../src/game.js';
import { PAGED_AT, createIncident, incidentOfNight, seedOfUnsolved } from '../src/incident.js';
import { createRandom } from '../src/random.js';
import { METRICS_OF_KIND, isWorrying, measure, series } from '../src/metrics.js';
import { SERVICES, dependentsOf, pathTowards } from '../src/system.js';

const incidents = Array.from({ length: 600 }, (_, seed) => createIncident(seed));
const looksBad = (incident, name, at = PAGED_AT) => METRICS_OF_KIND[SERVICES[name].kind]
  .some((metric) => isWorrying(metric, measure(incident, name, metric, at)));

test('every fault turns up, and every fix is possible where it is needed', () => {
  assert.deepEqual(new Set(incidents.map((i) => i.faultId)), new Set(Object.keys(FAULTS)));
  for (const { where, fixes } of Object.values(FAULTS)) {
    for (const service of where) {
      for (const fix of fixes) assert.ok(FIXES[fix].kinds.includes(SERVICES[service].kind), `${fix} on ${service}`);
    }
  }
});

test('a seed always gives the same night', () => {
  const strip = (incident) => JSON.stringify(incident);
  assert.equal(strip(createIncident(42)), strip(createIncident(42)));
  assert.notEqual(strip(createIncident(42)), strip(createIncident(43)));
});

test('nightly incidents depend on the date alone and do not repeat within a pack', () => {
  const packSize = Object.keys(FAULTS).length;
  const nights = Array.from({ length: packSize }, (_, i) => incidentOfNight(new Date(2026, 0, 1 + i)));
  assert.equal(incidentOfNight(new Date(2026, 0, 1, 23, 59)).seed, nights[0].seed);
  const cycles = new Map();
  for (let i = 0; i < packSize * 4; i += 1) {
    const { faultId, seed } = incidentOfNight(new Date(2026, 0, 1 + i));
    const cycle = Math.floor(seed / packSize);
    assert.ok(!cycles.get(cycle)?.has(faultId));
    cycles.set(cycle, (cycles.get(cycle) ?? new Set()).add(faultId));
  }
});

test('nothing in the text is left undefined', () => {
  for (const incident of incidents) {
    const { fault, context } = incident;
    const text = JSON.stringify([incident, fault.story(context), fault.clue(context), fault.lesson]);
    assert.doesNotMatch(text, /undefined(?! \()|NaN|\[object/, `seed ${incident.seed}`);
  }
});

test('metrics show trouble exactly where there is trouble', () => {
  for (const incident of incidents) {
    for (const name of Object.keys(SERVICES)) {
      assert.equal(looksBad(incident, name), Boolean(incident.states[name]), `seed ${incident.seed}, ${incident.faultId} at ${incident.root}: ${name}`);
    }
  }
});

test('everything was fine an hour earlier, apart from slow build-ups', () => {
  for (const incident of incidents) {
    if (['leak', 'disk', 'hoard'].includes(incident.faultId)) continue;
    for (const name of Object.keys(SERVICES)) assert.ok(!looksBad(incident, name, PAGED_AT - 60));
  }
});

test('following errors downwards from the page always leads to the culprit', () => {
  for (const incident of incidents) {
    let here = incident.alerting;
    for (let steps = 0; steps < 6 && here !== incident.root; steps += 1) {
      const blamed = incident.logs[here].filter((line) => line.level === 'ERROR')
        .map((line) => SERVICES[here].needs.find((need) => line.text.startsWith(`${need} `)));
      assert.ok(blamed.length && blamed.every((name) => name === blamed[0]), `seed ${incident.seed} at ${here}`);
      [here] = blamed;
    }
    assert.equal(here, incident.root);
  }
});

test('the culprit has evidence that no other service has', () => {
  for (const { root, fault, context, logs, seed } of incidents) {
    for (const [, text] of fault.logs(context)) {
      const seenAt = Object.keys(logs).filter((name) => logs[name].some((line) => line.text === text));
      assert.deepEqual(seenAt, [root], `seed ${seed}: ${text}`);
    }
  }
});

test('innocent deploys can be ruled out', () => {
  for (const { decoys, states, onset, root } of incidents) {
    for (const decoy of decoys) {
      assert.notEqual(decoy.name, root);
      assert.ok(!states[decoy.name] || decoy.at > onset);
    }
  }
});

test('log lines are in order and none are from the future', () => {
  for (const { logs, seed } of incidents) {
    for (const [name, lines] of Object.entries(logs)) {
      lines.forEach((line, i) => {
        assert.ok(line.at <= PAGED_AT, `seed ${seed} ${name}: ${line.text}`);
        assert.ok(i === 0 || line.at >= lines[i - 1].at);
      });
    }
  }
});

test('looking costs time once, and reveals health', () => {
  let game = startGame(incidents[0]);
  const { root } = incidents[0];
  assert.equal(healthOf(game, root), 'unknown');
  game = look(game, root, 'metrics');
  assert.equal(game.elapsed, 1);
  assert.equal(healthOf(game, root), 'bad');
  assert.equal(look(game, root, 'metrics'), game);
  assert.equal(look(game, root, 'logs').elapsed, 3);
  assert.equal(ordersLost(game), 23);
});

test('only the right fix in the right place ends it', () => {
  for (const incident of incidents.slice(0, 200)) {
    for (const service of Object.keys(SERVICES)) {
      for (const { id } of fixesFor(service)) {
        const isRight = service === incident.root && incident.fault.fixes.includes(id);
        const game = applyFix(startGame(incident), service, id);
        assert.equal(game.outcome, isRight ? 'fixed' : null);
        assert.equal(Boolean(game.history[0].result), !isRight);
        if (isRight) assert.equal(healthOf(look(startGame(incident), service, 'metrics'), service), 'bad');
      }
    }
  }
});

test('charts calm down after the fix', () => {
  for (const incident of incidents.slice(0, 200)) {
    const fixedAt = PAGED_AT + 10;
    for (const name of Object.keys(incident.states)) {
      for (const metric of METRICS_OF_KIND[SERVICES[name].kind]) {
        const last = series(incident, name, metric, fixedAt + 5, fixedAt).at(-1).value;
        assert.ok(!isWorrying(metric, last), `${incident.faultId} ${name} ${metric} ${last}`);
      }
    }
  }
});

test('an hour of wrong guesses wakes the manager, with hints on the way', () => {
  const incident = incidents.find((i) => i.faultId === 'deploy');
  let game = startGame(incident);
  while (!game.outcome) game = applyFix(game, incident.root, 'scale');
  assert.equal(game.outcome, 'escalated');
  assert.equal(game.elapsed, TIME_LIMIT);
  assert.equal(game.chat.filter((m) => m.who === 'Tuli' && !incident.chat.includes(m)).length, 2);
  assert.match(verdictOf(game).title, /manager/);
  assert.equal(applyFix(game, incident.root, 'rollback'), game);
  assert.equal(timeNow(game), PAGED_AT + 60);
});

test('the shared result shows the trail, but names no service', () => {
  const incident = incidents[5];
  const { root } = incident;
  let game = applyFix(look(look(startGame(incident), root, 'metrics'), root, 'logs'), 'gateway', 'scale');
  game = applyFix(game, root, incident.fault.fixes[0]);
  assert.equal(shareText(game, '29 December', 'https://x'), 'Teen Baje, 29 December: fixed in 13 min\n📈📜❌✅\nhttps://x');
});

test('moves can be stored and played again, and nonsense among them is skipped', () => {
  const incident = incidents.find((i) => i.faultId === 'lock');
  let game = look(startGame(incident), 'gateway', 'metrics');
  game = applyFix(look(game, incident.root, 'logs'), incident.root, 'disk');
  const moves = JSON.parse(JSON.stringify(movesOf(game)));
  assert.deepEqual(replay(incident, moves), game);
  const damaged = [null, 7, ['look'], ['look', 'gateway', 'constructor'], ['fix', 'gateway', 'disk'], ['look', 'toString', 'logs'], ...moves];
  assert.deepEqual(replay(incident, damaged), game);
});

test('an extra night brings a kind of trouble that is not solved yet', () => {
  const all = Object.keys(FAULTS);
  for (const missing of all) {
    const seed = seedOfUnsolved(new Set(all.filter((id) => id !== missing)), createRandom(1).next);
    assert.equal(createIncident(seed).faultId, missing);
  }
  assert.ok(Number.isInteger(seedOfUnsolved(new Set(all), createRandom(1).next)));
});

test('helpers', () => {
  assert.equal(clock(187), '03:07');
  assert.equal(clock(-30), '23:30');
  assert.deepEqual([...dependentsOf('paynow')], [['payments', 1], ['orders', 2], ['gateway', 3]]);
  assert.equal(pathTowards('gateway', 'paynow'), 'orders');
});
