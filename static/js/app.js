/* Operating System Page Replacement & Disk Scheduling Simulator Frontend */

(() => {
  "use strict";

  const PRESETS = {
    pageTextbook: {
      reference_string: "7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1",
      num_frames: 3,
    },
    pageBelady: {
      reference_string: "1 2 3 4 1 2 5 1 2 3 4 5",
      num_frames: 4,
    },
    diskTextbook: {
      request_queue: "98 183 37 122 14 124 65 67",
      initial_head: 53,
      max_cylinder: 199,
      direction: "up",
    },
  };

  const state = {
    theme: localStorage.getItem("os_sim_theme") || "light",
    activeTab: "page",
    pageTraceAlgo: "FIFO",
    diskTableAlgo: "FCFS",
    diskChartMode: "ALL",
    pageData: null,
    diskData: null,
    charts: {
      pageBar: null,
      pageSweep: null,
      diskMovement: null,
      diskCompare: null,
    },
  };

  /* ==================== UTILITIES ==================== */
  function $(id) {
    return document.getElementById(id);
  }

  function showAlert(message) {
    const container = $("alert-container");
    container.innerHTML = "";
    const toast = document.createElement("div");
    toast.className = "alert-toast";

    const span = document.createElement("span");
    span.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.className = "alert-close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Dismiss error");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => toast.remove());

    toast.appendChild(span);
    toast.appendChild(closeBtn);
    container.appendChild(toast);
  }

  function clearAlert() {
    $("alert-container").innerHTML = "";
  }

  async function apiPost(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `Request failed with status ${response.status}`);
    }
    return data;
  }

  function getChartColors() {
    const isDark = state.theme === "dark";
    return {
      text: isDark ? "#cbd5e1" : "#334155",
      grid: isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)",
      fifo: "#f59e0b",
      lru: "#6366f1",
      optimal: "#10b981",
      fcfs: "#f59e0b",
      sstf: "#10b981",
      scan: "#6366f1",
      hit: "#10b981",
    };
  }

  /* ==================== THEME & TABS ==================== */
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("os_sim_theme", theme);

    const icon = $("theme-icon");
    const label = $("theme-label");
    if (theme === "dark") {
      icon.textContent = "☀️";
      label.textContent = "Light Mode";
    } else {
      icon.textContent = "🌙";
      label.textContent = "Dark Mode";
    }

    if (state.pageData) renderPageCharts(state.pageData);
    if (state.diskData) renderDiskCharts(state.diskData);
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    const isPage = tabName === "page";

    $("tab-btn-page").classList.toggle("active", isPage);
    $("tab-btn-page").setAttribute("aria-selected", String(isPage));
    $("tab-btn-disk").classList.toggle("active", !isPage);
    $("tab-btn-disk").setAttribute("aria-selected", String(!isPage));

    $("panel-page").hidden = !isPage;
    $("panel-page").classList.toggle("active", isPage);
    $("panel-disk").hidden = isPage;
    $("panel-disk").classList.toggle("active", !isPage);
    clearAlert();
  }

  /* ==================== PAGE REPLACEMENT ==================== */
  async function runPageSimulation() {
    clearAlert();
    const referenceString = $("page-ref-input").value;
    const numFrames = Number($("page-frames-input").value);

    try {
      const data = await apiPost("/api/page-replacement/simulate", {
        reference_string: referenceString,
        num_frames: numFrames,
      });
      state.pageData = data;
      renderPageResults(data);
    } catch (err) {
      showAlert(err.message);
    }
  }

  function renderPageResults(data) {
    const { results, frame_sweep: sweep, summary } = data;

    // Summary Banner
    $("page-summary-banner").classList.remove("hidden");
    $("page-summary-headline").textContent = summary.headline;
    $("page-summary-text").textContent = summary.explanation;

    // Belady's Anomaly Banner
    const beladyBox = $("belady-alert-box");
    const toggleBtn = $("btn-toggle-belady-frames");
    if (sweep.belady_detected && sweep.belady_transitions.length > 0) {
      const t = sweep.belady_transitions[0];
      beladyBox.classList.remove("hidden");
      $("belady-alert-text").textContent =
        `FIFO page faults increased from ${t.from_faults} (at ${t.from_frames} frames) to ${t.to_faults} (at ${t.to_frames} frames).`;

      const currentFrames = Number($("page-frames-input").value);
      const targetFrames = currentFrames === t.to_frames ? t.from_frames : t.to_frames;
      toggleBtn.textContent = `Compare at ${targetFrames} Frames`;
      toggleBtn.dataset.targetFrames = String(targetFrames);
      toggleBtn.classList.remove("hidden");
    } else {
      beladyBox.classList.add("hidden");
      toggleBtn.classList.add("hidden");
    }

    // Algorithm Metric Cards
    const algoMap = {
      FIFO: "fifo",
      LRU: "lru",
      Optimal: "optimal",
    };

    Object.entries(algoMap).forEach(([algoKey, prefix]) => {
      const metrics = results[algoKey];
      $(`${prefix}-faults`).textContent = metrics.total_faults;
      $(`${prefix}-hits`).textContent = metrics.total_hits;
      $(`${prefix}-fault-ratio`).textContent = `${metrics.fault_percentage}% (${metrics.fault_ratio})`;
      $(`${prefix}-hit-ratio`).textContent = `${metrics.hit_percentage}% (${metrics.hit_ratio})`;

      const isWinner = summary.best_algorithms.includes(algoKey);
      $(`winner-${prefix}`).classList.toggle("hidden", !isWinner);
    });

    renderPageCharts(data);
    renderPageTraceTable(data, state.pageTraceAlgo);
  }

  function renderPageCharts(data) {
    if (typeof Chart === "undefined") return;
    const colors = getChartColors();
    const { results, frame_sweep: sweep } = data;

    // 1. Bar Chart: Faults vs Hits
    if (state.charts.pageBar) state.charts.pageBar.destroy();
    const barCtx = $("page-bar-chart").getContext("2d");
    state.charts.pageBar = new Chart(barCtx, {
      type: "bar",
      data: {
        labels: ["FIFO", "LRU", "Optimal"],
        datasets: [
          {
            label: "Page Faults",
            data: [
              results.FIFO.total_faults,
              results.LRU.total_faults,
              results.Optimal.total_faults,
            ],
            backgroundColor: [colors.fifo, colors.lru, colors.optimal],
            borderRadius: 8,
            maxBarThickness: 48,
          },
          {
            label: "Page Hits",
            data: [
              results.FIFO.total_hits,
              results.LRU.total_hits,
              results.Optimal.total_hits,
            ],
            backgroundColor: [
              "rgba(245, 158, 11, 0.28)",
              "rgba(99, 102, 241, 0.28)",
              "rgba(16, 185, 129, 0.28)",
            ],
            borderColor: [colors.fifo, colors.lru, colors.optimal],
            borderWidth: 1.5,
            borderRadius: 8,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: colors.text, font: { weight: "600" } } },
        },
        scales: {
          x: {
            ticks: { color: colors.text, font: { weight: "600" } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: colors.text, precision: 0 },
            grid: { color: colors.grid },
            title: { display: true, text: "Count", color: colors.text },
          },
        },
      },
    });

    // 2. Line Chart: Frame Sensitivity 1..8
    if (state.charts.pageSweep) state.charts.pageSweep.destroy();
    const sweepCtx = $("page-sweep-chart").getContext("2d");
    state.charts.pageSweep = new Chart(sweepCtx, {
      type: "line",
      data: {
        labels: sweep.frame_counts.map((f) => `${f} Frame${f > 1 ? "s" : ""}`),
        datasets: [
          {
            label: "FIFO",
            data: sweep.faults.FIFO,
            borderColor: colors.fifo,
            backgroundColor: colors.fifo,
            tension: 0.25,
            pointRadius: 4.5,
            borderWidth: 2.5,
          },
          {
            label: "LRU",
            data: sweep.faults.LRU,
            borderColor: colors.lru,
            backgroundColor: colors.lru,
            tension: 0.25,
            pointRadius: 4.5,
            borderWidth: 2.5,
          },
          {
            label: "Optimal",
            data: sweep.faults.Optimal,
            borderColor: colors.optimal,
            backgroundColor: colors.optimal,
            tension: 0.25,
            pointRadius: 4.5,
            borderWidth: 2.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: colors.text, font: { weight: "600" } } },
        },
        scales: {
          x: {
            ticks: { color: colors.text },
            grid: { color: colors.grid },
          },
          y: {
            beginAtZero: true,
            ticks: { color: colors.text, precision: 0 },
            grid: { color: colors.grid },
            title: { display: true, text: "Page Faults", color: colors.text },
          },
        },
      },
    });
  }

  function renderPageTraceTable(data, algoName) {
    const algoResult = data.results[algoName];
    const numFrames = algoResult.num_frames;
    const headRow = $("page-trace-head");
    const body = $("page-trace-body");

    headRow.innerHTML = "";
    body.innerHTML = "";

    const baseCols = ["Step", "Page"];
    baseCols.forEach((col) => {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    });

    for (let f = 1; f <= numFrames; f += 1) {
      const th = document.createElement("th");
      th.textContent = `Frame ${f}`;
      headRow.appendChild(th);
    }

    ["Status", "Evicted / Action"].forEach((col) => {
      const th = document.createElement("th");
      th.textContent = col;
      headRow.appendChild(th);
    });

    algoResult.steps.forEach((step) => {
      const tr = document.createElement("tr");

      const tdStep = document.createElement("td");
      tdStep.textContent = step.step;
      tr.appendChild(tdStep);

      const tdPage = document.createElement("td");
      tdPage.innerHTML = `<strong>${step.page}</strong>`;
      tr.appendChild(tdPage);

      step.frames.forEach((val, slotIdx) => {
        const td = document.createElement("td");
        td.className = "frame-cell";
        td.textContent = val === null ? "—" : val;

        if (slotIdx === step.target_slot) {
          if (step.status === "HIT") {
            td.classList.add("cell-hit");
          } else if (step.replaced_page !== null) {
            td.classList.add("cell-fault-replaced");
          } else {
            td.classList.add("cell-fault-new");
          }
        }
        tr.appendChild(td);
      });

      const tdStatus = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = `status-badge ${step.status === "HIT" ? "status-hit" : "status-fault"}`;
      badge.textContent = step.status;
      tdStatus.appendChild(badge);
      tr.appendChild(tdStatus);

      const tdAction = document.createElement("td");
      if (step.status === "HIT") {
        tdAction.innerHTML = `<span class="muted">Hit in Frame ${step.target_slot + 1}</span>`;
      } else if (step.replaced_page !== null) {
        tdAction.innerHTML = `<span class="replaced-pill">Replaced ${step.replaced_page}</span>`;
      } else {
        tdAction.innerHTML = `<span class="muted">Loaded into Frame ${step.target_slot + 1}</span>`;
      }
      tr.appendChild(tdAction);

      body.appendChild(tr);
    });
  }

  /* ==================== DISK SCHEDULING ==================== */
  async function runDiskSimulation() {
    clearAlert();
    const requestQueue = $("disk-queue-input").value;
    const initialHead = Number($("disk-head-input").value);
    const maxCylinder = Number($("disk-max-cyl-input").value);
    const direction = $("disk-direction-select").value;

    try {
      const data = await apiPost("/api/disk-scheduling/simulate", {
        request_queue: requestQueue,
        initial_head: initialHead,
        max_cylinder: maxCylinder,
        direction,
      });
      state.diskData = data;
      renderDiskResults(data);
    } catch (err) {
      showAlert(err.message);
    }
  }

  function renderDiskResults(data) {
    const { results, summary } = data;

    // Summary Banner
    $("disk-summary-banner").classList.remove("hidden");
    $("disk-summary-headline").textContent = summary.headline;
    $("disk-summary-text").textContent = summary.explanation;

    const algoMap = {
      FCFS: "fcfs",
      SSTF: "sstf",
      SCAN: "scan",
    };

    Object.entries(algoMap).forEach(([algoKey, prefix]) => {
      const metrics = results[algoKey];
      $(`${prefix}-total-seek`).textContent = `${metrics.total_seek_distance} cyl`;
      $(`${prefix}-avg-seek`).textContent = `${metrics.average_seek_distance} cyl`;

      const seqContainer = $(`${prefix}-seq`);
      seqContainer.innerHTML = "";

      const headChip = document.createElement("span");
      headChip.className = "seq-chip";
      headChip.textContent = `${metrics.initial_head} (start)`;
      seqContainer.appendChild(headChip);

      metrics.servicing_sequence.forEach((cyl) => {
        const chip = document.createElement("span");
        chip.className = "seq-chip";
        chip.textContent = `→ ${cyl}`;
        seqContainer.appendChild(chip);
      });

      const isWinner = summary.best_algorithms.includes(algoKey);
      $(`winner-${prefix}`).classList.toggle("hidden", !isWinner);
    });

    renderDiskCharts(data);
    renderDiskTraceTable(data, state.diskTableAlgo);
  }

  function renderDiskCharts(data) {
    if (typeof Chart === "undefined") return;
    const colors = getChartColors();
    const { results, max_cylinder: maxCyl, summary } = data;

    // 1. Head Movement Line Chart (Cylinder on X, Step progression top-to-bottom on Y)
    if (state.charts.diskMovement) state.charts.diskMovement.destroy();
    const moveCtx = $("disk-movement-chart").getContext("2d");

    const algoConfigs = [
      { key: "FCFS", label: "FCFS", color: colors.fcfs },
      { key: "SSTF", label: "SSTF", color: colors.sstf },
      { key: "SCAN", label: "SCAN", color: colors.scan },
    ];

    const activeConfigs =
      state.diskChartMode === "ALL"
        ? algoConfigs
        : algoConfigs.filter((cfg) => cfg.key === state.diskChartMode);

    const datasets = activeConfigs.map((cfg) => ({
      label: `${cfg.label} (${results[cfg.key].total_seek_distance} cyl)`,
      data: results[cfg.key].head_path.map((cyl, stepIdx) => ({
        x: cyl,
        y: stepIdx,
      })),
      borderColor: cfg.color,
      backgroundColor: cfg.color,
      borderWidth: 2.5,
      pointRadius: 4.5,
      pointHoverRadius: 6.5,
      tension: 0,
    }));

    state.charts.diskMovement = new Chart(moveCtx, {
      type: "line",
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: colors.text, font: { weight: "600" } } },
          tooltip: {
            callbacks: {
              label(ctx) {
                return `${ctx.dataset.label.split(" ")[0]} — Step ${ctx.parsed.y}: Cylinder ${ctx.parsed.x}`;
              },
            },
          },
        },
        scales: {
          x: {
            type: "linear",
            min: 0,
            max: maxCyl,
            position: "top",
            ticks: { color: colors.text },
            grid: { color: colors.grid },
            title: { display: true, text: `Cylinder Track (0 – ${maxCyl})`, color: colors.text },
          },
          y: {
            type: "linear",
            reverse: true,
            beginAtZero: true,
            ticks: { color: colors.text, stepSize: 1, precision: 0 },
            grid: { color: colors.grid },
            title: { display: true, text: "Step Sequence", color: colors.text },
          },
        },
      },
    });

    // 2. Total Seek Distance Comparison Bar Chart
    if (state.charts.diskCompare) state.charts.diskCompare.destroy();
    const cmpCtx = $("disk-compare-chart").getContext("2d");

    const algoNames = ["FCFS", "SSTF", "SCAN"];
    const seekValues = algoNames.map((name) => results[name].total_seek_distance);
    const baseColors = [colors.fcfs, colors.sstf, colors.scan];

    state.charts.diskCompare = new Chart(cmpCtx, {
      type: "bar",
      data: {
        labels: algoNames.map((name) =>
          summary.best_algorithms.includes(name) ? `${name} ★ Best` : name
        ),
        datasets: [
          {
            label: "Total Seek Distance (Cylinders)",
            data: seekValues,
            backgroundColor: algoNames.map((name, idx) =>
              summary.best_algorithms.includes(name)
                ? baseColors[idx]
                : `${baseColors[idx]}88`
            ),
            borderColor: baseColors,
            borderWidth: algoNames.map((name) =>
              summary.best_algorithms.includes(name) ? 3 : 1
            ),
            borderRadius: 10,
            maxBarThickness: 56,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: colors.text, font: { weight: "700" } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: colors.text, precision: 0 },
            grid: { color: colors.grid },
            title: { display: true, text: "Cylinders Traversed", color: colors.text },
          },
        },
      },
    });
  }

  function renderDiskTraceTable(data, algoName) {
    const algoResult = data.results[algoName];
    const body = $("disk-trace-body");
    body.innerHTML = "";

    algoResult.steps.forEach((step) => {
      const tr = document.createElement("tr");

      const tdStep = document.createElement("td");
      tdStep.textContent = step.step;
      tr.appendChild(tdStep);

      const tdCurr = document.createElement("td");
      tdCurr.textContent = step.current_position;
      tr.appendChild(tdCurr);

      const tdNext = document.createElement("td");
      tdNext.innerHTML = `<strong>${step.next_position}</strong>`;
      if (step.is_boundary) {
        tdNext.innerHTML += `<span class="boundary-badge">Boundary</span>`;
      }
      tr.appendChild(tdNext);

      const tdDist = document.createElement("td");
      tdDist.textContent = step.movement_distance;
      tr.appendChild(tdDist);

      const tdCum = document.createElement("td");
      tdCum.innerHTML = `<strong>${step.cumulative_seek}</strong>`;
      tr.appendChild(tdCum);

      body.appendChild(tr);
    });
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    // Tabs
    $("tab-btn-page").addEventListener("click", () => switchTab("page"));
    $("tab-btn-disk").addEventListener("click", () => switchTab("disk"));

    // Theme Toggle
    $("theme-toggle").addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    // Stepper buttons
    document.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = $(btn.dataset.target);
        const delta = Number(btn.dataset.delta);
        const min = Number(input.min || 1);
        const max = Number(input.max || 12);
        const nextVal = Math.min(max, Math.max(min, Number(input.value || min) + delta));
        input.value = String(nextVal);
      });
    });

    // Locality slider label
    $("page-gen-locality").addEventListener("input", (e) => {
      $("locality-value").textContent = `${e.target.value}%`;
    });

    // Page replacement form & buttons
    $("page-sim-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runPageSimulation();
    });

    $("btn-page-textbook").addEventListener("click", () => {
      $("page-ref-input").value = PRESETS.pageTextbook.reference_string;
      $("page-frames-input").value = String(PRESETS.pageTextbook.num_frames);
      runPageSimulation();
    });

    $("btn-page-belady").addEventListener("click", () => {
      $("page-ref-input").value = PRESETS.pageBelady.reference_string;
      $("page-frames-input").value = String(PRESETS.pageBelady.num_frames);
      runPageSimulation();
    });

    $("btn-toggle-belady-frames").addEventListener("click", (e) => {
      const targetFrames = e.target.dataset.targetFrames;
      if (targetFrames) {
        $("page-frames-input").value = targetFrames;
        runPageSimulation();
      }
    });

    $("btn-page-reset").addEventListener("click", () => {
      $("page-ref-input").value = PRESETS.pageTextbook.reference_string;
      $("page-frames-input").value = String(PRESETS.pageTextbook.num_frames);
      $("page-gen-seed").value = "";
      $("page-gen-length").value = "20";
      $("page-gen-range").value = "10";
      $("page-gen-locality").value = "70";
      $("locality-value").textContent = "70%";
      runPageSimulation();
    });

    $("page-gen-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAlert();
      try {
        const res = await apiPost("/api/page-replacement/generate", {
          seed: $("page-gen-seed").value.trim() || null,
          length: Number($("page-gen-length").value),
          page_range: Number($("page-gen-range").value),
          locality: Number($("page-gen-locality").value),
        });
        $("page-ref-input").value = res.reference_string.join(" ");
        $("page-gen-seed").value = String(res.seed);
        await runPageSimulation();
      } catch (err) {
        showAlert(err.message);
      }
    });

    // Page trace selector pills
    document.querySelectorAll("[data-page-trace]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-page-trace]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.pageTraceAlgo = btn.dataset.pageTrace;
        if (state.pageData) renderPageTraceTable(state.pageData, state.pageTraceAlgo);
      });
    });

    // Disk scheduling form & buttons
    $("disk-sim-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runDiskSimulation();
    });

    $("btn-disk-textbook").addEventListener("click", () => {
      $("disk-queue-input").value = PRESETS.diskTextbook.request_queue;
      $("disk-head-input").value = String(PRESETS.diskTextbook.initial_head);
      $("disk-max-cyl-input").value = String(PRESETS.diskTextbook.max_cylinder);
      $("disk-gen-max-cyl").value = String(PRESETS.diskTextbook.max_cylinder);
      $("disk-direction-select").value = PRESETS.diskTextbook.direction;
      runDiskSimulation();
    });

    $("btn-disk-reset").addEventListener("click", () => {
      $("disk-queue-input").value = PRESETS.diskTextbook.request_queue;
      $("disk-head-input").value = String(PRESETS.diskTextbook.initial_head);
      $("disk-max-cyl-input").value = String(PRESETS.diskTextbook.max_cylinder);
      $("disk-direction-select").value = PRESETS.diskTextbook.direction;
      $("disk-gen-seed").value = "";
      $("disk-gen-length").value = "10";
      $("disk-gen-max-cyl").value = String(PRESETS.diskTextbook.max_cylinder);
      $("disk-gen-head").value = "";
      runDiskSimulation();
    });

    $("disk-gen-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAlert();
      try {
        const res = await apiPost("/api/disk-scheduling/generate", {
          seed: $("disk-gen-seed").value.trim() || null,
          length: Number($("disk-gen-length").value),
          max_cylinder: Number($("disk-gen-max-cyl").value),
          initial_head: $("disk-gen-head").value.trim() || null,
        });
        $("disk-queue-input").value = res.request_queue.join(" ");
        $("disk-head-input").value = String(res.initial_head);
        $("disk-max-cyl-input").value = String(res.max_cylinder);
        $("disk-gen-seed").value = String(res.seed);
        await runDiskSimulation();
      } catch (err) {
        showAlert(err.message);
      }
    });

    // Disk chart mode pills
    document.querySelectorAll("[data-disk-chart]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-disk-chart]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.diskChartMode = btn.dataset.diskChart;
        if (state.diskData) renderDiskCharts(state.diskData);
      });
    });

    // Disk trace table pills
    document.querySelectorAll("[data-disk-table]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-disk-table]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.diskTableAlgo = btn.dataset.diskTable;
        if (state.diskData) renderDiskTraceTable(state.diskData, state.diskTableAlgo);
      });
    });
  }

  /* ==================== INIT ==================== */
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(state.theme);
    bindEvents();
    runPageSimulation();
    runDiskSimulation();
  });
})();
