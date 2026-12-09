# Dispatch Handoff

A fictional warehouse shift board. Allocate waiting shipments by zone and parcel capacity, mark a run departed and export its frozen manifest. Holds suppress allocation until released, and the deadline-sorted queue keeps open work visible.

[Open the demo](https://iammehedi1.github.io/dispatch-handoff-board/) · [CI runs](https://github.com/iammehedi1/dispatch-handoff-board/actions)

Allocate SH-101 to RUN-11, then try adding SH-102. The run has only two parcels of space left. Remove the first shipment, allocate the second, mark departed and export the manifest. Edits stay in the browser.

Run `npm test` and `npm start` with Python 3 at `http://localhost:8000`.
