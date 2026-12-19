# Architecture index
- [main](../src/main.js): room loop; [economy](../src/economy.js), [spawner](../src/spawner.js), [traffic](../src/traffic.js), [planner](../src/planner.js).
- [defense](../src/defense.js), [expedition](../src/expedition.js), [empire](../src/empire.js): growth systems.
- [reporter](../src/reporter.js), [collector](../scripts/backup-telemetry.js), [dashboard](../dashboard/README.md): observability.
- [Memory migrations](MEMORY_MIGRATIONS.md), [tests](../tests), [runbook](RUNBOOK.md).

## Runtime execution and dependencies
`src/main.js` initializes modules and role handlers once per global reset, runs version-gated migrations, cleans dead creep Memory and observes traffic. For each owned room it runs defense, traffic candidate sampling and adaptive road planning, planner (fallback roads disabled), then economy, economicPolicy (receives economy), and spawner (receives expedition). Creep roles execute after room planning and spawning; defense retreat can bypass role execution. Empire analysis runs every 500 ticks when CPU is available. Reporter captures telemetry; runtimeHeartbeat tracks phases, success and failures. The finally block attempts telemetry after earlier failures without masking the original exception.

For changes, inspect the relevant caller, module, Memory schema and reverse dependencies; use the code index and targeted test suggestions, then full validation. See [economic policy](../src/economicPolicy.js), [migrations](../src/migrations.js), [main loop](../src/main.js) and [runbook](RUNBOOK.md).
