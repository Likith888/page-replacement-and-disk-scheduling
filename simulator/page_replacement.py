"""Page Replacement simulation algorithms: FIFO, LRU, and Optimal."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any


def _build_page_result(
    algorithm: str,
    reference_string: list[int],
    num_frames: int,
    steps: list[dict[str, Any]],
    faults: int,
    hits: int,
) -> dict[str, Any]:
    """Build standardized metric and trace payload for a page replacement run."""
    total = len(reference_string)
    hit_ratio = round(hits / total, 4) if total > 0 else 0.0
    fault_ratio = round(faults / total, 4) if total > 0 else 0.0
    return {
        "algorithm": algorithm,
        "num_frames": num_frames,
        "total_references": total,
        "total_faults": faults,
        "total_hits": hits,
        "hit_ratio": hit_ratio,
        "fault_ratio": fault_ratio,
        "hit_percentage": round(hit_ratio * 100, 2),
        "fault_percentage": round(fault_ratio * 100, 2),
        "steps": steps,
    }


def simulate_fifo(reference_string: list[int], num_frames: int) -> dict[str, Any]:
    """Simulate First-In First-Out (FIFO) page replacement."""
    if num_frames < 1:
        raise ValueError("num_frames must be at least 1.")

    frames: list[int | None] = [None] * num_frames
    next_replace_slot = 0
    faults = 0
    hits = 0
    steps: list[dict[str, Any]] = []

    for idx, page in enumerate(reference_string):
        if page in frames:
            hits += 1
            slot = frames.index(page)
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "HIT",
                    "replaced_page": None,
                    "target_slot": slot,
                }
            )
        else:
            faults += 1
            if None in frames:
                slot = frames.index(None)
                replaced_page = None
            else:
                slot = next_replace_slot
                replaced_page = frames[slot]
                next_replace_slot = (next_replace_slot + 1) % num_frames

            frames[slot] = page
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "FAULT",
                    "replaced_page": replaced_page,
                    "target_slot": slot,
                }
            )

    return _build_page_result("FIFO", reference_string, num_frames, steps, faults, hits)


def simulate_lru(reference_string: list[int], num_frames: int) -> dict[str, Any]:
    """Simulate Least Recently Used (LRU) page replacement."""
    if num_frames < 1:
        raise ValueError("num_frames must be at least 1.")

    frames: list[int | None] = [None] * num_frames
    last_used = [-1] * num_frames
    faults = 0
    hits = 0
    steps: list[dict[str, Any]] = []

    for idx, page in enumerate(reference_string):
        if page in frames:
            hits += 1
            slot = frames.index(page)
            last_used[slot] = idx
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "HIT",
                    "replaced_page": None,
                    "target_slot": slot,
                }
            )
        else:
            faults += 1
            if None in frames:
                slot = frames.index(None)
                replaced_page = None
            else:
                slot = min(range(num_frames), key=lambda s: last_used[s])
                replaced_page = frames[slot]

            frames[slot] = page
            last_used[slot] = idx
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "FAULT",
                    "replaced_page": replaced_page,
                    "target_slot": slot,
                }
            )

    return _build_page_result("LRU", reference_string, num_frames, steps, faults, hits)


def simulate_optimal(reference_string: list[int], num_frames: int) -> dict[str, Any]:
    """Simulate Optimal (Belady's MIN) page replacement."""
    if num_frames < 1:
        raise ValueError("num_frames must be at least 1.")

    frames: list[int | None] = [None] * num_frames
    loaded_at = [-1] * num_frames
    faults = 0
    hits = 0
    steps: list[dict[str, Any]] = []
    total = len(reference_string)

    for idx, page in enumerate(reference_string):
        if page in frames:
            hits += 1
            slot = frames.index(page)
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "HIT",
                    "replaced_page": None,
                    "target_slot": slot,
                }
            )
        else:
            faults += 1
            if None in frames:
                slot = frames.index(None)
                replaced_page = None
            else:
                # Evict page with farthest next use; break ties by earliest load time.
                def _eviction_priority(slot_idx: int) -> tuple[float, int]:
                    candidate = frames[slot_idx]
                    next_pos = float("inf")
                    for future_idx in range(idx + 1, total):
                        if reference_string[future_idx] == candidate:
                            next_pos = float(future_idx)
                            break
                    return (next_pos, -loaded_at[slot_idx])

                slot = max(range(num_frames), key=_eviction_priority)
                replaced_page = frames[slot]

            frames[slot] = page
            loaded_at[slot] = idx
            steps.append(
                {
                    "step": idx + 1,
                    "page": page,
                    "frames": list(frames),
                    "status": "FAULT",
                    "replaced_page": replaced_page,
                    "target_slot": slot,
                }
            )

    return _build_page_result("Optimal", reference_string, num_frames, steps, faults, hits)


