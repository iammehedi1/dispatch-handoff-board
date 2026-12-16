import { badge, button, cell, field, form, get, requiredText, requireThat, select, table } from './ui.mjs';

export const slug = 'dispatch-handoff-board';
const filters = ['All', 'Waiting', 'Allocated', 'Held', 'Departed'];
export function seed() {
  return { filter: 'All', runs: [
    { id: 'RUN-11', carrier: 'Slate Local', zone: 'Central', capacity: 8, time: '14:15', manifest: null },
    { id: 'RUN-12', carrier: 'Bay Parcel', zone: 'Harbor', capacity: 12, time: '15:15', manifest: null },
  ], shipments: [
    { id: 'SH-101', zone: 'Central', deadline: '14:30', parcels: 6, run: '', hold: '' },
    { id: 'SH-102', zone: 'Central', deadline: '16:00', parcels: 4, run: '', hold: '' },
    { id: 'SH-103', zone: 'Harbor', deadline: '15:00', parcels: 3, run: '', hold: '' },
    { id: 'SH-104', zone: 'Harbor', deadline: '16:15', parcels: 5, run: '', hold: '' },
  ] };
}
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export function isState(state) {
  return isRecord(state) && typeof state.filter === 'string'
    && Array.isArray(state.runs) && Array.isArray(state.shipments)
    && state.runs.every(run => isRecord(run)
      && typeof run.id === 'string' && typeof run.carrier === 'string'
      && typeof run.zone === 'string' && isTime(run.time)
      && isCount(run.capacity)
      && (run.manifest === null || (Array.isArray(run.manifest) && run.manifest.every(row => isRecord(row) && isCount(row.parcels)))))
    && state.shipments.every(item => isRecord(item)
      && typeof item.id === 'string' && typeof item.zone === 'string'
      && isTime(item.deadline) && isCount(item.parcels)
      && typeof item.run === 'string' && typeof item.hold === 'string')
    && state.shipments.every(item => !item.run || state.runs.some(run => run.id === item.run));
}
const assigned = (state, run) => state.shipments.filter(row => row.run === run.id);
export const load = (state, run) => (run.manifest ?? assigned(state, run)).reduce((sum, row) => sum + row.parcels, 0);
// Open runs in the shipment's zone that leave no later than its cutoff (HH:MM compares as text).
export const runsBeforeCutoff = (state, item) => state.runs.filter(run => !run.manifest && run.zone === item.zone && run.time <= item.deadline);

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
    const parcels = load(state, run);
    return `${run.id} departed with ${parcels} ${parcels === 1 ? 'parcel' : 'parcels'}.`;
  }
  const item = get(state.shipments, input.id, 'shipment');
  if (action === 'pick') {
    requireThat(status(state, item) === 'Waiting', 'Choose a shipment waiting for allocation.');
    state.pick = item.id;
    return `${item.id} selected for loading.`;
  }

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
  requireThat(run.time <= item.deadline, `${run.id} leaves at ${run.time}, after ${item.id}'s ${item.deadline} cutoff.`);
  requireThat(load(state, run) + item.parcels <= run.capacity, 'This shipment exceeds the run’s remaining capacity.');
  item.run = run.id;
  return `${item.id} allocated to ${run.id}.`;
}
export function view(state) {
  const waiting=state.shipments.filter(row=>status(state,row)==='Waiting').sort((a,b)=>a.deadline.localeCompare(b.deadline));
  const openRuns=state.runs.filter(run=>!run.manifest);
  const queue=state.shipments.filter(row=>state.filter==='All'||status(state,row)===state.filter).sort((a,b)=>a.deadline.localeCompare(b.deadline));
  return `<header class="dock-heading"><div><h1>Outbound loading board</h1><p>Assign parcels by zone, then freeze each manifest at departure.</p></div>
    <p class="cutoff">Earliest waiting cutoff <strong>${cell(waiting[0]?.deadline ?? 'Clear')}</strong></p></header>
    <section class="run-board" aria-label="Carrier loading bays">${state.runs.map(run=>{
      const used=load(state,run);
      const rows=run.manifest??assigned(state,run);
      return `<article class="dock-run"><header><div><small>${cell(run.id)} · ${cell(run.zone)}</small><h2>${cell(run.carrier)}</h2></div><time>${cell(run.time)}</time></header>
        <div class="capacity"><div><strong>${cell(used)} / ${cell(run.capacity)} parcels</strong><span>${run.manifest?'Departed':cell(run.capacity-used)+' spaces left'}</span></div>
          <meter min="0" max="${cell(run.capacity)}" value="${cell(used)}" aria-label="${cell(run.carrier)} parcels loaded">${cell(used)} of ${cell(run.capacity)}</meter></div>
        <ul class="manifest-lines">${rows.map(row=>`<li><b>${cell(row.id)}</b><span>${cell(row.parcels)} parcels</span>
          ${run.manifest?'<span>Shipped</span>':button('remove','Remove allocation',row.id)}</li>`).join('')||'<li>Waiting for allocation</li>'}</ul>
        <div class="run-tools">${run.manifest?badge('Departed'):button('depart','Mark departed',run.id,'primary')}
          ${button('export','Manifest CSV',run.id)}</div></article>`;
    }).join('')}</section>
    <section id="shipment-pool" class="shipment-pool"><header><h2>Outbound queue</h2>
      ${form('filter',[select('filter','Queue status',filters.map(value=>[value,value]),state.filter)],'Apply filter')}</header>
      ${table(['Shipment','Zone','Cutoff','Parcels','Status','Action'],queue.map(row=>[cell(row.id),cell(row.zone),cell(row.deadline),cell(row.parcels),
        `${badge(status(state,row))}<small>${cell(row.run||row.hold)}</small>${status(state,row)==='Waiting'&&!runsBeforeCutoff(state,row).length?'<small class="late">No open run leaves before this cutoff</small>':''}`,
        status(state,row)==='Waiting'?button('pick','Use shipment',row.id):status(state,row)==='Held'?button('release','Release hold',row.id):'']))}
      <div class="dock-actions"><section><h3>Allocate to a carrier</h3>${form('assign',[
        select('id','Waiting shipment',waiting.map(row=>[row.id,`${row.id} · ${row.zone}`]),waiting.some(row=>row.id===state.pick)?state.pick:undefined),
        select('run','Carrier run',openRuns.map(run=>[run.id,`${run.id} · ${run.zone}`])),
      ],'Allocate shipment')}</section><section><h3>Set a hold</h3>${form('hold',[
        select('id','Shipment to hold',waiting.map(row=>[row.id,row.id])),field('reason','Hold reason'),
      ],'Hold shipment')}</section></div></section>`;
}

export function exportRows(state, input) {
  const run = get(state.runs, input.id, 'run');
  return { name: `${run.id}-manifest`, rows: [['Run', 'Carrier', 'Zone', 'Departure', 'Manifest state'],
    [run.id, run.carrier, run.zone, run.time, run.manifest ? 'Departed' : 'Draft'],
    ['Shipment', 'Zone', 'Cutoff', 'Parcels'], ...(run.manifest ?? assigned(state, run)).map(row => [row.id, row.zone, row.deadline, row.parcels])] };
}
