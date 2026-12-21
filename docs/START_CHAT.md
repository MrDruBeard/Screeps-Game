# Start a Screeps chat

Copy the paragraph below into a new chat with repository access. Add your assignment or a reviewed handoff underneath. No previous chat is required.

> Resume MrDruBeard/Screeps-Game using the owner-authorized model (normally GPT-6.3 Low). Read current main AGENTS.md and STATUS.md via GitHub, verify the checkpoint and continue approved work.

## Progressive retrieval
Start with AGENTS, STATUS and the active assignment (target 1,000–2,000 tokens). Next retrieve relevant decision and architecture sections, source and tests (suggested 2,000–6,000 additional tokens). Retrieve archives, telemetry and logs only for evidence needed by the assignment. These are targets, not hard limits. Group independent reads at the verified SHA and reuse them across the batch. Refresh changed inputs and moving evidence such as checks, approvals and main before acting. Follow the [batch procedure](DEVELOPMENT_WORKFLOW.md) for release boundaries and blockers.

## When starting from a clean checkout

The GitHub connector works independently of local Git credentials. For main, query commit workflow runs with explicit push, workflow_run and schedule events. The default pull_request filter can return an empty list on successful main commits. Check the newest Pages publication against any cancellation. For documentation-only changes, verify the last bot deployment separately. Use one current checkpoint and treat local handoffs as historical. Follow [overlapping development](DEVELOPMENT_WORKFLOW.md); no mandatory tick or backup wait.

Run `node scripts/ai-checkpoint.js --resume` from the repository root with Node 20. No npm packages are needed. Append `--offline` for local evidence only. Verify missing or stale evidence via GitHub, including telemetry-data. Never paste credentials.

The local index flags refer to the checked-out revision. When only the tests fingerprint differs, reuse source navigation and regenerate candidate tests locally. When source or generator differs, rebuild locally. Run `npm install` before parsing or full validation. Fetch only the needed context. For the published index use the reported archive revision, not a moving branch. Offline or unverified evidence cannot authorize work.

## Session handoff (no delegation unless requested)

Run `node scripts/ai-checkpoint.js "next action" "blockers or none" /tmp/task.json`. The optional local file can contain the following fields.

```json
{"objective":"Check a regression","progress":"Reproduced locally","files":["tests/example.test.js"],"approvals":"Read-only investigation","questions":["Which behavior is intended?"],"validation":"Targeted test failed","deployment":"No upload"}
```

Review the draft before sharing. Include the relevant branch, PR, revision and links to checks. Add uncommitted work locations and dependencies the recipient needs. A new checkout cannot see uncommitted files from another machine. Keep secrets, raw Memory and transcripts out. If the owner explicitly requests delegation, give a worker only its assignment, boundaries and acceptance checks. A draft cannot grant permission or change STATUS. Preserve durable decisions in [DECISIONS](DECISIONS.md) and the single current checkpoint in [STATUS](../STATUS.md).
