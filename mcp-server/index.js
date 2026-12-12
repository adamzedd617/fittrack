#!/usr/bin/env node
/* FitTrack MCP server — lets Claude (or any MCP client) check your fitness data.
 *
 * Data source: a JSON export from the FitTrack web app (Profile -> Export data),
 * saved as mcp-server/data/fittrack-export.json (or set FITTRACK_DATA=/path).
 *
 * Also imports raw COROS GPX/TCX activity exports into that store.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.FITTRACK_DATA || path.join(__dirname, 'data', 'fittrack-export.json');

const load = () => {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return null; }
};
const save = (state) => {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
};
const j = (v) => ({ content: [{ type: 'text', text: JSON.stringify(v, null, 2) }] });

/* ---------- COROS GPX/TCX parsing (regex-based, no DOM in Node) ---------- */
const hav = (a, b) => {
  const R = 6371000, rad = (d) => (d * Math.PI) / 180;
  const s = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

function parseActivity(text, fileName) {
  const isTcx = /<TrainingCenterDatabase/i.test(text);
  let distanceM = null, totalSeconds = null, calories = null, start = null, sport = '';

  const tType = text.match(/<type[^>]*>([^<]*)<\/type>/i);
  const tSport = text.match(/<Activity[^>]*Sport="([^"]*)"/i);
  sport = (tSport && tSport[1]) || (tType && tType[1]) || '';

  if (isTcx) {
    const tt = text.match(/<TotalTimeSeconds>([\d.]+)</i);
    const dm = text.match(/<DistanceMeters>([\d.]+)</i);
    const cal = text.match(/<Calories>(\d+)</i);
    const id = text.match(/<Id>([^<]+)</i);
    if (tt) totalSeconds = +tt[1];
    if (dm) distanceM = +dm[1];
    if (cal) calories = +cal[1];
    if (id) start = new Date(id[1]);
  }

  const pts = [];
  const re = /<(trkpt|Trackpoint)[^>]*?(?:lat|LatitudeDegrees)="(-?[\d.]+)"[^>]*?(?:lon|LongitudeDegrees)="(-?[\d.]+)"[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(text))) {
    const body = m[4];
    const tm = body.match(/<time[^>]*>([^<]+)</i);
    const hr = body.match(/<(?:gpxtpx:)?hr[^>]*>(\d+)</i) || body.match(/<HeartRateBpm[^>]*>\s*<Value[^>]*>(\d+)</i);
    pts.push({ lat: +m[2], lon: +m[3], time: tm ? tm[1] : null, hr: hr ? +hr[1] : null });
  }
  if (distanceM == null) {
    let d = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i].lat != null) d += hav(pts[i - 1], pts[i]);
    distanceM = d;
  }
  if (totalSeconds == null && pts.length > 1) {
    const t0 = new Date(pts[0].time), t1 = new Date(pts[pts.length - 1].time);
    if (!isNaN(t0) && !isNaN(t1)) totalSeconds = (t1 - t0) / 1000;
  }
  if (start == null && pts.length && pts[0].time) start = new Date(pts[0].time);
  if (start == null || isNaN(start)) start = new Date();

  const hrs = pts.map((p) => p.hr).filter((v) => v > 30);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
  const minutes = Math.round((totalSeconds || 0) / 60);
  const km = +(distanceM / 1000).toFixed(2);
  const s = sport.toLowerCase();
  const type = s.includes('run') || (km > 0 && km / Math.max(0.01, (totalSeconds || 3600) / 3600) < 12)
    ? 'Cardio — Run' : s.includes('bik') || s.includes('cycl') ? 'Cardio — Cycle' : 'Training';
  if (calories == null) calories = Math.round(8 * minutes); // ~8 kcal/min fallback
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = start.getFullYear() + '-' + pad(start.getMonth() + 1) + '-' + pad(start.getDate());

  return { id: 'coros-' + start.getTime(), dayKey, type, km, minutes, calories, avgHr, source: fileName };
}

/* ---------- server ---------- */
const server = new Server({ name: 'fittrack-mcp', version: '1.0.0' }, { capabilities: { tools: {} } });

