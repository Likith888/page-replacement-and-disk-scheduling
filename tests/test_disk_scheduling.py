"""Unit tests for disk scheduling algorithms."""

import pytest

from simulator.disk_scheduling import (
    compare_disk_algorithms,
    simulate_fcfs,
    simulate_scan,
    simulate_sstf,
)


def test_textbook_disk_example():
    queue = [98, 183, 37, 122, 14, 124, 65, 67]
    head = 53
    max_cyl = 199

    fcfs = simulate_fcfs(queue, head, max_cyl)
    sstf = simulate_sstf(queue, head, max_cyl)
    scan_up = simulate_scan(queue, head, max_cyl, direction="up")

    assert fcfs["total_seek_distance"] == 640
    assert fcfs["servicing_sequence"] == [98, 183, 37, 122, 14, 124, 65, 67]

    assert sstf["total_seek_distance"] == 236
    assert sstf["servicing_sequence"] == [65, 67, 37, 14, 98, 122, 124, 183]

    assert scan_up["total_seek_distance"] == 331
    assert scan_up["servicing_sequence"] == [65, 67, 98, 122, 124, 183, 37, 14]
    assert scan_up["head_path"] == [53, 65, 67, 98, 122, 124, 183, 199, 37, 14]


def test_scan_downward_direction():
    queue = [98, 183, 37, 122, 14, 124, 65, 67]
    scan_down = simulate_scan(queue, 53, 199, direction="down")
    # 53 -> 37 -> 14 -> 0 -> 65 -> 67 -> 98 -> 122 -> 124 -> 183 = 53 + 183 = 236
    assert scan_down["total_seek_distance"] == 236
    assert scan_down["head_path"] == [53, 37, 14, 0, 65, 67, 98, 122, 124, 183]


def test_scan_single_side_no_unnecessary_boundary():
    queue = [70, 90, 120]
    scan_up = simulate_scan(queue, 50, 199, direction="up")
    # All requests are >= head, so no need to travel to 199 after servicing 120
    assert scan_up["head_path"] == [50, 70, 90, 120]
    assert scan_up["total_seek_distance"] == 70


def test_head_already_on_requested_track():
    queue = [50, 50, 100]
    fcfs = simulate_fcfs(queue, 50, 199)
    assert fcfs["total_seek_distance"] == 50
    assert fcfs["average_seek_distance"] == pytest.approx(50 / 3, abs=0.01)


def test_invalid_scan_direction():
    with pytest.raises(ValueError):
        simulate_scan([10, 20], 15, 199, direction="sideways")


def test_compare_disk_summary_winner():
    comp = compare_disk_algorithms([98, 183, 37, 122, 14, 124, 65, 67], 53, 199, "up")
    assert comp["summary"]["best_algorithms"] == ["SSTF"]
    assert comp["summary"]["min_seek_distance"] == 236
