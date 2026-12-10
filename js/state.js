/* FitTrack — state, targets, weekly score, persistence, demo seed */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;
  const LS_KEY = 'fittrack.v1';
  const DAY = 86400000;

  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  F.dateKey = (offset = 0) => key(new Date(Date.now() - offset * DAY));

  F.state = null;
  F.ui = { view: 'dashboard', analysis: null };

  const defaultProfile = () => ({
    age: 28,
    sex: 'male',
    heightCm: 175,
    weightKg: 65,
    startWeightKg: 64.4,
    goalWeightKg: 70,
    targetBmi: 22.9,
    bodyFatPct: 16,
    goalBodyFatPct: 12,
    activityLevel: 'moderate',
  });

  F.calcTargets = (p) => {
    const bmr = Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161));
    const mult = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 }[p.activityLevel] || 1.55;
    const tdee = Math.round(bmr * mult);
    const calories = tdee + 350; // lean-bulk surplus
    const protein = Math.round(2.0 * p.goalWeightKg);
    const fat = Math.round(0.9 * p.weightKg);
    const carbs = Math.max(80, Math.round((calories - protein * 4 - fat * 9) / 4));
    return {
      bmr, tdee, mult, calories, protein, carbs, fat,
      steps: 8000, sleepHours: 8, workoutsPerWeek: 5, minutesPerWeek: 220,
      rateKgPerWeek: 0.35,
    };
  };

  F.bodyComp = (p) => {
    const fatKg = +(p.weightKg * p.bodyFatPct / 100).toFixed(1);
    const lean = +(p.weightKg - fatKg).toFixed(1);
    const muscle = +(lean * 0.5).toFixed(1);
    const goalFatKg = +(p.goalWeightKg * p.goalBodyFatPct / 100).toFixed(1);
    const goalLean = +(p.goalWeightKg - goalFatKg).toFixed(1);
    const goalMuscle = +(goalLean * 0.5).toFixed(1);
    return { fatKg, lean, muscle, goalFatKg, goalLean, goalMuscle };
  };

  F.getDay = (k) => {
    if (!F.state.days[k]) {
      F.state.days[k] = { steps: 0, caloriesBurned: 0, restingHr: null, sleepHours: null, sleepScore: null, workouts: [], meals: [] };
    }
    return F.state.days[k];
  };

  F.sleepScore = (h) => Math.round(Math.max(0, Math.min(1, (h - 5) / 3)) * 100);

  F.lastNDays = (n) => Array.from({ length: n }, (_, i) => F.dateKey(n - 1 - i));

  F.dayTotals = (k) => {
    const m = F.getDay(k).meals;
    return m.reduce((a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.p, c: a.c + e.c, f: a.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  };

  F.weightTrend = () => {
    const w = F.state.weighIns;
    if (w.length < 2) return null;
    const first = w[0], last = w[w.length - 1];
    const weeks = Math.max(0.5, (new Date(last.date) - new Date(first.date)) / (7 * DAY));
    return (last.weight - first.weight) / weeks;
  };

  // last 7 days ending `endOffset` days ago
  F.weekStats = (endOffset = 0) => {
    const t = F.calcTargets(F.state.profile);
    const keys = Array.from({ length: 7 }, (_, i) => F.dateKey(endOffset + i));
    const days = keys.map((k) => F.getDay(k));

    const stepsVals = days.map((d) => d.steps);
    const avgSteps = stepsVals.reduce((a, b) => a + b, 0) / 7;
    const workouts = days.reduce((a, d) => a + (d.workouts ? d.workouts.length : 0), 0);
    const minutes = days.reduce((a, d) => a + (d.workouts || []).reduce((x, w) => x + w.minutes, 0), 0);
    const sleepVals = days.map((d) => d.sleepScore).filter((v) => v != null);
    const avgSleep = sleepVals.length ? sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length : 0;

    const logged = days.filter((d) => d.meals && d.meals.length > 0);
    const adherence = logged.length
      ? logged.filter((d) => {
          const tot = d.meals.reduce((a, e) => a + e.kcal, 0);
          const prot = d.meals.reduce((a, e) => a + e.p, 0);
          return tot >= 0.88 * t.calories && tot <= 1.12 * t.calories && prot >= 0.75 * t.protein;
        }).length / logged.length
      : 0;

    const parts = {
      steps: Math.round(Math.min(1, avgSteps / t.steps) * 25),
      training: Math.round(Math.min(1, workouts / t.workoutsPerWeek) * 25),
      sleep: Math.round(Math.min(1, avgSleep / 100) * 25),
      nutrition: Math.round(adherence * 25),
    };
    return {
      score: parts.steps + parts.training + parts.sleep + parts.nutrition,
      parts, workouts, minutes, avgSteps, avgSleep,
    };
  };

  F.save = () => localStorage.setItem(F.storageKey || LS_KEY, JSON.stringify(F.state));

  // per-account storage: each user's data lives under its own key
  F.setAccount = (name) => { F.storageKey = 'fittrack.user.' + name; };

  F.load = () => {
    const key = F.storageKey || LS_KEY;
    try {
      const raw = localStorage.getItem(key);
      if (raw) F.state = JSON.parse(raw);
    } catch (e) { /* corrupted storage — reseed */ }
    if (!F.state || !F.state.profile) { F.state = seed(); F.save(); }
    if (!Array.isArray(F.state.imported)) F.state.imported = [];
    if (F.state.profile.targetBmi == null) F.state.profile.targetBmi = Math.round(F.bmi(F.state.profile.goalWeightKg, F.state.profile.heightCm) * 10) / 10;
    F.targets = F.calcTargets(F.state.profile);
  };

  F.reset = () => {
    localStorage.removeItem(F.storageKey || LS_KEY);
    F.state = seed();
    F.save();
    F.targets = F.calcTargets(F.state.profile);
  };

  // ---------- demo seed (deterministic) ----------
  function seed() {
    let s = 7;
    const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    const uid = () => Math.random().toString(36).slice(2, 10);

    const profile = defaultProfile();
    const days = {};
    const db = (id) => F.foodDB.find((x) => x.id === id);
    const meal = (id, portion, mealType, time) => {
      const d = db(id), r = portion / 100;
      return {
        id: uid(), dbId: id, name: d.name, portion,
        kcal: Math.round(d.kcal * r), p: Math.round(d.p * r), c: Math.round(d.c * r), f: Math.round(d.f * r),
        meal: mealType, time,
      };
    };

    const workoutTypes = ['Strength — Upper', 'Strength — Lower', 'Strength — Full body', 'Cardio — Run', 'Cardio — Cycle', 'Mobility'];
    const workoutOffsets = [36, 38, 29, 31, 22, 24, 25, 15, 17, 19, 13, 11, 9, 6, 4, 2, 1];
    let wi = 0;

    for (let off = 13; off >= 0; off--) {
      const k = F.dateKey(off);
      const isToday = off === 0;
      const day = {
        steps: isToday ? 5432 : Math.round(6200 + rnd() * 4800),
        caloriesBurned: isToday ? 1640 : Math.round(2250 + rnd() * 550),
        restingHr: Math.round(54 + rnd() * 9),
        sleepHours: isToday ? 7.7 : +(6.3 + rnd() * 2.1).toFixed(1),
        workouts: [], meals: [],
      };
      day.sleepScore = F.sleepScore(day.sleepHours);

      if (workoutOffsets.includes(off)) {
        day.workouts.push({
          id: uid(), type: workoutTypes[wi % workoutTypes.length],
          minutes: Math.round((35 + rnd() * 30) / 5) * 5,
          intensity: 1 + Math.floor(rnd() * 3),
        });
        wi++;
      }

      if (!isToday) {
        day.meals.push(
          meal('oats', 90, 'Breakfast', '08:05'),
          meal('banana', 120, 'Breakfast', '08:05'),
          meal('milk', 300, 'Breakfast', '08:05'),
          meal('chicken', 250, 'Lunch', '12:40'),
          meal('rice', 300, 'Lunch', '12:40'),
          meal('salad', 150, 'Lunch', '12:40'),
          meal('yogurt', 250, 'Snack', '16:15'),
          meal('nuts', 30, 'Snack', '16:15'),
          meal(off % 2 ? 'salmon' : 'beef', off % 2 ? 170 : 200, 'Dinner', '19:35'),
          meal('potato', 300, 'Dinner', '19:35'),
          meal('broccoli', 150, 'Dinner', '19:35')
        );
      } else {
        day.meals.push(
          meal('oats', 90, 'Breakfast', '08:05'),
          meal('banana', 120, 'Breakfast', '08:05'),
          meal('milk', 300, 'Breakfast', '08:05')
        );
      }
      days[k] = day;
    }

    return {
      profile,
      days,
      imported: [],
      weighIns: [
        { date: F.dateKey(21), weight: 64.4 },
        { date: F.dateKey(14), weight: 64.7 },
        { date: F.dateKey(7), weight: 64.9 },
        { date: F.dateKey(0), weight: 65.0 },
      ],
    };
  }
})();
