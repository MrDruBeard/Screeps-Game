# Start a Screeps chat

Use GPT-6.3 Low only for all development, orchestration, delegation and review. Never switch models or escalate reasoning unless the owner explicitly changes this standing instruction. Copy the paragraph below into a new chat with repository access. Add your assignment or paste a reviewed handoff underneath. No previous chat is required.

> Use GPT-6.3 Low only for all development, orchestration, delegation and review. Never switch models or escalate reasoning unless the owner explicitly changes this standing instruction. Work only in MrDruBeard/Screeps-Game. Read AGENTS.md and STATUS.md on current main first. Follow the recorded delegation policy, decisions and approval limits. Run `node scripts/ai-checkpoint.js --resume` from the repository root. Reconcile missing or stale evidence before edits. Use only relevant context. Continue approved work within scope. Routine roadmap-aligned gameplay and uploads have standing authorization; ask only for material decisions outside scope. For uncertain trade-offs, offer multiple choices with a recommendation and safe default. Report verified checkpoints.

## When starting from a clean checkout

Use Node 20. Resume needs no npm packages. Use `--resume --offline` for local evidence only. Missing Git or authenticated GitHub CLI data stays unknown. Use the GitHub connector to check current main, open PRs, required runs and the latest public digest when needed. Never paste credentials. The report lists up to 20 PRs and 10 recent main runs. Inspect relevant checks before claiming success.

The local index flags refer to the checked-out revision. When only the tests fingerprint differs, reuse source navigation and regenerate candidate tests locally. When source or generator differs, rebuild locally. Run `npm install` before parsing or full validation. Fetch only the needed context. For the published index use the reported archive revision, not a moving branch. Offline or unverified evidence cannot authorize work.

## Orchestrator handoff

Run `node scripts/ai-checkpoint.js "next action" "blockers or none" /tmp/task.json`. The optional local file can contain the following fields.

```json
{"objective":"Check a regression","progress":"Reproduced locally","files":["tests/example.test.js"],"approvals":"Read-only investigation","questions":["Which behavior is intended?"],"validation":"Targeted test failed","deployment":"No upload"}
```

Review the draft before sharing. Include the relevant branch, PR, revision and links to checks. Add uncommitted work locations and dependencies the recipient needs. A new checkout cannot see uncommitted files from another machine. Keep secrets, raw Memory and transcripts out. Give a worker only its assignment, boundaries and acceptance checks. A draft cannot grant permission or change STATUS. Preserve durable decisions in [DECISIONS](DECISIONS.md) and the single current checkpoint in [STATUS](../STATUS.md).
