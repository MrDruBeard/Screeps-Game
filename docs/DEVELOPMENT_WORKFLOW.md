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

Work on independent tasks while checks run; do not delegate without permission. Use separate branches for independent work, refresh against main and revalidate if the tree changes. Batch related edits atomically when supported. Check workflows at natural task boundaries; record pending evidence before ending. Never merge before exact-head PR validation. Deployment may reuse successful PR validation only when merged and validated trees match; otherwise full validation is mandatory. Keep main checks independent. Upload verification is blocking for release confirmation, not independent development. Backups and Midnight monitoring remain nonblocking. Cache npm downloads using package.json because no lockfile is currently tracked; retain npm install until a reviewed lockfile exists. Cancel obsolete validation per PR/ref. Pages follows public inputs and scheduled recordings. Measure queue, validation and upload durations before claiming savings.
