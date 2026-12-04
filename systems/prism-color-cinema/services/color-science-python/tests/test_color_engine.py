"""Unit tests for Prism Color Cinema ACES 2.0 mathematical engine."""

from __future__ import annotations

import math
import xml.etree.ElementTree as ET

import pytest

from app.color_engine import (
    ACESCG_TO_RGB,
    CAT_D60_TO_D65,
    CAT_D65_TO_D60,
    MACBETH_PATCHES,
    RGB_TO_ACESCG,
    RGB_TO_XYZ,
    SPECTRAL_LOCUS_XY,
    WHITE_D60_XY,
    WHITE_D60_XYZ,
    WHITE_D65_XY,
    WHITE_D65_XYZ,
    XYZ_TO_RGB,
    aces20_tone_map_rgb,
    aces20_tone_nits,
    apply_cdl_acescg,
    ciede2000,
    compute_cdl_from_grade,
    compute_gamut_coverage,
    delta_e_oklab,
    export_lut,
    mat3_inv,
    mat3_mul,
    mat3_mul_vec,
    oklab_to_oklch,
    oklab_to_xyz_d65,
    pq_eotf_nits,
    pq_oetf_nits,
    run_grade_pipeline,
    srgb_eotf,
    srgb_oetf,
    transform_color,
    xyz_d65_to_cielab,
    xyz_d65_to_oklab,
    xyz_to_xyY,
)
from app.models import (
    ExportLutRequest,
    GamutCoverageRequest,
    GradeParameters,
    GradePipelineRequest,
    RGBTriplet,
    TransformColorRequest,
)


@pytest.mark.parametrize("space", ["sRGB", "DisplayP3", "Rec2020", "ACEScg"])
def test_rgb_to_xyz_and_inverse_identity(space: str) -> None:
    m = RGB_TO_XYZ[space]  # type: ignore[index]
    inv = XYZ_TO_RGB[space]  # type: ignore[index]
    prod = mat3_mul(m, inv)
    for r in range(3):
        for c in range(3):
            expected = 1.0 if r == c else 0.0
            assert prod[r][c] == pytest.approx(expected, abs=1e-10)


@pytest.mark.parametrize(
    ("space", "expected_white"),
    [
        ("sRGB", WHITE_D65_XYZ),
        ("DisplayP3", WHITE_D65_XYZ),
        ("Rec2020", WHITE_D65_XYZ),
        ("ACEScg", WHITE_D60_XYZ),
    ],
)
def test_unit_white_maps_to_reference_white_point(
    space: str, expected_white: tuple[float, float, float]
) -> None:
    xyz = mat3_mul_vec(RGB_TO_XYZ[space], (1.0, 1.0, 1.0))  # type: ignore[index]
    assert xyz[0] == pytest.approx(expected_white[0], abs=1e-9)
    assert xyz[1] == pytest.approx(expected_white[1], abs=1e-9)
    assert xyz[2] == pytest.approx(expected_white[2], abs=1e-9)


def test_bradford_d60_to_d65_maps_white_exact() -> None:
    adapted = mat3_mul_vec(CAT_D60_TO_D65, WHITE_D60_XYZ)
    assert adapted[0] == pytest.approx(WHITE_D65_XYZ[0], abs=1e-10)
    assert adapted[1] == pytest.approx(WHITE_D65_XYZ[1], abs=1e-10)
    assert adapted[2] == pytest.approx(WHITE_D65_XYZ[2], abs=1e-10)


def test_bradford_roundtrip_identity() -> None:
    prod = mat3_mul(CAT_D65_TO_D60, CAT_D60_TO_D65)
    for r in range(3):
        for c in range(3):
            assert prod[r][c] == pytest.approx(1.0 if r == c else 0.0, abs=1e-11)


@pytest.mark.parametrize("space", ["sRGB", "DisplayP3", "Rec2020", "ACEScg"])
def test_acescg_bridge_roundtrip(space: str) -> None:
    sample = (0.37, 0.54, 0.21)
    aces = mat3_mul_vec(RGB_TO_ACESCG[space], sample)  # type: ignore[index]
    back = mat3_mul_vec(ACESCG_TO_RGB[space], aces)  # type: ignore[index]
    assert back == pytest.approx(sample, abs=1e-9)


def test_srgb_primary_known_xyz_values() -> None:
    # IEC 61966-2-1 sRGB Red primary XYZ
    red_xyz = mat3_mul_vec(RGB_TO_XYZ["sRGB"], (1.0, 0.0, 0.0))
    assert red_xyz[0] == pytest.approx(0.412391, abs=1e-4)
    assert red_xyz[1] == pytest.approx(0.212639, abs=1e-4)
    assert red_xyz[2] == pytest.approx(0.019331, abs=1e-4)


