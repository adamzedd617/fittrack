/* FitTrack — rendering + events */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const nf = new Intl.NumberFormat('en-US');
  const fmt = (n) => nf.format(Math.round(n));
  const f1 = (n) => (+n).toFixed(1);
  const DAY = 86400000;
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2800);
  }
  const longDate = (d) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const weekday = (k) => WD[new Date(k + 'T12:00:00').getDay()];
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
  const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const suggestMeal = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17.5 ? 'Snack' : h < 22 ? 'Dinner' : 'Snack'; };

  /* ================= DASHBOARD ================= */

  function renderDashboard() {
    const p = F.state.profile, day = F.getDay(F.dateKey(0));
    $('#greeting').textContent = greeting() + ',';
    $('#heroDate').textContent = longDate(new Date());
    $('#heroWeight').innerHTML = heroWeight(p);
    $('#metricGrid').innerHTML = metricCards(day);
    renderMetricSparks();

    const keys7 = F.lastNDays(7);
    F.charts.bars($('#chartSteps'), { values: keys7.map((k) => F.getDay(k).steps), labels: keys7.map(weekday), target: F.targets.steps, highlight: 6 });
    F.charts.bars($('#chartBurn'), { values: keys7.map((k) => F.getDay(k).caloriesBurned), labels: keys7.map(weekday), target: F.targets.tdee, highlight: 6 });
    F.charts.bars($('#chartSleep'), { values: keys7.map((k) => F.getDay(k).sleepHours || 0), labels: keys7.map(weekday), target: F.targets.sleepHours, highlight: 6 });
    F.charts.bars($('#chartTraining'), {
      values: keys7.map((k) => F.getDay(k).workouts.reduce((a, w) => a + w.minutes, 0)),
      labels: keys7.map(weekday), highlight: 6,
    });
    F.charts.bars($('#chartIntake'), { values: keys7.map((k) => F.dayTotals(k).kcal), labels: keys7.map(weekday), target: F.targets.calories, highlight: 6 });

    // weekly fitness score — last 6 weeks
    const wk = [35, 28, 21, 14, 7, 0].map((off, i) => ({ label: i === 5 ? 'this wk' : (6 - i) + 'w ago', value: F.weekStats(off).score }));
    F.charts.line($('#chartScore'), { points: wk, unit: '' });

    // weight trend — needs at least 2 weigh-ins
    if (F.state.weighIns.length >= 2) {
      F.charts.line($('#chartWeight'), {
        points: F.state.weighIns.map((w) => ({ label: shortDate(w.date), value: w.weight })),
        goal: p.goalWeightKg,
      });
    } else {
      $('#chartWeight').innerHTML = '<p class="analysis-note">Log two weigh-ins to see the trend.</p>';
    }

    $('#fuelBlock').innerHTML = fuelBlock(day);
    $('#compositionBlock').innerHTML = compositionBlock(p);
  }

  function renderMetricSparks() {
    const keys7 = F.lastNDays(7);
    const vals = (get) => keys7.map((k) => { const d = F.state.days[k]; return d ? get(d) : 0; });
    const set = (id, arr) => { const el = document.getElementById(id); if (el && arr.length > 1 && arr.some((v) => v > 0)) F.charts.spark(el, arr); };
    set('spark-steps', vals((d) => d.steps));
    set('spark-burn', vals((d) => d.caloriesBurned));
    set('spark-hr', keys7.map((k) => F.state.days[k] && F.state.days[k].restingHr).filter(Boolean));
    set('spark-sleep', keys7.map((k) => F.state.days[k] && F.state.days[k].sleepHours).filter(Boolean));
  }

  function heroWeight(p) {
    const t = F.targets;
    const gained = Math.max(0, p.weightKg - p.startWeightKg);
    const total = p.goalWeightKg - p.startWeightKg;
    const pct = Math.max(0, Math.min(100, (gained / total) * 100));
    const need = p.goalWeightKg - p.weightKg;
    const trend = F.weightTrend();
    const rate = Math.max(0.15, trend && trend >= 0.3 ? trend : 0.35);
    const weeks = need / rate;
    const arrival = new Date(Date.now() + weeks * 7 * DAY);
    return `
      <p class="hw-label">Weight goal</p>
      <p class="hw-value">${f1(p.weightKg)} <span class="hw-arrow">&#8594;</span> ${f1(p.goalWeightKg)} <span class="hw-unit">kg</span></p>
      <div class="hw-bar bar"><div class="bar-fill" style="width:${pct.toFixed(1)}%"></div></div>
      <p class="hw-meta">${f1(gained)} of ${f1(total)} kg gained · ${fmt(pct)}% · ${f1(need)} kg to goal</p>
      <p class="hw-meta">BMI ${F.bmi(p.weightKg, p.heightCm).toFixed(1)} &#8594; ${p.targetBmi.toFixed(1)} · Est. arrival ${arrival.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} at +${rate.toFixed(2)} kg/week${trend ? ' · current trend +' + trend.toFixed(2) + ' kg/week' : ''}</p>`;
  }

  function scoreGrade(s) { return s >= 90 ? 'Excellent' : s >= 75 ? 'Strong' : s >= 60 ? 'Good' : s >= 45 ? 'Building' : 'Needs focus'; }

  function metricCards(day) {
    const t = F.targets;
    const days7 = F.lastNDays(7).map((k) => F.state.days[k]).filter(Boolean);
    const stepsPct = Math.min(100, (day.steps / t.steps) * 100);
    const now = new Date();
    const hoursLeft = Math.max(0, 24 - (now.getHours() + now.getMinutes() / 60));
    const projected = Math.round(day.caloriesBurned + (t.bmr / 24) * hoursLeft);
    const weekBurn = Math.round(days7.reduce((a, d) => a + (d.caloriesBurned || 0), 0) / (days7.length || 1));
    const hrs = days7.map((d) => d.restingHr).filter(Boolean);
    const hrRange = hrs.length ? Math.min(...hrs) + '\u2013' + Math.max(...hrs) : '\u2014';
    const sh = day.sleepHours || 0, hh = Math.floor(sh), mm = Math.round((sh - hh) * 60);
    const wk = F.weekStats(0), lastWk = F.weekStats(7);
    const delta = wk.score - lastWk.score;
    const card = (l, v, unit, sub, bar) =>
      `<div class="metric"><p class="m-label">${l}</p><p class="m-value">${v}<span class="m-unit"> ${unit}</span></p><p class="m-sub">${sub}</p>${bar || ''}</div>`;
    return (
      card('Steps today', fmt(day.steps), '', `Target ${fmt(t.steps)} · ${fmt(stepsPct)}%`,
        `<div class="bar m-bar"><div class="bar-fill" style="width:${stepsPct}%"></div></div><div class="m-spark" id="spark-steps"></div>`) +
      card('Calories burned', fmt(day.caloriesBurned), 'kcal', `Est. ${fmt(projected)} by day's end · week avg ${fmt(weekBurn)}`, '<div class="m-spark" id="spark-burn"></div>') +
      card('Heart rate', day.restingHr || '\u2014', 'bpm resting', `This week ${hrRange} · good recovery range`, '<div class="m-spark" id="spark-hr"></div>') +
      card('Sleep last night', hh > 0 ? `${hh}h ${mm}m` : '\u2014', '', `Score ${day.sleepScore != null ? day.sleepScore : '\u2014'} / 100 · target ${t.sleepHours} h`, '<div class="m-spark" id="spark-sleep"></div>') +
      card('Training this week', String(wk.workouts), `of ${t.workoutsPerWeek} sessions`, `${wk.minutes} min · avg ${wk.workouts ? Math.round(wk.minutes / wk.workouts) : 0} min/session`) +
      card('Weekly fitness score', String(wk.score), `/ 100 · ${scoreGrade(wk.score)}`,
        `${delta >= 0 ? '+' : ''}${delta} vs last week · steps ${wk.parts.steps} · training ${wk.parts.training} · sleep ${wk.parts.sleep} · food ${wk.parts.nutrition}`)
    );
  }

  function fuelBlock(day) {
    const t = F.targets, tot = F.dayTotals(F.dateKey(0));
    const remaining = t.calories - tot.kcal;
    const rows = [
      ['Protein', tot.p, t.protein, true],
      ['Carbs', tot.c, t.carbs, false],
      ['Fat', tot.f, t.fat, false],
    ].map(([l, v, target, strong]) => `
      <div class="fuel-row${strong ? ' strong' : ''}">
        <span class="fr-label">${l}</span>
        <div class="bar"><div class="bar-fill" style="width:${Math.min(100, (v / target) * 100)}%"></div></div>
        <span class="fr-val">${Math.round(v)} / ${target} g</span>
      </div>`).join('');
    const tip = fuelTip(tot, day);
    return `
      <div class="fuel-kcal"><span class="fk-num">${fmt(tot.kcal)}</span><span class="fk-target">/ ${fmt(t.calories)} kcal target</span></div>
      <p class="fuel-remaining">${remaining >= 0 ? fmt(remaining) + ' kcal still to eat today' : fmt(-remaining) + ' kcal over target'}</p>
      ${rows}
      ${tip ? `<p class="fuel-tip">${tip}</p>` : ''}`;
  }

  function fuelTip(tot, day) {
    const h = new Date().getHours(), t = F.targets;
    if (tot.p < (t.protein * (h + 6)) / 24) return 'Protein is behind pace — add ~30 g at your next meal: eggs, chicken, yogurt or a shake.';
    if (day.steps < t.steps * 0.65 && h >= 17) return 'A 25-minute walk tonight would add roughly 2,500 steps.';
    if (h >= 18 && t.calories - tot.kcal > 900) return 'Surplus intact — make dinner count: protein first, then carbs.';
    return '';
  }

  function compositionBlock(p) {
    const c = F.bodyComp(p);
    const scale = Math.max(c.goalMuscle, c.muscle, c.fatKg, c.goalFatKg);
    const row = (label, val, goalVal, cls) => `
      <div class="comp-row">
        <span class="cr-label">${label}</span>
        <div class="comp-track"><div class="comp-fill ${cls}" style="width:${((val / scale) * 100).toFixed(1)}%"></div><div class="comp-goal" style="left:${((goalVal / scale) * 100).toFixed(1)}%"></div></div>
        <span class="cr-val">${f1(val)} kg &#8594; ${f1(goalVal)} kg</span>
      </div>`;
    return (
      row('Muscle', c.muscle, c.goalMuscle, 'muscle') +
      row('Fat', c.fatKg, c.goalFatKg, 'fat') +
      `<p class="comp-note">Estimated skeletal muscle vs fat mass. Muscle outweighs fat ${(c.muscle / c.fatKg).toFixed(1)} : 1 today — at ${f1(p.goalWeightKg)} kg and ${p.goalBodyFatPct}% fat the ratio reaches ${(c.goalMuscle / c.goalFatKg).toFixed(1)} : 1.</p>
      <p class="comp-note">To get there: +${f1(c.goalMuscle - c.muscle)} kg muscle, −${f1(Math.max(0, c.fatKg - c.goalFatKg))} kg fat — eat in a surplus, hit ${(F.targets.protein / p.weightKg).toFixed(1)} g protein per kg, and train progressively.</p>`
    );
  }

  /* ================= NUTRITION ================= */

  function renderNutrition() {
    $('#foodList').innerHTML = F.foodDB.map((f) => `<option value="${f.name}">`).join('');
    $('#foodSearchMeal').innerHTML = ['Breakfast', 'Lunch', 'Dinner', 'Snack']
      .map((m) => `<option${m === suggestMeal() ? ' selected' : ''}>${m}</option>`).join('');
    renderAnalysis();
    renderMealLog();
  }

  function renderAnalysis() {
    const a = F.ui.analysis, el = $('#analysis');
    if (!a) { el.innerHTML = ''; return; }
    if (a.status === 'loading') {
      el.innerHTML = `<img class="analysis-img" src="${a.img}" alt="Meal photo"><p class="analysis-loading">Analysing photo — reading colour, texture and plate composition</p>`;
      return;
    }
    const items = a.items.map((it, i) => {
      const m = F.macrosFor(it.dbId, it.portion);
      const isDrink = F.isDrink(it.dbId);
      const options = F.foodDB.map((f) => `<option value="${f.id}"${f.id === it.dbId ? ' selected' : ''}>${f.name}</option>`).join('');
      return `
      <div class="analysis-item">
        <div class="ai-head"><span class="ai-name">${it.name}</span><span class="ai-conf">${isDrink ? 'DRINK · ' : 'FOOD · '}${it.conf}% match</span></div>
        <div class="ai-fields">
          <label>Portion <input type="number" min="1" value="${it.portion}" data-role="portion" data-idx="${i}"> ${isDrink ? 'ml' : 'g'}</label>
          <label>Not right? <select data-role="swap" data-idx="${i}">${options}</select></label>
        </div>
        <p class="ai-macros">${m.kcal} kcal · P ${m.p} g · C ${m.c} g · F ${m.f} g</p>
      </div>`;
    }).join('');
    const mealOpts = ['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((m) => `<option${m === a.meal ? ' selected' : ''}>${m}</option>`).join('');
    const total = a.items.reduce((s, it) => s + F.macrosFor(it.dbId, it.portion).kcal, 0);
    el.innerHTML = `
      <img class="analysis-img" src="${a.img}" alt="Meal photo">
      ${items}
      <div class="analysis-item">
        <div class="ai-fields"><label>Meal <select data-role="meal">${mealOpts}</select></label></div>
      </div>
      <div class="analysis-actions">
        <button class="btn" data-action="log-meal">Log this meal — ${fmt(total)} kcal</button>
        <button class="btn ghost" data-action="discard-analysis">Discard</button>
      </div>
      <p class="analysis-note">On-device estimate from photo colour and texture. Portions assume typical servings — edit anything before logging.</p>`;
  }

  function renderMealLog() {
    const day = F.getDay(F.dateKey(0));
    const t = F.targets, tot = F.dayTotals(F.dateKey(0));
    const head = `
      <div class="log-head">
        <span>Time</span><span>Meal</span><span>Food</span><span>Kcal</span><span class="log-hide">P (g)</span><span class="log-hide">C (g)</span><span class="log-hide">F (g)</span><span></span>
      </div>`;
    const rows = day.meals.map((e) => `
      <div class="log-row">
        <span class="lr-time">${e.time}</span>
        <span class="lr-meal">${e.meal}</span>
        <span class="lr-food">${e.name} — ${e.portion} ${e.category === 'drink' ? 'ml' : 'g'}</span>
        <span class="lr-num">${e.kcal}</span>
        <span class="lr-num log-hide">${e.p}</span>
        <span class="lr-num log-hide">${e.c}</span>
        <span class="lr-num log-hide">${e.f}</span>
        <button class="remove-link" data-action="remove-meal" data-id="${e.id}">Remove</button>
      </div>`).join('');
    const totals = `
      <div class="totals">
        <div class="fuel-kcal"><span class="fk-num">${fmt(tot.kcal)}</span><span class="fk-target">/ ${fmt(t.calories)} kcal target</span></div>
        <p class="fuel-remaining">Protein ${Math.round(tot.p)} / ${t.protein} g · Carbs ${Math.round(tot.c)} / ${t.carbs} g · Fat ${Math.round(tot.f)} / ${t.fat} g</p>
        <div class="fuel-row strong"><span class="fr-label">Protein</span><div class="bar"><div class="bar-fill" style="width:${Math.min(100, (tot.p / t.protein) * 100)}%"></div></div><span class="fr-val">${Math.round(tot.p)} / ${t.protein} g</span></div>
        <div class="fuel-row"><span class="fr-label">Carbs</span><div class="bar"><div class="bar-fill" style="width:${Math.min(100, (tot.c / t.carbs) * 100)}%"></div></div><span class="fr-val">${Math.round(tot.c)} / ${t.carbs} g</span></div>
        <div class="fuel-row"><span class="fr-label">Fat</span><div class="bar"><div class="bar-fill" style="width:${Math.min(100, (tot.f / t.fat) * 100)}%"></div></div><span class="fr-val">${Math.round(tot.f)} / ${t.fat} g</span></div>
      </div>`;
    $('#mealLog').innerHTML = day.meals.length
      ? head + rows + totals
      : `<p class="log-empty">Nothing logged yet today. Analyse a photo above, or search for a food.</p>`;
  }

  /* ================= TRAINING ================= */

  function renderTraining() {
    const t = F.targets, wk = F.weekStats(0);
    const day = F.getDay(F.dateKey(0));
    const c = F.bodyComp(F.state.profile);

    $('#trainingSummary').innerHTML = `
      <div class="training-hero">
        <div class="wk-item"><p class="m-label">Sessions this week</p><p class="wk-num">${wk.workouts}<span class="wk-unit"> of ${t.workoutsPerWeek}</span></p><p class="wk-sub">${fmt((wk.workouts / t.workoutsPerWeek) * 100)}% of plan · ${wk.minutes} of ${t.minutesPerWeek} min</p><div class="bar m-bar"><div class="bar-fill" style="width:${Math.min(100, (wk.workouts / t.workoutsPerWeek) * 100)}%"></div></div></div>
        <div class="wk-item"><p class="m-label">Muscle goal</p><p class="wk-num">+${f1(c.goalMuscle - c.muscle)}<span class="wk-unit"> kg lean mass</span></p><p class="wk-sub">Strength work is the lever — 3+ sessions/week with progressive overload</p></div>
        <div class="wk-item"><p class="m-label">Today</p><p class="wk-num">${day.workouts.length}<span class="wk-unit"> session${day.workouts.length === 1 ? '' : 's'}</span></p><p class="wk-sub">${day.workouts.reduce((a, w) => a + w.minutes, 0)} min logged</p></div>
      </div>`;

    $('#wDate').value = F.dateKey(0);

    const keys7 = F.lastNDays(7);
    const rows = keys7.slice().reverse().flatMap((k) => {
      const d = F.state.days[k];
      if (!d || !d.workouts.length) return [];
      return d.workouts.map((w) => `
        <div class="log-row">
          <span class="lr-time">${weekday(k)} ${shortDate(k).split(' ')[0]}</span>
          <span class="lr-meal">${w.type}</span>
          <span class="lr-food">${w.minutes} min · ${['Easy', 'Moderate', 'Hard'][w.intensity - 1]}</span>
          <span class="lr-num"></span><span class="lr-num log-hide"></span><span class="lr-num log-hide"></span><span class="lr-num log-hide"></span>
          <button class="remove-link" data-action="remove-workout" data-key="${k}" data-id="${w.id}">Remove</button>
        </div>`);
    }).join('');
    $('#workoutList').innerHTML = rows || `<p class="log-empty">No sessions this week yet. Log your first one above.</p>`;

    // weekly minutes, last 6 weeks
    const weeks = [];
    for (let w = 5; w >= 0; w--) {
      let minutes = 0;
      for (let i = 0; i < 7; i++) {
        const d = F.state.days[F.dateKey(w * 7 + i)];
        if (d) minutes += (d.workouts || []).reduce((a, x) => a + x.minutes, 0);
      }
      weeks.push(minutes);
    }
    F.charts.bars($('#chartTraining'), {
      values: weeks,
      labels: ['5 w ago', '4 w ago', '3 w ago', '2 w ago', '1 w ago', 'This week'],
      target: t.minutesPerWeek,
      highlight: 5,
    });
  }

  /* ================= COACH ================= */

  function renderCoach() {
    const day = F.getDay(F.dateKey(0));
    const t = F.targets, tot = F.dayTotals(F.dateKey(0));
    const hasWatch = day.steps > 0 || day.caloriesBurned > 0 || day.restingHr != null || day.sleepHours != null;

    // ---- watch panel ----
    const card = (l, v, unit, sub) =>
      `<div class="metric"><p class="m-label">${l}</p><p class="m-value">${v}<span class="m-unit"> ${unit}</span></p><p class="m-sub">${sub}</p></div>`;
    const hrs = day.restingHr ? `${day.restingHr} bpm resting` : 'no HR yet';
    const sh = day.sleepHours, sleepTxt = sh ? `${Math.floor(sh)}h ${Math.round((sh % 1) * 60)}m` : '—';
    const mealsToday = day.meals.length;
    $('#coachWatch').innerHTML = hasWatch
      ? `<div class="metric-grid">${card('Steps', fmt(day.steps), '', `Watch · target ${fmt(t.steps)}`)}
      ${card('Energy burned', fmt(day.caloriesBurned), 'kcal', `TDEE assumption ${fmt(t.tdee)}`)}
      ${card('Heart rate', day.restingHr || '—', 'bpm', 'From COROS watch')}
      ${card('Sleep last night', sleepTxt, '', day.sleepScore != null ? `Score ${day.sleepScore} / 100` : '')}
      ${card('Meals logged', String(mealsToday), '', `${fmt(tot.kcal)} kcal · P ${Math.round(tot.p)} g`)}
      ${card('Last meal', mealsToday ? day.meals[day.meals.length - 1].time : '—', mealsToday ? '· ' + F.Coach.hoursSinceLastMeal(day) + ' h ago' : '', mealsToday ? day.meals[day.meals.length - 1].name : 'nothing logged yet')}</div>`
      : `<p class="analysis-note">No watch data today yet. Pull it in: <code>node mcp-server/pull-coros.js</code>, then drop the file in <strong>Sync → Pull from COROS cloud</strong>.</p>`;

    // ---- gap panel ----
    const g = F.Coach.remainingToday();
    const row = (l, v, target) => `
      <div class="fuel-row">
        <span class="fr-label">${l}</span>
        <div class="bar"><div class="bar-fill" style="width:${Math.min(100, target ? (v / target) * 100 : 100)}%"></div></div>
        <span class="fr-val">${Math.round(v)} / ${target} g</span>
      </div>`;
    const sugs = g.suggestions.map((s) => `<li>${s}</li>`).join('');
    $('#gapResult').innerHTML = `
      <div class="fuel-kcal"><span class="fk-num">${fmt(g.remKcal)}</span><span class="fk-target">kcal still to eat today</span></div>
      <p class="fuel-remaining">Burned ${fmt(g.burned)} kcal · target ${fmt(g.adjusted)} kcal (surplus kept for gaining) · ${g.hoursLeft.toFixed(1)} h left in the day</p>
      ${row('Protein', tot.p, t.protein)}
      ${row('Carbs', tot.c, t.carbs)}
      ${row('Fat', tot.f, t.fat)}
      ${sugs ? `<p class="panel-title" style="margin-top:18px">Exact foods to close the gap</p><ul class="coach-list">${sugs}</ul>` : ''}
      <p class="analysis-note">${g.advice}</p>`;

    // restore previous pre-activity result across tab switches
    $('#preActivityResult').innerHTML = F.ui.preActivity || '';
  }

  /* ================= SYNC (COROS) ================= */

  // merge a COROS cloud pull into app state; returns {ok, error, days, workouts, weight}
  function applyCloudData(data) {
    if (!data || !data.days) return { ok: false, error: 'Not a COROS cloud pull — expected coros-latest.json from pull-coros.js.' };
    const p = F.state.profile;
    const t = F.calcTargets(p);
    let days = 0, workouts = 0;

    // profile sync from the watch
    if (data.profile) {
      if (data.profile.heightCm) p.heightCm = data.profile.heightCm;
      if (data.profile.weightKg) {
        const date = data.range && data.range.end ? data.range.end : F.dateKey(0);
        p.weightKg = data.profile.weightKg;
        F.state.weighIns = F.state.weighIns.filter((x) => x.date !== date);
        F.state.weighIns.push({ date, weight: data.profile.weightKg });
        F.state.weighIns.sort((a, b) => (a.date < b.date ? -1 : 1));
      }
      if (data.profile.age) p.age = data.profile.age;
      if (data.profile.sex) p.sex = data.profile.sex;
    }

    Object.entries(data.days).forEach(([date, d]) => {
      const day = F.getDay(date);
      if (d.steps != null) { day.steps = d.steps; }
      if (d.restingHr) day.restingHr = d.restingHr;
      if (d.sleepHours != null) { day.sleepHours = d.sleepHours; day.sleepScore = F.sleepScore(d.sleepHours); }
      if (d.activeCalories != null) {
        day.caloriesBurned = Math.max(day.caloriesBurned, Math.round(t.bmr * 1.3) + d.activeCalories);
      }
      days++;
    });

    (data.workouts || []).forEach((w) => {
      if (!w.minutes || w.minutes < 10) return;
      const day = F.getDay(w.date);
      const exists = day.workouts.some((x) => x.corosCloud && x.minutes === w.minutes);
      if (exists) return;
      day.workouts.push({ id: uid(), type: w.type, minutes: w.minutes, intensity: 2, corosCloud: true });
      workouts++;
    });

    F.targets = F.calcTargets(p);
    F.save();
    return { ok: true, days, workouts, weight: data.profile && data.profile.weightKg };
  }

  function handleCloudFile(file) {
    const out = $('#cloudResult');
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try { data = JSON.parse(reader.result); } catch (e) {
        out.innerHTML = '<p class="analysis-note" style="color:var(--error)">That file is not valid JSON.</p>';
        return;
      }
      const res = applyCloudData(data);
      if (!res.ok) {
        out.innerHTML = '<p class="analysis-note" style="color:var(--error)">' + res.error + '</p>';
        return;
      }
      out.innerHTML = `<p class="analysis-note">Pulled ${res.days} days${res.workouts ? ', ' + res.workouts + ' new session' + (res.workouts > 1 ? 's' : '') : ''}${res.weight ? ' · weight synced to ' + f1(res.weight) + ' kg' : ''}. Dashboard and targets updated.</p>`;
      toast('COROS cloud data imported.');
    };
    reader.readAsText(file);
  }

  /* ---------- COROS daemon auto-sync (every 5 minutes) ----------
   * A local daemon (node mcp-server/daemon.js) pulls from the COROS MCP
   * gateway every 5 minutes and serves the JSON on localhost:8766.
   * The app fetches it here and merges automatically when it's fresh. */
  const COROS_DAEMON = 'http://localhost:8766';

  function updateAutoStatus(info) {
    const el = document.getElementById('cloudAutoStatus');
    if (!el) return;
    if (!info) { el.textContent = 'Auto-sync: daemon not reachable — run "node mcp-server/daemon.js" on your machine, or drop the file below.'; return; }
    const pulled = info.pulledAt ? new Date(info.pulledAt) : null;
    const ago = pulled ? Math.max(0, Math.round((Date.now() - pulled) / 60000)) : null;
    const imported = F.state.lastCloudPull === info.pulledAt ? 'imported' : 'waiting';
    el.textContent = 'Auto-sync: live — pulled from COROS ' + (ago != null ? ago + ' min ago' : '') +
      ' · every 5 min · ' + imported + '.' + (info.lastError ? ' (last pull error — retrying)' : '');
  }

  // header indicator: green dot + "COROS · synced X min ago" / "COROS · offline"
  function updateSyncIndicator(live, pulledAt) {
    const el = document.getElementById('syncIndicator');
    if (!el) return;
    el.classList.toggle('live', !!live);
    const txt = document.getElementById('syncText');
    if (!live) {
      txt.textContent = 'COROS · offline';
    } else {
      const ago = pulledAt ? Math.max(0, Math.round((Date.now() - new Date(pulledAt)) / 60000)) : null;
      txt.textContent = 'COROS · synced' + (ago != null ? (ago === 0 ? ' <1' : ' ' + ago) + ' min ago' : '');
    }
  }

  let daemonBusy = false;
  let lastKnownPull = null; // newest pulledAt we've seen — survives transient hiccups
  async function autoSyncCoros(opts = {}) {
    if (daemonBusy) return;
    daemonBusy = true;
    try {
      const r = await fetch(COROS_DAEMON + '/status', { cache: 'no-store' });
      if (!r.ok) throw new Error('daemon down');
      const status = await r.json();
      // /status reachable → the daemon is alive. A failed data read below
      // (e.g. the JSON is being rewritten mid-pull) must NOT read as "offline".
      let data = null;
      try {
        const dr = await fetch(COROS_DAEMON + '/coros-latest.json', { cache: 'no-store' });
        data = await dr.json();
        if (!data || !data.days) data = null;
      } catch (e) { data = null; } // transient — retry on the next cycle
      if (data && data.pulledAt && data.pulledAt !== F.state.lastCloudPull) {
        const res = applyCloudData(data);
        if (res.ok) {
          F.state.lastCloudPull = data.pulledAt;
          F.save();
          if (!opts.silent) {
            toast(`COROS auto-synced — ${res.days} days${res.weight ? ' · weight ' + f1(res.weight) + ' kg' : ''}.`);
            renderView(F.ui.view);
          }
        }
      }
      const pulledAt = (data && data.pulledAt) || status.lastPull || lastKnownPull;
      if (pulledAt) lastKnownPull = pulledAt;
      updateAutoStatus({ ...status, pulledAt });
      updateSyncIndicator(true, pulledAt);
    } catch (e) {
      // daemon itself unreachable — brief retry before declaring offline
      try {
        await new Promise((res) => setTimeout(res, 1500));
        const r2 = await fetch(COROS_DAEMON + '/status', { cache: 'no-store' });
        if (r2.ok) {
          const s2 = await r2.json();
          const pulledAt = s2.lastPull || lastKnownPull;
          if (pulledAt) lastKnownPull = pulledAt;
          updateSyncIndicator(true, pulledAt);
          daemonBusy = false;
          return;
        }
      } catch (e2) { /* really down */ }
      updateAutoStatus(null);
      updateSyncIndicator(false);
    }
    daemonBusy = false;
  }

  // lightweight 30s heartbeat: refreshes the "synced X min ago" label and
  // catches a daemon restart without waiting for the next 5-min import cycle
  setInterval(() => {
    if (document.getElementById('view-auth').hidden) {
      fetch(COROS_DAEMON + '/status', { cache: 'no-store' })
        .then((r) => r.json())
        .then((s) => { const p = s.lastPull || lastKnownPull; if (p) { lastKnownPull = p; updateSyncIndicator(true, p); } })
        .catch(() => updateSyncIndicator(false));
    }
  }, 30 * 1000);

  function renderSync() {
    const list = F.state.imported.slice().reverse().map((i) => `
      <div class="calc-row">
        <span class="calc-key">${shortDate(i.date)} · ${i.type}${i.km ? ' · ' + i.km + ' km' : ''} · ${i.minutes} min</span>
        <span class="calc-val">${i.calories} kcal</span>
      </div>`).join('');
    $('#importList').innerHTML = list || `<p class="log-empty">Nothing imported yet. Drop a GPX or TCX export from your COROS app above.</p>`;
    autoSyncCoros({ silent: true });
  }

  function handleSyncFiles(files) {
    const out = $('#syncResult');
    if (!files.length) return;
    out.innerHTML = `<p class="analysis-loading">Reading ${files.length} file${files.length > 1 ? 's' : ''}…</p>`;
    let done = 0, ok = 0, dup = 0;
    const errors = [];
    Array.from(files).forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        const act = F.COROS.parse(reader.result, file.name);
        if (act.error) errors.push(act.error);
        else {
          const res = F.COROS.importActivity(act);
          if (res.duplicate) dup++;
          else ok++;
        }
        done++;
        if (done === files.length) {
          let msg = `${ok} activit${ok === 1 ? 'y' : 'ies'} imported`;
          if (dup) msg += `, ${dup} duplicate${dup > 1 ? 's' : ''} skipped`;
          if (errors.length) msg += `, ${errors.length} failed`;
          out.innerHTML = `<p class="analysis-note">${msg}</p>` +
            errors.map((e) => `<p class="analysis-note" style="color:var(--error)">${e}</p>`).join('');
          renderSync();
          if (ok) toast(msg + '.');
        }
      };
      reader.readAsText(file);
    });
  }

  /* ================= PROFILE ================= */

  function renderProfile() {
    const p = F.state.profile, t = F.targets, c = F.bodyComp(p);
    $('#pAge').value = p.age;
    $('#pSex').value = p.sex;
    $('#pHeight').value = p.heightCm;
    $('#pWeight').value = p.weightKg;
    $('#pGoal').value = p.goalWeightKg;
    $('#pBmi').value = p.targetBmi;
    $('#pBodyFat').value = p.bodyFatPct;
    $('#pGoalBf').value = p.goalBodyFatPct;
    $('#pActivity').value = p.activityLevel;
    $('#wiDate').value = F.dateKey(0);

    const bmiNow = F.bmi(p.weightKg, p.heightCm);
    $('#calculatedBlock').innerHTML = [
      ['BMR (at rest)', `${fmt(t.bmr)} kcal`],
      ['TDEE (maintenance)', `${fmt(t.tdee)} kcal`],
      ['Target intake — lean bulk', `${fmt(t.calories)} kcal (+${t.calories - t.tdee})`],
      ['Protein', `${t.protein} g · ${(t.protein / p.weightKg).toFixed(1)} g/kg`],
      ['Carbs', `${t.carbs} g`],
      ['Fat', `${t.fat} g`],
      ['BMI today', `${bmiNow.toFixed(1)} (expected ${p.targetBmi.toFixed(1)})`],
      ['Goal weight from expected BMI', `${f1(p.goalWeightKg)} kg`],
      ['Estimated muscle mass', `${f1(c.muscle)} kg (goal ${f1(c.goalMuscle)} kg)`],
      ['Estimated fat mass', `${f1(c.fatKg)} kg (goal ${f1(c.goalFatKg)} kg)`],
      ['Planned gain rate', `+${t.rateKgPerWeek} kg/week`],
    ].map(([k, v]) => `<div class="calc-row"><span class="calc-key">${k}</span><span class="calc-val">${v}</span></div>`).join('');

    const rows = F.state.weighIns.slice().reverse().map((w) => {
      const bf = w.bodyFatPct != null ? ` · ${w.bodyFatPct}% fat` : '';
      return `<div class="calc-row"><span class="calc-key">${shortDate(w.date)}${w.date === F.dateKey(0) ? ' · today' : ''}</span><span class="calc-val">${f1(w.weight)} kg${bf}</span></div>`;
    }).join('');
    $('#weighList').innerHTML = rows;

    F.charts.line($('#chartWeight'), {
      points: F.state.weighIns.map((w) => ({ label: shortDate(w.date), value: w.weight })),
      goal: p.goalWeightKg,
    });
  }

  /* ================= EVENTS ================= */

  function switchView(view) {
    F.ui.view = view;
    $$('.tab').forEach((tb) => tb.classList.toggle('active', tb.dataset.view === view));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    renderView(view);
  }

  function renderView(v) {
    if (v === 'dashboard') renderDashboard();
    else if (v === 'nutrition') renderNutrition();
    else if (v === 'training') renderTraining();
    else if (v === 'coach') renderCoach();
    else if (v === 'sync') renderSync();
    else if (v === 'profile') renderProfile();
  }

  function renderAll() { renderView(F.ui.view); }

  // ---- photo flow ----
  function handlePhotoFile(file) {
    if (!file || !file.type.startsWith('image/')) { toast('That file is not an image.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataURL = reader.result;
      const img = new Image();
      img.onload = () => {
        F.ui.analysis = { status: 'loading', img: dataURL };
        renderAnalysis();
        const items = F.analyzePhoto(img);
        setTimeout(() => {
          if (!F.ui.analysis) return; // discarded meanwhile
          F.ui.analysis = { status: 'done', img: dataURL, items, meal: suggestMeal() };
          renderAnalysis();
        }, 1300);
      };
      img.src = dataURL;
    };
    reader.readAsDataURL(file);
  }

  // ---- quick snap: analyse → categorise food or drink → log automatically → discard the photo ----
  function handleSnapFile(file) {
    if (!file || !file.type.startsWith('image/')) { toast('That file is not an image.'); return; }
    const out = $('#snapStatus');
    out.innerHTML = '<p class="analysis-loading">Analysing photo — reading colour, texture and plate composition</p>';
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const items = F.analyzePhoto(img);
        const meal = suggestMeal();
        let logged = 0, kcal = 0, prot = 0;
        const cats = new Set();
        if (items.length) {
          const day = F.getDay(F.dateKey(0));
          items.forEach((it) => {
            const m = F.macrosFor(it.dbId, it.portion);
            const category = F.isDrink(it.dbId) ? 'drink' : 'food';
            cats.add(category);
            it.category = category;
            kcal += m.kcal; prot += m.p;
            day.meals.push({ id: uid(), dbId: it.dbId, name: it.name, portion: it.portion, ...m, meal, time: nowHM(), auto: true, category });
            logged++;
          });
          F.save();
        }
        const catLabel = cats.size > 1 ? 'Food + drink' : cats.has('drink') ? 'Drink' : cats.has('food') ? 'Food' : '—';
        const line = (it) => `${it.name} · ${it.portion} ${it.category === 'drink' ? 'ml' : 'g'} · ${F.macrosFor(it.dbId, it.portion).kcal} kcal`;
        // discard the photo immediately — drop every reference so nothing is kept
        img.src = '';
        out.innerHTML = logged
          ? `<p class="analysis-note"><strong>${catLabel} — ${logged} item${logged > 1 ? 's' : ''} · ${fmt(kcal)} kcal · P ${Math.round(prot)} g</strong> logged to ${meal.toLowerCase()} at ${nowHM()} — photo discarded.</p>
             <p class="analysis-note">${items.map(line).join('<br>')}</p>
             <p class="analysis-note">Wrong guess? Remove the row in Nutrition, or snap again.</p>`
          : '<p class="analysis-note">Nothing recognised with confidence — add it manually in Nutrition.</p>';
        toast(logged ? `${catLabel} auto-logged · ${fmt(kcal)} kcal — photo discarded.` : 'No food or drink recognised in that photo.');
        if (logged) renderDashboard();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // ---- global event delegation ----
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action], .tab, .dropzone, #authToggle, #logoutBtn');
    if (!el) return;

    if (el.id === 'authToggle') { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); return; }
    if (el.id === 'logoutBtn') { F.Auth.logout(); location.reload(); return; }
    if (el.id === 'syncZone') { $('#syncInput').click(); return; }
    if (el.id === 'cloudZone') { $('#cloudInput').click(); return; }
    if (el.id === 'snapZone') { $('#snapInput').click(); return; }
    if (el.classList.contains('tab')) { switchView(el.dataset.view); return; }

    if (el.id === 'dropzone') { $('#photoInput').click(); return; }

    const action = el.dataset.action;
    if (action === 'log-meal') {
      const a = F.ui.analysis;
      if (!a) return;
      const day = F.getDay(F.dateKey(0));
      a.items.forEach((it) => {
        const m = F.macrosFor(it.dbId, it.portion);
        day.meals.push({ id: uid(), dbId: it.dbId, name: it.name, portion: it.portion, ...m, meal: a.meal, time: nowHM(), category: F.isDrink(it.dbId) ? 'drink' : 'food' });
      });
      const total = a.items.reduce((s, it) => s + F.macrosFor(it.dbId, it.portion).kcal, 0);
      F.ui.analysis = null;
      F.save();
      renderNutrition();
      toast(`Meal logged — ${fmt(total)} kcal added to today.`);
    } else if (action === 'discard-analysis') {
      F.ui.analysis = null;
      renderAnalysis();
    } else if (action === 'remove-meal') {
      const day = F.getDay(F.dateKey(0));
      day.meals = day.meals.filter((m) => m.id !== el.dataset.id);
      F.save();
      renderMealLog();
    } else if (action === 'remove-workout') {
      const day = F.getDay(el.dataset.key);
      day.workouts = day.workouts.filter((w) => w.id !== el.dataset.id);
      F.save();
      renderTraining();
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'photoInput' && el.files.length) { handlePhotoFile(el.files[0]); el.value = ''; return; }
    if (el.id === 'snapInput' && el.files.length) { handleSnapFile(el.files[0]); el.value = ''; return; }
    if (el.id === 'syncInput' && el.files.length) { handleSyncFiles(el.files); el.value = ''; return; }
    if (el.id === 'cloudInput' && el.files.length) { handleCloudFile(el.files[0]); el.value = ''; return; }
    if (!F.ui.analysis || F.ui.analysis.status !== 'done') return;
    const role = el.dataset && el.dataset.role;
    if (!role) return;
    const a = F.ui.analysis;
    if (role === 'portion') {
      const v = Math.max(1, parseInt(el.value, 10) || 1);
      a.items[+el.dataset.idx].portion = v;
      renderAnalysis();
    } else if (role === 'swap') {
      const item = a.items[+el.dataset.idx];
      const db = F.foodDB.find((f) => f.id === el.value);
      item.dbId = db.id; item.name = db.name;
      renderAnalysis();
    } else if (role === 'meal') {
      a.meal = el.value;
    }
  });

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = e.target.id;

    if (id === 'authForm') {
      const name = $('#authName').value.trim();
      const pass = $('#authPass').value;
      const err = $('#authError');
      err.textContent = '';
      const btn = $('#authSubmit');
      btn.disabled = true;
      const res = authMode === 'signup'
        ? await F.Auth.signup(name, pass)
        : await F.Auth.login(name, pass);
      btn.disabled = false;
      if (res.error) { err.textContent = res.error; return; }
      enterApp(res);
      toast('Welcome, ' + res.displayName + '.');
      return;
    }

    if (id === 'foodSearchForm') {
      const name = $('#foodSearchInput').value.trim().toLowerCase();
      const db = F.foodDB.find((f) => f.name.toLowerCase() === name) || F.foodDB.find((f) => f.name.toLowerCase().includes(name));
      if (!db) { toast('No matching food found.'); return; }
      const portion = Math.max(1, parseInt($('#foodSearchPortion').value, 10) || db.portion);
      const m = F.macrosFor(db.id, portion);
      F.getDay(F.dateKey(0)).meals.push({ id: uid(), dbId: db.id, name: db.name, portion, ...m, meal: $('#foodSearchMeal').value, time: nowHM(), category: F.isDrink(db.id) ? 'drink' : 'food' });
      F.save();
      $('#foodSearchInput').value = '';
      renderMealLog();
      toast(`${db.name} — ${m.kcal} kcal logged.`);
    } else if (id === 'coachForm') {
      const activity = $('#coachActivity').value;
      const minutesUntil = parseInt($('#coachWhen').value, 10);
      const day = F.getDay(F.dateKey(0));
      const r = F.Coach.preActivity({
        type: activity,
        minutesUntil,
        weightKg: F.state.profile.weightKg,
        lastMealHours: F.Coach.hoursSinceLastMeal(day),
      });
      const foods = r.foods.length
        ? r.foods.map((f) => `<div class="analysis-item"><p class="ai-macros">${f}</p></div>`).join('')
        : '<p class="analysis-note">Nothing needed — just water.</p>';
      F.ui.preActivity = `
        <p class="comp-note" style="margin-top:0"><strong>${r.title}</strong> · ${r.timing}</p>
        <p class="ai-macros">${r.carbsG ? `Carbs ${r.carbsG} g` : 'No extra carbs needed'}${r.proteinG >= 10 ? ` · Protein ${r.proteinG} g` : ''}</p>
        ${foods}
        <p class="ai-macros">${r.water}</p>
        <p class="analysis-note">${r.note}</p>`;
      $('#preActivityResult').innerHTML = F.ui.preActivity;
    } else if (id === 'workoutForm') {
      const dateVal = $('#wDate').value || F.dateKey(0);
      const minutes = Math.max(1, parseInt($('#wMinutes').value, 10) || 30);
      F.getDay(dateVal).workouts.push({
        id: uid(), type: $('#wType').value, minutes,
        intensity: parseInt($('#wIntensity').value, 10) || 2,
      });
      F.save();
      renderTraining();
      toast('Session logged.');
    } else if (id === 'profileForm') {
      const p = F.state.profile;
      p.age = Math.min(100, Math.max(10, parseInt($('#pAge').value, 10) || p.age));
      p.sex = $('#pSex').value;
      p.heightCm = Math.min(230, Math.max(100, parseFloat($('#pHeight').value) || p.heightCm));
      p.targetBmi = Math.min(30, Math.max(16, parseFloat($('#pBmi').value) || p.targetBmi));
      // diet + goal weight follow the expected BMI
      p.goalWeightKg = F.weightForBmi(p.targetBmi, p.heightCm);
      p.weightKg = Math.min(200, Math.max(30, parseFloat($('#pWeight').value) || p.weightKg));
      p.bodyFatPct = Math.min(50, Math.max(3, parseFloat($('#pBodyFat').value) || p.bodyFatPct));
      p.goalBodyFatPct = Math.min(50, Math.max(3, parseFloat($('#pGoalBf').value) || p.goalBodyFatPct));
      p.activityLevel = $('#pActivity').value;
      F.targets = F.calcTargets(p);
      F.save();
      renderProfile();
      toast('Profile saved — targets recalculated.');
    } else if (id === 'weighForm') {
      const weight = parseFloat($('#wiWeight').value);
      if (!weight || weight < 30 || weight > 200) { toast('Enter a valid weight.'); return; }
      const dateVal = $('#wiDate').value || F.dateKey(0);
      const bf = parseFloat($('#wiBodyFat').value);
      F.state.weighIns = F.state.weighIns.filter((w) => w.date !== dateVal);
      F.state.weighIns.push({ date: dateVal, weight, bodyFatPct: isNaN(bf) ? null : bf });
      F.state.weighIns.sort((a, b) => (a.date < b.date ? -1 : 1));
      const latest = F.state.weighIns[F.state.weighIns.length - 1];
      F.state.profile.weightKg = latest.weight;
      if (latest.bodyFatPct != null) F.state.profile.bodyFatPct = latest.bodyFatPct;
      F.targets = F.calcTargets(F.state.profile);
      F.save();
      renderProfile();
      toast(`Weigh-in logged — ${f1(weight)} kg.`);
    }
  });

  // drag & drop
  const dz = document.getElementById('dropzone');
  if (dz) {
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
      if (e.dataTransfer.files.length) handlePhotoFile(e.dataTransfer.files[0]);
    });
  }
  const snapz = document.getElementById('snapZone');
  if (snapz) {
    snapz.addEventListener('dragover', (e) => { e.preventDefault(); snapz.classList.add('drag'); });
    snapz.addEventListener('dragleave', () => snapz.classList.remove('drag'));
    snapz.addEventListener('drop', (e) => {
      e.preventDefault();
      snapz.classList.remove('drag');
      if (e.dataTransfer.files.length) handleSnapFile(e.dataTransfer.files[0]);
    });
  }
  const sz = document.getElementById('syncZone');
  if (sz) {
    sz.addEventListener('dragover', (e) => { e.preventDefault(); sz.classList.add('drag'); });
    sz.addEventListener('dragleave', () => sz.classList.remove('drag'));
    sz.addEventListener('drop', (e) => {
      e.preventDefault();
      sz.classList.remove('drag');
      if (e.dataTransfer.files.length) handleSyncFiles(e.dataTransfer.files);
    });
  }
  const cz = document.getElementById('cloudZone');
  if (cz) {
    cz.addEventListener('dragover', (e) => { e.preventDefault(); cz.classList.add('drag'); });
    cz.addEventListener('dragleave', () => cz.classList.remove('drag'));
    cz.addEventListener('drop', (e) => {
      e.preventDefault();
      cz.classList.remove('drag');
      if (e.dataTransfer.files.length) handleCloudFile(e.dataTransfer.files[0]);
    });
  }

  document.getElementById('resetData').addEventListener('click', () => {
    if (!confirm('Reset all data and restore the demo data? Your logs will be lost.')) return;
    F.reset();
    F.ui.analysis = null;
    renderAll();
    toast('Data reset.');
  });

  // export the full account state as a JSON file (backup / MCP server feed)
  document.getElementById('exportData').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(F.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fittrack-data.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Data exported as fittrack-data.json');
  });

  /* ================= THEME (light / dark) ================= */

  const themeBtn = document.getElementById('themeToggle');
  function syncThemeUI() {
    const dark = document.documentElement.dataset.theme === 'dark';
    if (themeBtn) themeBtn.textContent = dark ? 'Light' : 'Dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#101010' : '#FCFCFA';
  }
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('fittrack.theme', next);
      syncThemeUI();
      renderAll(); // charts redraw with the active palette
    });
  }
  syncThemeUI();

  /* ================= COROS auto-sync timer ================= */

  // poll the local daemon right after login, then every 5 minutes
  setInterval(() => {
    if (document.getElementById('view-auth').hidden) autoSyncCoros();
  }, 5 * 60 * 1000);

  /* ================= multi-tab safety =================
   * Every tab saves its whole in-memory state, so two tabs on one account
   * could overwrite each other (last write wins). When another tab saves,
   * this tab reloads the fresh state immediately — tabs converge instead
   * of clobbering, so a meal logged anywhere survives everywhere. */
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key !== (F.storageKey || 'fittrack.v1')) return;
    if (!document.getElementById('view-auth').hidden) return; // logged out here — nothing to converge
    F.load();
    renderAll();
  });

  /* ================= INIT / AUTH GATE ================= */

  let authMode = 'signup';

  function setAuthMode(mode) {
    authMode = mode;
    $('#authTitle').textContent = mode === 'signup' ? 'Create your account' : 'Sign in';
    $('#authSub').textContent = mode === 'signup'
      ? 'Your profile and logs stay on this device — behind your password, invisible to anyone else.'
      : 'Enter your name and password to unlock your dashboard.';
    $('#authSubmit').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
    $('#authToggle').textContent = mode === 'signup'
      ? 'I already have an account — sign in'
      : 'New here? Create an account';
    $('#authError').textContent = '';
  }

  function showAuth() {
    $('#view-auth').hidden = false;
    $('#tabs').hidden = true;
    $('main.wrap').hidden = true;
    $('.site-footer').hidden = true;
    $('#logoutBtn').hidden = true;
    $('#userName').textContent = '';
    setAuthMode('signup');
  }

  function enterApp(user) {
    $('#view-auth').hidden = true;
    $('#tabs').hidden = false;
    $('main.wrap').hidden = false;
    $('.site-footer').hidden = false;
    $('#logoutBtn').hidden = false;
    $('#userName').textContent = user.displayName;
    $('#syncIndicator').hidden = false;
    updateSyncIndicator(false);
    F.setAccount(user.name);
    F.ui = { view: 'dashboard', analysis: null };
    F.load();
    renderView(F.ui.view);
    // check the COROS daemon shortly after login (silent first check)
    setTimeout(() => autoSyncCoros({ silent: true }), 10000);
  }

  $('#headerDate').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  const user = F.Auth.current();
  if (user) enterApp(user);
  else showAuth();
})();
