# Balanced AI cost policy
Owner selected 2026-12-19. Soft context targets: startup 1500 tokens; task research 8000; handoff 500; report 300. Not billing caps. Correctness, approvals and validation override budgets.
- Read AGENTS + STATUS once; batch HEAD/open PR/check queries. Read relevant functions or sections, not whole archives. Cache immutable SHA evidence within session; refresh mutable state before writes.
- Filter telemetry locally using `node scripts/telemetry-digest.js summary.json`; never print raw Memory, secrets or full frame arrays. Request only compact fields from connectors where supported. If unavailable, disclose retrieval cost.
- Use routine reasoning for straightforward work; escalate for complex debugging, architecture or risky changes. Do not assume a model or account entitlement.
- Run targeted tests during iteration; full Node 20 validation before merge. Batch workflow checks with backoff per runbook. Never skip deployment verification.
- Update STATUS once per meaningful checkpoint, changelog per release, decisions only for changed approvals. Storyboard points to STATUS. Avoid repeating historical context in reports.
- Track input characters, tool calls, test runs and elapsed time when available; actual billed tokens/credits only from authoritative usage data. Do not invent savings. Compare equivalent tasks.

## Automated retrieval
- Prefer telemetry-data/latest-digest.json; historical digests accompany scheduled backups. Missing digest: use offline extractor; never assume freshness.
- Run `node scripts/ai-preflight.js` from repository root (Git and optional authenticated gh). Null means unavailable; reconcile remote state before writes.
- Run `node scripts/ai-code-index.js keyword` for approximate function/dependency/test navigation. Verify matches; not a complete AST or test coverage map.
- Run `node scripts/ai-regression.js before.json after.json` on comparable digests. Snapshot differences are not causal or sustained throughput evidence.

## Context automation
- Retrieve telemetry-data/code-index.json and code-index.sha together; compare SHA with current source before trusting the index. Publication follows backup cadence.
- `node scripts/ai-context.js economy|infrastructure|exploration|telemetry [index.json]` selects candidate modules and tests; read applicable decisions and verify dependencies.
- `node scripts/ai-checkpoint.js "next action" "blockers or none"` drafts a checkpoint; review before updating STATUS.
- `node scripts/ai-efficiency-score.js before.json after.json` compares equivalent task identifiers and observed retrievedBytes, toolCalls, testRuns, elapsedMs. Missing values remain unknown. No automatic billing estimates.
