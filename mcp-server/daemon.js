#!/usr/bin/env node
/* COROS MCP auto-pull daemon — keeps the FitTrack data fresh within 5 minutes.
 *
 * - Pulls from the COROS MCP gateway every FITTRACK_INTERVAL seconds (default 300)
 *   and writes mcp-server/data/coros-latest.json
 * - Serves that JSON + a status endpoint on http://localhost:8766 so the web app
 *   (localhost or the live github.io page) can auto-sync itself
 *
 * Run:  node mcp-server/daemon.js        (or FITTRACK_INTERVAL=120 for 2-minute freshness)
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'data', 'coros-latest.json');
const INTERVAL = Math.max(60, parseInt(process.env.FITTRACK_INTERVAL || '300', 10)) * 1000;
const PORT = parseInt(process.env.FITTRACK_PORT || '8766', 10);

let lastPull = null, lastError = null, pulling = false, pullMs = null;

function pull() {
  if (pulling) return;
  pulling = true;
  const t0 = Date.now();
  const child = spawn('node', [path.join(__dirname, 'pull-coros.js')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.on('error', (e) => {
    lastError = String(e.message || e).slice(0, 300);
    console.error(`[${new Date().toISOString()}] spawn failed: ${lastError}`);
    pulling = false;
  });
  child.on('close', (code) => {
    pullMs = Date.now() - t0;
    if (code === 0) {
      lastPull = new Date().toISOString();
      lastError = null;
      console.log(`[${lastPull}] pull ok (${pullMs}ms)`);
    } else {
      lastError = (err || `exit code ${code}`).slice(0, 300);
      console.error(`[${new Date().toISOString()}] pull failed: ${lastError}`);
    }
    pulling = false;
  });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true', // allows the public https page to fetch localhost
};

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS });
    res.end(JSON.stringify(obj));
  };
  if (req.url.startsWith('/status')) {
    return send(200, { running: true, lastPull, lastError, pullMs, intervalSec: INTERVAL / 1000, port: PORT });
  }
  try { send(200, JSON.parse(fs.readFileSync(OUT, 'utf8'))); }
  catch { send(503, { error: 'no data yet — first pull may still be running' }); }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`fittrack COROS daemon on http://localhost:${PORT} — pulling every ${INTERVAL / 1000}s`);
  pull(); // first pull starts after the server is accepting connections
});

setInterval(pull, INTERVAL);
