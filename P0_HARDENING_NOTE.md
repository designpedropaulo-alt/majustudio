# Stage 6 P0 hardening

This branch hardens the current Stage 6 implementation without changing the proven ChatGPT clipboard transport.

- Canvas edges use measured rendered node geometry through ResizeObserver.
- cancelled is treated as a terminal run status in Canvas polling/UI.
- transient run polling failures back off and retry instead of abandoning the run.
- Boot closes only MAJUSTUDIO-owned marked generation tabs before stopping, restarting, or reclaiming the Image Agent.
- Browser-facing Agent control mutations are protected by the same Cloudflare Access guard as other Studio mutations.