def test_acescg_ap1_green_primary_luminance() -> None:
    # AMPAS AP1 luminance coefficients sum to 1.0
    m = RGB_TO_XYZ["ACEScg"]
    assert m[1][0] == pytest.approx(0.2722287, abs=1e-5)
    assert m[1][1] == pytest.approx(0.6740818, abs=1e-5)
    assert m[1][2] == pytest.approx(0.0536895, abs=1e-5)
    assert sum(m[1]) == pytest.approx(1.0, abs=1e-9)


def test_singular_matrix_raises() -> None:
    with pytest.raises(ValueError, match="Singular"):
        mat3_inv(((1.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 1.0)))


@pytest.mark.parametrize("v", [0.0, 0.002, 0.04, 0.18, 0.5, 0.85, 1.0])
def test_srgb_oetf_eotf_roundtrip(v: float) -> None:
    assert srgb_eotf(srgb_oetf(v)) == pytest.approx(v, abs=1e-10)
    assert srgb_oetf(srgb_eotf(v)) == pytest.approx(v, abs=1e-10)


@pytest.mark.parametrize("nits", [0.0, 0.1, 10.0, 100.0, 203.0, 1000.0, 4000.0, 10000.0])
def test_smpte_st2084_pq_roundtrip(nits: float) -> None:
    sig = pq_oetf_nits(nits)
    assert 0.0 <= sig <= 1.0
    recovered = pq_eotf_nits(sig)
    assert recovered == pytest.approx(nits, rel=1e-5, abs=1e-5)


def test_smpte_st2084_known_reference_points() -> None:
    # Reference ST 2084 PQ values: 100 nits ~ 0.5081, 1000 nits ~ 0.7518, 4000 nits ~ 0.9026
    assert pq_oetf_nits(100.0) == pytest.approx(0.508078, abs=1e-3)
    assert pq_oetf_nits(1000.0) == pytest.approx(0.751827, abs=1e-3)
    assert pq_oetf_nits(4000.0) == pytest.approx(0.902572, abs=1e-3)


def test_xyz_to_xyY_white_and_black() -> None:
    x, y, Y = xyz_to_xyY(WHITE_D65_XYZ, WHITE_D65_XY)
    assert (x, y, Y) == pytest.approx((WHITE_D65_XY[0], WHITE_D65_XY[1], 1.0), abs=1e-9)
    bx, by, bY = xyz_to_xyY((0.0, 0.0, 0.0), WHITE_D60_XY)
    assert (bx, by, bY) == (WHITE_D60_XY[0], WHITE_D60_XY[1], 0.0)


def test_oklab_ottosson_published_reference_vectors() -> None:
    # Bjorn Ottosson published test vectors for XYZ -> OKLab:
    # Red (1, 0, 0) in XYZ -> (0.450, 1.236, -0.019); D65 white -> L~1.0, a~0, b~0
    ok_w = xyz_d65_to_oklab(WHITE_D65_XYZ)
    assert ok_w[0] == pytest.approx(1.0, abs=1e-3)
    assert ok_w[1] == pytest.approx(0.0, abs=1e-3)
    assert ok_w[2] == pytest.approx(0.0, abs=1e-3)

    ok_x = xyz_d65_to_oklab((1.0, 0.0, 0.0))
    assert ok_x[0] == pytest.approx(0.450, abs=2e-3)
    assert ok_x[1] == pytest.approx(1.236, abs=2e-3)
    assert ok_x[2] == pytest.approx(-0.019, abs=2e-3)


@pytest.mark.parametrize(
    "xyz",
    [
        (0.0, 0.0, 0.0),
        (0.4124, 0.2126, 0.0193),
        (0.3576, 0.7152, 0.1192),
        (0.1805, 0.0722, 0.9505),
        WHITE_D65_XYZ,
    ],
)
def test_oklab_inverse_roundtrip(xyz: tuple[float, float, float]) -> None:
    lab = xyz_d65_to_oklab(xyz)
    back = oklab_to_xyz_d65(lab)
    assert back == pytest.approx(xyz, abs=1e-7)


def test_oklch_chroma_and_hue_bounds() -> None:
    L, C, h = oklab_to_oklch((0.7, 0.1, -0.1))
    assert L == pytest.approx(0.7)
    assert C == pytest.approx(math.hypot(0.1, -0.1), abs=1e-9)
    assert h == pytest.approx(315.0, abs=1e-6)
    _, C0, h0 = oklab_to_oklch((0.5, 0.0, 0.0))
    assert C0 == 0.0 and h0 == 0.0


def test_cielab_d65_white_and_black() -> None:
    assert xyz_d65_to_cielab(WHITE_D65_XYZ) == pytest.approx((100.0, 0.0, 0.0), abs=1e-6)
    assert xyz_d65_to_cielab((0.0, 0.0, 0.0)) == pytest.approx((0.0, 0.0, 0.0), abs=1e-6)


