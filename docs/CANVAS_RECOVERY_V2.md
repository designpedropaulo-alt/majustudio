# Canvas recovery V2

This recovery keeps persisted Canvas boards readable across UI/runtime upgrades.

- A malformed legacy generation config falls back to the current default config instead of invalidating the whole board.
- Unknown stale nodes are skipped while valid nodes are preserved.
- Edges that point to skipped nodes are removed during normalization.
- The server/client persistence format remains Canvas board version 2.
