/* FitTrack — food database + on-device photo analysis heuristics */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;

  // per-100 g values
  F.foodDB = [
    { id: 'oats',        name: 'Oats (dry)',            kcal: 389, p: 16.9, c: 66.3, f: 6.9,  portion: 80 },
    { id: 'milk',        name: 'Milk',                  kcal: 42,  p: 3.4,  c: 5,    f: 1,    portion: 250, drink: true },
    { id: 'juice',       name: 'Orange juice',          kcal: 45,  p: 0.9,  c: 10.4, f: 0.2,  portion: 250, drink: true },
    { id: 'tea',         name: 'Tea (with sugar)',      kcal: 12,  p: 0.1,  c: 3,    f: 0,    portion: 240, drink: true },
    { id: 'water',       name: 'Water',                 kcal: 0,   p: 0,    c: 0,    f: 0,    portion: 330, drink: true },
    { id: 'banana',      name: 'Banana',                kcal: 89,  p: 1.1,  c: 22.8, f: 0.3,  portion: 120 },
    { id: 'apple',       name: 'Apple',                 kcal: 52,  p: 0.3,  c: 14,   f: 0.2,  portion: 180 },
    { id: 'chicken',     name: 'Chicken breast',        kcal: 165, p: 31,   c: 0,    f: 3.6,  portion: 200 },
    { id: 'beef',        name: 'Lean beef steak',       kcal: 250, p: 26,   c: 0,    f: 15,   portion: 180 },
    { id: 'salmon',      name: 'Salmon',                kcal: 208, p: 20.4, c: 0,    f: 13.4, portion: 150 },
    { id: 'eggs',        name: 'Eggs',                  kcal: 155, p: 13,   c: 1.1,  f: 11,   portion: 120 },
    { id: 'rice',        name: 'Steamed rice',          kcal: 130, p: 2.7,  c: 28,   f: 0.3,  portion: 250 },
    { id: 'pasta',       name: 'Pasta (cooked)',        kcal: 131, p: 5,    c: 25,   f: 1.1,  portion: 250 },
    { id: 'potato',      name: 'Potatoes',              kcal: 77,  p: 2,    c: 17,   f: 0.1,  portion: 250 },
    { id: 'bread',       name: 'Wholegrain bread',      kcal: 247, p: 13,   c: 41,   f: 3.4,  portion: 80 },
    { id: 'salad',       name: 'Green salad + dressing',kcal: 90,  p: 2,    c: 6,    f: 7,    portion: 150 },
    { id: 'broccoli',    name: 'Broccoli / greens',     kcal: 34,  p: 2.8,  c: 6.6,  f: 0.4,  portion: 150 },
    { id: 'curry',       name: 'Curry dish',            kcal: 145, p: 9,    c: 12,   f: 8,    portion: 350 },
    { id: 'pizza',       name: 'Pizza',                 kcal: 266, p: 11,   c: 33,   f: 10,   portion: 250 },
    { id: 'burger',      name: 'Burger',                kcal: 295, p: 17,   c: 24,   f: 14,   portion: 220 },
    { id: 'fries',       name: 'French fries',          kcal: 312, p: 3.4,  c: 41,   f: 15,   portion: 150 },
    { id: 'tofu',        name: 'Tofu',                  kcal: 76,  p: 8,    c: 1.9,  f: 4.8,  portion: 150 },
    { id: 'cheese',      name: 'Cheese',                kcal: 402, p: 25,   c: 1.3,  f: 33,   portion: 40 },
    { id: 'yogurt',      name: 'Greek yogurt',          kcal: 59,  p: 10.2, c: 3.6,  f: 0.4,  portion: 200 },
    { id: 'nuts',        name: 'Mixed nuts',            kcal: 607, p: 20,   c: 21,   f: 54,   portion: 30 },
    { id: 'shake',       name: 'Protein shake (whey)',  kcal: 64,  p: 10,   c: 3,    f: 1.3,  portion: 330, drink: true },
    { id: 'icecream',    name: 'Ice cream',             kcal: 207, p: 3.5,  c: 24,   f: 11,   portion: 100 },
    { id: 'coffee',      name: 'Coffee with milk',      kcal: 12,  p: 0.7,  c: 1,    f: 0.6,  portion: 240, drink: true },
    { id: 'coffeeblack', name: 'Coffee (black)',        kcal: 2,   p: 0.2,  c: 0,    f: 0,    portion: 240, drink: true },
  ];

  const byId = (id) => F.foodDB.find((x) => x.id === id);

  // drink / food category lookup for logging
  F.isDrink = (dbId) => !!(byId(dbId) || {}).drink;

  F.macrosFor = (dbId, portion) => {
    const f = byId(dbId) || F.foodDB[0];
    const r = portion / 100;
    return {
      kcal: Math.round(f.kcal * r),
      p: Math.round(f.p * r),
      c: Math.round(f.c * r),
      f: Math.round(f.f * r),
    };
  };

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }

  // profiles: hueWeights over 12 buckets (0-330°, 30° each); sat/light/tex expectations 0-100 / 0-1
  const P = [
    { dbId: 'salad',   hues: [0.05, 0.10, 0.20, 0.85, 0.55, 0.05, 0, 0, 0, 0, 0, 0.05], sat: 48, light: 44, tex: 0.55 },
    { dbId: 'beef',    hues: [0.62, 0.38, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 32, light: 30, tex: 0.62 },
    { dbId: 'pizza',   hues: [0.72, 0.28, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 68, light: 52, tex: 0.40, broad: true },
    { dbId: 'salmon',  hues: [0.55, 0.35, 0.10, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 48, light: 56, tex: 0.42 },
    { dbId: 'curry',   hues: [0.25, 0.60, 0.15, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 62, light: 52, tex: 0.25 },
    { dbId: 'eggs',    hues: [0.05, 0.70, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 55, light: 72, tex: 0.30 },
    { dbId: 'fries',   hues: [0.20, 0.70, 0.10, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 55, light: 68, tex: 0.62 },
    { dbId: 'pasta',   hues: [0.15, 0.60, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 22, light: 66, tex: 0.35 },
    { dbId: 'bread',   hues: [0.30, 0.50, 0.20, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 26, light: 62, tex: 0.45 },
    { dbId: 'burger',  hues: [0.30, 0.45, 0.15, 0.10, 0, 0, 0, 0, 0, 0, 0, 0], sat: 40, light: 50, tex: 0.50, broad: true },
    { dbId: 'banana',  hues: [0.20, 0.50, 0.15, 0.15, 0, 0, 0, 0, 0, 0, 0, 0], sat: 60, light: 64, tex: 0.35 },
    { dbId: 'icecream',hues: [0.40, 0.20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 35, light: 74, tex: 0.20 },
    // drinks (colour-driven)
    { dbId: 'juice',   hues: [0.10, 0.75, 0.15, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 80, light: 55, tex: 0.08 },
    { dbId: 'tea',     hues: [0.25, 0.55, 0.20, 0, 0, 0, 0, 0, 0, 0, 0, 0], sat: 50, light: 44, tex: 0.06 },
    // grayscale-driven
    { dbId: 'rice',    hues: [], sat: 6,  light: 76, tex: 0.18, gray: true },
    { dbId: 'oats',    hues: [], sat: 12, light: 68, tex: 0.10, gray: true },
    { dbId: 'yogurt',  hues: [], sat: 6,  light: 84, tex: 0.08, gray: true },
    { dbId: 'tofu',    hues: [], sat: 8,  light: 80, tex: 0.20, gray: true },
    { dbId: 'milk',    hues: [], sat: 4,  light: 88, tex: 0.04, gray: true },
    { dbId: 'water',   hues: [], sat: 3,  light: 93, tex: 0.02, gray: true },
    { dbId: 'coffee',  hues: [], sat: 10, light: 20, tex: 0.06, gray: true },
    { dbId: 'coffeeblack', hues: [], sat: 4, light: 12, tex: 0.05, gray: true },
  ];

  // returns [{dbId, name, portion, conf}]
  F.analyzePhoto = (img) => {
    const S = 96;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data;

    const hist = new Array(12).fill(0);
    const lum = new Float32Array(S * S);
    let colored = 0, gray = 0, satSum = 0, lightSum = 0, grayLight = 0;

    for (let i = 0; i < S * S; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const { h, s, l } = rgb2hsl(r, g, b);
      satSum += s; lightSum += l;
      if (s > 14 && l > 8 && l < 92) {
        colored++;
        hist[Math.floor(h / 30) % 12] += Math.max(0.05, (s - 10) / 90);
      } else {
        gray++; grayLight += l;
      }
    }
    let texSum = 0;
    for (let py = 0; py < S; py++)
      for (let px = 1; px < S; px++) {
        const i = py * S + px;
        texSum += Math.abs(lum[i] - lum[i - 1]);
      }
    const tex = Math.min(1, texSum / ((S - 1) * S) / 28);
    const n = S * S;
    const satAvg = satSum / n, lightAvg = lightSum / n;
    const total = hist.reduce((a, b) => a + b, 0);
    const norm = total > 0 ? hist.map((v) => v / total) : hist;
    const neutral = gray / n;
    const grayLightAvg = gray > 0 ? grayLight / gray : lightAvg;

    let ent = 0;
    for (const v of norm) if (v > 0.001) ent -= v * Math.log(v);

    const scoreColor = (p) => {
      const satAff = 1 - Math.min(1, Math.abs(satAvg - p.sat) / 60);
      const lightAff = 1 - Math.min(1, Math.abs(lightAvg - p.light) / 55);
      const texAff = 1 - Math.min(1, Math.abs(tex - p.tex) / 0.5);
      let dot = 0;
      p.hues.forEach((w, bi) => { dot += w * norm[bi]; });
      return 0.52 * dot + 0.16 * satAff + 0.16 * lightAff + 0.16 * texAff;
    };
    const scoreGray = (p) => {
      const satAff = 1 - Math.min(1, satAvg / 40);
      const lightAff = 1 - Math.min(1, Math.abs(grayLightAvg - p.light) / 45);
      const texAff = 1 - Math.min(1, Math.abs(tex - p.tex) / 0.5);
      return 0.30 * satAff + 0.42 * lightAff + 0.28 * texAff;
    };
    const ranked = (fn) => P.filter((p) => !p.gray)
      .concat(P.filter((p) => p.gray))
      .map((p) => ({ p, s: p.gray ? scoreGray(p) : scoreColor(p) }))
      .filter((x) => (fn === 'gray' ? x.p.gray : !x.p.gray))
      .sort((a, b) => b.s - a.s);
    const colorRank = ranked('color');
    const grayRank = ranked('gray');

    const confFrom = (s) => Math.max(55, Math.min(93, Math.round(58 + 42 * (s - 0.35))));
    const items = [];
    const add = (p, conf) => {
      const db = byId(p.dbId);
      items.push({ dbId: db.id, name: db.name, portion: db.portion, conf, cat: db.drink ? 'drink' : 'food' });
    };

    if (neutral > 0.75) {
      // mostly grayscale plate: rice / oats / coffee / yogurt
      add(grayRank[0].p, confFrom(grayRank[0].s));
      if (neutral < 0.93 && colorRank[0] && colorRank[0].s > 0.45) {
        add(colorRank[0].p, Math.max(52, confFrom(colorRank[0].s) - 12)); // likely sauce / topping
      }
    } else {
      add(colorRank[0].p, confFrom(colorRank[0].s));
      const second = colorRank[1];
      const mixed = ent > 1.55 && !colorRank[0].p.broad;
      if (mixed && second && second.s > 0.5) {
        add(second.p, Math.max(52, confFrom(second.s) - 10));
      } else if (neutral > 0.22 && neutral < 0.62 && grayRank[0].s > 0.55) {
        add(grayRank[0].p, Math.max(52, confFrom(grayRank[0].s) - 10)); // starchy side
      }
    }
    return items;
  };
})();
