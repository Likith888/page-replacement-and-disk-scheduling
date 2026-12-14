# Operating System Page Replacement and Disk Scheduling Simulator

An interactive, single-page web application built with **Python**, **Flask**, **HTML/CSS/JavaScript**, and **Chart.js** to simulate, visualize, and compare classic Operating System **Memory Management (Page Replacement)** and **Disk I/O Scheduling** algorithms.

The simulator can also run entirely in the browser on **GitHub Pages**. Its browser-side algorithms require no Flask server or API calls; the Flask API remains available for local use.

---

## Features

### 1. Page Replacement Simulator
- **Algorithms**: FIFO (First-In First-Out), LRU (Least Recently Used), and Optimal (Belady's MIN).
- **Input Modes**:
  - Manual entry of custom reference strings and frame counts (`1–12`).
  - Seeded random workload generator with configurable **length**, **page range**, and **locality of reference (%)**.
  - One-click **Textbook Example** and **Belady's Anomaly Demo** presets.
- **Metrics & Visualizations**:
  - Color-coded cards displaying **Total Page Faults**, **Page Hits**, **Fault Ratio**, and **Hit Ratio**.
  - Interactive **Bar Chart** comparing page faults vs. hits.
  - Interactive **Line Chart** sweeping frame counts from **1 to 8**, automatically flagging **Belady's Anomaly** when FIFO faults increase with more frames.
  - **Step-by-Step Memory Frame Table** highlighting hits, empty-frame loads, and evicted pages.
  - Automated **Performance Summary** explaining why the winning algorithm performed best.

### 2. Disk Scheduling Simulator
- **Algorithms**: FCFS (First-Come First-Served), SSTF (Shortest Seek Time First), and SCAN (Elevator Algorithm).
- **Input Modes**:
  - Manual entry of cylinder request queues, **Initial Head Position**, **Maximum Cylinder Number**, and **SCAN Direction** (`Upward` or `Downward`).
  - Seeded random disk queue generator.
  - One-click **Textbook Example** preset.
- **Metrics & Visualizations**:
  - Color-coded cards displaying **Total Seek Distance**, **Average Seek Distance**, and full **Servicing Sequence**.
  - Interactive **Disk Head Movement Line Chart** (track vs. step progression) supporting single-algorithm or overlaid comparison views.
  - **Comparison Bar Chart** highlighting the algorithm with the lowest total seek distance.
  - **Step-by-Step Seek Table** showing current position, next position, movement distance `|Δ|`, and cumulative seek distance.

### 3. Dashboard UI
- Responsive light and dark theme toggle (`localStorage` persisted).
- Clean two-tab navigation, reset/sample buttons, and strict backend validation with clear error banners.
- Works **100% offline** (Chart.js is bundled locally under `static/js/vendor/`).

---

## Project Folder Structure

```text
.
├── app.py                          # Flask application & REST API endpoints
├── requirements.txt                # Python dependencies (Flask, pytest)
├── README.md                       # Project documentation
├── simulator/
│   ├── __init__.py
│   ├── page_replacement.py         # FIFO, LRU, Optimal, frame sweep & summary
│   ├── disk_scheduling.py          # FCFS, SSTF, SCAN & summary
│   ├── input_generator.py          # Seeded random reference & disk queue generators
│   └── validators.py               # Input parsing & strict validation helpers
├── templates/
│   └── index.html                  # Single-page responsive dashboard
├── static/
│   ├── css/
│   │   └── styles.css              # Light/dark themes, animations, cards & tables
│   └── js/
│       ├── app.js                  # UI logic and Chart.js rendering
│       ├── simulator.js            # Browser-side algorithms for GitHub Pages
│       └── vendor/
│           └── chart.umd.min.js    # Bundled Chart.js v4.4.7
├── .github/
│   └── workflows/
│       └── pages.yml               # Builds and deploys the static GitHub Pages site
└── tests/
    ├── __init__.py
    ├── test_page_replacement.py    # Textbook, Belady & edge-case tests
    ├── test_disk_scheduling.py     # Textbook, direction & edge-case tests
    ├── test_input_generator.py     # Seed reproducibility & bounds tests
    └── test_api.py                 # Flask endpoint & validation tests
```

---

## Installation & Execution (VS Code / Local)

### Prerequisites
- Python **3.10+** installed and added to `PATH`.
- Visual Studio Code (recommended).

### Setup Steps
1. Open the project folder in **VS Code** (`File -> Open Folder...`).
2. Open the VS Code integrated terminal (`Ctrl + ~`).
3. Create a virtual environment:
   ```powershell
   python -m venv .venv
   ```
4. Install dependencies using the virtual environment's Python:
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```
5. Run the Flask server:
   ```powershell
   .\.venv\Scripts\python.exe app.py
   ```
   *(If you prefer activating `.venv` in PowerShell and hit an execution policy error, either use Command Prompt with `.\.venv\Scripts\activate.bat` or run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first. On macOS/Linux: `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && python app.py`.)*
6. Open your browser and visit:
   ```text
   http://127.0.0.1:5000
   ```

---

## Publish with GitHub Pages

The GitHub Actions workflow builds the static site from `templates/index.html` and `static/` whenever changes are pushed to `main`. In the repository's **Settings → Pages**, set the build and deployment source to **GitHub Actions** if it is not already selected. After the workflow succeeds, the site is available at:

`https://Likith888.github.io/page-replacement-and-disk-scheduling/`

The Pages build runs simulations in the browser and does not host the Flask server or its REST API.

---

## Running Automated Tests

Run the full `pytest` suite from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### Validated Textbook Examples
1. **Page Replacement Textbook Example**
   - Reference String: `7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1`
   - Frames: `3`
   - Results: **FIFO = 15 faults**, **LRU = 12 faults**, **Optimal = 9 faults**.
2. **Belady's Anomaly Demonstration**
   - Reference String: `1 2 3 4 1 2 5 1 2 3 4 5`
   - FIFO Results: **9 faults at 3 frames**, **10 faults at 4 frames** (more frames produce more faults).
3. **Disk Scheduling Textbook Example**
   - Request Queue: `98 183 37 122 14 124 65 67`
   - Initial Head: `53`, Cylinder Range: `0–199`, SCAN Direction: `Upward`
   - Results: **FCFS = 640 cylinders**, **SSTF = 236 cylinders**, **SCAN = 331 cylinders**.

---

## Algorithm Explanations

### Page Replacement Algorithms
- **FIFO (First-In First-Out)**: Tracks the arrival order of pages in memory and evicts the oldest loaded page when a fault occurs. Simple to implement, but ignores page usage frequency and can exhibit **Belady's Anomaly**.
- **LRU (Least Recently Used)**: Evicts the page that has not been referenced for the longest time, leveraging temporal locality for lower fault rates than FIFO in typical workloads.
- **Optimal (OPT)**: Looks ahead at future page references and evicts the page that will not be used for the longest duration. It achieves the theoretical minimum number of faults and serves as an evaluation benchmark.

### Disk Scheduling Algorithms
- **FCFS (First-Come First-Served)**: Services disk track requests strictly in arrival order. Fair and starvation-free, but often incurs large back-and-forth seek distances.
- **SSTF (Shortest Seek Time First)**: Always selects the pending request closest to the current disk head position, minimizing immediate seek time and usually achieving the lowest total head movement.
- **SCAN (Elevator Algorithm)**: Moves the disk head continuously in one direction (`Upward` toward max cylinder or `Downward` toward `0`), servicing requests along the sweep until reaching the boundary (when requests exist on the reverse side), then reversing direction.

---

## REST API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/` | `GET` | Serves the single-page dashboard |
| `/api/health` | `GET` | Health check (`{"status": "ok"}`) |
| `/api/presets` | `GET` | Returns textbook & Belady presets |
| `/api/page-replacement/simulate` | `POST` | Runs FIFO, LRU, Optimal & 1–8 frame sweep |
| `/api/page-replacement/generate` | `POST` | Generates seeded page reference string |
| `/api/disk-scheduling/simulate` | `POST` | Runs FCFS, SSTF & SCAN simulations |
| `/api/disk-scheduling/generate` | `POST` | Generates seeded disk request queue |
