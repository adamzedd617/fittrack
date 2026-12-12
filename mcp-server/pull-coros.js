#!/usr/bin/env node
/* Pulls live data from the COROS MCP gateway and writes data/coros-latest.json.
 * Import that file in the FitTrack app: Sync -> Import COROS cloud pull.
 *
 * Usage: node pull-coros.js [days]      (default 14)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'data', 'coros-latest.json');

const DAYS = parseInt(process.argv[2] || '14', 10);
const iso = (d) => d.toISOString().slice(0, 10);
const end = new Date();
const start = new Date(Date.now() - (DAYS - 1) * 86400000);
const START = iso(start), END = iso(end);

function call(tool, args = {}) {
  try {
    const out = execFileSync('coros-mcp', ['call-tool', '--tool', tool, '--arguments-json', JSON.stringify(args)], { encoding: 'utf8', timeout: 60000 });
    const parsed = JSON.parse(out);
    const text = parsed.content && parsed.content[0] && parsed.content[0].text;
    return typeof text === 'string'
      ? text.replace(/^"|"$/g, '').replace(/\\n/g, '\n').replace(/\\"/g, '"')
      : '';
  } catch (e) { return ''; }
}

const result = { pulledAt: new Date().toISOString(), range: { start: START, end: END }, profile: null, days: {}, workouts: [], notes: [] };

// ---- profile ----
const info = call('queryUserInfo');
const h = info.match(/Height:\s*([\d.]+)\s*cm/);
const w = info.match(/Weight:\s*([\d.]+)\s*kg/);
const a = info.match(/Age:\s*(\d+)/);
const g = info.match(/Gender:\s*(\w+)/);
if (h) result.profile = { heightCm: +h[1], weightKg: w ? +w[1] : null, age: a ? +a[1] : null, sex: (g && g[1].toLowerCase().startsWith('f')) ? 'female' : 'male' };
else result.notes.push('profile unavailable');

// ---- daily health ----
const daily = call('queryDailyHealthData', { startDate: START, endDate: END });
let m;
const dayRe = /--- (\d{8}) ---\nSteps: ([\d,]+) \| Calories: ([\d,]+) kcal \| Exercise: ((?:\d+\s*(?:h|min)\s*)+)/g;
while ((m = dayRe.exec(daily))) {
  const date = m[1].slice(0, 4) + '-' + m[1].slice(4, 6) + '-' + m[1].slice(6, 8);
  const steps = +m[2].replace(/,/g, '');
  const activeCalories = +m[3].replace(/,/g, '');
  let ex = m[4], exerciseMinutes = 0;
  const hh = ex.match(/(\d+)\s*h/), mm2 = ex.match(/(\d+)\s*min/);
  if (hh) exerciseMinutes += +hh[1] * 60;
  if (mm2) exerciseMinutes += +mm2[1];
  result.days[date] = { steps, activeCalories, exerciseMinutes };
  // sleep for this wake-up day — search only within this day's segment
  const seg = daily.slice(m.index + m[0].length).split(/--- \d{8} ---/)[0];
  const sleep = seg.match(/Total:\s*(\d+h\s*\d+min)/);
  if (sleep) {
    const sh = sleep[1].match(/(\d+)h\s*(\d+)min/);
    if (sh) result.days[date].sleepHours = +((+sh[1]) + (+sh[2]) / 60).toFixed(1);
  }
}

// ---- resting HR ----
const rhr = call('queryRestingHeartRate', { startDate: START, endDate: END });
let r;
const rhrRe = /(\d{4}-\d{2}-\d{2}):\s*(\d+)\s*bpm/g;
while ((r = rhrRe.exec(rhr))) {
  if (result.days[r[1]]) result.days[r[1]].restingHr = +r[2];
}

// ---- activities (may be unavailable) ----
const sport = call('querySportRecords', { startDate: START, endDate: END });
if (sport.includes('anomal')) {
  result.notes.push('activity history unavailable this pull — using watch exercise minutes as sessions');
  Object.entries(result.days).forEach(([date, d]) => {
    if (d.exerciseMinutes >= 10) {
      result.workouts.push({ date, type: 'COROS — Watch session', minutes: d.exerciseMinutes });
    }
  });
} else {
  let s;
  const actRe = /(\d{4}-\d{2}-\d{2})[^\n]*\n(?:.*\n){0,3}?.*?(Running|Cycling|Strength|Swimming|Hybrid|Track Run|Trail Run|Treadmill)/gi;
  while ((s = actRe.exec(sport))) {
    result.workouts.push({ date: s[1], type: 'COROS — ' + s[2], minutes: 0, needsDetail: true });
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
// atomic write: readers never see a half-written file
const TMP = OUT + '.tmp';
fs.writeFileSync(TMP, JSON.stringify(result, null, 2));
fs.renameSync(TMP, OUT);
console.log('Wrote ' + OUT);
console.log('Days: ' + Object.keys(result.days).length + ', workouts: ' + result.workouts.length +
  (result.notes.length ? ', notes: ' + result.notes.join('; ') : '') +
  (result.profile ? ', profile: ' + result.profile.weightKg + 'kg ' + result.profile.heightCm + 'cm' : ''));
