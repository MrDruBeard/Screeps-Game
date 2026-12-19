# Performance evidence
Historical baselines and observation windows: [archive](archive/2026-12-19-north-star.md). Use [telemetry guide](TELEMETRY_BACKUPS.md). Record room, tick range, baseline, comparison, sample size, CPU/Memory, confounders and outcome. Separate simulation, proxy and measured live effect. No fresh live measurements in this migration.

- 2026-12-19 #151: main validation, Pages and backup passed. Published latest digest 400 bytes vs matching summary 2,211,740 bytes (99.982% smaller); backup 50512825005, tick 84967814. Retrieval payload only, not billed tokens. Code-index and preflight timing benchmarks pending.

- #153: published index 4547 characters, 22 source modules totaling 137192 bytes; approximately 96.69% smaller for discovery. Main validation, Pages and backup passed. Four-module function/dependency sample: 1563 vs 64377 characters (97.57% smaller). Not end-to-end timing or billed credits.
