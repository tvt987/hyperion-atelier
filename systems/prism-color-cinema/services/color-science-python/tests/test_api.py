"""FastAPI TestClient integration tests for all 5 Prism Color Cinema REST endpoints."""

from __future__ import annotations

import xml.etree.ElementTree as ET

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "prism-color-cinema"
    assert body["version"] == "3.0.0"
    assert body["colorchecker_patches"] == 24
    assert body["supported_spaces"] == ["sRGB", "DisplayP3", "Rec2020", "ACEScg"]
    assert body["supported_targets"] == ["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"]


def test_cors_header_allowed_origin() -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://tvt987.github.io",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "https://tvt987.github.io"


@pytest.mark.parametrize(
    ("src", "dst", "expected_bradford"),
    [
        ("sRGB", "ACEScg", True),
        ("ACEScg", "Rec2020", True),
        ("sRGB", "DisplayP3", False),
        ("DisplayP3", "Rec2020", False),
        ("ACEScg", "ACEScg", False),
    ],
)
def test_transform_color_endpoint_spaces(
    src: str, dst: str, expected_bradford: bool
) -> None:
    resp = client.post(
        "/api/v1/transform-color",
        json={
            "rgb": {"r": 0.5, "g": 0.4, "b": 0.3},
            "source_space": src,
            "target_space": dst,
            "input_is_linear": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["bradford_adapted"] is expected_bradford
    assert len(body["projections"]) == 4
    assert len(body["xyz_d65"]) == 3
    assert len(body["oklab"]) == 3
    assert len(body["oklch"]) == 3
    assert 0.0 <= body["oklch"][2] < 360.0


def test_transform_color_d65_white_parity() -> None:
    resp = client.post(
        "/api/v1/transform-color",
        json={
            "rgb": {"r": 1.0, "g": 1.0, "b": 1.0},
            "source_space": "sRGB",
            "target_space": "ACEScg",
            "input_is_linear": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["target_linear_rgb"] == pytest.approx([1.0, 1.0, 1.0], abs=1e-4)
    assert body["cie_xyY"][0] == pytest.approx(0.3127, abs=1e-4)
    assert body["cie_xyY"][1] == pytest.approx(0.3290, abs=1e-4)


def test_transform_color_invalid_space_returns_422() -> None:
    resp = client.post(
        "/api/v1/transform-color",
        json={
            "rgb": {"r": 0.5, "g": 0.5, "b": 0.5},
            "source_space": "ProPhotoRGB",
            "target_space": "sRGB",
        },
    )
    assert resp.status_code == 422


def test_transform_color_out_of_range_rgb_returns_422() -> None:
    resp = client.post(
        "/api/v1/transform-color",
        json={"rgb": {"r": 999.0, "g": 0.5, "b": 0.5}},
    )
    assert resp.status_code == 422


def test_gamut_coverage_endpoint_default_four_spaces() -> None:
    resp = client.post("/api/v1/gamut-coverage", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["spaces"]) == 4
    assert len(body["pairwise_overlaps"]) == 12
    assert len(body["spectral_locus_xy"]) == 33
    # ACEScg covers > 99% of sRGB
    aces_to_srgb = next(
        o for o in body["pairwise_overlaps"] if o["source"] == "ACEScg" and o["target"] == "sRGB"
    )
    assert aces_to_srgb["coverage_of_target_pct"] >= 99.0


def test_gamut_coverage_subset_spaces() -> None:
    resp = client.post(
        "/api/v1/gamut-coverage",
        json={"spaces": ["sRGB", "DisplayP3"], "oklab_samples_per_axis": 7},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["spaces"]) == 2
    assert len(body["pairwise_overlaps"]) == 2


def test_gamut_coverage_empty_spaces_returns_422() -> None:
    resp = client.post("/api/v1/gamut-coverage", json={"spaces": []})
    assert resp.status_code == 422


@pytest.mark.parametrize("target_display", ["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"])
def test_grade_pipeline_all_display_targets(target_display: str) -> None:
    resp = client.post(
        "/api/v1/grade-pipeline",
        json={
            "grade": {
                "exposure_ev": 0.25,
                "temperature_k": 5800,
                "tint": -0.05,
                "lift": [-0.02, 0.0, 0.03],
                "gamma": [1.02, 1.0, 0.96],
                "gain": [1.08, 1.0, 0.92],
                "saturation": 1.15,
                "contrast": 1.08,
                "working_space": "ACEScg",
                "target_display": target_display,
            },
            "include_lattice": True,
            "lattice_grid": 5,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["patches"]) == 24
    assert len(body["tone_curve"]) == 34
    assert len(body["parade_scopes"]) == 48
    assert len(body["lattice"]) == 125
    assert body["mean_delta_e_2000"] >= 0.0
    assert 0.0 <= body["highlight_clip_pct"] <= 100.0


def test_grade_pipeline_without_lattice() -> None:
    resp = client.post(
        "/api/v1/grade-pipeline",
        json={"include_lattice": False},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["lattice"] == []
    assert len(body["patches"]) == 24


def test_grade_pipeline_invalid_exposure_returns_422() -> None:
    resp = client.post(
        "/api/v1/grade-pipeline",
        json={"grade": {"exposure_ev": 12.0}},
    )
    assert resp.status_code == 422


def test_export_lut_33_endpoint_full_payload() -> None:
    resp = client.post(
        "/api/v1/export-lut",
        json={
            "title": "Dune_ACES20_HDR1000",
            "lut_size": 33,
            "grade": {
                "exposure_ev": 0.1,
                "temperature_k": 7200,
                "saturation": 1.12,
                "target_display": "HDR_PQ_1000",
            },
            "include_full_cube": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["entry_count"] == 35937
    assert body["lut_size"] == 33
    assert len(body["sha256"]) == 64
    assert body["cube_content"] is not None
    assert "LUT_3D_SIZE 33" in body["cube_content"]
    root = ET.fromstring(body["asc_cdl_xml"])
    assert root.tag.endswith("ColorDecisionList")


def test_export_lut_17_preview_mode() -> None:
    resp = client.post(
        "/api/v1/export-lut",
        json={
            "title": "Quick_Preview_17",
            "lut_size": 17,
            "include_full_cube": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["entry_count"] == 4913
    assert body["cube_content"] is None
    assert "LUT_3D_SIZE 17" in body["cube_preview"]


def test_export_lut_invalid_size_returns_422() -> None:
    resp = client.post("/api/v1/export-lut", json={"lut_size": 64})
    assert resp.status_code == 422


def test_export_lut_deterministic_sha256() -> None:
    payload = {"title": "Deterministic_LUT", "lut_size": 17, "include_full_cube": False}
    r1 = client.post("/api/v1/export-lut", json=payload).json()
    r2 = client.post("/api/v1/export-lut", json=payload).json()
    assert r1["sha256"] == r2["sha256"]
    assert r1["asc_cdl_xml"] == r2["asc_cdl_xml"]
