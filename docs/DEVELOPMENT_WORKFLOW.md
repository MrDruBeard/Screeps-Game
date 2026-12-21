# Overlapping development

Owner-approved B/B/B/B, 2026-12-20. Illustrative timing, not measured duration.

```mermaid
gantt
 title Overlapping development
 dateFormat X
 axisFormat %s
 section Agent
 Develop A :a, 0, 2
 Develop independent B :b, 2, 6
 section CI
 Validate A :v, 2, 4
 Validate B :w, 6, 8
 section Release
 Deploy A :d, 4, 6
```

## Coordinated releases

1. Define one outcome, acceptance criteria and rollback plan. Group related implementation, tests and documentation on one branch in one PR. Split independent risks, different approval scopes or changes that require live evidence between releases. Keep emergency recovery independently releasable.
2. Pin the base revision. Use GPT batch mode when available and group independent reads. Reuse verified files until their revision changes. Commit related files atomically when supported. Otherwise finish and inspect the combined diff before requesting validation.
3. Run focused checks while editing and full [runbook](RUNBOOK.md) validation together on the finished batch. Preserve every regression test, simulation requirement and review. Verify current main, approvals and successful PR checks for the exact final head. Merge with that SHA as a precondition. Revalidate any revised head.
4. Plan one authorized bot upload per release. Keep intermediate steps on the branch. Documentation alone never warrants an upload. Confirm exact active World branch and module contents before reporting deployment. Track runtime observations separately. Preserve security, Memory, recovery, reserves and continuous backups.
5. During CI or upload continue independent authorized work within the current phase. Report milestones, material blockers and decisions together. Update the [checklist](DEVELOPMENT_NORTH_STAR.md), [durable decisions](DECISIONS.md) and [checkpoint](../STATUS.md) in the same batch as applicable. Record the verified baseline and pending evidence there, then link final checks, merge SHA and deployment evidence in the handoff. Reconcile pending entries at the next authorized update.
6. Group strategic questions into A–D options with trade-offs, a recommendation and safe default. Leave affected work pending explicit approval.

## Blockers

Try the applicable authorized tool first. Check inputs and distinguish authentication or permission errors, rate limits, missing execution capabilities and confirmed service outages. Respect retry windows, use authorized alternatives and report sanitized evidence, unresolved scope and the next safe action. An empty result alone cannot establish an outage.

## Overlap and CI

Work on independent tasks while checks run; do not delegate without permission. Use separate branches for independent work, refresh against main and revalidate if the tree changes. Batch related edits atomically when supported. Check workflows at natural task boundaries; record pending evidence before ending. Never merge before exact-head PR validation. Deployment may reuse successful PR validation only when merged and validated trees match; otherwise full validation is mandatory. Keep main checks independent. Upload verification is blocking for release confirmation, not independent development. Backups and Midnight monitoring remain nonblocking. Cache npm downloads using package.json because no lockfile is currently tracked; retain npm install until a reviewed lockfile exists. Cancel obsolete validation per PR/ref. Pages follows public inputs and scheduled recordings. Measure queue, validation and upload durations before claiming savings.
