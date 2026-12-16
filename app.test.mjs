import assert from 'node:assert/strict';
import { test } from 'node:test';

function mount(savedValue, { removeItem = () => {} } = {}) {
  const feedback = { textContent: '', dataset: {}, focus() {} };
  const main = { innerHTML: '', addEventListener() {}, querySelectorAll() { return []; } };
  const link = { href: '', dataset: { repo: '' }, textContent: '' };
  const reset = { addEventListener(event, handler) { reset.click = handler; } };
  globalThis.location = { hostname: '127.0.0.1' };
  globalThis.localStorage = { getItem: () => savedValue, setItem() {}, removeItem };
  globalThis.document = {
    querySelector(selector) {
      if (selector === '[data-repo]') return link;
      if (selector === '#workspace') return main;
      if (selector === '#feedback') return feedback;
      if (selector === '#reset-demo') return reset;
      return null;
    },
  };
  return { feedback, main, reset };
}

test('malformed saved state falls back to seed data instead of crashing the page', async () => {
  const saved = JSON.stringify({
    version: 1,
    data: { filter: 'All', runs: [], shipments: [{ id: 'SH-1', zone: 'Central', deadline: '10:00', parcels: 1, run: 'RUN-missing', hold: '' }] },
  });
  const { feedback, main } = mount(saved);
  await import(new URL('./app.mjs?malformed-saved-state', import.meta.url));
  assert.match(main.innerHTML, /Outbound loading board/);
  assert.match(feedback.textContent, /could not be read/);
});

test('reset still redraws the seed board when stored data cannot be removed', async () => {
  const { main, reset } = mount(null, { removeItem() { throw new Error('storage blocked'); } });
  await import(new URL('./app.mjs?reset-storage-failure', import.meta.url));
  assert.doesNotThrow(() => reset.click());
  assert.match(main.innerHTML, /Outbound loading board/);
});
