# Dispatch Handoff

A fictional warehouse shift board. Allocate waiting shipments by zone and parcel capacity, mark a run departed and export its frozen manifest. Holds suppress allocation until released, and the deadline-sorted queue keeps open work visible.

Prepared for GitHub Pages. Use the local run instructions below to try the demo.

Allocate SH-101 to RUN-11, then try adding SH-102. The run has only two parcels of space left. Remove the first shipment, allocate the second, mark departed and export the manifest. Edits stay in the browser.

Run `npm test` and `npm start` with Python 3 at `http://localhost:8000`.
