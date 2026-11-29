(function () {
  "use strict";
  const D = window.AUDIT_DATA;
  if (!D) return;

  const LINE_ORDER = ["line-1", "line-2", "line-3", "line-5", "line-6", "line-8", "line-13", "line-gf"];
  const ORDERED_LINES = [...D.lines].sort((a, b) => LINE_ORDER.indexOf(a.id) - LINE_ORDER.indexOf(b.id));

  const charts = {};
  let quadInitialized = false;
  const st = {
    decompRange: "all",
    stlView: "observed",
    scatterY: "station",
    scatterX: "tempC",
    rankMetric: "forecast2026",
    selectedLineId: "line-1",
    deltaTempC: 0.0,
    hvacSavePct: 0,
    efId: "national",
    ledgerTab: "params",
    year: "all",
    line: "all",
    season: "all",
    page: 1,
    pageSize: 15,
  };

  /* Nordic Slate Blue unified palette */
  const P = {
    ink: "#172130",
    muted: "#556578",
    navy: "#1e3a5f",
    steel: "#3b719f",
    ice: "#93b7d9",
    iceFill: "rgba(147, 183, 217, 0.36)",
    mutedBar: "#9fb3c8",
    amber: "#d97706",
    amberDark: "#92400e",
    coral: "#d96b43",
    cool: "#0f766e",
    gridLight: "#e1e9f2",
  };

  const fmt = (v, d = 0) =>
    Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (v, d = 1, s = "%") => `${v > 0 ? "+" : ""}${Number(v).toFixed(d)}${s}`;

  function getChart(id) {
    if (!charts[id]) {
      const el = document.getElementById(id);
      if (!el) return null;
      charts[id] = window.echarts.init(el);
    }
    return charts[id];
  }

  function ols(xs, ys) {
    const n = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      num += dx * dy; sxx += dx * dx; syy += dy * dy;
    }
    const r = sxx && syy ? num / Math.sqrt(sxx * syy) : 0;
    const slope = sxx ? num / sxx : 0;
    return { r, r2: r * r, slope, intercept: my - slope * mx };
  }

  function renderHeroWindow() {
    const k = D.kpis;
    const items = [
      { l: "Validated Panel", v: `${fmt(k.recordCount)} records`, s: "8 lines · 203 stations · 2020–2025" },
      { l: "2025 Verified Total", v: `${fmt(k.energy2025, 0)}`, s: "×10⁴ kWh (1,903.1 GWh)" },
      { l: "Station Electricity Share", v: `${k.stationShare6yr.toFixed(1)}%`, s: `Peaks at ${k.summerStationPeakShare}% in August` },
      { l: "Prophet Backtest Accuracy", v: `${D.backtest[0].prophetMape.toFixed(2)}%–${D.backtest[1].prophetMape.toFixed(2)}%`, s: `MAPE · CDD20 r = ${k.cdd20Corr}` },
    ];
    document.getElementById("win-kpis").innerHTML = items
      .map((i) => `<div class="win-kpi"><div class="win-kpi-label">${i.l}</div><div class="win-kpi-val">${i.v}</div><div class="win-kpi-sub">${i.s}</div></div>`)
      .join("");

    document.getElementById("win-qa").innerHTML = D.meta.auditQuestions
      .map((q) => `<a class="win-qa-item" href="${q.target}"><div class="win-qa-q">${q.question}</div><div class="win-qa-a">${q.answer}</div></a>`)
      .join("");

    const marqueeBits = [
      ["6-Year Network Total", "11.26B kWh"],
      ["Station Share", "88.4% Overall / 92.5% August"],
      ["Cooling Threshold", "20°C Inflection · r = 0.9997"],
      ["Top 3 Lines Share", "49.7% (Lines 3, 6 & 5)"],
      ["Linear Motor Corridors", "Lines 5 & 6 (79.7–81.9 ×10⁴ kWh/km)"],
      ["2026 Prophet Baseline", "189,644 ×10⁴ kWh (−0.35% YoY)"],
      ["2026 Decision Tree", "190,888 ×10⁴ kWh (+0.31% YoY)"],
      ["Cooling Sensitivity", "+1,323.6 ×10⁴ kWh per +1°C/month"],
    ];
    const rowHtml = marqueeBits.map(([kTxt, vTxt]) => `<span class="marquee-item">${kTxt}: <strong>${vTxt}</strong></span>`).join("");
    document.getElementById("marquee-track").innerHTML = rowHtml + rowHtml;

    document.getElementById("policy-grid").innerHTML = D.meta.policyTimeline
      .map((p) => `<div class="policy-card"><div class="policy-yr">${p.year}</div><div class="policy-t">${p.title}</div><p class="policy-d">${p.detail}</p></div>`)
      .join("");
  }

  function renderDecomp() {
    let rows = D.systemMonthly;
    if (st.decompRange === "early") rows = rows.filter((r) => r.year <= 2022);
    if (st.decompRange === "recent") rows = rows.filter((r) => r.year >= 2023);
    if (st.decompRange === "2025") rows = rows.filter((r) => r.year === 2025);

    const ch = getChart("chart-decomp");
    ch.clear();
    ch.setOption(
      {
        animationDuration: 340,
        animationEasing: "cubicOut",
        tooltip: {
          trigger: "axis",
          formatter: (ps) => {
            const r = rows[ps[0].dataIndex];
            return `<strong>${r.date} (${r.season})</strong><br/>Total: <b>${fmt(r.energy, 1)}</b> ×10⁴ kWh<br/>Station: <b>${fmt(r.station, 1)}</b> (${r.stationShare}%)<br/>Traction: <b>${fmt(r.trac, 1)}</b><br/>Mean Temp: <b>${r.tempC}°C</b> (CDD20: ${r.cdd20})`;
          },
        },
        legend: { top: 0, left: "center", textStyle: { color: P.muted, fontSize: 12 } },
        grid: { left: 64, right: 54, top: 54, bottom: 32 },
        xAxis: { type: "category", data: rows.map((r) => r.date), axisLabel: { color: P.muted, fontSize: 11 } },
        yAxis: [
          { type: "value", name: "×10⁴ kWh", min: 0, max: 30000, nameGap: 12, nameTextStyle: { color: P.muted, fontSize: 11 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
          { type: "value", name: "°C", min: 10, max: 35, nameGap: 12, nameTextStyle: { color: P.coral, fontSize: 11 }, splitLine: { show: false }, axisLabel: { color: P.coral, fontSize: 11 } },
        ],
        series: [
          { name: "Traction", type: "line", stack: "s", smooth: 0.2, showSymbol: false, areaStyle: { color: "rgba(30, 58, 95, 0.82)" }, lineStyle: { color: P.navy, width: 1.5 }, itemStyle: { color: P.navy }, data: rows.map((r) => r.trac) },
          { name: "Station HVAC & Aux", type: "line", stack: "s", smooth: 0.2, showSymbol: false, areaStyle: { color: P.iceFill }, lineStyle: { color: P.steel, width: 1.8 }, itemStyle: { color: P.steel }, data: rows.map((r) => r.station) },
          { name: "Mean Temp (°C)", type: "line", yAxisIndex: 1, smooth: 0.3, showSymbol: false, lineStyle: { color: P.coral, width: 2, type: "dashed" }, itemStyle: { color: P.coral }, data: rows.map((r) => r.tempC) },
        ],
      },
      true
    );
  }

  function renderSTL() {
    const rows = D.systemMonthly;
    const cfg = {
      observed: { k: "energy", n: "Observed", t: "line", c: P.navy },
      trend: { k: "stlTrend", n: "Structural Trend", t: "line", c: P.steel },
      seasonal: { k: "stlSeasonal", n: "Seasonal Cycle", t: "line", c: P.steel },
      residual: { k: "stlResid", n: "Residual", t: "bar", c: P.mutedBar },
    }[st.stlView];

    const ch = getChart("chart-stl");
    ch.clear();
    ch.setOption(
      {
        animationDuration: 320,
        animationEasing: "cubicOut",
        tooltip: { trigger: "axis" },
        grid: { left: 64, right: 20, top: 26, bottom: 32 },
        xAxis: { type: "category", data: rows.map((r) => r.date), axisLabel: { color: P.muted, fontSize: 11 } },
        yAxis: { type: "value", scale: st.stlView === "trend", splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
        series: [{ name: cfg.n, type: cfg.t, showSymbol: false, smooth: 0.25, itemStyle: { color: cfg.c }, lineStyle: { color: cfg.c, width: 2.2 }, areaStyle: cfg.t === "line" && st.stlView !== "trend" ? { color: P.iceFill } : undefined, data: rows.map((r) => r[cfg.k]) }],
      },
      true
    );
  }

  function renderDrivers() {
    const fi = D.drivers.treeFeatureImportance;
    getChart("chart-fi").setOption({
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: (ps) => { const it = fi[ps[0].dataIndex]; return `<strong>${it.label}</strong><br/>Importance: <b>${it.pct.toFixed(4)}%</b><br/>${it.note}`; } },
      grid: { left: 170, right: 64, top: 12, bottom: 26 },
      xAxis: { type: "value", max: 106, axisLabel: { formatter: "{value}%", color: P.muted }, splitLine: { lineStyle: { color: P.gridLight } } },
      yAxis: { type: "category", inverse: true, data: fi.map((i) => i.label), axisLabel: { color: P.ink, fontSize: 12 } },
      series: [{
        type: "bar",
        barWidth: 24,
        data: fi.map((i, idx) => ({ value: Number(i.pct.toFixed(4)), itemStyle: { color: idx === 0 ? P.navy : "#d5e0ec", borderRadius: [0, 5, 5, 0] } })),
        label: { show: true, position: "right", color: P.navy, fontWeight: 700, fontFamily: "JetBrains Mono, monospace", formatter: (p) => fi[p.dataIndex].displayPct },
      }],
    });
    renderScatter();
  }

  function renderScatter() {
    const rows = D.systemMonthly;
    const xs = rows.map((r) => r[st.scatterX]);
    const ys = rows.map((r) => r[st.scatterY]);
    const reg = ols(xs, ys);
    document.getElementById("scatter-readout").textContent = `Pearson r = ${reg.r.toFixed(4)} · R² = ${reg.r2.toFixed(4)} · Slope = ${reg.slope.toFixed(2)}`;

    const sc = { Winter: P.navy, Spring: P.steel, Autumn: P.amber, Summer: P.coral };
    const series = ["Winter", "Spring", "Summer", "Autumn"].map((s) => ({
      name: s,
      type: "scatter",
      symbolSize: 8,
      itemStyle: { color: sc[s], opacity: 0.85 },
      data: rows.filter((r) => r.season === s).map((r) => ({ value: [r[st.scatterX], r[st.scatterY]], date: r.date, season: r.season })),
    }));
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    series.push({
      name: "OLS Fit",
      type: "line",
      showSymbol: false,
      lineStyle: { color: P.ink, width: 2, type: "dashed" },
      data: [[minX, Number((reg.intercept + reg.slope * minX).toFixed(2))], [maxX, Number((reg.intercept + reg.slope * maxX).toFixed(2))]],
    });

    getChart("chart-scatter").setOption(
      {
        tooltip: { trigger: "item", formatter: (p) => (p.data && p.data.date ? `<strong>${p.data.date} (${p.data.season})</strong><br/>X: <b>${fmt(p.data.value[0], 1)}</b> · Y: <b>${fmt(p.data.value[1], 1)}</b>` : "") },
        legend: { top: 0, left: 0, textStyle: { color: P.muted, fontSize: 11 } },
        grid: { left: 64, right: 20, top: 36, bottom: 38 },
        xAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
        yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
        series,
      },
      true
    );
  }

  /* ===================== 8-LINE BENCHMARK & RELATIVE INSPECTOR ===================== */
  function renderLineSelector() {
    document.getElementById("line-pills").innerHTML = ORDERED_LINES
      .map((l) => {
        const act = l.id === st.selectedLineId ? "active" : "";
        const lm = l.mode === "Linear Motor" ? `<span class="lm-badge">Linear Motor</span>` : "";
        return `<button class="line-btn ${act}" data-lid="${l.id}" type="button"><span class="dot-swatch" style="background:${l.color}"></span><span>${l.name}</span>${lm}</button>`;
      })
      .join("");
    document.querySelectorAll(".line-btn").forEach((b) => b.addEventListener("click", () => selectLine(b.dataset.lid)));
  }

  function renderLineRank() {
    const dec = st.rankMetric === "energyPerPax" ? 2 : st.rankMetric === "tracPerKm" || st.rankMetric === "stationPerStation" ? 1 : 0;
    const sorted = [...D.lines].sort((a, b) => b[st.rankMetric] - a[st.rankMetric]);
    const ch = getChart("chart-line-rank");
    ch.setOption(
      {
        animationDurationUpdate: 220,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, formatter: (ps) => { const l = sorted[ps[0].dataIndex]; return `<strong>${l.name}</strong> (${l.mode})<br/>Value: <b>${fmt(l[st.rankMetric], dec)}</b><br/>Click to inspect network position`; } },
        grid: { left: 96, right: 64, top: 10, bottom: 24 },
        xAxis: { type: "value", splitLine: { lineStyle: { color: "#e1ebf5" } }, axisLabel: { color: P.muted, fontSize: 11 } },
        yAxis: { type: "category", inverse: true, data: sorted.map((l) => l.name), axisLabel: { color: P.ink, fontSize: 12, fontWeight: 500 } },
        series: [{
          type: "bar",
          barWidth: 18,
          cursor: "pointer",
          data: sorted.map((l) => ({
            value: l[st.rankMetric],
            lineId: l.id,
            itemStyle: {
              color: l.id === st.selectedLineId ? P.navy : l.mode === "Linear Motor" ? P.amber : P.mutedBar,
              borderRadius: [0, 5, 5, 0],
            },
          })),
          label: { show: true, position: "right", color: P.ink, fontSize: 11, fontFamily: "JetBrains Mono, monospace", formatter: (p) => fmt(p.value, dec) },
        }],
      },
      false
    );
    ch.off("click");
    ch.on("click", (p) => p.data && p.data.lineId && selectLine(p.data.lineId));
  }

  function renderQuadrant() {
    const mX = D.lineBenchmarks.energyPerPax.mean;
    const mY = D.lineBenchmarks.energy2025.mean;
    const toPt = (l) => {
      const isSel = l.id === st.selectedLineId;
      return {
        name: l.name,
        lineId: l.id,
        value: [l.energyPerPax, l.energy2025, l.stations],
        label: {
          show: true,
          position: l.id === "line-8" ? "bottom" : "top",
          distance: 6,
          formatter: "{b}",
          color: isSel ? P.navy : l.mode === "Linear Motor" ? P.amberDark : P.ink,
          fontSize: 11,
          fontWeight: isSel ? 700 : 500,
        },
        itemStyle: {
          borderColor: isSel ? P.navy : "#ffffff",
          borderWidth: isSel ? 3.5 : 1.5,
          shadowBlur: isSel ? 12 : 0,
          shadowColor: isSel ? "rgba(30, 58, 95, 0.35)" : "transparent",
        },
      };
    };

    const convData = ORDERED_LINES.filter((l) => l.mode !== "Linear Motor").map(toPt);
    const linData = ORDERED_LINES.filter((l) => l.mode === "Linear Motor").map(toPt);
    const ch = getChart("chart-quad");

    if (!quadInitialized) {
      ch.setOption({
        animationDurationUpdate: 180,
        tooltip: { trigger: "item", formatter: (p) => { const l = D.lines.find((x) => x.id === p.data.lineId); return l ? `<strong>${l.name}</strong> (${l.mode})<br/>Energy per 10k Passengers: <b>${l.energyPerPax}</b><br/>2025 Total: <b>${fmt(l.energy2025, 0)}</b> ×10⁴ kWh<br/>Stations: <b>${l.stations}</b>` : ""; } },
        legend: { top: 0, left: 0, textStyle: { color: P.muted, fontSize: 11 } },
        grid: { left: 64, right: 24, top: 38, bottom: 40 },
        xAxis: { type: "value", min: 6, max: 33, name: "Energy per 10k Passengers", nameLocation: "middle", nameGap: 24, nameTextStyle: { color: P.muted, fontSize: 11 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
        yAxis: { type: "value", min: 8000, max: 38000, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 11 } },
        series: [
          {
            id: "quad-conv",
            name: "Conventional Rail",
            type: "scatter",
            cursor: "pointer",
            symbolSize: (v) => Math.max(15, v[2] * 0.9),
            itemStyle: { color: P.steel, opacity: 0.9 },
            data: convData,
            markLine: {
              silent: true,
              animation: false,
              symbol: "none",
              lineStyle: { color: "#7b91a8", type: "dashed", width: 1.2 },
              data: [
                {
                  xAxis: mX,
                  label: {
                    show: true,
                    position: "insideEndTop",
                    distance: 4,
                    formatter: `Mean: ${mX.toFixed(2)}`,
                    color: "#4a627a",
                    fontSize: 10,
                    fontFamily: "JetBrains Mono, monospace",
                    backgroundColor: "rgba(255,255,255,0.9)",
                    padding: [2, 5],
                    borderRadius: 3,
                  },
                },
                {
                  yAxis: mY,
                  label: {
                    show: true,
                    position: "insideStartTop",
                    distance: 4,
                    formatter: `Mean: ${fmt(mY, 0)}`,
                    color: "#4a627a",
                    fontSize: 10,
                    fontFamily: "JetBrains Mono, monospace",
                    backgroundColor: "rgba(255,255,255,0.9)",
                    padding: [2, 5],
                    borderRadius: 3,
                  },
                },
              ],
            },
          },
          {
            id: "quad-lin",
            name: "Linear Motor",
            type: "scatter",
            cursor: "pointer",
            symbolSize: (v) => Math.max(15, v[2] * 0.9),
            itemStyle: { color: P.amber, opacity: 0.92 },
            data: linData,
          },
        ],
      });
      ch.off("click");
      ch.on("click", (p) => p.data && p.data.lineId && selectLine(p.data.lineId));
      quadInitialized = true;
    } else {
      ch.setOption(
        {
          series: [
            { id: "quad-conv", data: convData },
            { id: "quad-lin", data: linData },
          ],
        },
        false
      );
    }
  }

  function renderInspector() {
    const l = D.lines.find((x) => x.id === st.selectedLineId) || D.lines[0];
    document.getElementById("ins-dot").style.background = l.color;
    document.getElementById("ins-title").textContent = l.name;
    document.getElementById("ins-tag").textContent = l.auditTag;
    document.getElementById("ins-mode").textContent = `${l.mode} · ${l.trainSet}-Car`;
    document.getElementById("ins-meta").textContent = `Ranked #${l.relative.energy2025.rank} of 8 in annual electricity · ${l.forecastShare2026.toFixed(2)}% of 2026 network forecast`;

    const specs = [
      ["Route & Stations", `${l.km} km · ${l.stations} stations`, `${l.trainsDay2025.toFixed(0)} trains/day`],
      ["2025 Actual", fmt(l.energy2025, 0), `${(l.energy2025 / 100).toFixed(1)} GWh`],
      ["2026 Forecast", fmt(l.forecast2026, 0), `${signed(l.yoy2026Pct, 2)} YoY`],
      ["Station / Traction", `${l.stationShare2025.toFixed(1)}% / ${l.tracShare2025.toFixed(1)}%`, "Electricity split"],
      ["Traction / km", l.tracPerKm.toFixed(1), `×10⁴ kWh/km · #${l.relative.tracPerKm.rank}/8`],
      ["Summer / Winter", `${l.summerWinterRatio.toFixed(2)}×`, "Jul–Aug vs. Jan–Feb"],
    ];
    document.getElementById("ins-specs").innerHTML = specs
      .map(([k, v, n]) => `<div class="spec-tile"><div class="spec-k">${k}</div><div class="spec-v">${v}</div><div class="spec-n">${n}</div></div>`)
      .join("");

    // 6-Dimension Relative Position Dot Tracks
    const tracksEl = document.getElementById("ins-tracks");
    tracksEl.innerHTML = D.relativeMetricMeta
      .map((m) => {
        const bm = D.lineBenchmarks[m.key];
        const rel = l.relative[m.key];
        const span = bm.max - bm.min || 1;
        const meanPct = ((bm.mean - bm.min) / span) * 100;
        const vsCls = rel.vsMeanPct > 2 ? "up" : rel.vsMeanPct < -2 ? "down" : "";
        const dots = bm.distribution
          .map((d) => {
            const x = ((d.value - bm.min) / span) * 100;
            return `<span class="rail-dot ${d.lineId === l.id ? "active" : ""}" data-jump="${d.lineId}" style="left:${x.toFixed(2)}%" title="${d.line}: ${fmt(d.value, 2)} ${m.unit} (#${d.rank}/8)"></span>`;
          })
          .join("");
        return `
          <div class="track-card">
            <div class="track-top">
              <span class="track-name">${m.label}</span>
              <span class="track-vals">
                <strong class="mono">${fmt(rel.value, m.key === "energyPerPax" ? 2 : 1)} ${m.unit}</strong>
                <span class="rank-tag">#${rel.rank} / 8</span>
                <span class="vs-tag ${vsCls}">${signed(rel.vsMeanPct, 1)} vs. avg</span>
              </span>
            </div>
            <div class="rail-wrap">
              <div class="rail-bar"></div>
              <div class="rail-mean" style="left:${meanPct.toFixed(2)}%"><span class="rail-mean-txt">Mean ${fmt(bm.mean, m.key === "energyPerPax" ? 1 : 0)}</span></div>
              ${dots}
            </div>
            <div class="rail-ends"><span>Min: ${bm.lowestLine} (${fmt(bm.min, 1)})</span><span>Max: ${bm.highestLine} (${fmt(bm.max, 1)})</span></div>
          </div>`;
      })
      .join("");
    tracksEl.querySelectorAll(".rail-dot").forEach((el) => el.addEventListener("click", () => selectLine(el.dataset.jump)));

    // Radar
    const indicators = D.relativeMetricMeta.map((m) => ({
      name: m.label
        .replace("2025 ", "")
        .replace("Energy per 10k Passengers", "Energy / 10k Pass.")
        .replace("Electricity per Station", "Load / Station"),
      max: 100,
    }));
    const selVals = D.relativeMetricMeta.map((m) => l.relative[m.key].normalized);
    const avgVals = D.relativeMetricMeta.map((m) => {
      const bm = D.lineBenchmarks[m.key];
      return Number((((bm.mean - bm.min) / (bm.max - bm.min || 1)) * 100).toFixed(1));
    });
    getChart("chart-ins-radar").setOption(
      {
        tooltip: { trigger: "item" },
        legend: { bottom: 0, textStyle: { color: P.muted, fontSize: 11 } },
        radar: {
          radius: "60%",
          center: ["50%", "46%"],
          indicator: indicators,
          axisName: { color: P.ink, fontSize: 11, fontWeight: 500 },
          splitArea: { areaStyle: { color: ["#ffffff", "#f3f8fd"] } },
          splitLine: { lineStyle: { color: "#d5e4f3" } },
        },
        series: [{
          type: "radar",
          data: [
            { value: selVals, name: `${l.name} (0–100 Scale)`, lineStyle: { color: P.navy, width: 2.4 }, itemStyle: { color: P.navy }, areaStyle: { color: "rgba(30, 58, 95, 0.18)" } },
            { value: avgVals, name: "8-Line Mean", lineStyle: { color: P.steel, width: 1.8, type: "dashed" }, itemStyle: { color: P.steel } },
          ],
        }],
      },
      true
    );

    // Line 72-month trend
    getChart("chart-ins-hist").setOption(
      {
        tooltip: { trigger: "axis" },
        legend: { top: 0, left: 0, textStyle: { color: P.muted, fontSize: 11 } },
        grid: { left: 54, right: 16, top: 32, bottom: 26 },
        xAxis: { type: "category", data: l.monthly72.map((r) => r.date), axisLabel: { color: P.muted, fontSize: 10 } },
        yAxis: { type: "value", splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 10 } },
        series: [
          { name: "Traction", type: "line", stack: "lh", showSymbol: false, areaStyle: { color: "rgba(30, 58, 95, 0.8)" }, lineStyle: { color: P.navy, width: 1.5 }, itemStyle: { color: P.navy }, data: l.monthly72.map((r) => r.trac) },
          { name: "Station", type: "line", stack: "lh", showSymbol: false, areaStyle: { color: P.iceFill }, lineStyle: { color: P.steel, width: 1.7 }, itemStyle: { color: P.steel }, data: l.monthly72.map((r) => r.station) },
        ],
      },
      true
    );

    document.getElementById("ins-summary").textContent = l.summary;
    document.getElementById("ins-actions").innerHTML = l.actions.map((a) => `<li>${a}</li>`).join("");
    document.querySelectorAll("#params-tbody tr").forEach((tr) => tr.classList.toggle("is-selected", tr.dataset.lid === l.id));
  }

  function selectLine(lid, scroll = false) {
    st.selectedLineId = lid;
    renderLineSelector();
    renderLineRank();
    renderQuadrant();
    renderInspector();
    if (scroll) document.getElementById("line-inspector").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ===================== FORECAST & CARBON ===================== */
  function renderForecast(instant = false) {
    const slope = D.drivers.regression.stationVsCdd20.slope;
    const ms = D.forecast2026.monthly.map((m) => {
      const nc = Math.max(0, m.temp2025 + st.deltaTempC - 20);
      const td = (nc - m.cdd2025) * slope;
      const adjSt = Math.max(0, m.station2025 + td);
      const saved = adjSt * (st.hvacSavePct / 100);
      return { ...m, sim: Number((m.prophet + td - saved).toFixed(2)) };
    });
    const baseTot = D.forecast2026.totals.prophet;
    const simTot = ms.reduce((a, b) => a + b.sim, 0);
    const diff = simTot - baseTot;
    const ef = D.forecast2026.emissionFactors.find((e) => e.id === st.efId) || D.forecast2026.emissionFactors[0];
    const baseKt = baseTot * 0.01 * ef.kgPerKwh;
    const simKt = simTot * 0.01 * ef.kgPerKwh;
    const dKt = simKt - baseKt;

    document.getElementById("val-temp").textContent = `${st.deltaTempC > 0 ? "+" : ""}${st.deltaTempC.toFixed(1)}°C`;
    document.getElementById("val-hvac").textContent = `${st.hvacSavePct}%`;
    document.getElementById("sim-tot").textContent = `${fmt(simTot, 0)}`;
    document.getElementById("sim-diff").textContent = `${diff > 0 ? "+" : ""}${fmt(diff, 0)} (${signed((diff / baseTot) * 100, 1)})`;
    document.getElementById("sim-diff").style.color = diff > 10 ? P.coral : diff < -10 ? P.cool : P.navy;
    document.getElementById("sim-co2").textContent = `${fmt(simKt, 1)} kt`;
    document.getElementById("sim-peak").textContent = fmt(Math.max(...ms.map((m) => m.sim)), 0);

    document.getElementById("c-base").textContent = `${fmt(baseKt, 1)} kt CO₂`;
    document.getElementById("c-sim").textContent = `${fmt(simKt, 1)} kt CO₂`;
    document.getElementById("c-delta").textContent = `${dKt > 0 ? "+" : ""}${fmt(dKt, 1)} kt CO₂`;
    document.getElementById("c-delta").style.color = dKt > 0 ? P.coral : P.cool;
    document.getElementById("c-ef").textContent = `${ef.label} (${ef.kgPerKwh} kg/kWh)`;

    const activeSim = Math.abs(st.deltaTempC) > 0.01 || st.hvacSavePct > 0;
    const series = [
      { name: "CI Low", type: "line", stack: "ci", silent: true, showSymbol: false, lineStyle: { opacity: 0 }, areaStyle: { opacity: 0 }, data: ms.map((m) => m.prophetLower) },
      { name: "80% CI", type: "line", stack: "ci", silent: true, showSymbol: false, lineStyle: { opacity: 0 }, areaStyle: { color: P.iceFill }, data: ms.map((m) => Number((m.prophetUpper - m.prophetLower).toFixed(2))) },
      { name: "2025 Actual", type: "line", smooth: 0.2, symbolSize: 4, lineStyle: { color: "#94a3b8", width: 1.5, type: "dotted" }, itemStyle: { color: "#94a3b8" }, data: ms.map((m) => m.actual2025) },
      { name: "Prophet 2026", type: "line", smooth: 0.2, symbolSize: 6, lineStyle: { color: P.navy, width: 2.5 }, itemStyle: { color: P.navy }, data: ms.map((m) => m.prophet) },
      { name: "Decision Tree", type: "line", smooth: 0.2, symbol: "rect", symbolSize: 5, lineStyle: { color: P.steel, width: 2, type: "dashed" }, itemStyle: { color: P.steel }, data: ms.map((m) => m.tree) },
    ];
    if (activeSim) {
      series.push({ name: "Active Scenario", type: "line", smooth: 0.2, symbolSize: 7, lineStyle: { color: diff > 0 ? P.coral : P.cool, width: 3 }, itemStyle: { color: diff > 0 ? P.coral : P.cool }, data: ms.map((m) => m.sim) });
    }

    getChart("chart-fc").setOption(
      {
        animation: !instant,
        animationDuration: 260,
        tooltip: { trigger: "axis" },
        legend: { top: 0, right: 0, data: activeSim ? ["2025 Actual", "Prophet 2026", "Decision Tree", "Active Scenario"] : ["2025 Actual", "Prophet 2026", "Decision Tree"], textStyle: { color: P.muted, fontSize: 12 } },
        grid: { left: 64, right: 20, top: 54, bottom: 30 },
        xAxis: { type: "category", data: ms.map((m) => m.monthName), axisLabel: { color: P.muted } },
        yAxis: { type: "value", name: "×10⁴ kWh", splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted } },
        series,
      },
      true
    );
  }

  function renderTables() {
    document.getElementById("bt-body").innerHTML = D.backtest
      .map((b) => `<tr><td class="mono"><strong>${b.year}</strong></td><td class="num-c">${b.prophetMape.toFixed(2)}%</td><td class="num-c">${signed(b.prophetYearErr, 2)}</td><td class="num-c">${b.treeMape.toFixed(2)}%</td><td class="num-c">${signed(b.treeYearErr, 2)}</td></tr>`)
      .join("");

    document.getElementById("measures-body").innerHTML = D.measures
      .map((m) => {
        const cls = m.priority.startsWith("P2") ? "p2" : m.priority.startsWith("P3") ? "p3" : "";
        return `<tr><td><span class="p-chip ${cls}">${m.priority}</span></td><td>${m.finding}</td><td><strong>${m.target}</strong></td><td>${m.measure}</td><td class="mono">${m.estAnnualMwh}</td></tr>`;
      })
      .join("");

    document.getElementById("params-tbody").innerHTML = ORDERED_LINES
      .map((l) => `<tr class="row-click ${l.id === st.selectedLineId ? "is-selected" : ""}" data-lid="${l.id}"><td><span class="dot-swatch" style="margin-right:8px;vertical-align:middle;background:${l.color}"></span><strong>${l.name}</strong></td><td>${l.mode}</td><td class="num-c">${l.trainSet}</td><td class="num-c">${l.km.toFixed(1)}</td><td class="num-c">${l.stations}</td><td class="num-c">${fmt(l.energy2025, 0)}</td><td class="num-c">${fmt(l.forecast2026, 0)}</td><td class="num-c">${l.stationShare2025.toFixed(1)}%</td><td class="num-c">${l.tracPerKm.toFixed(1)}</td><td class="num-c">${l.energyPerPax.toFixed(2)}</td></tr>`)
      .join("");
    document.querySelectorAll("#params-tbody tr").forEach((tr) => tr.addEventListener("click", () => selectLine(tr.dataset.lid, true)));

    document.getElementById("dict-tbody").innerHTML = D.dataDictionary
      .map((d) => `<tr><td class="mono"><strong>${d.field}</strong></td><td>${d.type}</td><td class="mono">${d.unit}</td><td>${d.desc}</td></tr>`)
      .join("");

    const sel = document.getElementById("f-line");
    ORDERED_LINES.forEach((l) => {
      const o = document.createElement("option");
      o.value = l.id;
      o.textContent = l.name;
      sel.appendChild(o);
    });
  }

  function filteredRecords() {
    return D.records.filter((r) => (st.year === "all" || String(r.year) === st.year) && (st.line === "all" || r.lineId === st.line) && (st.season === "all" || r.season === st.season));
  }

  function renderRecords() {
    const rows = filteredRecords();
    const pages = Math.max(1, Math.ceil(rows.length / st.pageSize));
    if (st.page > pages) st.page = pages;
    const start = (st.page - 1) * st.pageSize;
    document.getElementById("rec-tbody").innerHTML = rows
      .slice(start, start + st.pageSize)
      .map((r) => `<tr><td class="mono">${r.date}</td><td>${r.season}</td><td><strong>${r.line}</strong></td><td>${r.mode}</td><td class="num-c">${r.tempC.toFixed(1)}°C</td><td class="num-c">${r.cdd20.toFixed(1)}</td><td class="num-c">${r.passengerWan.toFixed(1)}</td><td class="num-c">${r.trainsDay.toFixed(0)}</td><td class="num-c">${r.trac.toFixed(1)}</td><td class="num-c">${r.station.toFixed(1)}</td><td class="num-c"><strong>${r.energy.toFixed(1)}</strong></td></tr>`)
      .join("");
    document.getElementById("rec-info").textContent = `Showing ${rows.length ? start + 1 : 0}–${Math.min(start + st.pageSize, rows.length)} of ${rows.length} (Page ${st.page}/${pages})`;
    document.getElementById("rec-prev").disabled = st.page <= 1;
    document.getElementById("rec-next").disabled = st.page >= pages;
  }

  function bind() {
    document.getElementById("marquee-toggle").addEventListener("click", (e) => {
      const band = document.getElementById("marquee-band");
      const paused = band.classList.toggle("paused");
      e.target.textContent = paused ? "Resume" : "Pause";
      e.target.setAttribute("aria-pressed", String(paused));
    });

    document.querySelectorAll("[data-dr]").forEach((b) =>
      b.addEventListener("click", () => {
        st.decompRange = b.dataset.dr;
        document.querySelectorAll("[data-dr]").forEach((x) => x.classList.toggle("active", x === b));
        renderDecomp();
      })
    );
    document.querySelectorAll("[data-stl]").forEach((b) =>
      b.addEventListener("click", () => {
        st.stlView = b.dataset.stl;
        document.querySelectorAll("[data-stl]").forEach((x) => x.classList.toggle("active", x === b));
        renderSTL();
      })
    );
    document.getElementById("sc-y").addEventListener("change", (e) => { st.scatterY = e.target.value; renderScatter(); });
    document.getElementById("sc-x").addEventListener("change", (e) => { st.scatterX = e.target.value; renderScatter(); });
    document.getElementById("rank-sel").addEventListener("change", (e) => { st.rankMetric = e.target.value; renderLineRank(); });

    document.querySelectorAll("[data-sc]").forEach((b) =>
      b.addEventListener("click", () => {
        st.deltaTempC = Number(b.dataset.dt);
        document.getElementById("rng-temp").value = String(st.deltaTempC);
        document.querySelectorAll("[data-sc]").forEach((x) => x.classList.toggle("active", x === b));
        renderForecast();
      })
    );
    document.getElementById("rng-temp").addEventListener("input", (e) => {
      st.deltaTempC = Number(e.target.value);
      document.querySelectorAll("[data-sc]").forEach((x) => x.classList.toggle("active", Math.abs(Number(x.dataset.dt) - st.deltaTempC) < 0.05));
      renderForecast(true);
    });
    document.getElementById("rng-hvac").addEventListener("input", (e) => { st.hvacSavePct = Number(e.target.value); renderForecast(true); });
    document.getElementById("ef-sel").addEventListener("change", (e) => { st.efId = e.target.value; renderForecast(); });

    document.querySelectorAll("[data-ltab]").forEach((b) =>
      b.addEventListener("click", () => {
        st.ledgerTab = b.dataset.ltab;
        document.querySelectorAll("[data-ltab]").forEach((x) => x.classList.toggle("active", x === b));
        document.querySelectorAll(".tab-box").forEach((p) => p.classList.toggle("active", p.id === `ltab-${st.ledgerTab}`));
      })
    );
    ["f-year", "f-line", "f-season"].forEach((id) =>
      document.getElementById(id).addEventListener("change", () => {
        st.year = document.getElementById("f-year").value;
        st.line = document.getElementById("f-line").value;
        st.season = document.getElementById("f-season").value;
        st.page = 1;
        renderRecords();
      })
    );
    document.getElementById("rec-prev").addEventListener("click", () => { if (st.page > 1) { st.page--; renderRecords(); } });
    document.getElementById("rec-next").addEventListener("click", () => { st.page++; renderRecords(); });
    document.getElementById("rec-csv").addEventListener("click", () => {
      const rows = filteredRecords();
      const cols = ["date", "season", "line", "mode", "tempC", "cdd20", "passengerWan", "trainsDay", "trac", "station", "energy"];
      const csv = [cols.join(",")].concat(rows.map((r) => cols.map((c) => `"${r[c]}"`).join(","))).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      a.download = `gz_metro_audit_${rows.length}rows.csv`;
      a.click();
    });

    window.addEventListener("resize", () => Object.values(charts).forEach((c) => c && c.resize()));
  }

  function init() {
    renderHeroWindow();
    renderDecomp();
    renderSTL();
    renderDrivers();
    renderLineSelector();
    renderLineRank();
    renderQuadrant();
    renderTables();
    renderInspector();
    renderForecast();
    renderRecords();
    bind();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
