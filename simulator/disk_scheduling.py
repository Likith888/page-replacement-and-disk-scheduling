"""Disk Scheduling simulation algorithms: FCFS, SSTF, and SCAN."""

from __future__ import annotations

from typing import Any


def _build_disk_result(
    algorithm: str,
    initial_head: int,
    max_cylinder: int,
    request_queue: list[int],
    visit_sequence: list[tuple[int, bool]],
    direction: str | None = None,
) -> dict[str, Any]:
    """Build step-by-step movement trace and seek metrics from a visit sequence.

    Each element in ``visit_sequence`` is ``(cylinder, is_boundary_turn)``.
    """
    steps: list[dict[str, Any]] = []
    head_path = [initial_head]
    servicing_sequence: list[int] = []
    current = initial_head
    cumulative = 0

    for idx, (target, is_boundary) in enumerate(visit_sequence, start=1):
        distance = abs(target - current)
        cumulative += distance
        head_path.append(target)
        if not is_boundary:
            servicing_sequence.append(target)

        steps.append(
            {
                "step": idx,
                "current_position": current,
                "next_position": target,
                "movement_distance": distance,
                "cumulative_seek": cumulative,
                "is_boundary": is_boundary,
            }
        )
        current = target

    req_count = len(request_queue)
    avg_seek = round(cumulative / req_count, 2) if req_count > 0 else 0.0

    result: dict[str, Any] = {
        "algorithm": algorithm,
        "initial_head": initial_head,
        "max_cylinder": max_cylinder,
        "request_count": req_count,
        "servicing_sequence": servicing_sequence,
        "head_path": head_path,
        "total_seek_distance": cumulative,
        "average_seek_distance": avg_seek,
        "steps": steps,
    }
    if direction is not None:
        result["direction"] = direction
    return result


def simulate_fcfs(
    request_queue: list[int],
    initial_head: int,
    max_cylinder: int = 199,
) -> dict[str, Any]:
    """Simulate First-Come First-Served (FCFS) disk scheduling."""
    visit_sequence = [(req, False) for req in request_queue]
    return _build_disk_result("FCFS", initial_head, max_cylinder, request_queue, visit_sequence)


def simulate_sstf(
    request_queue: list[int],
    initial_head: int,
    max_cylinder: int = 199,
) -> dict[str, Any]:
    """Simulate Shortest Seek Time First (SSTF) disk scheduling."""
    pending = list(request_queue)
    current = initial_head
    visit_sequence: list[tuple[int, bool]] = []

    while pending:
        # Pick the closest pending request; Python's min preserves queue order on ties.
        closest_idx = min(range(len(pending)), key=lambda i: abs(pending[i] - current))
        next_pos = pending.pop(closest_idx)
        visit_sequence.append((next_pos, False))
        current = next_pos

    return _build_disk_result("SSTF", initial_head, max_cylinder, request_queue, visit_sequence)


def simulate_scan(
    request_queue: list[int],
    initial_head: int,
    max_cylinder: int = 199,
    direction: str = "up",
) -> dict[str, Any]:
    """Simulate SCAN (Elevator) disk scheduling.

    The disk arm moves in ``direction`` ('up' toward ``max_cylinder`` or 'down'
    toward 0), services all requests along the way, reaches the disk boundary if
    there are pending requests on the reverse side, and reverses direction.
    """
    normalized_dir = direction.strip().lower()
    if normalized_dir not in {"up", "down"}:
        raise ValueError("direction must be 'up' or 'down'.")

    visit_sequence: list[tuple[int, bool]] = []

    if normalized_dir == "up":
        up_requests = sorted(r for r in request_queue if r >= initial_head)
        down_requests = sorted((r for r in request_queue if r < initial_head), reverse=True)

        for req in up_requests:
            visit_sequence.append((req, False))
        if down_requests:
            if not up_requests or up_requests[-1] != max_cylinder:
                visit_sequence.append((max_cylinder, True))
            for req in down_requests:
                visit_sequence.append((req, False))
    else:
        down_requests = sorted((r for r in request_queue if r <= initial_head), reverse=True)
        up_requests = sorted(r for r in request_queue if r > initial_head)

        for req in down_requests:
            visit_sequence.append((req, False))
        if up_requests:
            if not down_requests or down_requests[-1] != 0:
                visit_sequence.append((0, True))
            for req in up_requests:
                visit_sequence.append((req, False))

    return _build_disk_result(
        "SCAN",
        initial_head,
        max_cylinder,
        request_queue,
        visit_sequence,
        direction=normalized_dir,
    )


def _build_disk_summary(results: dict[str, dict[str, Any]], direction: str) -> dict[str, Any]:
    """Generate a human-readable performance summary for disk scheduling."""
    seeks = {name: data["total_seek_distance"] for name, data in results.items()}
    min_seek = min(seeks.values())
    best_algorithms = [name for name, dist in seeks.items() if dist == min_seek]

    fcfs_s = seeks["FCFS"]
    sstf_s = seeks["SSTF"]
    scan_s = seeks["SCAN"]

    if len(best_algorithms) == 1:
        winner = best_algorithms[0]
        headline = f"{winner} achieved the lowest total seek distance ({min_seek} cylinders)."
    else:
        headline = f"{' and '.join(best_algorithms)} tied with the lowest total seek distance ({min_seek} cylinders)."

    reasons: list[str] = []
    if sstf_s <= scan_s and sstf_s <= fcfs_s:
        reasons.append(
            f"SSTF minimized head travel ({sstf_s} cylinders) by greedily selecting the nearest pending track at every step."
        )
    if scan_s < fcfs_s:
        reasons.append(
            f"SCAN ({scan_s} cylinders, initially moving {direction}) significantly beat FCFS ({fcfs_s} cylinders) by servicing requests in a single elevator sweep instead of jumping back and forth."
        )
    elif scan_s == fcfs_s:
        reasons.append(
            f"SCAN and FCFS yielded the same seek distance ({scan_s} cylinders) for this queue ordering."
        )
    else:
        reasons.append(
            f"FCFS ({fcfs_s} cylinders) beat SCAN ({scan_s} cylinders) here because the arrival order already aligned closely with head movement while SCAN traveled to the boundary."
        )

    if fcfs_s > min_seek and fcfs_s > 0:
        improvement = round(((fcfs_s - min_seek) / fcfs_s) * 100, 1)
        reasons.append(
            f"Compared to FCFS, the best algorithm reduced total head movement by {improvement}%."
        )

    return {
        "best_algorithms": best_algorithms,
        "min_seek_distance": min_seek,
        "headline": headline,
        "explanation": " ".join(reasons),
    }


def compare_disk_algorithms(
    request_queue: list[int],
    initial_head: int,
    max_cylinder: int = 199,
    direction: str = "up",
) -> dict[str, Any]:
    """Run FCFS, SSTF, and SCAN and return comparative metrics and summary."""
    results = {
        "FCFS": simulate_fcfs(request_queue, initial_head, max_cylinder),
        "SSTF": simulate_sstf(request_queue, initial_head, max_cylinder),
        "SCAN": simulate_scan(request_queue, initial_head, max_cylinder, direction),
    }
    summary = _build_disk_summary(results, direction)

    return {
        "request_queue": request_queue,
        "initial_head": initial_head,
        "max_cylinder": max_cylinder,
        "direction": direction,
        "results": results,
        "summary": summary,
    }