@pytest.mark.parametrize(
    ("lab1", "lab2", "expected_de00"),
    [
        # Sharma, Wu, Dalal (2005) Table 1 published CIEDE2000 reference pairs
        ((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425),
        ((50.0, 3.1571, -77.2803), (50.0, 0.0, -82.7485), 2.8615),
        ((50.0, 2.8361, -74.0200), (50.0, 0.0, -82.7485), 3.4412),
        ((50.0, -1.3802, -84.2814), (50.0, 0.0, -82.7485), 1.0000),
        ((50.0, 0.0, 0.0), (50.0, 0.0, 0.0), 0.0000),
    ],
)
def test_ciede2000_sharma_reference_pairs(
    lab1: tuple[float, float, float],
    lab2: tuple[float, float, float],
    expected_de00: float,
) -> None:
    assert ciede2000(lab1, lab2) == pytest.approx(expected_de00, abs=1e-3)


def test_ciede2000_symmetry_and_oklab_metric() -> None:
    a = (62.5, 18.2, -24.1)
    b = (58.1, 22.7, -19.4)
    assert ciede2000(a, b) == pytest.approx(ciede2000(b, a), abs=1e-9)
    assert delta_e_oklab((0.6, 0.1, 0.0), (0.6, 0.1, 0.0)) == 0.0
    assert delta_e_oklab((0.6, 0.1, 0.0), (0.7, 0.1, 0.0)) == pytest.approx(10.0, abs=1e-9)


@pytest.mark.parametrize(
    ("target", "expected_mid_nits", "peak_nits"),
    [
        ("SDR_100", 18.0, 100.0),
        ("HDR_PQ_1000", 20.0, 1000.0),
        ("HDR_PQ_4000", 22.0, 4000.0),
    ],
)
def test_aces20_tone_scale_midgray_monotonic_and_peak_bounded(
    target: str, expected_mid_nits: float, peak_nits: float
) -> None:
    assert aces20_tone_nits(0.0, target) == 0.0  # type: ignore[arg-type]
    assert aces20_tone_nits(0.18, target) == pytest.approx(expected_mid_nits, abs=1e-4)  # type: ignore[arg-type]
    prev = -1.0
    for ev in range(-8, 13):
        lin = 0.18 * (2.0 ** ev)
        nits = aces20_tone_nits(lin, target)  # type: ignore[arg-type]
        assert nits > prev
        assert nits < peak_nits
        prev = nits


def test_aces20_hdr_targets_exceed_sdr_in_highlights() -> None:
    sdr = aces20_tone_nits(4.0, "SDR_100")
    hdr1 = aces20_tone_nits(4.0, "HDR_PQ_1000")
    hdr4 = aces20_tone_nits(4.0, "HDR_PQ_4000")
    assert sdr < hdr1 < hdr4


def test_aces20_tone_map_rgb_black_and_bounds() -> None:
    enc0, prev0 = aces20_tone_map_rgb((0.0, 0.0, 0.0), "SDR_100")
    assert enc0 == (0.0, 0.0, 0.0) and prev0 == (0.0, 0.0, 0.0)
    enc_hdr, prev_hdr = aces20_tone_map_rgb((8.0, 4.0, 1.5), "HDR_PQ_4000")
    assert all(0.0 <= c <= 1.0 for c in enc_hdr)
    assert all(0.0 <= c <= 1.0 for c in prev_hdr)


def test_cdl_neutral_identity() -> None:
    slope, offset, power, sat = compute_cdl_from_grade(GradeParameters())
    assert slope == pytest.approx((1.0, 1.0, 1.0), abs=1e-9)
    assert offset == pytest.approx((0.0, 0.0, 0.0), abs=1e-9)
    assert power == pytest.approx((1.0, 1.0, 1.0), abs=1e-9)
    assert sat == pytest.approx(1.0, abs=1e-9)
    sample = (0.31, 0.18, 0.55)
    assert apply_cdl_acescg(sample, slope, offset, power, sat) == pytest.approx(sample, abs=1e-9)


def test_cdl_temperature_warm_and_cool_shifts_rb_balance() -> None:
    warm_slope, _, _, _ = compute_cdl_from_grade(GradeParameters(temperature_k=9000.0))
    cool_slope, _, _, _ = compute_cdl_from_grade(GradeParameters(temperature_k=3600.0))
    assert warm_slope[0] > warm_slope[2]
    assert cool_slope[2] > cool_slope[0]


def test_cdl_zero_saturation_produces_achromatic_output() -> None:
    out = apply_cdl_acescg((0.8, 0.2, 0.05), (1.0, 1.0, 1.0), (0.0, 0.0, 0.0), (1.0, 1.0, 1.0), 0.0)
    assert out[0] == pytest.approx(out[1], abs=1e-9)
    assert out[1] == pytest.approx(out[2], abs=1e-9)


def test_gamut_hierarchy_areas_and_oklab_volumes() -> None:
    res = compute_gamut_coverage(GamutCoverageRequest())
    by_space = {s.space: s for s in res.spaces}
    assert (
        by_space["sRGB"].cie_xy_area
        < by_space["DisplayP3"].cie_xy_area
        < by_space["Rec2020"].cie_xy_area
        < by_space["ACEScg"].cie_xy_area
    )
    assert (
        by_space["sRGB"].oklab_volume_milli
        < by_space["DisplayP3"].oklab_volume_milli
        < by_space["Rec2020"].oklab_volume_milli
        < by_space["ACEScg"].oklab_volume_milli
    )
    assert len(res.spectral_locus_xy) == len(SPECTRAL_LOCUS_XY) == 33


def test_macbeth_colorchecker_has_24_patches_and_pipeline_lattice() -> None:
    assert len(MACBETH_PATCHES) == 24
    res = run_grade_pipeline(GradePipelineRequest(include_lattice=True, lattice_grid=9))
    assert len(res.patches) == 24
    assert len(res.tone_curve) == 34
    assert len(res.parade_scopes) == 48
    assert len(res.lattice) == 9 ** 3 == 729
    assert res.max_delta_e_2000 >= res.p95_delta_e_2000 >= res.mean_delta_e_2000 >= 0.0


def test_extreme_grade_increases_delta_e_over_neutral() -> None:
    base = run_grade_pipeline(GradePipelineRequest(include_lattice=False))
    pushed = run_grade_pipeline(
        GradePipelineRequest(
            grade=GradeParameters(
                exposure_ev=1.5,
                temperature_k=8500.0,
                saturation=1.8,
                contrast=1.45,
            ),
            include_lattice=False,
        )
    )
    assert pushed.mean_delta_e_2000 > base.mean_delta_e_2000


def test_export_33_cube_lut_exact_iridas_spec_and_red_fastest_order() -> None:
    res = export_lut(ExportLutRequest(title="Cinema_Test_33", lut_size=33, include_full_cube=True))
    assert res.lut_size == 33
    assert res.entry_count == 35937
    assert res.cube_content is not None
    lines = res.cube_content.strip().splitlines()
    assert lines[1] == 'TITLE "Cinema_Test_33"'
    assert "LUT_3D_SIZE 33" in lines
    assert "DOMAIN_MIN 0.000000 0.000000 0.000000" in lines
    assert "DOMAIN_MAX 1.000000 1.000000 1.000000" in lines

    data_lines = [
        ln for ln in lines if ln and not ln.startswith("#") and not ln.startswith(("TITLE", "LUT_", "DOMAIN_"))
    ]
    assert len(data_lines) == 35937

    # Check Red-fastest ordering: index 0 is (0,0,0), index 32 is pure Red (1,0,0)
    r0, g0, b0 = (float(x) for x in data_lines[0].split())
    r32, g32, b32 = (float(x) for x in data_lines[32].split())
    assert (r0, g0, b0) == pytest.approx((0.0, 0.0, 0.0), abs=1e-5)
    assert r32 > g32 and r32 > b32

    # Index 32*33 = 1056 is pure Green (0,1,0)
    r_g, g_g, b_g = (float(x) for x in data_lines[32 * 33].split())
    assert g_g > r_g and g_g > b_g

    # Last entry is (1,1,1) white
    rw, gw, bw = (float(x) for x in data_lines[-1].split())
    assert rw > 0.7 and gw > 0.7 and bw > 0.7


def test_export_asc_cdl_xml_valid_and_escaped() -> None:
    res = export_lut(
        ExportLutRequest(
            title='Scene <A> & "Hero"',
            lut_size=17,
            include_full_cube=False,
        )
    )
    assert res.cube_content is None
    assert res.entry_count == 17 ** 3 == 4913
    root = ET.fromstring(res.asc_cdl_xml)
    assert root.tag.endswith("ColorDecisionList")
    ns = {"cdl": "urn:ASC:CDL:v1.01"}
    slope_el = root.find(".//cdl:Slope", ns)
    sat_el = root.find(".//cdl:Saturation", ns)
    assert slope_el is not None and len((slope_el.text or "").split()) == 3
    assert sat_el is not None and float(sat_el.text or "0") == pytest.approx(1.0)


def test_transform_color_out_of_gamut_acescg_neon() -> None:
    # Saturated ACEScg green outside sRGB gamut
    res = transform_color(
        TransformColorRequest(
            rgb=RGBTriplet(r=0.0, g=0.95, b=0.0),
            source_space="ACEScg",
            target_space="sRGB",
            input_is_linear=True,
        )
    )
    assert res.bradford_adapted is True
    assert res.target_in_gamut is False
    assert res.target_linear_rgb[0] < 0.0
