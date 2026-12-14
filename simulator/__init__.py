"""Operating System Page Replacement and Disk Scheduling Simulator package."""

from simulator.disk_scheduling import (
    compare_disk_algorithms,
    simulate_fcfs,
    simulate_scan,
    simulate_sstf,
)
from simulator.input_generator import generate_disk_queue, generate_page_reference
from simulator.page_replacement import (
    compare_page_algorithms,
    frame_sweep_comparison,
    simulate_fifo,
    simulate_lru,
    simulate_optimal,
)

__all__ = [
    "simulate_fifo",
    "simulate_lru",
    "simulate_optimal",
    "compare_page_algorithms",
    "frame_sweep_comparison",
    "simulate_fcfs",
    "simulate_sstf",
    "simulate_scan",
    "compare_disk_algorithms",
    "generate_page_reference",
    "generate_disk_queue",
]
