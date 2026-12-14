"""Integration tests for Flask routes, API contracts, and input validation."""

import pytest

from app import app


@pytest.fixture()
def client():
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def test_index_and_health(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert b"Operating System Simulator" in resp.data

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.get_json() == {"status": "ok"}

    presets = client.get("/api/presets")
    assert presets.status_code == 200
    assert "page_replacement" in presets.get_json()


def test_page_simulation_api_textbook(client):
    resp = client.post(
        "/api/page-replacement/simulate",
        json={
            "reference_string": "7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1",
            "num_frames": 3,
        },
    )
    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload["results"]["FIFO"]["total_faults"] == 15
    assert payload["results"]["LRU"]["total_faults"] == 12
    assert payload["results"]["Optimal"]["total_faults"] == 9


def test_disk_simulation_api_textbook(client):
    resp = client.post(
        "/api/disk-scheduling/simulate",
        json={
            "request_queue": "98, 183, 37, 122, 14, 124, 65, 67",
            "initial_head": 53,
            "max_cylinder": 199,
            "direction": "up",
        },
    )
    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload["results"]["FCFS"]["total_seek_distance"] == 640
    assert payload["results"]["SSTF"]["total_seek_distance"] == 236
    assert payload["results"]["SCAN"]["total_seek_distance"] == 331


def test_generator_endpoints(client):
    page_gen = client.post(
        "/api/page-replacement/generate",
        json={"seed": 12, "length": 15, "page_range": 8, "locality": 60},
    )
    assert page_gen.status_code == 200
    assert len(page_gen.get_json()["reference_string"]) == 15

    disk_gen = client.post(
        "/api/disk-scheduling/generate",
        json={"seed": 12, "length": 8, "max_cylinder": 199, "initial_head": 50},
    )
    assert disk_gen.status_code == 200
    disk_data = disk_gen.get_json()
    assert len(disk_data["request_queue"]) == 8
    assert disk_data["initial_head"] == 50


def test_validation_error_responses(client):
    # Empty reference string
    r1 = client.post(
        "/api/page-replacement/simulate",
        json={"reference_string": "   ", "num_frames": 3},
    )
    assert r1.status_code == 400
    assert "error" in r1.get_json()

    # Non-integer token
    r2 = client.post(
        "/api/page-replacement/simulate",
        json={"reference_string": "1 2 abc 3", "num_frames": 3},
    )
    assert r2.status_code == 400

    # Disk request exceeding max cylinder
    r3 = client.post(
        "/api/disk-scheduling/simulate",
        json={"request_queue": "50 250", "initial_head": 40, "max_cylinder": 199, "direction": "up"},
    )
    assert r3.status_code == 400

    # Head exceeding max cylinder
    r4 = client.post(
        "/api/disk-scheduling/simulate",
        json={"request_queue": "50 100", "initial_head": 205, "max_cylinder": 199, "direction": "up"},
    )
    assert r4.status_code == 400

    # Malformed JSON
    r5 = client.post(
        "/api/disk-scheduling/simulate",
        data="{bad json",
        content_type="application/json",
    )
    assert r5.status_code == 400

    # Unknown API endpoint
    r6 = client.get("/api/unknown")
    assert r6.status_code == 404
