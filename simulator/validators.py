"""Input parsing and validation helpers for the OS Simulator."""

from __future__ import annotations

import re
from typing import Any


class ValidationError(ValueError):
    """Raised when user-supplied simulation or generator inputs are invalid."""


def parse_integer_sequence(raw_value: Any, field_name: str, *, min_val: int = 0, max_val: int | None = None, max_length: int = 500) -> list[int]:
    """Parse a list or delimited string of integers and validate bounds."""
    if raw_value is None:
        raise ValidationError(f"{field_name} is required.")

    items: list[int] = []
    if isinstance(raw_value, list):
        if not raw_value:
            raise ValidationError(f"{field_name} cannot be empty.")
        for idx, item in enumerate(raw_value):
            if isinstance(item, bool) or not isinstance(item, int):
                try:
                    # Allow string integers inside JSON lists if trimmed
                    if isinstance(item, str) and re.fullmatch(r"-?\d+", item.strip()):
                        val = int(item.strip())
                    else:
                        raise ValidationError(f"{field_name} item at index {idx} must be an integer.")
                except ValueError as exc:
                    raise ValidationError(f"{field_name} item at index {idx} must be an integer.") from exc
            else:
                val = item
            items.append(val)
    elif isinstance(raw_value, str):
        stripped = raw_value.strip()
        if not stripped:
            raise ValidationError(f"{field_name} cannot be empty.")
        tokens = [tok for tok in re.split(r"[\s,;]+", stripped) if tok]
        if not tokens:
            raise ValidationError(f"{field_name} cannot be empty.")
        for tok in tokens:
            if not re.fullmatch(r"-?\d+", tok):
                raise ValidationError(
                    f"Invalid token '{tok}' in {field_name}. Please enter integers separated by spaces or commas."
                )
            items.append(int(tok))
    else:
        raise ValidationError(f"{field_name} must be a list of integers or a delimited string.")

    if len(items) > max_length:
        raise ValidationError(f"{field_name} cannot exceed {max_length} items (got {len(items)}).")

    for val in items:
        if val < min_val:
            raise ValidationError(f"{field_name} contains {val}, which is below the minimum allowed value ({min_val}).")
        if max_val is not None and val > max_val:
            raise ValidationError(f"{field_name} contains {val}, which exceeds the maximum allowed value ({max_val}).")

    return items


def parse_int_param(value: Any, field_name: str, *, min_val: int, max_val: int) -> int:
    """Validate and convert an integer parameter within [min_val, max_val]."""
    if value is None or isinstance(value, bool):
        raise ValidationError(f"{field_name} must be an integer.")
    if isinstance(value, int):
        parsed = value
    elif isinstance(value, str) and re.fullmatch(r"-?\d+", value.strip()):
        parsed = int(value.strip())
    elif isinstance(value, float) and value.is_integer():
        parsed = int(value)
    else:
        raise ValidationError(f"{field_name} must be a valid integer.")

    if parsed < min_val or parsed > max_val:
        raise ValidationError(f"{field_name} must be between {min_val} and {max_val} (got {parsed}).")
    return parsed


def parse_optional_seed(value: Any) -> int | None:
    """Validate an optional RNG seed."""
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None
    if isinstance(value, bool):
        raise ValidationError("Seed must be an integer.")
    if isinstance(value, int):
        return value
    if isinstance(value, str) and re.fullmatch(r"-?\d+", value.strip()):
        return int(value.strip())
    raise ValidationError("Seed must be an integer or left blank.")


def validate_scan_direction(direction: Any) -> str:
    """Validate SCAN elevator direction."""
    if not isinstance(direction, str):
        raise ValidationError("SCAN direction must be 'up' or 'down'.")
    normalized = direction.strip().lower()
    if normalized not in {"up", "down"}:
        raise ValidationError("SCAN direction must be 'up' (toward max cylinder) or 'down' (toward 0).")
    return normalized
