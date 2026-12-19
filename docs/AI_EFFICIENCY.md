# Balanced AI cost policy
Owner selected 2026-12-19. Soft context targets: startup 1500 tokens; task research 8000; handoff 500; report 300. Not billing caps. Correctness, approvals and validation override budgets.
- Read AGENTS + STATUS once; batch HEAD/open PR/check queries. Read relevant functions or sections, not whole archives. Cache immutable SHA evidence within session; refresh mutable state before writes.
- Filter telemetry locally using `node scripts/telemetry-digest.js summary.json`; never print raw Memory, secrets or full frame arrays. Request only compact fields from connectors where supported. If unavailable, disclose retrieval cost.
- Use routine reasoning for straightforward work; escalate for complex debugging, architecture or risky changes. Do not assume a model or account entitlement.
- Run targeted tests during iteration; full Node 20 validation before merge. Batch workflow checks with backoff per runbook. Never skip deployment verification.
- Update STATUS once per meaningful checkpoint, changelog per release, decisions only for changed approvals. Storyboard points to STATUS. Avoid repeating historical context in reports.
- Track input characters, tool calls, test runs and elapsed time when available; actual billed tokens/credits only from authoritative usage data. Do not invent savings. Compare equivalent tasks.
