"""Random workload generators for page replacement and disk scheduling."""

from __future__ import annotations

import random


def generate_page_reference(
    length: int = 20,
    page_range: int = 10,
    locality: int = 70,
    seed: int | None = None,
) -> dict[str, object]:
    """Generate a reproducible page reference string with configurable locality.

    Args:
        length: Number of page references to generate (1..200).
        page_range: Number of distinct pages ``0 .. page_range - 1`` (1..50).
        locality: Percentage (0..100) chance of referencing a page inside the
            current active working set rather than jumping anywhere in range.
        seed: Optional random seed; if omitted, a random seed is chosen and returned.
    """
    if length < 1 or length > 200:
        raise ValueError("length must be between 1 and 200.")
    if page_range < 1 or page_range > 50:
        raise ValueError("page_range must be between 1 and 50.")
    if locality < 0 or locality > 100:
        raise ValueError("locality must be between 0 and 100.")

    used_seed = seed if seed is not None else random.SystemRandom().randint(1, 999_999)
    rng = random.Random(used_seed)

    # Working set window size scales gently with page_range (typically 2-4 pages)
    ws_size = min(page_range, max(2, min(4, page_range // 2 if page_range >= 4 else page_range)))
    center = rng.randint(0, page_range - 1)
    working_set = [(center + offset) % page_range for offset in range(ws_size)]

    references: list[int] = []
    shift_interval = max(4, length // 4)

    for step in range(length):
        if step > 0 and step % shift_interval == 0 and page_range > ws_size:
            # Gradually shift locality phase to mimic program phase transitions
            center = rng.randint(0, page_range - 1)
            working_set = [(center + offset) % page_range for offset in range(ws_size)]

        if rng.random() * 100 < locality:
            page = rng.choice(working_set)
        else:
            page = rng.randint(0, page_range - 1)
        references.append(page)

    return {
        "reference_string": references,
        "seed": used_seed,
        "length": length,
        "page_range": page_range,
        "locality": locality,
    }


def generate_disk_queue(
    length: int = 10,
    max_cylinder: int = 199,
    seed: int | None = None,
    initial_head: int | None = None,
) -> dict[str, object]:
    """Generate a reproducible random disk I/O cylinder request queue."""
    if length < 1 or length > 100:
        raise ValueError("length must be between 1 and 100.")
    if max_cylinder < 10 or max_cylinder > 9999:
        raise ValueError("max_cylinder must be between 10 and 9999.")

    used_seed = seed if seed is not None else random.SystemRandom().randint(1, 999_999)
    rng = random.Random(used_seed)

    queue = [rng.randint(0, max_cylinder) for _ in range(length)]
    head = initial_head if initial_head is not None else rng.randint(0, max_cylinder)

    return {
        "request_queue": queue,
        "initial_head": head,
        "max_cylinder": max_cylinder,
        "length": length,
        "seed": used_seed,
    }
