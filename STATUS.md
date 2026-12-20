# Current checkpoint

Next: verify native discovery, add private alerts and read-only diagnostics. Hold private live reads until separate approval. Never connect raw Memory to public tools.

Cleanup on feature/reconcile-bridge based on e97ece6. #160 and #184 superseded. Consolidated #181, #182, #183, #185 and #186 with 34 combined tests passing locally. Edge and perimeter remain offline. No Worker changes deployed.

2026-12-20 00:20 UTC · feature/private-telemetry-insights · main dc49d683e939c3ea2035f97c10f81700cc745023.
Node 24 targeted tests 5/5 (mock live transport). Real digest replay ac0c8955
to 67be3b09, Dec 19 22:37–23:59 UTC, 84973195 to 84974438. W19N23 surplus
800/800, 67 roads, one tower and zero errors at both endpoints. See docs/READ_BRIDGE.md.
No credentialed probe or gameplay upload. Check CI and Pages on the PR.

Public starter #186 at 8eaed9c passed CI 50557504311. Its deployed /check
returned 5/5 at tick 84974438. Native tool discovery still unavailable.
Private #185 remains separate. Gameplay changes and uploads deferred.

Screeps-Game is the sole active repository. Gameplay development resumed by explicit owner request. Live activation and uploads remain approval-gated. The deployed bot and scheduled backups should continue.
