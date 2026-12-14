"""Flask web application and REST API for the OS Simulator."""

from __future__ import annotations

from typing import Any

from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import BadRequest

from simulator.disk_scheduling import compare_disk_algorithms
from simulator.input_generator import generate_disk_queue, generate_page_reference
from simulator.page_replacement import compare_page_algorithms
from simulator.validators import (
    ValidationError,
    parse_int_param,
    parse_integer_sequence,
    parse_optional_seed,
    validate_scan_direction,
)

app = Flask(__name__)

PRESETS: dict[str, Any] = {
    "page_replacement": {
        "textbook": {
            "label": "Textbook Example (FIFO=15, LRU=12, OPT=9)",
            "reference_string": "7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1",
            "num_frames": 3,
        },
        "belady": {
            "label": "Belady's Anomaly (1 2 3 4 1 2 5 1 2 3 4 5)",
            "reference_string": "1 2 3 4 1 2 5 1 2 3 4 5",
            "num_frames": 4,
        },
    },
    "disk_scheduling": {
        "textbook": {
            "label": "Textbook Example (FCFS=640, SSTF=236, SCAN=331)",
            "request_queue": "98 183 37 122 14 124 65 67",
            "initial_head": 53,
            "max_cylinder": 199,
            "direction": "up",
        }
    },
}


def _get_json_body() -> dict[str, Any]:
    """Safely extract a JSON object from the current Flask request."""
    try:
        payload = request.get_json(force=False, silent=False)
    except BadRequest as exc:
        raise ValidationError("Malformed JSON request body.") from exc

    if not isinstance(payload, dict):
        raise ValidationError("Request body must be a JSON object.")
    return payload


@app.route("/")
def index():
    """Serve the single-page simulator dashboard."""
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def health():
    """Health check endpoint."""
    return jsonify({"status": "ok"})


@app.route("/api/presets", methods=["GET"])
def get_presets():
    """Return built-in textbook and anomaly presets."""
    return jsonify(PRESETS)


@app.route("/api/page-replacement/simulate", methods=["POST"])
def api_simulate_page_replacement():
    """Run FIFO, LRU, and Optimal page replacement simulations."""
    try:
        data = _get_json_body()
        reference_string = parse_integer_sequence(
            data.get("reference_string"),
            "Reference string",
            min_val=0,
            max_val=999,
            max_length=200,
        )
        num_frames = parse_int_param(
            data.get("num_frames", 3),
            "Number of frames",
            min_val=1,
            max_val=12,
        )
        result = compare_page_algorithms(reference_string, num_frames)
        return jsonify(result)
    except (ValidationError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/page-replacement/generate", methods=["POST"])
def api_generate_page_reference():
    """Generate a random page reference string with locality control."""
    try:
        data = _get_json_body()
        seed = parse_optional_seed(data.get("seed"))
        length = parse_int_param(data.get("length", 20), "Reference length", min_val=1, max_val=200)
        page_range = parse_int_param(data.get("page_range", 10), "Page range", min_val=1, max_val=50)
        locality = parse_int_param(data.get("locality", 70), "Locality percentage", min_val=0, max_val=100)

        generated = generate_page_reference(
            length=length,
            page_range=page_range,
            locality=locality,
            seed=seed,
        )
        return jsonify(generated)
    except (ValidationError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/disk-scheduling/simulate", methods=["POST"])
def api_simulate_disk_scheduling():
    """Run FCFS, SSTF, and SCAN disk scheduling simulations."""
    try:
        data = _get_json_body()
        max_cylinder = parse_int_param(
            data.get("max_cylinder", 199),
            "Maximum cylinder",
            min_val=10,
            max_val=9999,
        )
        initial_head = parse_int_param(
            data.get("initial_head", 53),
            "Initial head position",
            min_val=0,
            max_val=max_cylinder,
        )
        request_queue = parse_integer_sequence(
            data.get("request_queue"),
            "Disk request queue",
            min_val=0,
            max_val=max_cylinder,
            max_length=100,
        )
        direction = validate_scan_direction(data.get("direction", "up"))

        result = compare_disk_algorithms(
            request_queue=request_queue,
            initial_head=initial_head,
            max_cylinder=max_cylinder,
            direction=direction,
        )
        return jsonify(result)
    except (ValidationError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/disk-scheduling/generate", methods=["POST"])
def api_generate_disk_queue():
    """Generate a random disk I/O cylinder request queue."""
    try:
        data = _get_json_body()
        seed = parse_optional_seed(data.get("seed"))
        max_cylinder = parse_int_param(
            data.get("max_cylinder", 199),
            "Maximum cylinder",
            min_val=10,
            max_val=9999,
        )
        length = parse_int_param(data.get("length", 10), "Queue length", min_val=1, max_val=100)

        raw_head = data.get("initial_head")
        initial_head: int | None = None
        if raw_head is not None and str(raw_head).strip() != "":
            initial_head = parse_int_param(
                raw_head,
                "Initial head position",
                min_val=0,
                max_val=max_cylinder,
            )

        generated = generate_disk_queue(
            length=length,
            max_cylinder=max_cylinder,
            seed=seed,
            initial_head=initial_head,
        )
        return jsonify(generated)
    except (ValidationError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.errorhandler(404)
def not_found(error):
    """Return JSON 404 for API endpoints."""
    if request.path.startswith("/api/"):
        return jsonify({"error": "API endpoint not found."}), 404
    return render_template("index.html"), 404


@app.errorhandler(405)
def method_not_allowed(error):
    """Return JSON 405 for API endpoints."""
    if request.path.startswith("/api/"):
        return jsonify({"error": "HTTP method not allowed for this endpoint."}), 405
    return "Method Not Allowed", 405


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
