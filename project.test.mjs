import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, exportRows, load, seed } from './project.mjs';
test('assignments honor capacity, zone and eligibility', () => {
  const state = seed();
  assert.throws(() => apply(state,'assign',{id:'SH-101',run:'RUN-12'}), /different zone/);
  apply(state,'assign',{id:'SH-101',run:'RUN-11'});
  assert.throws(() => apply(state,'assign',{id:'SH-101',run:'RUN-11'}), /waiting/);
  assert.throws(() => apply(state,'assign',{id:'SH-102',run:'RUN-11'}), /capacity/);
  assert.equal(load(state,state.runs[0]),6);
});
test('removal before departure and immutable manifest afterward', () => {
  const state = seed();
  apply(state,'assign',{id:'SH-101',run:'RUN-11'});
  apply(state,'remove',{id:'SH-101'});
  apply(state,'assign',{id:'SH-102',run:'RUN-11'});
  apply(state,'depart',{id:'RUN-11'});
  assert.throws(() => apply(state,'remove',{id:'SH-102'}), /pending/);
  assert.throws(() => apply(state,'depart',{id:'RUN-11'}), /already departed/);
  assert.deepEqual(exportRows(state,{id:'RUN-11'}).rows.at(-1),['SH-102','Central','16:00',4]);
});
