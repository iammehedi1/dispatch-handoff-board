# dispatch-handoff-board

Dispatch Handoff: a browser-only outbound loading board. Allocate waiting shipments to carrier runs by zone, capacity and cutoff time, hold the ones that cannot go, and freeze each run's manifest at departure. All data is synthetic.

[![CI](https://github.com/iammehedi1/dispatch-handoff-board/actions/workflows/ci.yml/badge.svg)](https://github.com/iammehedi1/dispatch-handoff-board/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/iammehedi1/dispatch-handoff-board)](https://github.com/iammehedi1/dispatch-handoff-board/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Live demo:** https://iammehedi1.github.io/dispatch-handoff-board/

![Two carrier runs, one departed with a frozen manifest, and an outbound queue flagging shipments that no open run can reach before their cutoff](docs/screenshot.webp)

## Why it exists

At the dock, a parcel goes wrong in predictable ways: it is loaded on a van for the wrong zone, the van is overloaded, it rides a run that leaves after the customer's cutoff, or someone edits a manifest after the truck has left. This demo keeps those rules in one tested module that the page runs unchanged.

## Quick start

```sh
git clone https://github.com/iammehedi1/dispatch-handoff-board.git
cd dispatch-handoff-board
npm test          # 15 tests, no dependencies to install
npm start         # serves on http://127.0.0.1:11706
```

Node 22+ for the tests, Python 3 for the static server.

## Example output

`npm run sample` replays a fixed session through `project.mjs` and writes [`docs/sample-session.txt`](docs/sample-session.txt) and [`docs/sample-manifest-RUN-11.csv`](docs/sample-manifest-RUN-11.csv). CI regenerates both and fails on any difference.

```text
error assign  {"id":"SH-101","run":"RUN-12"}   The carrier run serves a different zone.
ok    assign  {"id":"SH-101","run":"RUN-11"}   SH-101 allocated to RUN-11.
error assign  {"id":"SH-102","run":"RUN-11"}   This shipment exceeds the run's remaining capacity.
error assign  {"id":"SH-103","run":"RUN-12"}   RUN-12 leaves at 15:15, after SH-103's 15:00 cutoff.
ok    hold    {"id":"SH-103",...}              SH-103 held.
ok    depart  {"id":"RUN-11"}                  RUN-11 departed with 6 parcels.
error remove  {"id":"SH-101"}                  Only a pending allocation can be removed.

Run     Carrier      Zone     Leaves  Load
RUN-11  Slate Local  Central  14:15   6/8  departed
RUN-12  Bay Parcel   Harbor   15:15   5/12  departed
```

## How it works

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Held: hold (reason required)
  Held --> Waiting: release
  Waiting --> Allocated: assign (same zone, fits capacity, run leaves by cutoff)
  Allocated --> Waiting: remove allocation
  Allocated --> Departed: run departs (manifest frozen)
  Departed --> [*]
```

- `project.mjs` holds the rules; the page (`app.mjs`), the tests and `scripts/sample.mjs` import it.
- **Status is derived.** A shipment's status comes from its hold, its run and whether that run has a manifest, so there is no status field to fall out of sync.
- **Frozen manifest.** Departure copies the allocated shipments into the run. Load, the CSV and status read that copy, so later edits to a shipment cannot change what left.
- **Cutoff check.** A run may take a shipment only if it leaves at or before the shipment's cutoff; the queue flags waiting shipments that no open run can reach, so they are held or rebooked instead of missed.

## Business rules

| Rule | Behaviour | Test |
|---|---|---|
| Zone | Runs carry only their own zone | `assignments honor capacity, zone and eligibility` |
| Capacity | Load never exceeds run capacity; filling exactly is allowed | same, `capacity is inclusive...` |
| Cutoff | Run departure must be no later than the shipment cutoff; unreachable shipments are flagged | `a run that leaves after a shipment cutoff...` |
| Departure | Needs at least one shipment; once departed the manifest, load and CSV are fixed | `removal before departure and immutable manifest...`, `an empty run cannot depart` |
| Holds | Reason required; only waiting shipments; held shipments cannot be allocated | `holds need a reason...` |
| Property | 300 seeded random sessions: no overload, no cross-zone or late allocation, no held shipment on a run, departed manifests never change | `property: random allocations...` |

## Tests and compatibility

| Check | Where | Version |
|---|---|---|
| `npm run coverage` (node:test, 15 tests incl. shared `ui.mjs` parser and CSV tests) | local and CI | Node 22 (CI), Node 23 (local) |
| `npm run sample` + `git diff --exit-code docs/` | CI | Node 22 |
| Browser: 1440x900 and 390x844, tab order, focus ring, 44px targets, contrast, allocate-depart-export flow | local and published Pages URL | Playwright Chromium |
| `impeccable detect` design lint | local and published Pages URL | |

## Compared with real tools

Shipping and TMS software (ShipStation, Shippo, ShipHero, carrier dock-scheduling tools) handles labels, rates, carrier APIs, scanning and proof of delivery. This demo has none of that. It shows the allocation and manifest rules of a loading dock in one readable, tested file.

## Limits

- Times are same-day `HH:MM` strings; no dates, time zones or overnight runs.
- Capacity is parcel count only, not weight or volume.
- One browser, `localStorage`; no carrier is booked.

## Related demos

- [wholesale-order-desk](https://github.com/iammehedi1/wholesale-order-desk): where the outbound orders come from.
- [studio-booking-board](https://github.com/iammehedi1/studio-booking-board): another capacity-and-time-slot problem, for rooms.
- [repair-workshop-desk](https://github.com/iammehedi1/repair-workshop-desk): a repair tag moving through intake, diagnosis and pickup.

## License

MIT. Fonts are under the SIL Open Font License; see `fonts/`.
