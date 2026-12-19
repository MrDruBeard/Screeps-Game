# Current checkpoint
Next: review the local Worker results and keep hosting off. Node 20 passed 288 tests including Worker regressions. Before any cloud trial, agree on authenticated access, private auditing, digest delivery and deployment scope. No production identity or live API connection has been tested.

2026-12-19 UTC · feature/cloudflare-local-digest · evidence baseline main f1e9c2dc7549e53318258a30a4b56bd717752d88 (#178). #177 merged d9f5f25, main 50549603276 passed. #178 main 50549696752 passed. Combined Node 20 suite 284 passed. No bot or Pages trigger for either feature. #179 Pages 50549091782 published the roadmap. #160 superseded.

Owner approved automatic merges of validated, approved features subject to required reviews and checks. Never merge across an unauthorized upload boundary. Cloudflare option A is local only. See docs/READ_BRIDGE.md and docs/DECISIONS.md.

Archive ac0c8955358c11cb29540bf874a4c15655808d1e, shard3 22:37 UTC, heartbeat 84973195, zero consecutive failures and telemetry errors. Local Miniflare replay passed 30/30 room reads. No hosted CPU or latency claim. Offline perimeter proposals remain inactive.

Screeps-Game is the sole active repository. Gameplay development resumed by explicit owner request. Live activation and uploads remain approval-gated. The deployed bot and scheduled backups should continue.


## Offline MCP adapter failure handling
2026-12-19: feature/mcp-auth-failure-audit is based on dc49d68. Local Node 24 npm run validate passed 290/290 tests with a temporary LF workflow checkout workaround, restored afterward. Authorizer failures deny and attempt audit; audit failures block reads. Independent review and Node 20 CI remain pending. This is not production identity, durable audit, or an MCP transport; hosting remains off and remote operations require scoped approval.
