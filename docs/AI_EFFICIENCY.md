# Balanced AI cost policy
Owner selected 2026-12-19. Soft context targets: startup 1500 tokens; task research 8000; handoff 500; report 300. Not billing caps. Correctness, approvals and validation override budgets.
- Read AGENTS + STATUS once; batch HEAD/open PR/check queries. Read relevant functions or sections, not whole archives. Cache immutable SHA evidence within session; refresh mutable state before writes.
- Filter telemetry locally using `node scripts/telemetry-digest.js summary.json`; never print raw Memory, secrets or full frame arrays. Request only compact fields from connectors where supported. If unavailable, disclose retrieval cost.
- Use routine reasoning for straightforward work; escalate for complex debugging, architecture or risky changes. Do not assume a model or account entitlement.
- Run targeted tests during iteration; full Node 20 validation before merge. Batch workflow checks with backoff per runbook. Never skip deployment verification.
- Update STATUS once per meaningful checkpoint, changelog per release, decisions only for changed approvals. Use STATUS as the sole active checkpoint. Avoid repeating historical context in reports.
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

## Workflow audit and measurement
- `node scripts/ai-workflow-audit.js benchmark` measures local index generation and source/index bytes; compare end-to-end tasks separately using ai-efficiency-score.
- `node scripts/ai-workflow-audit.js freshness evidence.json` checks exact source SHA and telemetry age (45-minute default; conservative policy, not a guarantee).
- `node scripts/ai-workflow-audit.js locate functionName` finds candidate declaration lines; `excerpt src/file.js 1 40` reads bounded source ranges. Verify complete function and dependencies before edits.
- `node scripts/ai-workflow-audit.js tests src/file.js` suggests iteration tests including reverse dependencies; full validation remains mandatory.
- `node scripts/ai-workflow-audit.js next docs/ai-task-queue.json` selects approved ready efficiency work only while gameplay is paused. Queue is advisory, not authorization.
- `node scripts/ai-workflow-audit.js audit` checks documentation structure; semantic conflicts require review.
- `node scripts/ai-efficiency-report.js report.html` creates a local read-only dashboard report; no public dashboard changes or billing claims.

Prefer matching source and test tree fingerprints plus the index generator blob in telemetry-data/code-index.trees against `git rev-parse HEAD:src HEAD:tests HEAD:scripts/ai-code-index.js`; exact commit SHA remains the fallback. A documentation-only commit need not invalidate an unchanged index. The third fingerprint automatically detects generator changes.

## Exact function retrieval
Use `node scripts/ai-function-extract.js src/file.js functionName` for parser-backed complete named declarations and variable-bound functions. Multiple matches require disambiguation; noncomputed named object methods and function properties are supported; the index and locate command use the same parser. Use `node scripts/ai-task-benchmark.js` for equivalent function retrieval payload comparisons; this is not end-to-end agent timing or billing.

The Command Centre header links to a generated read-only efficiency report. Pages builds generate it from trusted main; it contains only aggregate local index measurements and structural audit results, no secrets or billing estimates.

Pages also publishes `efficiency-benchmark.json` with equivalent named-function retrieval measurements. The report includes these measurements; elapsed time is local extraction only, not end-to-end agent time.

### Local scenarios, 2026-12-19
Run `node scripts/ai-scenario-benchmark.js` from the root after installing dependencies. One Node 20 sample compares whole files with selective results. Each pair checks equivalent answers and runs the same targeted suite once per side. Calls count local tool requests including a four-byte test result. Timings include parsing and tests and vary with cache and load.

| Task | Response bytes | Calls | Elapsed ms |
| --- | ---: | ---: | ---: |
| Economy snapshot | 11141 → 1592 | 2 → 2 | 162 → 135 |
| Telemetry digest function | 1069 → 881 | 2 → 2 | 117 → 122 |
| Resume with instructions, checkpoint and next approved task | 4180 → 3914 | 4 → 2 | 350 → 339 |

Measured savings total 10,003 bytes. At a rough four bytes per token this suggests about 2,500 fewer input tokens. Connector traffic, agent reasoning and billed credits were not measured. Resume payloads change with STATUS and queue state. An empty approved queue returns null.

Use `node scripts/ai-workflow-audit.js tests src/diagnostics.js` for candidates (zero before, five after). Dynamic calls and renamed or deleted files can still be missed. Bare source names assume Screeps resolves matching top-level modules. Always run full validation. If parser installation or indexing fails, the backup retains the previous fingerprints. Verify freshness before use.

## VM test discovery
On the #166 tree, 14 literal joins in VM tests represented 13 distinct source/test pairs. The index found 7 before and 13 after (+198 bytes). Run `node scripts/ai-workflow-audit.js tests src/reporter.js` to see both newly linked tests. Candidate counts also rose for main (2 → 3), role.builder (0 → 1) and role.hauler (0 → 2).

The parser accepts literal `path.join(__dirname, '..', 'src', 'file.js')` and combined segments such as `'../src/file.js'` for indexed files. It never evaluates test code. A path hint can be unused or shadowed. Always run full Node 20 validation.

On #167, neither utils nor role.builder selected container-maintenance. Declaring its two paths explicitly preserves VM load order and adds this test to each list (9 → 10 and 1 → 2). The remaining dynamic loader in telemetryResilience already appears for both utils and upgradeBudget through reverse dependencies. Recheck when those dependencies change.
