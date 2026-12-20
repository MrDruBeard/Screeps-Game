const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, 'public');
const PORT = Number(process.env.DASHBOARD_PORT || 4173);
const OWNER = 'MrDruBeard';
const REPO = 'Screeps-Game';
const BRANCH = 'telemetry-data';
const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/backups?ref=' + BRANCH;
let cache = { at: 0, data: null };
const CACHE_MS = 5 * 60 * 1000;

async function loadBackups() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  const listingResponse = await fetch(API, { headers: { 'User-Agent': 'screeps-local-dashboard', Accept: 'application/vnd.github+json' } });
  if (!listingResponse.ok) throw new Error('GitHub returned HTTP ' + listingResponse.status + ' while listing backups.');
  const listing = await listingResponse.json();
  const summaries = listing.filter(file => file.type === 'file' && file.name.endsWith('.summary.json'))
    .sort((a, b) => a.name.localeCompare(b.name));
  const data = await Promise.all(summaries.map(async file => {
    const response = await fetch(file.download_url);
    if (!response.ok) throw new Error('Could not read summary ' + file.name + ' (HTTP ' + response.status + ').');
    const summary = await response.json();
    return { file: file.name, archiveAvailable: listing.some(item => item.name === file.name.replace('.summary.json', '.json.gz.enc')), summary };
  }));
  cache = { at: Date.now(), data };
  return data;
}

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/api/backups') {
    try {
      const backups = await loadBackups();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ backups, fetchedAt: new Date().toISOString(), cached: Date.now() - cache.at < CACHE_MS }));
    } catch (error) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, requested);
  if (['efficiency.html','efficiency-benchmark.json','north-star.js'].includes(path.basename(filePath))) {
    res.writeHead(404); res.end('Not found'); return;
  }
  if (!filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (error, body) => {
    if (error) { res.writeHead(404); res.end('Not found'); return; }
    const type = filePath.endsWith('.html') ? 'text/html; charset=utf-8' :
      filePath.endsWith('.css') ? 'text/css; charset=utf-8' :
      filePath.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(body);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('Screeps telemetry dashboard: http://localhost:' + PORT);
  console.log('Press Ctrl+C to stop.');
});
