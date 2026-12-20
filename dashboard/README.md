# SquishyAJ Command Centre

The public site opens directly in Command Centre. Latest returns from a historical frame to the current snapshot and checks for updates. The map shows the displayed layout’s road count and labels historical times as Replay. Crew names, collection and milestones remain in the statistics panel.

Nicknames are stored by individual worker ID in browser storage. Copy family link includes a snapshot of saved names in the URL fragment. Recipients can keep the names on their own device. Keep a bookmark as a backup and use nicknames only. Clearing browser data removes the device copy. A later edit needs a new link.

## Preview

Use Node 20 or later. From the project root, supply the folder of public telemetry-data summary files, then serve the prepared dashboard. Only summaries are needed. Never copy encrypted backups or tokens into public.

~~~sh
node dashboard/bundle.cjs /path/to/backups dashboard/public/colony.json.gz
npm install --no-save --ignore-scripts three@0.164.1
cp node_modules/three/build/three.module.min.js dashboard/public/
cp node_modules/three/LICENSE dashboard/public/THREE-LICENSE.txt
cp docs/DEVELOPMENT_NORTH_STAR.md dashboard/public/north-star.md
npm run dashboard
~~~

Open http://localhost:4173 in Firefox. The Pages workflow prepares the same files. The map opens paused at the newest recorded tick. Play starts a replay. The refresh button shows snapshot age and returns to the latest tick. The site checks the telemetry branch head on opening and every five minutes while visible, with a throttled check on return. It loads only a compatible W19N23 public summary pinned to that commit. A new snapshot reloads the latest map using session storage. During replay, profile editing or another tab, use Load newer when ready. Retry keeps the last recording visible on network errors. This is snapshot data and can lag the game. The bundled replay represents the archive at publish time. Times between observations are estimates and gaps are marked.

Run npm run validate before publishing. Check latest and historical layouts, phone layout, link sharing in a fresh profile and the published Pages URL.

## Rolling replay

The Command centre slider spans the last eight hours of wall time and moves every 30 seconds or when the tab becomes visible. The playhead stops at the last captured tick. Grey sections are outside recorded coverage, rust marks gaps between observations. A cursor inside the window stays put until it ages out. Successful main-branch backups and bot uploads trigger Pages packaging to retain intermediate captures. The five-minute check can fetch the newest summary while Pages builds. An active replay can use Load newer to return to the latest recording.

## Command Centre inventory · 2026-12-20

Map retains the island, replay, traffic and road overlays, map statistics, model gallery, crew profiles, nicknames and sharing. AI Insights combines snapshot priorities, defense readiness and expenditure, planning maps, economy and workforce charts, decisions, diagnostics, region and the searchable North Star checklist.

### Awaiting owner review

Nothing below is approved for deletion. Removing a link does not unpublish a file.

| ID | Item | State and dependencies |
| --- | --- | --- |
| A | AI efficiency report and raw task benchmark | Standalone Pages files `efficiency.html` and `efficiency-benchmark.json`. No navigation link. Review website publication separately from repository tooling. |
| B | Commander’s note and owner publishing instructions | Parked in a template. Public GitHub Gist reader is inactive. External notes remain untouched. |
| C | Full Markdown viewer and prototype-branch note merge | Hidden or disabled. The active searchable checklist still needs the published `north-star.md` and canonical roadmap. |
| D | Standalone `north-star.js` parser | Published but not loaded by this interface. Documentation and dashboard tests import it. Keep the module in the repository if excluding it from Pages. |
| E | Previous perimeter ring estimate | Removed from the regional card to avoid conflicting with actual walls and gates. Underlying `regional.ringTiles` field is retained. |

Shared assets stay in use, including the public colony bundle, perimeter JSON, analytics and map scripts, Three.js and its license. The local server and its backups endpoint are development tools outside Pages.
