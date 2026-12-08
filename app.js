(function () {
  "use strict";
  const D = window.AUDIT_DATA;
  if (!D) return;

  const LINE_ORDER = ["line-1", "line-2", "line-3", "line-5", "line-6", "line-8", "line-13", "line-gf"];
  const ORDERED_LINES = [...D.lines].sort((a, b) => LINE_ORDER.indexOf(a.id) - LINE_ORDER.indexOf(b.id));

  const charts = {};
  const st = {
    decompRange: "all",
    lineYear: "2025",
    rankMetric: "energy",
    selectedLineId: "line-1",
    scatterY: "station",
    scatterX: "tempC",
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

  function isCompact(id) {
    const el = id ? document.getElementById(id) : null;
    const w = el && el.clientWidth ? el.clientWidth : window.innerWidth;
    return w < 500;
  }

  function compactTick(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    if (Math.abs(n) >= 1000) {
      const k = n / 1000;
      return `${Math.abs(k - Math.round(k)) < 1e-6 ? Math.round(k) : k.toFixed(1)}k`;
    }
    return String(v);
  }

  function getChart(id) {
    if (!charts[id]) {
      const el = document.getElementById(id);
      if (!el) return null;
      charts[id] = window.echarts.init(el);
    }
    return charts[id];
  }

  function downloadCsv(filename, headers, rows) {
    const csv = [headers.join(",")]
      .concat(rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    a.download = filename;
    a.click();
  }

  function renderHero() {
    const k = D.kpis;
    const t = D.forecast2026.totals;
    const items = [
      { l: "Panel Dataset", v: `${fmt(k.recordCount)} records`, s: `${k.lineCount} analyzed lines · ${k.totalStations} stations · ${k.yearSpan}` },
      { l: "2025 Panel Total", v: fmt(k.energy2025, 0), s: "×10⁴ kWh (1.903B kWh)" },
      { l: "6-Year Station Share", v: `${k.stationShare6yr.toFixed(2)}%`, s: `Traction ${k.tracShare6yr.toFixed(2)}% · Peaks at ${k.peakStationSharePct}% in ${k.peakStationShareMonth}` },
      { l: "2026 Dual-Model Baseline", v: `${fmt(t.prophet, 0)}`, s: `Prophet ${signed(t.prophetYoYPct, 2)} · Tree ${fmt(t.tree, 0)} (${signed(t.treeYoYPct, 2)})` },
    ];
    document.getElementById("win-kpis").innerHTML = items
      .map((i) => `<div class="win-kpi"><div class="win-kpi-label">${i.l}</div><div class="win-kpi-val">${i.v}</div><div class="win-kpi-sub">${i.s}</div></div>`)
      .join("");

    document.getElementById("win-qa").innerHTML = D.meta.auditQuestions
      .map((q) => `<a class="win-qa-item" href="${q.target}"><div class="win-qa-q">${q.question}</div><div class="win-qa-a">${q.answer}</div></a>`)
      .join("");

    const marqueeBits = [
      ["6-Year Panel Total", `${fmt(k.total6yrEnergy, 0)} ×10⁴ kWh (11.26B kWh)`],
      ["Station Electricity Share", `${k.stationShare6yr.toFixed(2)}% Overall / ${k.peakStationSharePct}% ${k.peakStationShareMonth}`],
      ["CDD20 Tree Importance", "99.997% (Impurity Reduction)"],
      ["Top 3 Lines (2026 Share)", `${k.top3LinesSharePct.toFixed(2)}% (Lines 3, 6 & 5)`],
      ["2024 Backtest MAPE", `Prophet ${D.backtest[0].prophetMape.toFixed(2)}% · Tree ${D.backtest[0].treeMape.toFixed(2)}%`],
      ["2025 Backtest MAPE", `Prophet ${D.backtest[1].prophetMape.toFixed(2)}% · Tree ${D.backtest[1].treeMape.toFixed(2)}%`],
      ["2026 Prophet Baseline", `${fmt(t.prophet, 0)} ×10⁴ kWh (${signed(t.prophetYoYPct, 2)})`],
      ["2026 Decision Tree", `${fmt(t.tree, 0)} ×10⁴ kWh (${signed(t.treeYoYPct, 2)})`],
      ["3-Model Max Spread", `${t.maxSpreadPct.toFixed(2)}%`],
    ];
    const rowHtml = marqueeBits.map(([kTxt, vTxt]) => `<span class="marquee-item">${kTxt}: <strong>${vTxt}</strong></span>`).join("");
    document.getElementById("marquee-track").innerHTML = rowHtml + rowHtml;

    const policyEl = document.getElementById("policy-grid");
    if (policyEl && D.meta.policyTimeline) {
      policyEl.innerHTML = D.meta.policyTimeline
        .map((p) => `<div class="policy-card"><div class="policy-yr">${p.year}</div><div class="policy-t">${p.title}</div><p class="policy-d">${p.detail}</p></div>`)
        .join("");
    }
  }

  /* ===================== SECTION 01: OVERVIEW ===================== */
  function renderDecomp() {
    let rows = D.systemMonthly;
    if (st.decompRange === "early") rows = rows.filter((r) => r.year <= 2022);
    if (st.decompRange === "recent") rows = rows.filter((r) => r.year >= 2023);
    if (st.decompRange === "2025") rows = rows.filter((r) => r.year === 2025);

    const sm = isCompact("chart-decomp");
    const ch = getChart("chart-decomp");
    ch.clear();
    ch.setOption(
      {
        animationDuration: 340,
        animationEasing: "cubicOut",
        tooltip: {
          trigger: "axis",
          confine: true,
          formatter: (ps) => {
            const r = rows[ps[0].dataIndex];
            return `<strong>${r.date} (${r.season})</strong><br/>Total: <b>${fmt(r.energy, 1)}</b> ×10⁴ kWh<br/>Station: <b>${fmt(r.station, 1)}</b> ×10⁴ kWh (${r.stationShare}%)<br/>Traction: <b>${fmt(r.trac, 1)}</b> ×10⁴ kWh<br/>Mean Temp: <b>${r.tempC}°C</b> (CDD20: ${r.cdd20} °C·mo)`;
          },
        },
        legend: sm
          ? { top: 0, left: "center", itemGap: 8, itemWidth: 14, textStyle: { color: P.muted, fontSize: 10.5 } }
          : { top: 0, left: "center", textStyle: { color: P.muted, fontSize: 12 } },
        grid: sm ? { left: 42, right: 34, top: 64, bottom: 26 } : { left: 64, right: 54, top: 54, bottom: 32 },
        xAxis: { type: "category", data: rows.map((r) => r.date), axisLabel: { color: P.muted, fontSize: sm ? 10 : 11, hideOverlap: true } },
        yAxis: [
          { type: "value", name: "×10⁴ kWh", min: 0, max: 30000, nameGap: sm ? 10 : 12, nameTextStyle: { color: P.muted, fontSize: sm ? 10 : 11 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: sm ? 10 : 11, formatter: sm ? compactTick : undefined } },
          { type: "value", name: "°C", min: 10, max: 35, nameGap: sm ? 10 : 12, nameTextStyle: { color: P.coral, fontSize: sm ? 10 : 11 }, splitLine: { show: false }, axisLabel: { color: P.coral, fontSize: sm ? 10 : 11 } },
        ],
        series: [
          { name: "Traction", type: "line", stack: "s", smooth: 0.2, showSymbol: false, areaStyle: { color: "rgba(30, 58, 95, 0.82)" }, lineStyle: { color: P.navy, width: 1.5 }, itemStyle: { color: P.navy }, data: rows.map((r) => r.trac) },
          { name: "Station Electricity", type: "line", stack: "s", smooth: 0.2, showSymbol: false, areaStyle: { color: P.iceFill }, lineStyle: { color: P.steel, width: 1.8 }, itemStyle: { color: P.steel }, data: rows.map((r) => r.station) },
          { name: "Mean Temp (°C)", type: "line", yAxisIndex: 1, smooth: 0.3, showSymbol: false, lineStyle: { color: P.coral, width: 2, type: "dashed" }, itemStyle: { color: P.coral }, data: rows.map((r) => r.tempC) },
        ],
      },
      true
    );
  }

  function renderYearlyTable() {
    document.getElementById("yearly-tbody").innerHTML = D.yearly
      .map(
        (y) =>
          `<tr><td class="mono"><strong>${y.year}</strong></td><td class="num-c"><strong>${fmt(y.energy, 0)}</strong></td><td class="num-c">${fmt(y.station, 0)}</td><td class="num-c">${y.stationShare.toFixed(2)}%</td><td class="num-c">${fmt(y.trac, 0)}</td><td class="num-c">${y.avgTempC.toFixed(1)}°C</td></tr>`
      )
      .join("");
  }

  /* ===================== SECTION 02: 8-LINE COMPARISON & RELATIVE STANDING ===================== */
  function getLineMetricVal(lineObj, metricKey, yearStr) {
    if (metricKey === "forecast2026") return lineObj.forecast2026;
    return lineObj.byYear[yearStr][metricKey];
  }

  function buildTrackBenchmarks(yearStr) {
    const defs = [
      { key: "forecast2026", label: "2026 Prophet Forecast", unit: "×10⁴ kWh", dec: 0 },
      { key: "energy", label: `${yearStr} Total Electricity`, unit: "×10⁴ kWh", dec: 0 },
      { key: "stationShare", label: `${yearStr} Station Electricity Share`, unit: "%", dec: 1 },
      { key: "passenger", label: `${yearStr} Passenger Volume`, unit: "×10⁴ passengers", dec: 1 },
      { key: "trainsDay", label: `${yearStr} Average Daily Trains`, unit: "trains/day", dec: 0 },
    ];
    return defs.map((def) => {
      const vals = ORDERED_LINES.map((l) => ({
        lineId: l.id,
        line: l.name,
        value: getLineMetricVal(l, def.key, yearStr),
      })).sort((a, b) => b.value - a.value);
      vals.forEach((v, i) => { v.rank = i + 1; });
      const nums = vals.map((v) => v.value);
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return {
        ...def,
        min,
        max,
        mean,
        highestLine: vals[0].line,
        lowestLine: vals[vals.length - 1].line,
        distribution: vals,
      };
    });
  }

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
    const metricLabels = {
      energy: `${st.lineYear} Total Electricity (×10⁴ kWh)`,
      stationShare: `${st.lineYear} Station Electricity Share (%)`,
      passenger: `${st.lineYear} Passenger Volume (×10⁴)`,
      trainsDay: `${st.lineYear} Average Daily Trains`,
    };
    document.getElementById("rank-chart-title").textContent = `Line Ranking · ${metricLabels[st.rankMetric]}`;

    const dec = st.rankMetric === "stationShare" ? 1 : 0;
    const sorted = [...ORDERED_LINES]
      .map((l) => ({ line: l, value: getLineMetricVal(l, st.rankMetric, st.lineYear) }))
      .sort((a, b) => b.value - a.value);

    const sm = isCompact("chart-line-rank");
    const ch = getChart("chart-line-rank");
    ch.setOption(
      {
        animationDurationUpdate: 220,
        tooltip: {
          trigger: "axis",
          confine: true,
          axisPointer: { type: "shadow" },
          formatter: (ps) => {
            const it = sorted[ps[0].dataIndex];
            const units = {
              energy: " ×10⁴ kWh",
              stationShare: "%",
              passenger: " ×10⁴ passengers",
              trainsDay: " trains/day",
            };
            return `<strong>${it.line.name}</strong> (${it.line.mode})<br/>Value: <b>${fmt(it.value, dec)}</b>${units[st.rankMetric] || ""}<br/>Click to inspect line standing`;
          },
        },
        grid: sm ? { left: 88, right: 54, top: 8, bottom: 22 } : { left: 96, right: 64, top: 10, bottom: 24 },
        xAxis: { type: "value", splitNumber: sm ? 3 : 5, splitLine: { lineStyle: { color: "#e1ebf5" } }, axisLabel: { color: P.muted, fontSize: sm ? 10 : 11, formatter: sm ? compactTick : undefined } },
        yAxis: { type: "category", inverse: true, data: sorted.map((x) => x.line.name), axisLabel: { color: P.ink, fontSize: sm ? 11 : 12, fontWeight: 500 } },
        series: [{
          type: "bar",
          barWidth: sm ? 16 : 18,
          cursor: "pointer",
          data: sorted.map((x) => ({
            value: x.value,
            lineId: x.line.id,
            itemStyle: {
              color: x.line.id === st.selectedLineId ? P.navy : x.line.mode === "Linear Motor" ? P.amber : P.mutedBar,
              borderRadius: [0, 5, 5, 0],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: P.ink,
            fontSize: sm ? 10 : 11,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p) => `${fmt(p.value, dec)}${st.rankMetric === "stationShare" ? "%" : ""}`,
          },
        }],
      },
      true
    );
    ch.off("click");
    ch.on("click", (p) => p.data && p.data.lineId && selectLine(p.data.lineId));
  }

  function renderLineForecastShare() {
    const sorted = [...D.forecast2026.byLine].sort((a, b) => b.forecast2026 - a.forecast2026);
    const sm = isCompact("chart-line-fc");
    const ch = getChart("chart-line-fc");
    ch.setOption(
      {
        animationDurationUpdate: 220,
        tooltip: {
          trigger: "axis",
          confine: true,
          axisPointer: { type: "shadow" },
          formatter: (ps) => {
            const it = sorted[ps[0].dataIndex];
            return `<strong>${it.line}</strong><br/>2026 Prophet Forecast: <b>${fmt(it.forecast2026, 0)}</b> ×10⁴ kWh<br/>8-Line Share: <b>${it.sharePct.toFixed(2)}%</b>`;
          },
        },
        grid: sm ? { left: 88, right: 48, top: 8, bottom: 22 } : { left: 96, right: 92, top: 10, bottom: 24 },
        xAxis: { type: "value", max: 22, splitNumber: sm ? 4 : 5, axisLabel: { formatter: "{value}%", color: P.muted, fontSize: sm ? 10 : 11 }, splitLine: { lineStyle: { color: "#e1ebf5" } } },
        yAxis: { type: "category", inverse: true, data: sorted.map((x) => x.line), axisLabel: { color: P.ink, fontSize: sm ? 11 : 12, fontWeight: 500 } },
        series: [{
          type: "bar",
          barWidth: sm ? 16 : 18,
          cursor: "pointer",
          data: sorted.map((x) => {
            const lineMeta = ORDERED_LINES.find((l) => l.id === x.lineId);
            return {
              value: x.sharePct,
              lineId: x.lineId,
              itemStyle: {
                color: x.lineId === st.selectedLineId ? P.navy : lineMeta && lineMeta.mode === "Linear Motor" ? P.amber : P.steel,
                borderRadius: [0, 5, 5, 0],
              },
            };
          }),
          label: {
            show: true,
            position: "right",
            color: P.ink,
            fontSize: sm ? 10 : 11,
            fontFamily: "JetBrains Mono, monospace",
            formatter: (p) => {
              const it = sorted[p.dataIndex];
              return sm ? `${it.sharePct.toFixed(1)}%` : `${it.sharePct.toFixed(1)}% (${fmt(it.forecast2026, 0)})`;
            },
          },
        }],
      },
      true
    );
    ch.off("click");
    ch.on("click", (p) => p.data && p.data.lineId && selectLine(p.data.lineId));
  }

  function renderInspector() {
    const l = ORDERED_LINES.find((x) => x.id === st.selectedLineId) || ORDERED_LINES[0];
    const yr = st.lineYear;
    const yData = l.byYear[yr];
    const bms = buildTrackBenchmarks(yr);
    const fcRank = bms[0].distribution.find((d) => d.lineId === l.id).rank;
    const yrRank = bms[1].distribution.find((d) => d.lineId === l.id).rank;

    document.getElementById("ins-dot").style.background = l.color;
    document.getElementById("ins-title").textContent = l.name;
    document.getElementById("ins-mode").textContent = `${l.mode} · ${l.trainSet}-Car`;
    document.getElementById("ins-share-chip").textContent = `${l.forecastShare2026.toFixed(2)}% of 2026 Line Sum`;
    document.getElementById("ins-meta").textContent = `#${fcRank} of 8 in 2026 Prophet forecast · #${yrRank} of 8 in ${yr} total electricity`;
    document.getElementById("tracks-heading").textContent = `Relative Standing Across All 8 Analyzed Lines (${yr} & 2026 Forecast)`;
    const insSel = document.getElementById("ins-line-sel");
    if (insSel) insSel.value = l.id;

    const specs = [
      ["Route Length", `${l.km.toFixed(1)} km`, `${l.stations} stations · ${yData.trainsDay.toFixed(0)} trains/day`],
      [`${yr} Total Electricity`, fmt(yData.energy, 0), `${(yData.energy / 100).toFixed(1)} GWh`],
      ["2026 Prophet Forecast", fmt(l.forecast2026, 0), `${signed(l.yoy2026Pct, 2)} vs. 2025`],
      [`${yr} Station / Traction`, `${yData.stationShare.toFixed(1)}% / ${yData.tracShare.toFixed(1)}%`, "Direct CSV split"],
      [`${yr} Station Electricity`, fmt(yData.station, 0), "×10⁴ kWh"],
      [`${yr} Passenger Volume`, fmt(yData.passenger, 1), "×10⁴ passengers"],
    ];
    document.getElementById("ins-specs").innerHTML = specs
      .map(([k, v, n]) => `<div class="spec-tile"><div class="spec-k">${k}</div><div class="spec-v">${v}</div><div class="spec-n">${n}</div></div>`)
      .join("");

    const tracksEl = document.getElementById("ins-tracks");
    tracksEl.innerHTML = bms
      .map((bm) => {
        const cur = bm.distribution.find((d) => d.lineId === l.id);
        const span = bm.max - bm.min || 1;
        const meanPct = ((bm.mean - bm.min) / span) * 100;
        const vsMeanPct = ((cur.value / bm.mean) - 1) * 100;
        const vsCls = vsMeanPct > 2 ? "up" : vsMeanPct < -2 ? "down" : "";
        const dots = bm.distribution
          .map((d) => {
            const x = ((d.value - bm.min) / span) * 100;
            return `<span class="rail-dot ${d.lineId === l.id ? "active" : ""}" data-jump="${d.lineId}" style="left:${x.toFixed(2)}%" title="${d.line}: ${fmt(d.value, bm.dec)} ${bm.unit} (#${d.rank}/8)"></span>`;
          })
          .join("");
        return `
          <div class="track-card">
            <div class="track-top">
              <span class="track-name">${bm.label}</span>
              <span class="track-vals">
                <strong class="mono">${fmt(cur.value, bm.dec)} ${bm.unit}</strong>
                <span class="rank-tag">#${cur.rank} / 8</span>
                <span class="vs-tag ${vsCls}">${signed(vsMeanPct, 1)} vs. avg</span>
              </span>
            </div>
            <div class="rail-wrap">
              <div class="rail-bar"></div>
              <div class="rail-mean" style="left:${meanPct.toFixed(2)}%"><span class="rail-mean-txt">Mean ${fmt(bm.mean, bm.dec)}</span></div>
              ${dots}
            </div>
            <div class="rail-ends"><span>Min: ${bm.lowestLine} (${fmt(bm.min, bm.dec)})</span><span>Max: ${bm.highestLine} (${fmt(bm.max, bm.dec)})</span></div>
          </div>`;
      })
      .join("");
    tracksEl.querySelectorAll(".rail-dot").forEach((el) => el.addEventListener("click", () => selectLine(el.dataset.jump)));

    const smHist = isCompact("chart-ins-hist");
    const histCh = getChart("chart-ins-hist");
    histCh.clear();
    histCh.setOption(
      {
        animationDuration: 300,
        animationEasing: "cubicOut",
        tooltip: {
          trigger: "axis",
          confine: true,
          formatter: (ps) => {
            const r = l.monthly72[ps[0].dataIndex];
            return `<strong>${l.name} · ${r.date} (${r.season})</strong><br/>Total: <b>${fmt(r.energy, 1)}</b> ×10⁴ kWh<br/>Station: <b>${fmt(r.station, 1)}</b> ×10⁴ kWh<br/>Traction: <b>${fmt(r.trac, 1)}</b> ×10⁴ kWh<br/>Passengers: <b>${fmt(r.passengerWan, 1)}</b> ×10⁴ passengers`;
          },
        },
        title: {
          text: `{dot|●} {name|${l.name}}`,
          top: smHist ? 0 : 1,
          left: smHist ? "center" : 2,
          textStyle: {
            rich: {
              dot: { color: l.color, fontSize: 12, padding: [0, 3, 0, 0] },
              name: { color: P.ink, fontSize: 13, fontWeight: 700, fontFamily: "Inter, system-ui, sans-serif" },
            },
          },
        },
        legend: smHist
          ? { top: 22, left: "center", itemGap: 10, itemWidth: 14, textStyle: { color: P.muted, fontSize: 10.5 } }
          : { top: 0, right: 0, textStyle: { color: P.muted, fontSize: 11 } },
        grid: smHist ? { left: 42, right: 10, top: 66, bottom: 24 } : { left: 54, right: 16, top: 48, bottom: 26 },
        xAxis: { type: "category", data: l.monthly72.map((r) => r.date), axisLabel: { color: P.muted, fontSize: 10, hideOverlap: true } },
        yAxis: { type: "value", min: 0, max: 5000, interval: 1000, name: "×10⁴ kWh", nameGap: 10, nameTextStyle: { color: P.muted, fontSize: 10 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: 10, formatter: smHist ? compactTick : undefined } },
        series: [
          { name: "Traction", type: "line", stack: "lh", showSymbol: false, areaStyle: { color: "rgba(30, 58, 95, 0.8)" }, lineStyle: { color: P.navy, width: 1.5 }, itemStyle: { color: P.navy }, data: l.monthly72.map((r) => r.trac) },
          { name: "Station Electricity", type: "line", stack: "lh", showSymbol: false, areaStyle: { color: P.iceFill }, lineStyle: { color: P.steel, width: 1.7 }, itemStyle: { color: P.steel }, data: l.monthly72.map((r) => r.station) },
        ],
      },
      true
    );

    document.querySelectorAll("#params-tbody tr").forEach((tr) => tr.classList.toggle("is-selected", tr.dataset.lid === l.id));
  }

  function selectLine(lid, scroll = false) {
    st.selectedLineId = lid;
    renderLineSelector();
    renderLineRank();
    renderLineForecastShare();
    renderInspector();
    if (scroll) document.getElementById("line-inspector").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ===================== SECTION 03: DRIVERS (RAW DATA & TREE IMPORTANCE ONLY) ===================== */
  function renderDrivers() {
    const fi = D.treeFeatureImportance;
    const smFi = isCompact("chart-fi");
    getChart("chart-fi").setOption(
      {
        tooltip: {
          trigger: "axis",
          confine: true,
          axisPointer: { type: "shadow" },
          formatter: (ps) => {
            const it = fi[ps[0].dataIndex];
            return `<strong>${it.label}</strong><br/>Importance: <b>${it.pct.toFixed(4)}%</b><br/>${it.note}`;
          },
        },
        grid: smFi ? { left: 104, right: 64, top: 12, bottom: 24 } : { left: 185, right: 84, top: 12, bottom: 26 },
        xAxis: {
          type: "value",
          max: 115,
          interval: smFi ? 50 : 25,
          axisLabel: { formatter: (v) => (v <= 100 ? `${v}%` : ""), color: P.muted, fontSize: smFi ? 10 : 11 },
          splitLine: { lineStyle: { color: P.gridLight } },
        },
        yAxis: {
          type: "category",
          inverse: true,
          data: fi.map((i) => i.label),
          axisLabel: smFi
            ? { color: P.ink, fontSize: 10.5, width: 94, overflow: "break", lineHeight: 13 }
            : { color: P.ink, fontSize: 12 },
        },
        series: [{
          type: "bar",
          barWidth: smFi ? 20 : 24,
          data: fi.map((i, idx) => ({ value: Number(i.pct.toFixed(4)), itemStyle: { color: idx === 0 ? P.navy : "#d5e0ec", borderRadius: [0, 5, 5, 0] } })),
          label: { show: true, position: "right", distance: smFi ? 6 : 8, color: P.navy, fontSize: smFi ? 10.5 : 12, fontWeight: 700, fontFamily: "JetBrains Mono, monospace", formatter: (p) => fi[p.dataIndex].displayPct },
        }],
      },
      true
    );
    renderScatter();
  }

  function linearTrend(xs, ys) {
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

  function renderScatter() {
    const rows = D.systemMonthly;
    const xs = rows.map((r) => r[st.scatterX]);
    const ys = rows.map((r) => r[st.scatterY]);
    const fit = linearTrend(xs, ys);
    const readout = document.getElementById("scatter-readout");
    if (readout) {
      readout.textContent = `Exploratory linear trend: r = ${fit.r.toFixed(4)} · R² = ${fit.r2.toFixed(4)} · Slope = ${fit.slope.toFixed(2)}`;
    }

    const xNames = { tempC: "Mean Temperature (°C)", cdd20: "CDD20 (°C·mo)", passengerWan: "Monthly Passenger Volume (×10⁴)", trainsDay: "Daily Trains (8-line sum)" };
    const yNames = { station: "Station Electricity (×10⁴ kWh)", energy: "Total Electricity (×10⁴ kWh)", trac: "Traction Electricity (×10⁴ kWh)" };
    const sc = { Winter: P.navy, Spring: P.steel, Autumn: P.amber, Summer: P.coral };
    const series = ["Winter", "Spring", "Summer", "Autumn"].map((s) => ({
      name: s,
      type: "scatter",
      symbolSize: 8.5,
      itemStyle: { color: sc[s], opacity: 0.88 },
      data: rows
        .filter((r) => r.season === s)
        .map((r) => ({ value: [r[st.scatterX], r[st.scatterY]], date: r.date, season: r.season })),
    }));

    const minX = Math.min(...xs), maxX = Math.max(...xs);
    series.push({
      name: "Linear Trend",
      type: "line",
      showSymbol: false,
      lineStyle: { color: P.ink, width: 2, type: "dashed" },
      itemStyle: { color: P.ink },
      data: [
        [minX, Number((fit.intercept + fit.slope * minX).toFixed(2))],
        [maxX, Number((fit.intercept + fit.slope * maxX).toFixed(2))],
      ],
    });

    const smSc = isCompact("chart-scatter");
    const ch = getChart("chart-scatter");
    ch.clear();
    ch.setOption(
      {
        animationDuration: 300,
        tooltip: {
          trigger: "item",
          confine: true,
          formatter: (p) =>
            p.data && p.data.date
              ? `<strong>${p.data.date} (${p.data.season})</strong><br/>${xNames[st.scatterX]}: <b>${fmt(p.data.value[0], 1)}</b><br/>${yNames[st.scatterY]}: <b>${fmt(p.data.value[1], 1)}</b>`
              : "",
        },
        legend: smSc
          ? { top: 0, left: "center", itemGap: 8, itemWidth: 12, textStyle: { color: P.muted, fontSize: 10 } }
          : { top: 0, left: 0, textStyle: { color: P.muted, fontSize: 11 } },
        grid: smSc ? { left: 46, right: 14, top: 56, bottom: 40 } : { left: 68, right: 20, top: 38, bottom: 44 },
        xAxis: { type: "value", scale: true, name: xNames[st.scatterX], nameLocation: "middle", nameGap: 24, nameTextStyle: { color: P.muted, fontSize: smSc ? 10 : 11 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: smSc ? 10 : 11, hideOverlap: true, formatter: smSc ? compactTick : undefined } },
        yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: smSc ? 10 : 11, formatter: smSc ? compactTick : undefined } },
        series,
      },
      true
    );
  }

  /* ===================== SECTION 04: BACKTEST & 2026 BASELINE FORECAST ===================== */
  function renderForecastSection() {
    const t = D.forecast2026.totals;
    const cards = [
      { k: "2025 Panel Total", v: fmt(t.actual2025, 0), s: "×10⁴ kWh (1.903B kWh)", primary: false },
      { k: "2026 System Prophet", v: fmt(t.prophet, 0), s: `${signed(t.prophetYoYPct, 2)} vs. 2025 (1.896B kWh)`, primary: true },
      { k: "2026 Decision Tree", v: fmt(t.tree, 0), s: `${signed(t.treeYoYPct, 2)} vs. 2025 (1.909B kWh)`, primary: false },
      { k: "Sum of 8 Line Prophets", v: fmt(t.byLineSum, 0), s: `${signed(t.byLineSumYoYPct, 2)} vs. 2025 · Univariate (line history only)`, primary: false },
    ];
    document.getElementById("fc-summary-grid").innerHTML = cards
      .map((c) => `<div class="fc-card ${c.primary ? "primary" : ""}"><div class="fc-card-k">${c.k}</div><div class="fc-card-v">${c.v}</div><div class="fc-card-s">${c.s}</div></div>`)
      .join("");

    const ms = D.forecast2026.monthly;
    const smFc = isCompact("chart-fc");
    getChart("chart-fc").setOption(
      {
        tooltip: {
          trigger: "axis",
          confine: true,
          formatter: (ps) => {
            const m = ms[ps[0].dataIndex];
            return `<strong>2026-${String(m.month).padStart(2, "0")} (${m.monthName})</strong><br/>Prophet 2026: <b>${fmt(m.prophet, 1)}</b> ×10⁴ kWh<br/>Prophet Monthly 80% CI: <b>${fmt(m.prophetLower, 1)} – ${fmt(m.prophetUpper, 1)}</b> ×10⁴ kWh<br/>Decision Tree 2026: <b>${fmt(m.tree, 1)}</b> ×10⁴ kWh<br/>2025 Actual: <b>${fmt(m.actual2025, 1)}</b> ×10⁴ kWh`;
          },
        },
        legend: {
          top: 0,
          ...(smFc ? { left: "center", itemGap: 8, itemWidth: 14 } : { right: 0 }),
          data: [
            { name: "2025 Actual" },
            { name: "Prophet 2026" },
            { name: "Prophet 80% Band", icon: "roundRect" },
            { name: "Decision Tree 2026" },
          ],
          textStyle: { color: P.muted, fontSize: smFc ? 10 : 11.5 },
        },
        grid: smFc ? { left: 44, right: 12, top: 72, bottom: 26 } : { left: 64, right: 20, top: 52, bottom: 30 },
        xAxis: { type: "category", data: ms.map((m) => m.monthName), axisLabel: { color: P.muted, fontSize: smFc ? 10 : 11, hideOverlap: true } },
        yAxis: { type: "value", name: "×10⁴ kWh", min: 8000, max: 26500, nameGap: smFc ? 10 : 12, nameTextStyle: { color: P.muted, fontSize: smFc ? 10 : 11 }, splitLine: { lineStyle: { color: P.gridLight } }, axisLabel: { color: P.muted, fontSize: smFc ? 10 : 11, formatter: smFc ? compactTick : undefined } },
        series: [
          {
            name: "Prophet 80% Band",
            type: "custom",
            silent: true,
            z: 1,
            itemStyle: { color: "rgba(59, 113, 159, 0.36)", borderColor: "#3b719f", borderWidth: 1 },
            renderItem: (params, api) => {
              if (params.dataIndex !== 0) return null;
              const upperPts = ms.map((m, i) => api.coord([i, m.prophetUpper]));
              const lowerPts = ms.map((m, i) => api.coord([i, m.prophetLower]));
              return {
                type: "group",
                children: [
                  {
                    type: "polygon",
                    shape: { points: upperPts.concat([...lowerPts].reverse()) },
                    style: { fill: "rgba(59, 113, 159, 0.34)" },
                  },
                  {
                    type: "polyline",
                    shape: { points: upperPts },
                    style: { stroke: "#3b719f", lineWidth: 1.1, lineDash: [4, 3], fill: "none", opacity: 0.78 },
                  },
                  {
                    type: "polyline",
                    shape: { points: lowerPts },
                    style: { stroke: "#3b719f", lineWidth: 1.1, lineDash: [4, 3], fill: "none", opacity: 0.78 },
                  },
                ],
              };
            },
            data: [0],
          },
          {
            name: "2025 Actual",
            type: "line",
            z: 2,
            smooth: 0.2,
            showSymbol: false,
            lineStyle: { color: "#94a3b8", width: 1.5, type: "dotted" },
            itemStyle: { color: "#94a3b8" },
            data: ms.map((m) => m.actual2025),
          },
          {
            name: "Prophet 2026",
            type: "line",
            z: 3,
            smooth: 0.2,
            showSymbol: false,
            symbolSize: 5,
            lineStyle: { color: P.navy, width: 1.9 },
            itemStyle: { color: P.navy },
            data: ms.map((m) => m.prophet),
          },
          {
            name: "Decision Tree 2026",
            type: "line",
            z: 4,
            smooth: 0.2,
            showSymbol: false,
            symbol: "rect",
            symbolSize: 4.5,
            lineStyle: { color: P.amber, width: 1.7, type: "dashed" },
            itemStyle: { color: P.amber },
            data: ms.map((m) => m.tree),
          },
        ],
      },
      true
    );
  }

  /* ===================== SECTION 05: TABLES & EXPORTS ===================== */
  function renderTables() {
    document.getElementById("scope-note").innerHTML = `<strong>Data Scope &amp; Provenance:</strong> ${D.meta.scopeNote}`;

    document.getElementById("bt-body").innerHTML = D.backtest
      .map(
        (b) =>
          `<tr><td class="mono" style="white-space:nowrap;"><strong>${b.year}</strong><div style="color:#556578;font-size:0.72rem;font-weight:400;">Train ${b.trainSpan}</div></td><td class="num-c">${b.prophetMape.toFixed(2)}%</td><td class="num-c">${signed(b.prophetYearErr, 2)}</td><td class="num-c">${b.treeMape.toFixed(2)}%</td><td class="num-c">${signed(b.treeYearErr, 2)}</td></tr>`
      )
      .join("");

    document.getElementById("params-tbody").innerHTML = ORDERED_LINES
      .map((l) => {
        const y25 = l.byYear["2025"];
        return `<tr class="row-click ${l.id === st.selectedLineId ? "is-selected" : ""}" data-lid="${l.id}"><td><span class="dot-swatch" style="margin-right:8px;vertical-align:middle;background:${l.color}"></span><strong>${l.name}</strong></td><td>${l.mode}</td><td class="num-c">${l.trainSet}</td><td class="num-c">${l.km.toFixed(1)}</td><td class="num-c">${l.stations}</td><td class="num-c">${fmt(y25.energy, 0)}</td><td class="num-c">${y25.stationShare.toFixed(1)}%</td><td class="num-c">${fmt(y25.passenger, 1)}</td><td class="num-c"><strong>${fmt(l.forecast2026, 0)}</strong></td><td class="num-c">${l.forecastShare2026.toFixed(2)}%</td></tr>`;
      })
      .join("");
    document.querySelectorAll("#params-tbody tr").forEach((tr) => tr.addEventListener("click", () => selectLine(tr.dataset.lid, true)));

    const ms = D.forecast2026.monthly;
    const t = D.forecast2026.totals;
    document.getElementById("fc26-tbody").innerHTML =
      ms
        .map(
          (m) =>
            `<tr><td class="mono"><strong>2026-${String(m.month).padStart(2, "0")} (${m.monthName})</strong></td><td class="num-c">${fmt(m.actual2025, 1)}</td><td class="num-c"><strong>${fmt(m.prophet, 1)}</strong></td><td class="num-c">${fmt(m.prophetLower, 1)}</td><td class="num-c">${fmt(m.prophetUpper, 1)}</td><td class="num-c">${fmt(m.tree, 1)}</td></tr>`
        )
        .join("") +
      `<tr style="background:#eef3f8;"><td class="mono"><strong>Annual Total</strong></td><td class="num-c"><strong>${fmt(t.actual2025, 1)}</strong></td><td class="num-c"><strong>${fmt(t.prophet, 1)} (${signed(t.prophetYoYPct, 2)})</strong></td><td class="num-c" colspan="2" style="color:#556578;font-size:0.78rem;">Monthly 80% bounds not summed</td><td class="num-c"><strong>${fmt(t.tree, 1)} (${signed(t.treeYoYPct, 2)})</strong></td></tr>`;

    document.getElementById("formulas-tbody").innerHTML = D.formulas
      .map((f) => `<tr><td><strong>${f.name}</strong></td><td class="mono" style="font-size:0.78rem;">${f.expr}</td><td class="mono" style="font-size:0.78rem;">${f.source}</td><td>${f.note}</td></tr>`)
      .join("");

    document.getElementById("dict-tbody").innerHTML = D.dataDictionary
      .map((d) => `<tr><td class="mono"><strong>${d.field}</strong></td><td>${d.type}</td><td class="mono">${d.unit}</td><td>${d.desc}</td></tr>`)
      .join("");

    const sel = document.getElementById("f-line");
    const insSel = document.getElementById("ins-line-sel");
    ORDERED_LINES.forEach((l) => {
      const o = document.createElement("option");
      o.value = l.id;
      o.textContent = l.name;
      sel.appendChild(o);
      if (insSel) {
        const o2 = document.createElement("option");
        o2.value = l.id;
        o2.textContent = `${l.name}${l.mode === "Linear Motor" ? " · Linear Motor" : ""}`;
        insSel.appendChild(o2);
      }
    });
    if (insSel) insSel.value = st.selectedLineId;
  }

  function filteredRecords() {
    return D.records.filter(
      (r) =>
        (st.year === "all" || String(r.year) === st.year) &&
        (st.line === "all" || r.lineId === st.line) &&
        (st.season === "all" || r.season === st.season)
    );
  }

  function renderRecords() {
    const rows = filteredRecords();
    const pages = Math.max(1, Math.ceil(rows.length / st.pageSize));
    if (st.page > pages) st.page = pages;
    const start = (st.page - 1) * st.pageSize;
    document.getElementById("rec-tbody").innerHTML = rows
      .slice(start, start + st.pageSize)
      .map(
        (r) =>
          `<tr><td class="mono">${r.date}</td><td>${r.season}</td><td><strong>${r.line}</strong></td><td>${r.mode}</td><td class="num-c">${r.tempC.toFixed(1)}°C</td><td class="num-c">${r.cdd20.toFixed(1)}</td><td class="num-c">${r.passengerWan.toFixed(1)}</td><td class="num-c">${r.trainsDay.toFixed(0)}</td><td class="num-c">${r.trac.toFixed(1)}</td><td class="num-c">${r.station.toFixed(1)}</td><td class="num-c"><strong>${r.energy.toFixed(1)}</strong></td></tr>`
      )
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

    document.getElementById("line-year-sel").addEventListener("change", (e) => {
      st.lineYear = e.target.value;
      renderLineRank();
      renderInspector();
    });

    document.getElementById("rank-sel").addEventListener("change", (e) => {
      st.rankMetric = e.target.value;
      renderLineRank();
    });

    document.getElementById("ins-line-sel").addEventListener("change", (e) => selectLine(e.target.value));
    document.getElementById("ins-prev-line").addEventListener("click", () => {
      const idx = ORDERED_LINES.findIndex((l) => l.id === st.selectedLineId);
      selectLine(ORDERED_LINES[(idx - 1 + ORDERED_LINES.length) % ORDERED_LINES.length].id);
    });
    document.getElementById("ins-next-line").addEventListener("click", () => {
      const idx = ORDERED_LINES.findIndex((l) => l.id === st.selectedLineId);
      selectLine(ORDERED_LINES[(idx + 1) % ORDERED_LINES.length].id);
    });

    document.getElementById("sc-y").addEventListener("change", (e) => { st.scatterY = e.target.value; renderScatter(); });
    document.getElementById("sc-x").addEventListener("change", (e) => { st.scatterX = e.target.value; renderScatter(); });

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
      downloadCsv(`gz_metro_panel_${rows.length}rows.csv`, cols, rows.map((r) => cols.map((c) => r[c])));
    });

    let resizeTimer = null;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        Object.values(charts).forEach((c) => c && c.resize());
        renderDecomp();
        renderLineRank();
        renderLineForecastShare();
        renderInspector();
        renderDrivers();
        renderForecastSection();
      }, 120);
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
  }

  function init() {
    renderHero();
    renderDecomp();
    renderYearlyTable();
    renderLineSelector();
    renderLineRank();
    renderLineForecastShare();
    renderInspector();
    renderDrivers();
    renderForecastSection();
    renderTables();
    renderRecords();
    bind();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
