/* FitTrack — COROS activity import (GPX / TCX exports) + BMI goal helpers */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;

  // ---------- BMI ----------
  F.bmi = (weightKg, heightCm) => weightKg / Math.pow(heightCm / 100, 2);
  F.weightForBmi = (bmi, heightCm) => +(bmi * Math.pow(heightCm / 100, 2)).toFixed(1);

  // ---------- parsing ----------
  const haversine = (a, b) => {
    const R = 6371000, rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };

  function localName(tag) {
    return (tag.prefix ? tag.localName : tag.nodeName).toLowerCase();
  }
  function txt(el) { return el ? el.textContent.trim() : ''; }

  function collectPoints(root) {
    const pts = [];
    const all = root.getElementsByTagName('*');
    for (const el of all) {
      const name = localName(el);
      if (name !== 'trkpt' && name !== 'trackpoint') continue;
      const lat = parseFloat(el.getAttribute('lat') || el.getAttribute('latitude'));
      const lon = parseFloat(el.getAttribute('lon') || el.getAttribute('longitude'));
      let time = null, hr = null;
      for (const child of el.getElementsByTagName('*')) {
        const cn = localName(child);
        if (cn === 'time' && !time) time = child.textContent.trim();
        if (cn === 'hr') hr = parseInt(txt(child), 10) || null;
      }
      pts.push({ lat, lon, time, hr });
    }
    return pts;
  }

  function typeFor(sport, avgSpeedKmh) {
    const s = (sport || '').toLowerCase();
    if (s.includes('run')) return 'Cardio — Run';
    if (s.includes('bik') || s.includes('cycl')) return 'Cardio — Cycle';
    if (avgSpeedKmh > 0 && avgSpeedKmh < 12) return 'Cardio — Run';
    if (avgSpeedKmh >= 12) return 'Cardio — Cycle';
    return 'Strength — Full body';
  }

  const MET = { 'Cardio — Run': 9.8, 'Cardio — Cycle': 7.5, 'Strength — Full body': 5.0 };
  const estCalories = (type, minutes, weightKg) => Math.round((MET[type] || 5) * weightKg * (minutes / 60));

  // returns activity object or { error }
  F.COROS = {
    parse(text, fileName) {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) return { error: 'Could not read ' + fileName + ' — not a valid GPX/TCX file.' };

      const isTcx = !!doc.getElementsByTagName('Activities').length;
      let sport = '';
      let start = null, totalSeconds = null, distanceM = null, calories = null;

      if (isTcx) {
        const act = doc.getElementsByTagName('Activity')[0];
        sport = act ? (act.getAttribute('Sport') || '') : '';
        const idEl = doc.getElementsByTagName('Id')[0];
        start = idEl ? new Date(txt(idEl)) : null;
        const tt = doc.getElementsByTagName('TotalTimeSeconds')[0];
        totalSeconds = tt ? parseFloat(txt(tt)) : null;
        const dm = doc.getElementsByTagName('DistanceMeters')[0];
        distanceM = dm ? parseFloat(txt(dm)) : null;
        const cal = doc.getElementsByTagName('Calories')[0];
        calories = cal ? parseInt(txt(cal), 10) : null;
      } else {
        const typeEl = Array.from(doc.getElementsByTagName('*')).find((e) => localName(e) === 'type');
        sport = typeEl ? txt(typeEl) : '';
      }

      const pts = collectPoints(doc);
      if (!pts.length && totalSeconds == null) return { error: 'No activity data found in ' + fileName + '.' };

      // distance from track points if needed
      if (distanceM == null) {
        let d = 0;
        for (let i = 1; i < pts.length; i++) {
          if (pts[i].lat != null && pts[i - 1].lat != null) d += haversine(pts[i - 1], pts[i]);
        }
        distanceM = d;
      }
      // duration
      if (totalSeconds == null && pts.length > 1) {
        const t0 = new Date(pts[0].time), t1 = new Date(pts[pts.length - 1].time);
        if (!isNaN(t0) && !isNaN(t1)) totalSeconds = (t1 - t0) / 1000;
      }
      if (start == null && pts.length && pts[0].time) start = new Date(pts[0].time);
      if (start == null || isNaN(start)) start = new Date();

      const hrs = pts.map((p) => p.hr).filter((v) => v && v > 30);
      const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
      const minutes = Math.round((totalSeconds || 0) / 60);
      const km = +(distanceM / 1000).toFixed(2);
      const avgSpeed = totalSeconds > 0 ? (km / (totalSeconds / 3600)) : 0;
      const type = typeFor(sport, avgSpeed);
      if (calories == null) calories = estCalories(type, minutes, F.state.profile.weightKg);
      const intensity = avgHr ? (avgHr >= 150 ? 3 : avgHr >= 120 ? 2 : 1) : 2;

      return {
        id: 'coros-' + start.getTime(),
        date: start, type, km, minutes, calories, avgHr, intensity,
        source: fileName || 'COROS export',
      };
    },

    // writes an activity into the data model; returns summary
    importActivity(act) {
      const pad = (n) => String(n).padStart(2, '0');
      const dayKey = act.date.getFullYear() + '-' + pad(act.date.getMonth() + 1) + '-' + pad(act.date.getDate());

      if (F.state.imported.some((i) => i.id === act.id)) return { duplicate: true };

      const day = F.getDay(dayKey);
      day.workouts.push({
        id: act.id, type: act.type + (act.km ? ' · ' + act.km + ' km' : ''),
        minutes: act.minutes, intensity: act.intensity, avgHr: act.avgHr,
      });
      // total burn = BMR + daily movement + activity calories
      const t = F.calcTargets(F.state.profile);
      const baseBurn = Math.round(t.bmr * 1.3);
      day.caloriesBurned = Math.max(day.caloriesBurned, baseBurn + act.calories);
      F.state.imported.push({
        id: act.id, date: dayKey, type: act.type, km: act.km,
        minutes: act.minutes, calories: act.calories, source: act.source,
      });
      F.save();
      return { ok: true, dayKey };
    },
  };
})();
