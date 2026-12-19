# Read bridge

## Offline reader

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

## Cloudflare Worker local replay

Use Node 20 and install miniflare@3.20250718.3 in an isolated tools directory.
Set NODE_PATH to that directory's node_modules. From the repository root run
`node worker/replay.cjs ARCHIVE_SHA` with the full local telemetry-data commit.
The harness reads only latest-digest.json. Miniflare binds loopback, blocks
outbound fetches and supplies a mock authorization decision. It checks denied
access, unsupported requests and 30 room reads, then disposes the runtime.
No Wrangler deployment config, credentials, account or cloud resources needed.

GET /v1/health, /v1/errors, /v1/freshness and /v1/{room,economy,defense}/W19N23
share the bridge core. Requests outside the local harness are disabled by
default. Never deploy the mock. Production would require a verified identity
bound to each request, audit logging, quotas and an approved digest source.

Archive ac0c8955358c11cb29540bf874a4c15655808d1e, Windows Node 20, local
Miniflare 30/30 room reads, p50 2.91 ms and p95 4.08 ms. Local elapsed time
includes the emulator, not a measurement of Workers CPU or network latency.

## Private edge candidate (PR #185)

The entry point is worker/edge.mjs. Never deploy the local replay harness.
The account has an owner-only Access application for screeps-bridge.squishyaj.workers.dev.
Saving a policy does not establish an active seat or a working login. Confirm both
free plans, owner access, review and release gates first. Keep previews disabled.

Use worker/wrangler.example.json as a template outside version control.
Bind AUDIT to a dedicated D1 database initialized with worker/audit.sql.
Set ISSUER to the HTTPS Access team origin without a trailing slash, AUDIENCE
to the application AUD tag and OWNER_EMAIL to the exact allowed email using
private Worker bindings. No credentials or identifiers belong in source.
LIMITER throttles the room per location, not globally. The private audit is
a bounded sample of up to 1,024 decisions with random replacement, not a
complete history. Rate-limited attempts exit before the decision log.
Do not enable the workers.dev route before confirming the Access policy.

The edge accepts GET /, /report and /v1/report/W19N23. Check denial without a
session, sign in as the owner, compare the tick with a fresh telemetry-data
digest and confirm a new tick after the cache window. Inspect audit decisions.
On failure disable the route and retain Access protection. No game commands.
