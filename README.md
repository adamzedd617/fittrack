# FitTrack

A minimalist, Helvetica-typography fitness tracking web app. No icons, no clutter — just hairlines and honest numbers.

Every metric, meal and workout lives in **your browser only** (localStorage). Nothing is uploaded to any server.

## Features

### Dashboard
- **Quick snap** — photograph your plate or drink on the dashboard; it's categorised as **food or drink**, logged (drinks in ml, food in g) and the photo is discarded automatically — zero taps, zero storage
- **Daily activity & steps** — today's steps with target progress, 7-day chart and in-card sparkline
- **Calories burned** — live daily burn, end-of-day projection, week average and sparkline
- **Heart rate** — resting HR with weekly range and sparkline
- **Sleep quality** — last night's duration and 0–100 sleep score, 7-night chart
- **Training progress** — sessions vs weekly plan, minutes per day chart
- **Calories eaten** — 7-day intake bars against the target line
- **Weekly fitness score** — composite 0–100 score from steps, training, sleep and nutrition, with a 6-week trend line and week-over-week delta
- **Weight trend** — weigh-in line chart against the goal weight, right on the dashboard

### Weight & body goals
- Weight goal hero with progress bar, trend rate and projected arrival date
- **Expected BMI** drives everything: goal weight, calorie surplus, protein/carb/fat targets, muscle vs fat mass estimates
- Body composition estimate: skeletal muscle vs fat mass with goal ratio
- Weigh-in log with weight trend chart

### Nutrition
- **Photo-based meal analysis** — drop a picture of your plate; an on-device heuristic reads colour, texture and plate composition to estimate the dish, calories and macros
- Edit detected items, portions and meal type before logging; swap for any food from the built-in database
- Manual food search (25-food database) as a fallback
- Daily log with macro targets and live progress bars

### Training
- Log strength / cardio / mobility sessions with duration and intensity
- Weekly session list and training volume progression chart

### Coach — activity-aware nutrition
- **Pre-activity fueling** — pick an activity ("Walk to office", strength, run, long ride) and how soon it starts; get exact carbs (g/kg body weight), protein, water and concrete foods to eat now, tuned to whether you're fasted and how close the session is
- **Close the day's gap** — end-of-day view of exactly what's left to eat: remaining kcal/protein/carbs/fat measured against your real watch burn (COROS cloud pull), plus specific foods and portions that close the gap, protein-first for muscle gain
- Everything is computed from your COROS watch data and today's actual food log

### Sync — COROS
- Import **GPX / TCX activity exports** from the COROS app (single or multiple files)
- Each import parses distance, duration, heart rate and calories, then updates training progress, daily burn and the weekly fitness score
- Duplicate imports are skipped automatically
- **Cloud pull**: `node mcp-server/pull-coros.js` fetches live steps, sleep, resting HR, energy and weight straight from your COROS account via the COROS MCP gateway — drop the resulting `coros-latest.json` into Sync → "Pull from COROS cloud" and your profile, targets and dashboard update from the watch

### MCP server — check your data from Claude
- `mcp-server/` is a Model Context Protocol server: connect it to Claude Desktop (or any MCP client) and ask things like *"how was my training this week?"* or *"what did I eat Tuesday?"*
- Tools: `list_activities`, `get_day`, `get_week_summary`, `get_weight_trend`, `import_coros_file`
- Reads the JSON export from the app (Profile → Export data); imports raw COROS GPX/TCX files too
- Setup: `cd mcp-server && npm install`, then add to your MCP client config:
  ```json
  { "mcpServers": { "fittrack": { "command": "node", "args": ["/path/to/fittrack/mcp-server/index.js"] } } }
  ```

### Privacy
- Password-protected local accounts — each profile is stored under its own key, invisible to other users of the same device
- Passwords are salted and hashed (SHA-256 via Web Crypto); the session ends when the tab closes
- No backend, no tracking, no network requests

## Installation

### Option 1 — Open directly
Download or clone this repository, then open `index.html` in any modern browser (Chrome, Safari, Firefox, Edge). No build step, no dependencies.

### Option 2 — Local server
```bash
git clone https://github.com/adamzedd617/fittrack.git
cd fittrack
python3 -m http.server 8000
```
Then visit `http://localhost:8000`.

### Option 3 — Static hosting
Upload the folder as-is to any static host (GitHub Pages, Netlify, Vercel, Cloudflare Pages). The whole app is four HTML/CSS/JS layers:

```
index.html    — layout and containers
styles.css    — minimalist Helvetica design system
js/food.js    — food database + photo analysis
js/charts.js  — SVG chart builders
js/state.js   — data model, targets, storage
js/coros.js   — COROS GPX/TCX import + BMI helpers
js/auth.js    — local account gate
js/app.js     — rendering and events
```

## First run
Create an account (name + password) and the app seeds sample data so every screen is populated. Reset it any time from **Profile → Data → Reset all data** — your own numbers take over from there.

## Mobile
Layout is tuned for iPhone-class screens: safe-area insets for the notch and home indicator, 16px inputs (no zoom-jump), 44px tap targets, single-column layout under 620px. Add it to your Home Screen for a full-screen experience.

## Tech
Vanilla HTML, CSS and JavaScript. Zero frameworks, zero dependencies, zero build tooling.

### Dark mode
- **Light / Dark** toggle in the header — the whole system, including every chart, follows the active theme
- Preference is remembered; first visit respects your system's `prefers-color-scheme`

### Multi-tab safety
Open FitTrack in several tabs or windows on the same account and they stay in sync — a meal logged in one tab appears in the others instantly (via the browser's `storage` event), and no tab can overwrite another tab's changes with a stale copy.

### COROS auto-sync — data fresh within 5 minutes
Run the daemon on your machine once:
```bash
node mcp-server/daemon.js
```
It pulls from the COROS MCP gateway **every 5 minutes** and serves the latest JSON on `localhost:8766`.
Open FitTrack (locally or the live site) and the app auto-imports each fresh pull — no file drops needed.
The Sync tab shows the live status: *"Auto-sync: live — pulled from COROS 1 min ago · every 5 min · imported."*
Options: `FITTRACK_INTERVAL=120 node mcp-server/daemon.js` (2-minute freshness), `FITTRACK_PORT` to change the port.

## Deployment
- **GitHub Pages (already live)**: <https://adamzedd617.github.io/fittrack/>
- **Firebase Hosting**: see `FIREBASE_SETUP.md` — free Spark plan, 2-command deploy once `firebase login` is done