_PAGE_ALGORITHMS: dict[str, Callable[[list[int], int], dict[str, Any]]] = {
    "FIFO": simulate_fifo,
    "LRU": simulate_lru,
    "Optimal": simulate_optimal,
}


def frame_sweep_comparison(
    reference_string: list[int],
    min_frames: int = 1,
    max_frames: int = 8,
) -> dict[str, Any]:
    """Compare page faults for FIFO, LRU, and Optimal across frame counts."""
    frame_counts = list(range(min_frames, max_frames + 1))
    faults_by_algo: dict[str, list[int]] = {name: [] for name in _PAGE_ALGORITHMS}

    for count in frame_counts:
        for name, fn in _PAGE_ALGORITHMS.items():
            res = fn(reference_string, count)
            faults_by_algo[name].append(res["total_faults"])

    # Detect Belady's anomaly in FIFO (more frames leading to strictly more faults)
    fifo_faults = faults_by_algo["FIFO"]
    belady_transitions: list[dict[str, int]] = []
    for i in range(len(frame_counts) - 1):
        if fifo_faults[i + 1] > fifo_faults[i]:
            belady_transitions.append(
                {
                    "from_frames": frame_counts[i],
                    "to_frames": frame_counts[i + 1],
                    "from_faults": fifo_faults[i],
                    "to_faults": fifo_faults[i + 1],
                }
            )

    return {
        "frame_counts": frame_counts,
        "faults": faults_by_algo,
        "belady_detected": len(belady_transitions) > 0,
        "belady_transitions": belady_transitions,
    }


def _build_page_summary(
    results: dict[str, dict[str, Any]],
    sweep: dict[str, Any],
    num_frames: int,
) -> dict[str, Any]:
    """Generate a human-readable performance summary for page replacement."""
    fault_counts = {name: data["total_faults"] for name, data in results.items()}
    min_faults = min(fault_counts.values())
    best_algorithms = [name for name, count in fault_counts.items() if count == min_faults]

    fifo_f = fault_counts["FIFO"]
    lru_f = fault_counts["LRU"]
    opt_f = fault_counts["Optimal"]

    if len(best_algorithms) == 1:
        winner = best_algorithms[0]
        headline = f"{winner} performed best with {min_faults} page faults at {num_frames} frames."
    else:
        joined = " and ".join(best_algorithms)
        headline = f"{joined} tied for fewest page faults ({min_faults}) at {num_frames} frames."

    reasons: list[str] = []
    if opt_f <= lru_f and opt_f <= fifo_f:
        reasons.append(
            f"Optimal establishes the theoretical minimum ({opt_f} faults) by looking ahead and evicting the page needed farthest in the future."
        )
    if lru_f < fifo_f:
        reasons.append(
            f"Among practical online algorithms, LRU ({lru_f} faults) outperformed FIFO ({fifo_f} faults) by retaining recently referenced pages (exploiting temporal locality)."
        )
    elif lru_f == fifo_f:
        reasons.append(
            f"LRU and FIFO produced equal faults ({lru_f}) on this workload because eviction order matched recent usage."
        )
    else:
        reasons.append(
            f"FIFO ({fifo_f} faults) slightly outperformed LRU ({lru_f} faults) on this specific access pattern because older pages happened to be reused less soon."
        )

    if sweep["belady_detected"]:
        first_b = sweep["belady_transitions"][0]
        reasons.append(
            f"Belady's Anomaly detected in FIFO: increasing frames from {first_b['from_frames']} to {first_b['to_frames']} increased faults from {first_b['from_faults']} to {first_b['to_faults']}."
        )

    return {
        "best_algorithms": best_algorithms,
        "min_faults": min_faults,
        "headline": headline,
        "explanation": " ".join(reasons),
    }


def compare_page_algorithms(reference_string: list[int], num_frames: int) -> dict[str, Any]:
    """Run FIFO, LRU, Optimal plus 1..8 frame sweep and return comparison payload."""
    results = {name: fn(reference_string, num_frames) for name, fn in _PAGE_ALGORITHMS.items()}
    sweep = frame_sweep_comparison(reference_string, min_frames=1, max_frames=8)
    summary = _build_page_summary(results, sweep, num_frames)

    return {
        "reference_string": reference_string,
        "num_frames": num_frames,
        "results": results,
        "frame_sweep": sweep,
        "summary": summary,
    }
