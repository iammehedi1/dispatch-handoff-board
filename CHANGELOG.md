# Changelog

## 1.1.1 - 2026-12-17

- Departed run boards render the frozen manifest snapshot rather than the live shipments, so a later shipment change cannot alter the displayed parcels; load and CSV were already frozen.
- All state-derived values rendered by the board view are HTML-escaped, including cutoff times, parcel counts and capacities.
- Saved demo data is validated before use: malformed shapes, invalid HH:MM times or missing run references fall back to the seed data instead of crashing; reset still redraws the seed board if storage refuses removal.
- `whole` accepts decimal digit strings only, rejecting exponent, hex/binary/octal, decimal-point, signed and boolean values; `requiredText` counts Unicode code points so emoji length is measured as characters, not UTF-16 code units.
- Tests: 15 to 22, covering the frozen display, view escaping, saved-state validation/bootstrap, strict `whole` parsing and Unicode text length.

## 1.1.0 - 2026-12-16

- Cutoff rule: a run can take a shipment only if it leaves at or before the shipment's cutoff; the queue flags waiting shipments that no open run can reach. Seed run times adjusted (RUN-11 14:15, RUN-12 15:15) and SH-103 given a 15:00 cutoff to show the case.
- "1 parcel" grammar in departure messages.
- Errors appear next to the form that caused them; single-field forms also get `aria-invalid`; error text uses a light red that passes contrast on the dark theme.
- Header links and all controls are 44px targets; synthetic-data note and "Reset demo data".
- Tests: 2 to 15, including exact-capacity, cutoff, hold rules, a seeded 300-session property test and shared `ui.mjs` tests.
- `scripts/sample.mjs` writes `docs/sample-session.txt` and `docs/sample-manifest-RUN-11.csv`; CI fails if they drift.
- CI: one workflow with cancel-in-progress; Pages deployed from Actions with only the app files; artifact named per run attempt. MIT LICENSE added.

## 1.0.0 - 2026-12-09

- First public version: zone and capacity allocation, holds, departure with frozen manifest, manifest CSV.
