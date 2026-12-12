/* FitTrack — minimal SVG charts */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;
  const fmt = (v) => Math.round(v).toLocaleString('en-US');

  F.charts = {
    // values[], labels[], optional target, highlight index
    bars(container, cfg) {
      if (!container) return;
      const { values, labels, target, highlight = values.length - 1 } = cfg;
      const W = 560, H = 150, padT = 22, padB = 20, padX = 8;
      const max = Math.max(...values, target || 0) * 1.15 || 1;
      const bw = (W - 2 * padX) / values.length;
      let s = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img">`;
      s += `<line x1="${padX}" y1="${H - padB}" x2="${W - padX}" y2="${H - padB}" stroke="#E2E2DC"/>`;
      if (target) {
        const yT = H - padB - (target / max) * (H - padT - padB);
        s += `<line x1="${padX}" y1="${yT.toFixed(1)}" x2="${W - padX}" y2="${yT.toFixed(1)}" stroke="#101010" stroke-dasharray="4 5" opacity="0.5"/>`;
        s += `<text x="${W - padX}" y="${(yT - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="#77776F">TARGET ${fmt(target)}</text>`;
      }
      values.forEach((v, i) => {
        const h = (v / max) * (H - padT - padB);
        const bx = padX + i * bw + bw * 0.24;
        const bwid = bw * 0.52;
        const by = H - padB - h;
        s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bwid.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${i === highlight ? '#101010' : '#C9C9C2'}"/>`;
        s += `<text x="${(bx + bwid / 2).toFixed(1)}" y="${(by - 6).toFixed(1)}" text-anchor="middle" font-size="10" fill="#8A8A85">${fmt(v)}</text>`;
        s += `<text x="${(bx + bwid / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#8A8A85">${labels[i]}</text>`;
      });
      s += '</svg>';
      container.innerHTML = s;
    },

    // points: [{label, value}]; optional goal line
    line(container, cfg) {
      if (!container) return;
      const { points, goal, unit = 'kg' } = cfg;
      const W = 560, H = 170, padT = 26, padB = 24, padX = 14;
      const vals = points.map((p) => p.value);
      const hasGoal = goal != null && !isNaN(goal);
      const lo = Math.min(...vals, ...(hasGoal ? [goal] : [])) - 1.2;
      const hi = Math.max(...vals, ...(hasGoal ? [goal] : [])) + 1.2;
      const X = (i) => padX + (i / Math.max(1, points.length - 1)) * (W - 2 * padX);
      const Y = (v) => H - padB - ((v - lo) / (hi - lo)) * (H - padT - padB);
      let s = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img">`;
      s += `<line x1="${padX}" y1="${H - padB}" x2="${W - padX}" y2="${H - padB}" stroke="#E2E2DC"/>`;
      if (hasGoal) {
        const yG = Y(goal);
        s += `<line x1="${padX}" y1="${yG.toFixed(1)}" x2="${W - padX}" y2="${yG.toFixed(1)}" stroke="#101010" stroke-dasharray="4 5" opacity="0.5"/>`;
        s += `<text x="${W - padX}" y="${(yG - 5).toFixed(1)}" text-anchor="end" font-size="10" fill="#77776F">GOAL ${goal.toFixed(1)} ${unit}</text>`;
      }
      let path = '';
      points.forEach((p, i) => { path += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.value).toFixed(1); });
      s += `<path d="${path}" fill="none" stroke="#101010" stroke-width="1.6"/>`;
      points.forEach((p, i) => {
        s += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="3" fill="#101010"/>`;
        if (i === 0 || i === points.length - 1) {
          s += `<text x="${X(i).toFixed(1)}" y="${(Y(p.value) - 10).toFixed(1)}" text-anchor="${i === 0 ? 'start' : 'end'}" font-size="10" fill="#101010" font-weight="600">${p.value.toFixed(1)}</text>`;
        }
        s += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#8A8A85">${p.label}</text>`;
      });
      s += '</svg>';
      container.innerHTML = s;
    },

    spark(container, values) {
      if (!container) return;
      const W = 110, H = 26;
      const lo = Math.min(...values), hi = Math.max(...values);
      const X = (i) => (i / Math.max(1, values.length - 1)) * (W - 6) + 3;
      const Y = (v) => 3 + ((hi - v) / (hi - lo || 1)) * (H - 6);
      let path = '';
      values.forEach((v, i) => { path += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
      const last = values.length - 1;
      container.innerHTML = `<svg class="spark" viewBox="0 0 ${W} ${H}"><path d="${path}" fill="none" stroke="#101010" stroke-width="1.2"/><circle cx="${X(last).toFixed(1)}" cy="${Y(values[last]).toFixed(1)}" r="2" fill="#101010"/></svg>`;
    },
  };
})();
