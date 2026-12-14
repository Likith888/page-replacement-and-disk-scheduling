"""Unit tests for page replacement algorithms and Belady's anomaly."""

import pytest

from simulator.page_replacement import (
    compare_page_algorithms,
    frame_sweep_comparison,
    simulate_fifo,
    simulate_lru,
    simulate_optimal,
)


def test_textbook_example_3_frames():
    ref = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1]

    fifo = simulate_fifo(ref, 3)
    lru = simulate_lru(ref, 3)
    opt = simulate_optimal(ref, 3)

    assert fifo["total_faults"] == 15
    assert fifo["total_hits"] == 5
    assert lru["total_faults"] == 12
    assert lru["total_hits"] == 8
    assert opt["total_faults"] == 9
    assert opt["total_hits"] == 11


def test_beladys_anomaly():
    ref = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]

    fifo_3 = simulate_fifo(ref, 3)
    fifo_4 = simulate_fifo(ref, 4)

    assert fifo_3["total_faults"] == 9
    assert fifo_4["total_faults"] == 10
    assert fifo_4["total_faults"] > fifo_3["total_faults"]

    sweep = frame_sweep_comparison(ref, 1, 8)
    assert sweep["frame_counts"] == [1, 2, 3, 4, 5, 6, 7, 8]
    assert sweep["belady_detected"] is True
    assert any(
        t["from_frames"] == 3 and t["to_frames"] == 4 and t["from_faults"] == 9 and t["to_faults"] == 10
        for t in sweep["belady_transitions"]
    )


def test_single_frame_edge_case():
    ref = [1, 1, 2, 2, 3]
    for fn in (simulate_fifo, simulate_lru, simulate_optimal):
        res = fn(ref, 1)
        assert res["total_faults"] == 3
        assert res["total_hits"] == 2
        assert len(res["steps"]) == 5


def test_all_hits_after_initial_load():
    ref = [4, 5, 6, 4, 5, 6, 4, 5, 6]
    for fn in (simulate_fifo, simulate_lru, simulate_optimal):
        res = fn(ref, 3)
        assert res["total_faults"] == 3
        assert res["total_hits"] == 6
        assert res["hit_ratio"] == pytest.approx(6 / 9, abs=1e-4)
        assert res["fault_ratio"] == pytest.approx(3 / 9, abs=1e-4)


def test_invalid_frame_count_raises():
    with pytest.raises(ValueError):
        simulate_fifo([1, 2, 3], 0)
    with pytest.raises(ValueError):
        simulate_lru([1, 2, 3], -2)
    with pytest.raises(ValueError):
        simulate_optimal([1, 2, 3], 0)


def test_compare_page_algorithms_summary():
    ref = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1]
    comp = compare_page_algorithms(ref, 3)
    assert comp["summary"]["best_algorithms"] == ["Optimal"]
    assert comp["summary"]["min_faults"] == 9
    assert len(comp["frame_sweep"]["frame_counts"]) == 8
