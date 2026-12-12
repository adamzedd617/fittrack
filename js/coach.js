/* FitTrack — nutrition coach: pre-activity fueling + end-of-day gap, driven by COROS watch data */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;

  const QUICK_CARB = ['banana', 'bread'];
  const SLOW_CARB = ['oats', 'rice', 'potato'];
  const PROTEIN = ['chicken', 'shake', 'salmon', 'yogurt', 'eggs', 'tofu', 'beef'];
  const db = (id) => F.foodDB.find((x) => x.id === id);

  function itemsFor(ids, macro, needGrams) {
    // pick foods that together supply ~needGrams of macro p/c/f, each in whole-ish portions
    const out = [];
    let left = needGrams;
    for (const id of ids) {
      if (left <= 2) break;
      const f = db(id);
      if (!f) continue;
      const per100 = f[macro];
      if (!per100) continue;
      let portion = Math.round((left / per100) * 100 / 10) * 10;
      portion = Math.max(f.portion * 0.5, Math.min(portion, f.portion * 2.5));
      portion = Math.round(portion / 10) * 10;
      out.push({ id, name: f.name, portion });
      left -= Math.round(per100 * portion / 100);
    }
    return out;
  }

  function describe(items) {
    return items.map((i) => {
      const m = F.macrosFor(i.id, i.portion);
      return `${i.name} — ${i.portion} g · ${m.kcal} kcal · P ${m.p} · C ${m.c} · F ${m.f}`;
    });
  }

  F.Coach = {
    hoursSinceLastMeal(day) {
      if (!day.meals.length) return 99;
      const last = day.meals[day.meals.length - 1].time || '08:00';
      const [h, m] = last.split(':').map(Number);
      const now = new Date();
      return Math.max(0, (now.getHours() + now.getMinutes() / 60) - (h + m / 60));
    },

    // opts: { type, minutesUntil, weightKg, lastMealHours }
    preActivity(opts) {
      const w = opts.weightKg || F.state.profile.weightKg;
      const t = opts.type;
      const soon = opts.minutesUntil <= 30;
      const fasted = opts.lastMealHours >= 3;

      // carbs g/kg guidance by activity and timing
      let carbsPerKg = 0, proteinPerKg = 0, title = '', note = '';
      if (t === 'walk') {
        title = 'Walk to office — light fuel';
        carbsPerKg = fasted ? 0.25 : 0;
        proteinPerKg = fasted ? 0.1 : 0;
        note = fasted
          ? 'Light movement, but you are fasted — a small carb snack keeps energy steady and protects muscle while gaining.'
          : 'You have eaten recently: water is all you need. Keep the walk easy and enjoy it.';
      } else if (t === 'strength') {
        title = 'Strength session — load up';
        carbsPerKg = soon ? 0.35 : 1.0;
        proteinPerKg = 0.2;
        note = soon
          ? 'Session is close: quick carbs now, and your protein within 2 hours after.'
          : 'Eat 1–2 hours before: slow carbs plus protein. This is your muscle-gaining window — do not train fasted.';
      } else if (t === 'run') {
        title = 'Run — moderate fuel';
        carbsPerKg = soon ? 0.3 : 0.5;
        note = soon
          ? 'Quick, easy-to-digest carbs only — nothing heavy within 30 minutes of running.'
          : 'A modest carb meal 1–2 hours out; hydration matters more than volume for runs under an hour.';
      } else if (t === 'cycle') {
        title = 'Long ride / run — serious fuel';
        carbsPerKg = soon ? 0.5 : 1.5;
        note = soon
          ? 'Top up with quick carbs now and plan carbs during the session (30–60 g per hour).'
          : 'Carb-load properly 2 hours before: this is the one session where eating more is performance.';
      } else {
        title = 'General activity';
        carbsPerKg = fasted ? 0.3 : 0;
        note = 'Light fueling, hydration first.';
      }

      const carbsG = Math.round(carbsPerKg * w);
      const proteinG = Math.round(proteinPerKg * w);
      const foods = [];
      if (carbsG > 5) foods.push(...itemsFor(soon ? QUICK_CARB : SLOW_CARB, 'c', carbsG));
      if (proteinG >= 10) {
        if (soon) {
          // close to start: only fast-digesting protein makes sense
          const shake = db('shake');
          foods.push({ id: 'shake', name: shake.name, portion: 330 });
        } else foods.push(...itemsFor(PROTEIN, 'p', proteinG));
      }
      const water = t === 'walk' ? 400 : 500;
      return {
        title, timing: soon ? 'Starting within 30 minutes' : `Starting in ~${Math.round(opts.minutesUntil / 60 * 10) / 10} hours`,
        carbsG, proteinG, foods: describe(foods),
        water: `Drink ${water} ml of water before you head out.`,
        note,
      };
    },

    // remaining needs by end of day, adjusted for actual watch activity
    remainingToday() {
      const p = F.state.profile, t = F.targets;
      const day = F.getDay(F.dateKey(0));
      const tot = F.dayTotals(F.dateKey(0));
      const burned = day.caloriesBurned || 0;
      // if the watch reports more burn than our TDEE assumption, eat the difference back
      const adjusted = t.calories + Math.max(0, burned - t.tdee);
      const hoursLeft = Math.max(0, 24 - (new Date().getHours() + new Date().getMinutes() / 60));
      const remKcal = adjusted - tot.kcal;
      const remP = Math.max(0, t.protein - tot.p);
      const remC = Math.max(0, t.carbs - tot.c);
      const remF = Math.max(0, t.fat - tot.f);

      // concrete foods to close the gap: protein first (muscle goal), then carbs
      const suggestions = [];
      if (remP > 10) suggestions.push(...itemsFor(PROTEIN, 'p', remP).slice(0, 2));
      let sugKcal = suggestions.reduce((a, s) => a + F.macrosFor(s.id, s.portion).kcal, 0);
      const kcalGapAfterProtein = remKcal - sugKcal;
      if (kcalGapAfterProtein > 150) {
        suggestions.push(...itemsFor(SLOW_CARB, 'c', Math.min(remC, Math.round(kcalGapAfterProtein / 4))).slice(0, 2));
      }
      sugKcal = suggestions.reduce((a, s) => a + F.macrosFor(s.id, s.portion).kcal, 0);
      if (remKcal - sugKcal > 250) {
        const nuts = db('nuts');
        suggestions.push({ id: 'nuts', name: nuts.name, portion: 30 });
      }

      const perMealProtein = Math.round((0.4 * p.weightKg) / 5) * 5;
      let advice = `Aim for ~${perMealProtein} g protein in your next meal.`;
      if (new Date().getHours() >= 20 && remKcal > 800) advice = 'Big gap late in the day — keep it protein-forward and easy to digest.';
      if (remKcal < 0) advice = 'You are over target — stop here, hydrate, and bank it as a head start on tomorrow.';

      return {
        burned, adjusted, tot, remKcal, remP, remC, remF, hoursLeft,
        suggestions: describe(suggestions), advice,
      };
    },
  };
})();
