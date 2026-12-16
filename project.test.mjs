import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, exportRows, isState, load, runsBeforeCutoff, seed, status, view } from './project.mjs';
import { prng } from './prng.mjs';

test('assignments honor capacity, zone and eligibility', () => {
  const state = seed();
  assert.throws(() => apply(state, 'assign', { id: 'SH-101', run: 'RUN-12' }), /different zone/);
  apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' });
  assert.throws(() => apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' }), /waiting/);
  assert.throws(() => apply(state, 'assign', { id: 'SH-102', run: 'RUN-11' }), /capacity/);
  assert.equal(load(state, state.runs[0]), 6);
});

test('capacity is inclusive: a run can be filled exactly', () => {
  const state = seed();
  state.shipments[1].parcels = 2; // 6 + 2 = 8 = capacity
  apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' });
  apply(state, 'assign', { id: 'SH-102', run: 'RUN-11' });
  assert.equal(load(state, state.runs[0]), 8);
  assert.ok(view(state).includes('0 spaces left'));
});

test('a run that leaves after a shipment cutoff cannot take it, and the queue says so', () => {
  const state = seed();
  assert.throws(() => apply(state, 'assign', { id: 'SH-103', run: 'RUN-12' }), /RUN-12 leaves at 15:15, after SH-103's 15:00 cutoff/);
  assert.deepEqual(runsBeforeCutoff(state, state.shipments[2]), []);
  assert.deepEqual(runsBeforeCutoff(state, state.shipments[3]).map(r => r.id), ['RUN-12']);
  assert.ok(view(state).includes('No open run leaves before this cutoff'));
  apply(state, 'assign', { id: 'SH-104', run: 'RUN-12' }); // 16:15 cutoff is fine
});

test('removal before departure and immutable manifest afterward', () => {
  const state = seed();
  apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' });
  apply(state, 'remove', { id: 'SH-101' });
  apply(state, 'assign', { id: 'SH-102', run: 'RUN-11' });
  assert.match(apply(state, 'depart', { id: 'RUN-11' }), /4 parcels/);
  assert.throws(() => apply(state, 'remove', { id: 'SH-102' }), /pending/);
  assert.throws(() => apply(state, 'depart', { id: 'RUN-11' }), /already departed/);
  assert.throws(() => apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' }), /already departed/);
  assert.deepEqual(exportRows(state, { id: 'RUN-11' }).rows.at(-1), ['SH-102', 'Central', '16:00', 4]);
  state.shipments[1].parcels = 99; // the frozen manifest keeps what actually left
  assert.equal(load(state, state.runs[0]), 4);
  assert.equal(status(state, state.shipments[1]), 'Departed');
});

test('a departed manifest keeps its displayed lines frozen when a shipment changes', () => {
  const state = seed();
  apply(state, 'assign', { id: 'SH-102', run: 'RUN-11' });
  apply(state, 'depart', { id: 'RUN-11' });
  state.shipments[1].parcels = 99;
  const html = view(state);
  assert.ok(html.includes('<b>SH-102</b><span>4 parcels</span>'));
  assert.ok(!html.includes('99 parcels'));
});

test('the board view escapes state-derived text, counts and attributes', () => {
  const state = seed();
  const payload = '<img src=x onerror=alert(1)>';
  for (const run of state.runs) {
    run.id = payload;
    run.carrier = payload;
    run.zone = payload;
    run.time = payload;
    run.capacity = payload;
  }
  for (const item of state.shipments) {
    item.id = payload;
    item.zone = payload;
    item.deadline = payload;
    item.parcels = payload;
    item.run = '';
    item.hold = '';
  }
  const html = view(state);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img'));
});

test('saved-state validation rejects malformed records and missing run references', () => {
  const state = seed();
  assert.equal(isState(state), true);
  assert.equal(isState(null), false);
  assert.equal(isState({ ...state, filter: undefined }), false);
  assert.equal(isState({ ...state, runs: [{ ...state.runs[0], capacity: '8' }] }), false);
  assert.equal(isState({ ...state, shipments: [{ ...state.shipments[0], deadline: '9:00' }] }), false);
  assert.equal(isState({ ...state, shipments: [{ ...state.shipments[0], run: 'RUN-99' }] }), false);
});

test('an empty run cannot depart', () => {
  assert.throws(() => apply(seed(), 'depart', { id: 'RUN-12' }), /at least one shipment/);
});

test('holds need a reason, apply only to waiting shipments and block allocation', () => {
  const state = seed();
  assert.throws(() => apply(state, 'hold', { id: 'SH-102', reason: ' ' }), /hold reason/);
  apply(state, 'hold', { id: 'SH-102', reason: 'Address check' });
  assert.equal(status(state, state.shipments[1]), 'Held');
  assert.throws(() => apply(state, 'assign', { id: 'SH-102', run: 'RUN-11' }), /waiting/);
  assert.throws(() => apply(state, 'hold', { id: 'SH-102', reason: 'x' }), /Only waiting/);
  apply(state, 'release', { id: 'SH-102' });
  assert.throws(() => apply(state, 'release', { id: 'SH-102' }), /not on hold/);
  apply(state, 'assign', { id: 'SH-101', run: 'RUN-11' });
  assert.throws(() => apply(state, 'hold', { id: 'SH-101', reason: 'x' }), /Only waiting/);
});

test('queue filter accepts known statuses only', () => {
  const state = seed();
  apply(state, 'filter', { filter: 'Held' });
  assert.equal(state.filter, 'Held');
  assert.throws(() => apply(state, 'filter', { filter: 'Lost' }), /queue status/);
});

test('property: random allocations never overload, cross zones, miss cutoffs or change a manifest', () => {
  for (let run = 1; run <= 300; run++) {
    const random = prng(run);
    const state = seed();
    const pick = list => list[Math.floor(random() * list.length)];
    const frozen = {};
    for (let step = 0; step < 30; step++) {
      const before = structuredClone(state);
      const action = pick(['assign', 'assign', 'assign', 'remove', 'depart', 'hold', 'release']);
      const input = { id: action === 'depart' ? pick(state.runs).id : pick(state.shipments).id, run: pick(state.runs).id, reason: 'r' };
      try {
        apply(state, action, input);
        if (action === 'depart') frozen[input.id] = JSON.stringify(state.runs.find(r => r.id === input.id).manifest);
      } catch {
        assert.deepEqual(state, before, `run ${run} step ${step}`);
      }
    }
    for (const r of state.runs) {
      assert.ok(load(state, r) <= r.capacity, `run ${run}: ${r.id} overloaded`);
      if (frozen[r.id]) assert.equal(JSON.stringify(r.manifest), frozen[r.id]);
    }
    for (const s of state.shipments.filter(x => x.run)) {
      const r = state.runs.find(x => x.id === s.run);
      assert.equal(r.zone, s.zone);
      assert.ok(r.time <= s.deadline, `run ${run}: ${s.id} misses cutoff`);
      assert.equal(s.hold, '');
    }
  }
});
