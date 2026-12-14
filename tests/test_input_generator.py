"""Unit tests for random workload generators."""

import pytest

from simulator.input_generator import generate_disk_queue, generate_page_reference


def test_page_generator_seed_reproducibility():
    a = generate_page_reference(length=25, page_range=10, locality=75, seed=42)
    b = generate_page_reference(length=25, page_range=10, locality=75, seed=42)
    assert a["reference_string"] == b["reference_string"]
    assert len(a["reference_string"]) == 25
    assert all(0 <= p < 10 for p in a["reference_string"])


def test_page_generator_locality_bounds():
    high_loc = generate_page_reference(length=40, page_range=20, locality=100, seed=7)
    # With 100% locality and working set size 4, distinct pages per phase are tightly clustered
    assert len(set(high_loc["reference_string"][:10])) <= 4

    with pytest.raises(ValueError):
        generate_page_reference(length=0)
    with pytest.raises(ValueError):
        generate_page_reference(locality=105)


def test_disk_generator_seed_and_bounds():
    a = generate_disk_queue(length=15, max_cylinder=199, seed=101)
    b = generate_disk_queue(length=15, max_cylinder=199, seed=101)
    assert a["request_queue"] == b["request_queue"]
    assert a["initial_head"] == b["initial_head"]
    assert len(a["request_queue"]) == 15
    assert 0 <= a["initial_head"] <= 199
    assert all(0 <= c <= 199 for c in a["request_queue"])

    with pytest.raises(ValueError):
        generate_disk_queue(max_cylinder=5)
