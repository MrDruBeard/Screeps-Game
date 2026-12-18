# SquishyAJ Observatory

The public site opens on the guided island. The Command centre button keeps the same renderer and exposes historical playback, diagnostics and the North Star. Append #command to open that mode directly.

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

Open http://localhost:4173 in Firefox. The Pages workflow prepares the same files. The site also checks for a newer compatible W19N23 summary. The bundled replay represents the archive at publish time. Times between observations are estimates and gaps are marked.

Run npm run validate before publishing. Check both visitor and technical modes, phone layout, link sharing in a fresh profile and the published Pages URL.