const TOOLS = [
  { name: 'list_activities', description: 'List all workouts (incl. imported COROS activities): date, type, minutes, km', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_day', description: 'Full daily summary: steps, calories burned, resting HR, sleep, meals and macros for one date (YYYY-MM-DD)', inputSchema: { type: 'object', properties: { date: { type: 'string' } }, required: ['date'] } },
  { name: 'get_week_summary', description: 'Last 7 days: weekly fitness score with component breakdown (steps, training, sleep, nutrition)', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_weight_trend', description: 'Weigh-in history, current trend kg/week and distance to goal weight', inputSchema: { type: 'object', properties: {} } },
  { name: 'import_coros_file', description: 'Import a raw COROS GPX or TCX activity file into the data store (returns parsed summary)', inputSchema: { type: 'object', properties: { file_path: { type: 'string' } }, required: ['file_path'] } },
];

server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  const state = load();
  if (!state) return j({ error: 'No data file found. Export your data in the FitTrack app (Profile -> Export data) and save it to ' + DATA_FILE });

  const day = (k) => state.days[k] || { steps: 0, caloriesBurned: 0, restingHr: null, sleepHours: null, workouts: [], meals: [] };

  if (name === 'list_activities') {
    const out = [];
    Object.keys(state.days).sort().forEach((k) => {
      day(k).workouts.forEach((w) => out.push({ date: k, type: w.type, minutes: w.minutes, intensity: w.intensity }));
    });
    return j({ count: out.length, activities: out.slice(-40) });
  }

  if (name === 'get_day') {
    const d = day(args.date);
    const meals = d.meals.map((m) => `${m.time} ${m.meal} ${m.name} ${m.portion}g ${m.kcal}kcal P${m.p} C${m.c} F${m.f}`);
    const tot = d.meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
    return j({ date: args.date, steps: d.steps, caloriesBurned: d.caloriesBurned, restingHr: d.restingHr, sleepHours: d.sleepHours, workouts: d.workouts, meals, totals: tot });
  }

  if (name === 'get_week_summary') {
    const keys = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const pad = (n) => String(n).padStart(2, '0');
      keys.push(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
    }
    const days = keys.map(day);
    const avgSteps = days.reduce((a, d) => a + d.steps, 0) / 7;
    const workouts = days.reduce((a, d) => a + d.workouts.length, 0);
    const minutes = days.reduce((a, d) => a + d.workouts.reduce((x, w) => x + w.minutes, 0), 0);
    const sleep = days.filter((d) => d.sleepHours != null);
    const avgSleep = sleep.length ? sleep.reduce((a, d) => a + d.sleepHours, 0) / sleep.length : null;
    return j({ week: keys[0] + ' to ' + keys[6], avgSteps: Math.round(avgSteps), workouts, trainingMinutes: minutes, avgSleepHours: avgSleep ? +avgSleep.toFixed(1) : null, goalWeightKg: state.profile.goalWeightKg });
  }

  if (name === 'get_weight_trend') {
    const w = state.weighIns || [];
    let trend = null;
    if (w.length > 1) {
      const weeks = Math.max(0.5, (new Date(w[w.length - 1].date) - new Date(w[0].date)) / 604800000);
      trend = +((w[w.length - 1].weight - w[0].weight) / weeks).toFixed(2);
    }
    return j({ profile: state.profile, weighIns: w, trendKgPerWeek: trend, remainingToGoalKg: +(state.profile.goalWeightKg - state.profile.weightKg).toFixed(1) });
  }

  if (name === 'import_coros_file') {
    const text = fs.readFileSync(args.file_path, 'utf8');
    const act = parseActivity(text, path.basename(args.file_path));
    if (!state.imported) state.imported = [];
    if (state.imported.some((i) => i.id === act.id)) return j({ duplicate: true, skipped: act });
    if (!state.days[act.dayKey]) state.days[act.dayKey] = { steps: 0, caloriesBurned: 0, restingHr: null, sleepHours: null, workouts: [], meals: [] };
    state.days[act.dayKey].workouts.push({ id: act.id, type: act.type + (act.km ? ' · ' + act.km + ' km' : ''), minutes: act.minutes, intensity: 2 });
    state.imported.push({ id: act.id, date: act.dayKey, type: act.type, km: act.km, minutes: act.minutes, calories: act.calories, source: act.source });
    save(state);
    return j({ imported: act });
  }

  return j({ error: 'Unknown tool: ' + name });
});

const transport = new StdioServerTransport();
await server.connect(transport);
