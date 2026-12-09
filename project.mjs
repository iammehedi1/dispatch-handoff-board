import { badge, button, cell, field, form, get, requiredText, requireThat, select, table } from './ui.mjs';

export const slug = 'dispatch-handoff-board';
const filters = ['All', 'Waiting', 'Allocated', 'Held', 'Departed'];
export function seed() {
  return { filter: 'All', runs: [
    { id: 'RUN-11', carrier: 'Slate Local', zone: 'Central', capacity: 8, time: '15:00', manifest: null },
    { id: 'RUN-12', carrier: 'Bay Parcel', zone: 'Harbor', capacity: 12, time: '15:45', manifest: null },
  ], shipments: [
    { id: 'SH-101', zone: 'Central', deadline: '14:30', parcels: 6, run: '', hold: '' },
    { id: 'SH-102', zone: 'Central', deadline: '16:00', parcels: 4, run: '', hold: '' },
    { id: 'SH-103', zone: 'Harbor', deadline: '15:30', parcels: 3, run: '', hold: '' },
    { id: 'SH-104', zone: 'Harbor', deadline: '16:15', parcels: 5, run: '', hold: '' },
  ] };
}
const assigned = (state, run) => state.shipments.filter(row => row.run === run.id);
export const load = (state, run) => (run.manifest ?? assigned(state, run)).reduce((sum, row) => sum + row.parcels, 0);
export function status(state, item) {
  if (item.hold) return 'Held';
  if (!item.run) return 'Waiting';
  return get(state.runs, item.run).manifest ? 'Departed' : 'Allocated';
}
export function apply(state, action, input) {
  if (action === 'filter') {
    requireThat(filters.includes(input.filter), 'Choose a queue status.');
    state.filter = input.filter;
    return `Showing ${input.filter.toLowerCase()} shipments.`;
  }
  if (action === 'depart') {
    const run = get(state.runs, input.id, 'carrier run');
    requireThat(!run.manifest, 'This run has already departed.');
    const items = assigned(state, run);
    requireThat(items.length, 'Allocate at least one shipment before departing.');
    run.manifest = structuredClone(items);
    return `${run.id} departed with ${load(state, run)} parcels.`;
  }
  const item = get(state.shipments, input.id, 'shipment');
  if (action === 'remove') {
    requireThat(status(state, item) === 'Allocated', 'Only a pending allocation can be removed.');
    item.run = '';
    return `${item.id} returned to the waiting queue.`;
  }
  if (action === 'hold') {
    requireThat(status(state, item) === 'Waiting', 'Only waiting shipments can be held.');
    item.hold = requiredText(input.reason, 'Hold reason', 100);
    return `${item.id} held.`;
  }
  if (action === 'release') {
    requireThat(status(state, item) === 'Held', 'This shipment is not on hold.');
    item.hold = '';
    return `Hold released for ${item.id}.`;
  }
  requireThat(action === 'assign' && status(state, item) === 'Waiting', 'Only waiting shipments can be allocated.');
  const run = get(state.runs, input.run, 'carrier run');
  requireThat(!run.manifest, 'This run has already departed.');
  requireThat(run.zone === item.zone, 'The carrier run serves a different zone.');
  requireThat(load(state, run) + item.parcels <= run.capacity, 'This shipment exceeds the run’s remaining capacity.');
  item.run = run.id;
  return `${item.id} allocated to ${run.id}.`;
}
export function view(state) {
  const queue = state.shipments.filter(row => state.filter === 'All' || status(state, row) === state.filter)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const waiting = state.shipments.filter(row => status(state, row) === 'Waiting').sort((a, b) => a.deadline.localeCompare(b.deadline));
  const openRuns = state.runs.filter(run => !run.manifest);
  return { facts: [['Waiting shipments', waiting.length], ['Earliest waiting cutoff', waiting[0]?.deadline ?? 'Clear'],
      ['Open runs', openRuns.length]],
    panels: [
      { title: 'Outbound queue', hint: 'Sorted by shipment cutoff. Holds stay visible until released.',
        content: form('filter', [select('filter', 'Queue status', filters.map(value => [value, value]), state.filter)], 'Apply filter') +
          table(['Shipment', 'Zone / cutoff', 'Parcels', 'Status'], queue.map(row => [
            cell(row.id), `${cell(row.zone)}<small>${cell(row.deadline)}</small>`, row.parcels,
            `${badge(status(state, row))}<small>${cell(row.run || row.hold)}</small>`,
          ])) +
          form('assign', [
            select('id', 'Waiting shipment', waiting.map(row => [row.id, `${row.id} · ${row.zone}`])),
            select('run', 'Carrier run', openRuns.map(run => [run.id, `${run.id} · ${run.zone}`])),
          ], 'Allocate shipment') },
      { title: 'Carrier runs', hint: 'Departure freezes the manifest.',
        content: state.runs.map(run => `<section class="dock-run"><h3>${cell(run.carrier)} <small>${cell(run.id)}</small></h3>
          <p>${cell(run.zone)} · ${cell(run.time)} · ${load(state, run)}/${run.capacity} parcels</p><p>${run.manifest ? badge('Departed') : badge((run.capacity - load(state, run)) + ' capacity left')}</p>
          <div class="toolbar">${run.manifest ? '' : button('depart', 'Mark departed', run.id, 'primary')} ${button('export', 'Manifest CSV', run.id)}</div>
          ${assigned(state, run).map(row => `<p>${cell(row.id)} · ${row.parcels} parcels ${run.manifest ? '' : button('remove', 'Remove allocation', row.id)}</p>`).join('')}</section>`).join('') },
      { title: 'Shipment exceptions', wide: true,
        content: form('hold', [
          select('id', 'Shipment to hold', waiting.map(row => [row.id, row.id])),
          field('reason', 'Hold reason'),
        ], 'Hold shipment') + table(['Shipment', 'Reason', 'Action'], state.shipments.filter(row => row.hold).map(row => [
          cell(row.id), cell(row.hold), button('release', 'Release hold', row.id),
        ]), 'No shipments are on hold.') },
    ],
  };
}
export function exportRows(state, input) {
  const run = get(state.runs, input.id, 'run');
  return { name: `${run.id}-manifest`, rows: [['Run', 'Carrier', 'Zone', 'Departure', 'Manifest state'],
    [run.id, run.carrier, run.zone, run.time, run.manifest ? 'Departed' : 'Draft'],
    ['Shipment', 'Zone', 'Cutoff', 'Parcels'], ...(run.manifest ?? assigned(state, run)).map(row => [row.id, row.zone, row.deadline, row.parcels])] };
}
