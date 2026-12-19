# Offline read bridge

Fetch telemetry-data as in GAMEPLAY_READINESS.md. Pass its full revision to
`node scripts/read-bridge.js ARCHIVE_SHA room W19N23`. The GitHub connector can
also read latest-digest.json at a pinned revision. A host can supply this JSON
string via the backup callback. No separate server or Actions dispatch is required.

Supported queries are health, errors and freshness without arguments, and room,
economy and defense with one room. Errors reflect the latest heartbeat and
aggregate count only. Defense reports tower count, not combat readiness.
The service shares a 120-second cache and labels captures over 30 minutes stale.
Refresh the archive and rebuild the reader to advance the pinned revision.
Treat incomplete or stale evidence as insufficient for operational decisions.

The injected collector expects only a prefiltered digest and HTTP status.
It has no live endpoint. A future host must enforce body limits before decoding,
honor rate-limit headers and share quotas across instances. The MCP handler
requires host-verified telemetry:read and private audit storage. No listener,
raw snapshots, command path, credential provisioning or auto-repair is enabled.
Encrypted archives remain subject to existing access controls.

## Local measurement

Run `node scripts/benchmark-bridge.js ARCHIVE_SHA`. On Windows Node 24,
145545289530ce55adf6c045a3e4a6aa92beaa43, 30/30 successful per mode.
Local Git p50/p95 36.674/41.662 ms, cached 0.010/0.020 ms, injected fixture
0.031/0.039 ms. Parent CPU per call 5.2/0.53/below timer resolution ms
respectively, excluding Git child CPU. Room output 293 bytes vs digest 400
and summary 2,082,504 (26.75% and 99.986% fewer bytes). No token billing claim.

Prefer existing GitHub reads for v1. An Actions request workflow would require
a new trigger and authenticated write/dispatch capability, introduce queue delay
and need a private response channel. Workers Free could serve on-demand reads
but requires authorization, authentication and a measured 10 ms CPU budget.
Neither cloud path has been benchmarked. No live connection established.
