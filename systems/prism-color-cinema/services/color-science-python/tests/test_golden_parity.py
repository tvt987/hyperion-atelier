"""Shared tests/golden_vectors.json parity & new ACEScct / Trilinear LUT FastAPI tests."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.color_engine import (
    ACESCG_TO_RGB,
    AP0_TO_AP1,
    AP0_TO_RGB,
    AP1_TO_AP0,
    CAT_D60_TO_D65,
    CAT_D65_TO_D60,
    RGB_TO_ACESCG,
    RGB_TO_AP0,
    aces20_tone_nits,
    acescct_decode,
    acescct_encode,
    apply_cdl_acescg,
    ciede2000,
    compute_cdl_from_grade,
    compute_gamut_coverage,
    export_lut,
    mat3_mul,
    mat3_mul_vec,
    parse_cube_lut,
    pq_oetf_nits,
    run_grade_pipeline,
    trilinear_lut_eval,
)
from app.main import app
from app.models import (
    ExportLutRequest,
    GamutCoverageRequest,
    GradeParameters,
    GradePipelineRequest,
)

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))

client = TestClient(app)

PRESET_GRADES: dict[str, GradeParameters] = {
    "aces-neutral": GradeParameters(),
    "kodak-2383": GradeParameters(
        exposure_ev=0.05,
        temperature_k=6150.0,
        tint=-0.08,
        lift=(-0.03, 0.0, 0.02),
        gamma=(1.06, 1.01, 0.93),
        gain=(1.08, 1.03, 0.91),
        saturation=1.18,
        contrast=1.24,
        working_space="ACEScg",
        target_display="SDR_100",
    ),
    "teal-amber": GradeParameters(
        exposure_ev=0.15,
        temperature_k=7400.0,
        tint=-0.04,
        lift=(-0.04, 0.01, 0.05),
        gamma=(1.04, 1.0, 0.94),
        gain=(1.14, 1.02, 0.86),
        saturation=1.24,
        contrast=1.14,
        working_space="ACEScg",
        target_display="SDR_100",
    ),
    "bleach-bypass": GradeParameters(
        exposure_ev=-0.15,
        temperature_k=5600.0,
        tint=0.04,
        lift=(-0.05, -0.04, -0.02),
        gamma=(0.95, 0.96, 1.0),
        gain=(1.16, 1.14, 1.12),
        saturation=0.42,
        contrast=1.46,
        working_space="ACEScg",
        target_display="SDR_100",
    ),
    "hdr-dolby-4000": GradeParameters(
        exposure_ev=0.35,
        temperature_k=6850.0,
        tint=-0.02,
        lift=(-0.01, 0.0, 0.01),
        gamma=(1.03, 1.01, 0.98),
        gain=(1.12, 1.06, 0.98),
        saturation=1.28,
        contrast=1.12,
        working_space="Rec2020",
        target_display="HDR_PQ_4000",
    ),
}


@pytest.mark.parametrize("case", GOLDEN["acescct"], ids=lambda c: f"lin={c['linear']}")
def test_golden_acescct_roundtrip(case: dict[str, float]) -> None:
    enc = acescct_encode(case["linear"])
    assert enc == pytest.approx(case["encoded"], abs=1e-10)
    dec = acescct_decode(enc)
    assert dec == pytest.approx(case["decoded"], abs=1e-10)
    assert abs(dec - case["linear"]) < 1e-10


def test_acescct_decode_half_float_clamp() -> None:
    assert acescct_decode(2.5) == 65504.0


def test_golden_ap0_ap1_and_display_matrices() -> None:
    mats = GOLDEN["matrices"]
    checks = [
        (AP0_TO_AP1, mats["AP0_TO_AP1"]),
        (AP1_TO_AP0, mats["AP1_TO_AP0"]),
        (CAT_D60_TO_D65, mats["CAT_D60_TO_D65"]),
        (CAT_D65_TO_D60, mats["CAT_D65_TO_D60"]),
        (AP0_TO_RGB["sRGB"], mats["AP0_TO_sRGB"]),
        (AP0_TO_RGB["DisplayP3"], mats["AP0_TO_DisplayP3"]),
        (AP0_TO_RGB["Rec2020"], mats["AP0_TO_Rec2020"]),
        (RGB_TO_ACESCG["sRGB"], mats["sRGB_TO_ACEScg"]),
        (RGB_TO_ACESCG["DisplayP3"], mats["DisplayP3_TO_ACEScg"]),
        (RGB_TO_ACESCG["Rec2020"], mats["Rec2020_TO_ACEScg"]),
    ]
    for actual, expected in checks:
        for r in range(3):
            for c in range(3):
                assert actual[r][c] == pytest.approx(expected[r][c], abs=1e-9)

    prod = mat3_mul(AP1_TO_AP0, AP0_TO_AP1)
    for r in range(3):
        for c in range(3):
            assert prod[r][c] == pytest.approx(1.0 if r == c else 0.0, abs=1e-10)


def test_ap0_display_gray_neutrality_and_projections() -> None:
    ones = (1.0, 1.0, 1.0)
    for m in (
        AP0_TO_AP1,
        AP1_TO_AP0,
        AP0_TO_RGB["sRGB"],
        AP0_TO_RGB["DisplayP3"],
        AP0_TO_RGB["Rec2020"],
        RGB_TO_AP0["sRGB"],
        RGB_TO_AP0["DisplayP3"],
        RGB_TO_AP0["Rec2020"],
    ):
        assert mat3_mul_vec(m, ones) == pytest.approx((1.0, 1.0, 1.0), abs=1e-9)

    v = tuple(GOLDEN["matrices"]["testVectorLinear"])
    assert mat3_mul_vec(AP0_TO_AP1, v) == pytest.approx(GOLDEN["matrices"]["testVectorAP0toAP1"], abs=1e-8)
    assert mat3_mul_vec(ACESCG_TO_RGB["Rec2020"], v) == pytest.approx(
        GOLDEN["matrices"]["testVectorAP1toRec2020"], abs=1e-8
    )
    assert mat3_mul_vec(AP0_TO_RGB["DisplayP3"], v) == pytest.approx(
        GOLDEN["matrices"]["testVectorAP0toP3"], abs=1e-8
    )


def test_golden_oklab_volume_ordering() -> None:
    cov = compute_gamut_coverage(GamutCoverageRequest())
    by_space = {s.space: s for s in cov.spaces}
    assert (
        by_space["sRGB"].oklab_volume_milli
        < by_space["DisplayP3"].oklab_volume_milli
        < by_space["Rec2020"].oklab_volume_milli
        < by_space["ACEScg"].oklab_volume_milli
    )
    for sp, exp in GOLDEN["oklabVolumes"].items():
        assert by_space[sp].oklab_volume_milli == pytest.approx(exp["oklabVolumeMilli"], abs=1e-2)
        assert by_space[sp].cie_1931_coverage_pct == pytest.approx(exp["cie1931CoveragePct"], abs=1e-2)


@pytest.mark.parametrize("pair", GOLDEN["ciede2000Sharma"])
def test_golden_ciede2000_sharma(pair: dict[str, object]) -> None:
    lab1 = tuple(pair["lab1"])  # type: ignore[arg-type]
    lab2 = tuple(pair["lab2"])  # type: ignore[arg-type]
    assert abs(ciede2000(lab1, lab2) - float(pair["deltaE2000"])) < 1e-6  # type: ignore[arg-type]


@pytest.mark.parametrize("preset_id", list(GOLDEN["ascCdl"].keys()))
def test_golden_asc_cdl_presets(preset_id: str) -> None:
    exp = GOLDEN["ascCdl"][preset_id]
    slope, offset, power, sat = compute_cdl_from_grade(PRESET_GRADES[preset_id])
    assert slope == pytest.approx(tuple(exp["slope"]), abs=1e-6)
    assert offset == pytest.approx(tuple(exp["offset"]), abs=1e-6)
    assert power == pytest.approx(tuple(exp["power"]), abs=1e-6)
    assert sat == pytest.approx(exp["saturation"], abs=1e-6)
    assert apply_cdl_acescg((0.18, 0.18, 0.18), slope, offset, power, sat) == pytest.approx(
        tuple(exp["gradedMidGray"]), abs=1e-6
    )
    assert apply_cdl_acescg((0.42, 0.27, 0.19), slope, offset, power, sat) == pytest.approx(
        tuple(exp["gradedSkin"]), abs=1e-6
    )


@pytest.mark.parametrize("preset_id", ["kodak-2383", "teal-amber"])
def test_golden_colorchecker_24_patches(preset_id: str) -> None:
    exp = GOLDEN["colorchecker24"][preset_id]
    res = run_grade_pipeline(GradePipelineRequest(grade=PRESET_GRADES[preset_id], include_lattice=False))
    assert res.mean_delta_e_2000 == pytest.approx(exp["meanDeltaE2000"], abs=1e-4)
    assert res.max_delta_e_2000 == pytest.approx(exp["maxDeltaE2000"], abs=1e-4)
    assert res.p95_delta_e_2000 == pytest.approx(exp["p95DeltaE2000"], abs=1e-4)
    for idx, p in enumerate(res.patches):
        assert abs(p.delta_e_2000 - exp["patches"][idx]["deltaE2000"]) < 1e-4
        assert p.graded_srgb == pytest.approx(tuple(exp["patches"][idx]["gradedSrgb"]), abs=1e-4)


def test_golden_cube_lut_sha256_and_trilinear_parity() -> None:
    lut_n = export_lut(ExportLutRequest(title="Parity_17", lut_size=17, grade=PRESET_GRADES["aces-neutral"]))
    lut_k = export_lut(ExportLutRequest(title="Kodak2383_17", lut_size=17, grade=PRESET_GRADES["kodak-2383"]))
    assert lut_n.sha256 == GOLDEN["lutTrilinear"]["neutral17Sha256"]
    assert lut_k.sha256 == GOLDEN["lutTrilinear"]["kodak17Sha256"]
    assert lut_n.cube_content is not None and lut_k.cube_content is not None

    sz_n, tbl_n = parse_cube_lut(lut_n.cube_content)
    sz_k, tbl_k = parse_cube_lut(lut_k.cube_content)
    for item in GOLDEN["lutTrilinear"]["neutralSamples"]:
        out = trilinear_lut_eval(tbl_n, sz_n, tuple(item["input"]))
        assert out == pytest.approx(tuple(item["output"]), abs=1e-6)
    for item in GOLDEN["lutTrilinear"]["kodakSamples"]:
        out = trilinear_lut_eval(tbl_k, sz_k, tuple(item["input"]))
        assert out == pytest.approx(tuple(item["output"]), abs=1e-6)


@pytest.mark.parametrize("row", GOLDEN["aces20ToneScale"], ids=lambda r: f"ev={r['ev']}")
def test_golden_aces20_tone_scale(row: dict[str, float]) -> None:
    lin = row["sceneLinear"]
    assert aces20_tone_nits(lin, "SDR_100") == pytest.approx(row["sdr100Nits"], abs=1e-4)
    assert aces20_tone_nits(lin, "HDR_PQ_1000") == pytest.approx(row["hdr1000Nits"], abs=1e-4)
    assert aces20_tone_nits(lin, "HDR_PQ_4000") == pytest.approx(row["hdr4000Nits"], abs=1e-4)
    assert pq_oetf_nits(aces20_tone_nits(lin, "HDR_PQ_1000")) == pytest.approx(row["hdr1000Pq"], abs=1e-5)


def test_api_acescct_encode_and_decode_roundtrip() -> None:
    enc_resp = client.post(
        "/api/v1/acescct",
        json={"rgb": {"r": 0.18, "g": 0.42, "b": 0.005}, "direction": "encode"},
    )
    assert enc_resp.status_code == 200
    enc_body = enc_resp.json()
    cct = enc_body["output_rgb"]
    assert cct[0] == pytest.approx(acescct_encode(0.18), abs=1e-6)

    dec_resp = client.post(
        "/api/v1/acescct",
        json={"rgb": {"r": cct[0], "g": cct[1], "b": cct[2]}, "direction": "decode"},
    )
    assert dec_resp.status_code == 200
    dec_body = dec_resp.json()
    assert dec_body["output_rgb"] == pytest.approx([0.18, 0.42, 0.005], abs=1e-6)


def test_api_lut_eval_trilinear_endpoint() -> None:
    resp = client.post(
        "/api/v1/lut-eval",
        json={
            "lut_size": 17,
            "samples": [
                {"r": 0.18, "g": 0.18, "b": 0.18},
                {"r": 0.73, "g": 0.41, "b": 0.22},
                {"r": 0.15, "g": 0.68, "b": 0.84},
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["lut_size"] == 17
    assert body["entry_count"] == 4913
    assert len(body["results"]) == 3
    assert body["max_error_across_samples"] < 0.02


def test_parse_cube_lut_rejects_corrupt_payload() -> None:
    with pytest.raises(ValueError, match="Invalid .cube"):
        parse_cube_lut("LUT_3D_SIZE 17\n0.0 0.0 0.0\n")
