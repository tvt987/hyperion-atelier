"""
ACES 2.0 Cinema Color Science Engine (Pure Standard-Library IEEE-754 Math).

Implements:
- Exact 3x3 primary matrices for sRGB/Rec.709, Display P3, Rec.2020, and ACEScg (AP1)
- Bradford D60 <-> D65 Chromatic Adaptation Transform
- CIE XYZ <-> CIE xyY, Bjorn Ottosson OKLab / OKLCh, and CIE L*a*b* (D65)
- ISO/CIE CIEDE2000 (DeltaE 2000) perceptual color difference
- 24 MacBeth ColorChecker Classic reference patches (BabelColor / X-Rite D65)
- ACES 2.0 monotonic Michaelis-Menten + shadow-toe filmic tone scale (SDR 100 / HDR PQ 1000 / HDR PQ 4000)
- SMPTE ST 2084 PQ OETF/EOTF & sRGB OETF/EOTF
- Lift/Gamma/Gain + ASC-CDL (SOP + Saturation) + Kelvin/Tint grading pipeline
- Deformable 9x9x9 LUT lattice, RGB Parade / Waveform scopes, and valid Iridas 33x33x33 .cube + ASC-CDL XML export
"""

from __future__ import annotations

import hashlib
import math
from typing import Final

from app.models import (
    AcescctRequest,
    AcescctResponse,
    ColorSpaceId,
    ExportLutRequest,
    ExportLutResponse,
    GamutCoverageRequest,
    GamutCoverageResponse,
    GamutSpaceMetrics,
    GradeParameters,
    GradePipelineRequest,
    GradePipelineResponse,
    LatticeVertex,
    LutEvalRequest,
    LutEvalResponse,
    LutEvalSampleResult,
    PairwiseOverlap,
    PatchDeltaEResult,
    ScopeColumn,
    SpaceProjection,
    TargetDisplayId,
    ToneCurveSample,
    TransformColorRequest,
    TransformColorResponse,
)

Vec3 = tuple[float, float, float]
Mat3 = tuple[Vec3, Vec3, Vec3]

# ---------------------------------------------------------------------------
# White points (CIE 1931 2-deg)
# ---------------------------------------------------------------------------
WHITE_D65_XY: Final[tuple[float, float]] = (0.3127, 0.3290)
WHITE_D60_XY: Final[tuple[float, float]] = (0.32168, 0.33767)


def xy_to_white_xyz(xy: tuple[float, float]) -> Vec3:
    x, y = xy
    return (x / y, 1.0, (1.0 - x - y) / y)


WHITE_D65_XYZ: Final[Vec3] = xy_to_white_xyz(WHITE_D65_XY)
WHITE_D60_XYZ: Final[Vec3] = xy_to_white_xyz(WHITE_D60_XY)

# ---------------------------------------------------------------------------
# Matrix 3x3 helpers
# ---------------------------------------------------------------------------


def mat3_mul_vec(m: Mat3, v: Vec3) -> Vec3:
    return (
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    )


def mat3_mul(a: Mat3, b: Mat3) -> Mat3:
    return (
        (
            a[0][0] * b[0][0] + a[0][1] * b[1][0] + a[0][2] * b[2][0],
            a[0][0] * b[0][1] + a[0][1] * b[1][1] + a[0][2] * b[2][1],
            a[0][0] * b[0][2] + a[0][1] * b[1][2] + a[0][2] * b[2][2],
        ),
        (
            a[1][0] * b[0][0] + a[1][1] * b[1][0] + a[1][2] * b[2][0],
            a[1][0] * b[0][1] + a[1][1] * b[1][1] + a[1][2] * b[2][1],
            a[1][0] * b[0][2] + a[1][1] * b[1][2] + a[1][2] * b[2][2],
        ),
        (
            a[2][0] * b[0][0] + a[2][1] * b[1][0] + a[2][2] * b[2][0],
            a[2][0] * b[0][1] + a[2][1] * b[1][1] + a[2][2] * b[2][1],
            a[2][0] * b[0][2] + a[2][1] * b[1][2] + a[2][2] * b[2][2],
        ),
    )


def mat3_inv(m: Mat3) -> Mat3:
    a, b, c = m[0]
    d, e, f = m[1]
    g, h, i = m[2]
    c00 = e * i - f * h
    c01 = -(d * i - f * g)
    c02 = d * h - e * g
    c10 = -(b * i - c * h)
    c11 = a * i - c * g
    c12 = -(a * h - b * g)
    c20 = b * f - c * e
    c21 = -(a * f - c * d)
    c22 = a * e - b * d
    det = a * c00 + b * c01 + c * c02
    if abs(det) < 1e-15:
        raise ValueError("Singular 3x3 color matrix")
    inv_det = 1.0 / det
    return (
        (c00 * inv_det, c10 * inv_det, c20 * inv_det),
        (c01 * inv_det, c11 * inv_det, c21 * inv_det),
        (c02 * inv_det, c12 * inv_det, c22 * inv_det),
    )


def derive_rgb_to_xyz(
    r_xy: tuple[float, float],
    g_xy: tuple[float, float],
    b_xy: tuple[float, float],
    w_xyz: Vec3,
) -> Mat3:
    xr, yr = r_xy
    xg, yg = g_xy
    xb, yb = b_xy
    p: Mat3 = (
        (xr / yr, xg / yg, xb / yb),
        (1.0, 1.0, 1.0),
        ((1.0 - xr - yr) / yr, (1.0 - xg - yg) / yg, (1.0 - xb - yb) / yb),
    )
    sr, sg, sb = mat3_mul_vec(mat3_inv(p), w_xyz)
    return (
        (p[0][0] * sr, p[0][1] * sg, p[0][2] * sb),
        (p[1][0] * sr, p[1][1] * sg, p[1][2] * sb),
        (p[2][0] * sr, p[2][1] * sg, p[2][2] * sb),
    )


# ---------------------------------------------------------------------------
# Color Space Definitions
# ---------------------------------------------------------------------------
SPACE_SPECS: Final[dict[ColorSpaceId, dict[str, object]]] = {
    "sRGB": {
        "white_name": "D65",
        "white_xy": WHITE_D65_XY,
        "white_xyz": WHITE_D65_XYZ,
        "r_xy": (0.6400, 0.3300),
        "g_xy": (0.3000, 0.6000),
        "b_xy": (0.1500, 0.0600),
        "pointers_pct": 69.4,
    },
    "DisplayP3": {
        "white_name": "D65",
        "white_xy": WHITE_D65_XY,
        "white_xyz": WHITE_D65_XYZ,
        "r_xy": (0.6800, 0.3200),
        "g_xy": (0.2650, 0.6900),
        "b_xy": (0.1500, 0.0600),
        "pointers_pct": 86.9,
    },
    "Rec2020": {
        "white_name": "D65",
        "white_xy": WHITE_D65_XY,
        "white_xyz": WHITE_D65_XYZ,
        "r_xy": (0.7080, 0.2920),
        "g_xy": (0.1700, 0.7970),
        "b_xy": (0.1310, 0.0460),
        "pointers_pct": 99.9,
    },
    "ACEScg": {
        "white_name": "D60",
        "white_xy": WHITE_D60_XY,
        "white_xyz": WHITE_D60_XYZ,
        "r_xy": (0.7130, 0.2930),
        "g_xy": (0.1650, 0.8300),
        "b_xy": (0.1280, 0.0440),
        "pointers_pct": 100.0,
    },
}

RGB_TO_XYZ: Final[dict[ColorSpaceId, Mat3]] = {}
XYZ_TO_RGB: Final[dict[ColorSpaceId, Mat3]] = {}

for _sid, _spec in SPACE_SPECS.items():
    _m = derive_rgb_to_xyz(
        _spec["r_xy"],  # type: ignore[arg-type]
        _spec["g_xy"],  # type: ignore[arg-type]
        _spec["b_xy"],  # type: ignore[arg-type]
        _spec["white_xyz"],  # type: ignore[arg-type]
    )
    RGB_TO_XYZ[_sid] = _m
    XYZ_TO_RGB[_sid] = mat3_inv(_m)

# ---------------------------------------------------------------------------
# Bradford Chromatic Adaptation (D60 <-> D65)
# ---------------------------------------------------------------------------
M_BRADFORD: Final[Mat3] = (
    (0.8951000, 0.2664000, -0.1614000),
    (-0.7502000, 1.7135000, 0.0367000),
    (0.0389000, -0.0685000, 1.0296000),
)
M_BRADFORD_INV: Final[Mat3] = mat3_inv(M_BRADFORD)


def build_bradford_matrix(src_white: Vec3, dst_white: Vec3) -> Mat3:
    src_lms = mat3_mul_vec(M_BRADFORD, src_white)
    dst_lms = mat3_mul_vec(M_BRADFORD, dst_white)
    scale: Mat3 = (
        (dst_lms[0] / src_lms[0], 0.0, 0.0),
        (0.0, dst_lms[1] / src_lms[1], 0.0),
        (0.0, 0.0, dst_lms[2] / src_lms[2]),
    )
    return mat3_mul(M_BRADFORD_INV, mat3_mul(scale, M_BRADFORD))


CAT_D60_TO_D65: Final[Mat3] = build_bradford_matrix(WHITE_D60_XYZ, WHITE_D65_XYZ)
CAT_D65_TO_D60: Final[Mat3] = build_bradford_matrix(WHITE_D65_XYZ, WHITE_D60_XYZ)

# Precomputed direct RGB-to-RGB matrices via Bradford adaptation
RGB_TO_ACESCG: Final[dict[ColorSpaceId, Mat3]] = {}
ACESCG_TO_RGB: Final[dict[ColorSpaceId, Mat3]] = {}
for _sid in SPACE_SPECS:
    if _sid == "ACEScg":
        RGB_TO_ACESCG[_sid] = ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))
        ACESCG_TO_RGB[_sid] = ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))
    else:
        RGB_TO_ACESCG[_sid] = mat3_mul(XYZ_TO_RGB["ACEScg"], mat3_mul(CAT_D65_TO_D60, RGB_TO_XYZ[_sid]))
        ACESCG_TO_RGB[_sid] = mat3_mul(XYZ_TO_RGB[_sid], mat3_mul(CAT_D60_TO_D65, RGB_TO_XYZ["ACEScg"]))

# ---------------------------------------------------------------------------
# ACES2065-1 (AP0) <-> ACEScg (AP1) <-> Display Gamut 3x3 Matrices
# ---------------------------------------------------------------------------
AP0_PRIMARIES_XY: Final[dict[str, tuple[float, float]]] = {
    "R": (0.7347, 0.2653),
    "G": (0.0000, 1.0000),
    "B": (0.0001, -0.0770),
}
AP0_TO_XYZ: Final[Mat3] = derive_rgb_to_xyz(
    AP0_PRIMARIES_XY["R"],
    AP0_PRIMARIES_XY["G"],
    AP0_PRIMARIES_XY["B"],
    WHITE_D60_XYZ,
)
XYZ_TO_AP0: Final[Mat3] = mat3_inv(AP0_TO_XYZ)
AP0_TO_AP1: Final[Mat3] = mat3_mul(XYZ_TO_RGB["ACEScg"], AP0_TO_XYZ)
AP1_TO_AP0: Final[Mat3] = mat3_mul(XYZ_TO_AP0, RGB_TO_XYZ["ACEScg"])

RGB_TO_AP0: Final[dict[ColorSpaceId, Mat3]] = {
    _sid: mat3_mul(AP1_TO_AP0, RGB_TO_ACESCG[_sid]) for _sid in SPACE_SPECS
}
AP0_TO_RGB: Final[dict[ColorSpaceId, Mat3]] = {
    _sid: mat3_mul(ACESCG_TO_RGB[_sid], AP0_TO_AP1) for _sid in SPACE_SPECS
}

# ---------------------------------------------------------------------------
# ACEScct Log Encoding / Decoding (AMPAS S-2016-001)
# ---------------------------------------------------------------------------
ACESCCT_CUT1: Final[float] = 0.0078125
ACESCCT_A: Final[float] = 10.5402377416545
ACESCCT_B: Final[float] = 0.0729055341958355
ACESCCT_CUT2: Final[float] = ACESCCT_A * ACESCCT_CUT1 + ACESCCT_B
ACESCCT_MAX_LOG: Final[float] = (math.log2(65504.0) + 9.72) / 17.52


def acescct_encode(lin: float) -> float:
    """AMPAS S-2016-001 ACEScct scene-linear AP1 -> quasi-logarithmic encoding."""
    if lin <= ACESCCT_CUT1:
        return ACESCCT_A * lin + ACESCCT_B
    return (math.log2(lin) + 9.72) / 17.52


def acescct_decode(cct: float) -> float:
    """AMPAS S-2016-001 ACEScct quasi-logarithmic -> scene-linear AP1 decoding."""
    if cct <= ACESCCT_CUT2:
        return (cct - ACESCCT_B) / ACESCCT_A
    if cct < ACESCCT_MAX_LOG:
        return 2.0 ** (cct * 17.52 - 9.72)
    return 65504.0


def acescct_encode_rgb(rgb: Vec3) -> Vec3:
    return (acescct_encode(rgb[0]), acescct_encode(rgb[1]), acescct_encode(rgb[2]))


def acescct_decode_rgb(rgb: Vec3) -> Vec3:
    return (acescct_decode(rgb[0]), acescct_decode(rgb[1]), acescct_decode(rgb[2]))

# ---------------------------------------------------------------------------
# Transfer functions: sRGB & SMPTE ST 2084 PQ
# ---------------------------------------------------------------------------
PQ_M1: Final[float] = 2610.0 / 16384.0
PQ_M2: Final[float] = (2523.0 / 4096.0) * 128.0
PQ_C1: Final[float] = 3424.0 / 4096.0
PQ_C2: Final[float] = (2413.0 / 4096.0) * 32.0
PQ_C3: Final[float] = (2392.0 / 4096.0) * 32.0


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def signed_cbrt(x: float) -> float:
    if x < 0.0:
        return -((-x) ** (1.0 / 3.0))
    return x ** (1.0 / 3.0)


def srgb_eotf(v: float) -> float:
    sign = -1.0 if v < 0.0 else 1.0
    av = abs(v)
    if av <= 0.04045:
        return sign * (av / 12.92)
    return sign * (((av + 0.055) / 1.055) ** 2.4)


def srgb_oetf(v: float) -> float:
    sign = -1.0 if v < 0.0 else 1.0
    av = abs(v)
    if av <= 0.0031308:
        return sign * (12.92 * av)
    return sign * (1.055 * (av ** (1.0 / 2.4)) - 0.055)


def pq_oetf_nits(nits: float) -> float:
    y = clamp(nits / 10000.0, 0.0, 1.0)
    if y <= 0.0:
        return 0.0
    ym1 = y ** PQ_M1
    num = PQ_C1 + PQ_C2 * ym1
    den = 1.0 + PQ_C3 * ym1
    return clamp((num / den) ** PQ_M2, 0.0, 1.0)


def pq_eotf_nits(signal: float) -> float:
    n = clamp(signal, 0.0, 1.0)
    if n <= 0.0:
        return 0.0
    np = n ** (1.0 / PQ_M2)
    num = max(np - PQ_C1, 0.0)
    den = max(PQ_C2 - PQ_C3 * np, 1e-12)
    return 10000.0 * ((num / den) ** (1.0 / PQ_M1))


def encode_space_rgb(rgb: Vec3, space: ColorSpaceId) -> Vec3:
    if space == "ACEScg":
        return rgb
    return (srgb_oetf(rgb[0]), srgb_oetf(rgb[1]), srgb_oetf(rgb[2]))


def decode_space_rgb(rgb: Vec3, space: ColorSpaceId, is_linear: bool) -> Vec3:
    if is_linear or space == "ACEScg":
        return rgb
    return (srgb_eotf(rgb[0]), srgb_eotf(rgb[1]), srgb_eotf(rgb[2]))


# ---------------------------------------------------------------------------
# CIE xyY, Bjorn Ottosson OKLab / OKLCh, CIELAB & CIEDE2000
# ---------------------------------------------------------------------------
OKLAB_M1: Final[Mat3] = (
    (0.8189330101, 0.3618667424, -0.1288597137),
    (0.0329845436, 0.9293118715, 0.0361456387),
    (0.0482003018, 0.2643662691, 0.6338517070),
)
OKLAB_M2: Final[Mat3] = (
    (0.2104542553, 0.7936177850, -0.0040720468),
    (1.9779984951, -2.4285922050, 0.4505937099),
    (0.0259040371, 0.7827717662, -0.8086757660),
)
OKLAB_M1_INV: Final[Mat3] = mat3_inv(OKLAB_M1)
OKLAB_M2_INV: Final[Mat3] = mat3_inv(OKLAB_M2)


def xyz_to_xyY(xyz: Vec3, white_xy: tuple[float, float] = WHITE_D65_XY) -> Vec3:
    total = xyz[0] + xyz[1] + xyz[2]
    if total <= 1e-12:
        return (white_xy[0], white_xy[1], 0.0)
    return (xyz[0] / total, xyz[1] / total, xyz[1])


def xyz_d65_to_oklab(xyz: Vec3) -> Vec3:
    l, m, s = mat3_mul_vec(OKLAB_M1, xyz)
    l_ = signed_cbrt(l)
    m_ = signed_cbrt(m)
    s_ = signed_cbrt(s)
    return mat3_mul_vec(OKLAB_M2, (l_, m_, s_))


def oklab_to_xyz_d65(lab: Vec3) -> Vec3:
    l_, m_, s_ = mat3_mul_vec(OKLAB_M2_INV, lab)
    return mat3_mul_vec(OKLAB_M1_INV, (l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_))


def oklab_to_oklch(lab: Vec3) -> Vec3:
    L, a, b = lab
    c = math.hypot(a, b)
    h = (math.degrees(math.atan2(b, a)) + 360.0) % 360.0
    if c < 1e-7:
        h = 0.0
    return (L, c, h)


def xyz_d65_to_cielab(xyz: Vec3) -> Vec3:
    eps = (6.0 / 29.0) ** 3
    kappa = 1.0 / (3.0 * (6.0 / 29.0) ** 2)

    def f(t: float) -> float:
        if t > eps:
            return t ** (1.0 / 3.0)
        return kappa * t + 4.0 / 29.0

    fx = f(xyz[0] / WHITE_D65_XYZ[0])
    fy = f(xyz[1] / WHITE_D65_XYZ[1])
    fz = f(xyz[2] / WHITE_D65_XYZ[2])
    return (116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz))


def ciede2000(lab1: Vec3, lab2: Vec3) -> float:
    """Exact Sharma, Wu, Dalal (2005) ISO/CIE CIEDE2000 color difference."""
    L1, a1, b1 = lab1
    L2, a2, b2 = lab2

    c1 = math.hypot(a1, b1)
    c2 = math.hypot(a2, b2)
    c_bar = 0.5 * (c1 + c2)
    c_bar7 = c_bar ** 7
    g = 0.5 * (1.0 - math.sqrt(c_bar7 / (c_bar7 + 25.0 ** 7)))

    a1p = (1.0 + g) * a1
    a2p = (1.0 + g) * a2
    c1p = math.hypot(a1p, b1)
    c2p = math.hypot(a2p, b2)

    def hp_deg(ap: float, b: float) -> float:
        if abs(ap) < 1e-12 and abs(b) < 1e-12:
            return 0.0
        deg = math.degrees(math.atan2(b, ap))
        return deg + 360.0 if deg < 0.0 else deg

    h1p = hp_deg(a1p, b1)
    h2p = hp_deg(a2p, b2)

    dLp = L2 - L1
    dCp = c2p - c1p

    if c1p * c2p == 0.0:
        dhp = 0.0
    else:
        diff = h2p - h1p
        if abs(diff) <= 180.0:
            dhp = diff
        elif diff > 180.0:
            dhp = diff - 360.0
        else:
            dhp = diff + 360.0

    dHp = 2.0 * math.sqrt(c1p * c2p) * math.sin(math.radians(0.5 * dhp))

    L_bar_p = 0.5 * (L1 + L2)
    C_bar_p = 0.5 * (c1p + c2p)

    if c1p * c2p == 0.0:
        h_bar_p = h1p + h2p
    else:
        h_sum = h1p + h2p
        if abs(h1p - h2p) <= 180.0:
            h_bar_p = 0.5 * h_sum
        elif h_sum < 360.0:
            h_bar_p = 0.5 * (h_sum + 360.0)
        else:
            h_bar_p = 0.5 * (h_sum - 360.0)

    T = (
        1.0
        - 0.17 * math.cos(math.radians(h_bar_p - 30.0))
        + 0.24 * math.cos(math.radians(2.0 * h_bar_p))
        + 0.32 * math.cos(math.radians(3.0 * h_bar_p + 6.0))
        - 0.20 * math.cos(math.radians(4.0 * h_bar_p - 63.0))
    )

    d_theta = 30.0 * math.exp(-(((h_bar_p - 275.0) / 25.0) ** 2))
    C_bar_p7 = C_bar_p ** 7
    RC = 2.0 * math.sqrt(C_bar_p7 / (C_bar_p7 + 25.0 ** 7))
    L_minus_50_sq = (L_bar_p - 50.0) ** 2
    SL = 1.0 + (0.015 * L_minus_50_sq) / math.sqrt(20.0 + L_minus_50_sq)
    SC = 1.0 + 0.045 * C_bar_p
    SH = 1.0 + 0.015 * C_bar_p * T
    RT = -math.sin(math.radians(2.0 * d_theta)) * RC

    term_L = dLp / SL
    term_C = dCp / SC
    term_H = dHp / SH
    return math.sqrt(
        max(0.0, term_L * term_L + term_C * term_C + term_H * term_H + RT * term_C * term_H)
    )


def delta_e_oklab(lab1: Vec3, lab2: Vec3) -> float:
    return math.sqrt(
        (lab1[0] - lab2[0]) ** 2 + (lab1[1] - lab2[1]) ** 2 + (lab1[2] - lab2[2]) ** 2
    ) * 100.0


# ---------------------------------------------------------------------------
# CIE 1931 2-deg Spectral Locus (380nm - 700nm, 10nm steps)
# ---------------------------------------------------------------------------
SPECTRAL_LOCUS_XY: Final[list[tuple[int, float, float]]] = [
    (380, 0.1741, 0.0050),
    (390, 0.1738, 0.0049),
    (400, 0.1733, 0.0048),
    (410, 0.1726, 0.0048),
    (420, 0.1714, 0.0051),
    (430, 0.1689, 0.0069),
    (440, 0.1644, 0.0109),
    (450, 0.1566, 0.0177),
    (460, 0.1440, 0.0297),
    (470, 0.1241, 0.0578),
    (480, 0.0913, 0.1327),
    (490, 0.0454, 0.2950),
    (500, 0.0082, 0.5384),
    (510, 0.0139, 0.7502),
    (520, 0.0743, 0.8338),
    (530, 0.1547, 0.8059),
    (540, 0.2296, 0.7543),
    (550, 0.3016, 0.6923),
    (560, 0.3731, 0.6245),
    (570, 0.4441, 0.5547),
    (580, 0.5125, 0.4866),
    (590, 0.5752, 0.4242),
    (600, 0.6270, 0.3725),
    (610, 0.6658, 0.3340),
    (620, 0.6915, 0.3083),
    (630, 0.7079, 0.2920),
    (640, 0.7190, 0.2809),
    (650, 0.7260, 0.2740),
    (660, 0.7300, 0.2700),
    (670, 0.7320, 0.2680),
    (680, 0.7334, 0.2666),
    (690, 0.7344, 0.2656),
    (700, 0.7347, 0.2653),
]


def polygon_area_xy(pts: list[tuple[float, float]]) -> float:
    n = len(pts)
    area = 0.0
    for idx in range(n):
        x1, y1 = pts[idx]
        x2, y2 = pts[(idx + 1) % n]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


CIE_SPECTRAL_AREA: Final[float] = polygon_area_xy([(x, y) for _, x, y in SPECTRAL_LOCUS_XY])


# ---------------------------------------------------------------------------
# 24 MacBeth ColorChecker Classic Reference Patches (D65 sRGB 8-bit -> [0..1])
# ---------------------------------------------------------------------------
MACBETH_PATCHES: Final[list[tuple[str, tuple[float, float, float]]]] = [
    ("Dark Skin", (115 / 255, 82 / 255, 68 / 255)),
    ("Light Skin", (194 / 255, 150 / 255, 130 / 255)),
    ("Blue Sky", (98 / 255, 122 / 255, 157 / 255)),
    ("Foliage", (87 / 255, 108 / 255, 67 / 255)),
    ("Blue Flower", (133 / 255, 128 / 255, 177 / 255)),
    ("Bluish Green", (103 / 255, 189 / 255, 170 / 255)),
    ("Orange", (214 / 255, 126 / 255, 44 / 255)),
    ("Purplish Blue", (80 / 255, 91 / 255, 166 / 255)),
    ("Moderate Red", (193 / 255, 90 / 255, 99 / 255)),
    ("Purple", (94 / 255, 60 / 255, 108 / 255)),
    ("Yellow Green", (157 / 255, 188 / 255, 64 / 255)),
    ("Orange Yellow", (224 / 255, 163 / 255, 46 / 255)),
    ("Blue", (56 / 255, 61 / 255, 150 / 255)),
    ("Green", (70 / 255, 148 / 255, 73 / 255)),
    ("Red", (175 / 255, 54 / 255, 60 / 255)),
    ("Yellow", (231 / 255, 199 / 255, 31 / 255)),
    ("Magenta", (187 / 255, 86 / 255, 149 / 255)),
    ("Cyan", (8 / 255, 133 / 255, 161 / 255)),
    ("White 9.5", (243 / 255, 243 / 255, 242 / 255)),
    ("Neutral 8", (200 / 255, 200 / 255, 200 / 255)),
    ("Neutral 6.5", (160 / 255, 160 / 255, 160 / 255)),
    ("Neutral 5", (122 / 255, 122 / 255, 121 / 255)),
    ("Neutral 3.5", (85 / 255, 85 / 255, 85 / 255)),
    ("Black 2", (52 / 255, 52 / 255, 52 / 255)),
]


# ---------------------------------------------------------------------------
# ACES 2.0 Filmic S-Curve Tone Mapping (SDR 100 / HDR PQ 1000 / HDR PQ 4000)
# ---------------------------------------------------------------------------
TONE_TARGETS: Final[dict[TargetDisplayId, tuple[float, float, float, float]]] = {
    # (peak_nits, mid_gray_nits, slope_p, toe_flare)
    "SDR_100": (100.0, 18.0, 1.25, 0.003),
    "HDR_PQ_1000": (1000.0, 20.0, 1.18, 0.003),
    "HDR_PQ_4000": (4000.0, 22.0, 1.15, 0.003),
}


def aces20_tone_nits(scene_linear: float, target: TargetDisplayId) -> float:
    """Monotonic ACES 2.0 Michaelis-Menten + shadow toe curve anchored at 0.18 mid-gray."""
    if scene_linear <= 0.0:
        return 0.0
    peak_nits, mid_nits, p, toe = TONE_TARGETS[target]
    g_mid = 0.18 / (0.18 + toe)
    sigma = 0.18 * (((peak_nits * g_mid) / mid_nits) - 1.0) ** (1.0 / p)
    xp = scene_linear ** p
    sp = sigma ** p
    return peak_nits * (xp / (xp + sp)) * (scene_linear / (scene_linear + toe))


def aces20_tone_map_rgb(acescg_rgb: Vec3, target: TargetDisplayId) -> tuple[Vec3, Vec3]:
    """
    Apply ACES 2.0 filmic S-curve + path-to-white highlight desaturation.

    Returns:
      - display_encoded_rgb: encoded signal in target display space (sRGB for SDR_100, PQ Rec.2020 for HDR)
      - preview_srgb: sRGB-encoded viewing representation for studio monitor rendering
    """
    peak_nits, _, _, _ = TONE_TARGETS[target]
    r = max(acescg_rgb[0], 0.0)
    g = max(acescg_rgb[1], 0.0)
    b = max(acescg_rgb[2], 0.0)

    # ACEScg luminance (AP1 Y row)
    luma = 0.2722287168 * r + 0.6740817658 * g + 0.0536895174 * b
    if luma <= 1e-9:
        return ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0))

    # ACES 2.0 smooth path-to-white chroma compression at high scene luminance
    desat_strength = 0.18 if target == "SDR_100" else 0.10
    desat_mix = (luma / (luma + 3.5)) * desat_strength
    r_d = r * (1.0 - desat_mix) + luma * desat_mix
    g_d = g * (1.0 - desat_mix) + luma * desat_mix
    b_d = b * (1.0 - desat_mix) + luma * desat_mix

    # Per-channel ACES 2.0 tone scale in nits
    rn = aces20_tone_nits(r_d, target)
    gn = aces20_tone_nits(g_d, target)
    bn = aces20_tone_nits(b_d, target)

    # Normalize to display-linear [0..1] for SDR or nits for HDR Rec.2020
    if target == "SDR_100":
        aces_disp = (rn / peak_nits, gn / peak_nits, bn / peak_nits)
        srgb_lin = mat3_mul_vec(ACESCG_TO_RGB["sRGB"], aces_disp)
        enc = (
            srgb_oetf(clamp(srgb_lin[0], 0.0, 1.0)),
            srgb_oetf(clamp(srgb_lin[1], 0.0, 1.0)),
            srgb_oetf(clamp(srgb_lin[2], 0.0, 1.0)),
        )
        return (enc, enc)

    # HDR PQ 1000 / 4000 -> Rec.2020 nits -> ST 2084 PQ signal
    rec2020_nits = mat3_mul_vec(ACESCG_TO_RGB["Rec2020"], (rn, gn, bn))
    pq_sig = (
        pq_oetf_nits(max(rec2020_nits[0], 0.0)),
        pq_oetf_nits(max(rec2020_nits[1], 0.0)),
        pq_oetf_nits(max(rec2020_nits[2], 0.0)),
    )
    # Studio SDR-compatible monitor preview scaled against diffuse-white reference headroom
    preview_scale = 200.0 if target == "HDR_PQ_1000" else 260.0
    srgb_lin_prev = mat3_mul_vec(
        ACESCG_TO_RGB["sRGB"],
        (rn / preview_scale, gn / preview_scale, bn / preview_scale),
    )
    prev_enc = (
        srgb_oetf(clamp(srgb_lin_prev[0], 0.0, 1.0)),
        srgb_oetf(clamp(srgb_lin_prev[1], 0.0, 1.0)),
        srgb_oetf(clamp(srgb_lin_prev[2], 0.0, 1.0)),
    )
    return (pq_sig, prev_enc)


# ---------------------------------------------------------------------------
# White Balance + Lift / Gamma / Gain / ASC-CDL Grading
# ---------------------------------------------------------------------------


def compute_cdl_from_grade(
    grade: GradeParameters,
) -> tuple[Vec3, Vec3, Vec3, float]:
    """Derive exact ASC-CDL Slope, Offset, Power, and Saturation from grading controls."""
    exp_mult = 2.0 ** grade.exposure_ev
    # Smooth Planckian Kelvin shift relative to D65 (6500K)
    temp_norm = clamp((grade.temperature_k - 6500.0) / 3500.0, -1.2, 1.5)
    wb_r = 1.0 + 0.24 * temp_norm + 0.08 * grade.tint
    wb_g = 1.0 - 0.14 * grade.tint
    wb_b = 1.0 - 0.26 * temp_norm + 0.08 * grade.tint
    wb_mean = (wb_r + wb_g + wb_b) / 3.0
    wb_r /= wb_mean
    wb_g /= wb_mean
    wb_b /= wb_mean

    slope = (
        max(0.05, grade.gain[0] * exp_mult * wb_r),
        max(0.05, grade.gain[1] * exp_mult * wb_g),
        max(0.05, grade.gain[2] * exp_mult * wb_b),
    )
    offset = (
        grade.lift[0] * 0.25,
        grade.lift[1] * 0.25,
        grade.lift[2] * 0.25,
    )
    power = (
        clamp(grade.contrast / max(grade.gamma[0], 0.15), 0.25, 4.0),
        clamp(grade.contrast / max(grade.gamma[1], 0.15), 0.25, 4.0),
        clamp(grade.contrast / max(grade.gamma[2], 0.15), 0.25, 4.0),
    )
    return (slope, offset, power, grade.saturation)


def apply_cdl_acescg(
    acescg_rgb: Vec3,
    slope: Vec3,
    offset: Vec3,
    power: Vec3,
    saturation: float,
) -> Vec3:
    """Apply ASC-CDL SOP + Saturation in linear working space with 0.18 pivot preservation."""
    r = max(acescg_rgb[0] * slope[0] + offset[0], 0.0)
    g = max(acescg_rgb[1] * slope[1] + offset[1], 0.0)
    b = max(acescg_rgb[2] * slope[2] + offset[2], 0.0)

    # Power pivoted gently at 0.18 middle gray when contrast/gamma deviates from 1.0
    pivot = 0.18
    r = pivot * ((r / pivot) ** power[0]) if r > 0.0 else 0.0
    g = pivot * ((g / pivot) ** power[1]) if g > 0.0 else 0.0
    b = pivot * ((b / pivot) ** power[2]) if b > 0.0 else 0.0

    # AP1 luminance-preserving saturation
    luma = 0.2722287168 * r + 0.6740817658 * g + 0.0536895174 * b
    r = max(luma + saturation * (r - luma), 0.0)
    g = max(luma + saturation * (g - luma), 0.0)
    b = max(luma + saturation * (b - luma), 0.0)
    return (r, g, b)


# ---------------------------------------------------------------------------
# Endpoint 1: /api/v1/transform-color
# ---------------------------------------------------------------------------


def transform_color(req: TransformColorRequest) -> TransformColorResponse:
    src_lin = decode_space_rgb(
        (req.rgb.r, req.rgb.g, req.rgb.b),
        req.source_space,
        req.input_is_linear,
    )
    src_xyz = mat3_mul_vec(RGB_TO_XYZ[req.source_space], src_lin)

    if req.source_space == "ACEScg":
        xyz_d60 = src_xyz
        xyz_d65 = mat3_mul_vec(CAT_D60_TO_D65, xyz_d60)
    else:
        xyz_d65 = src_xyz
        xyz_d60 = mat3_mul_vec(CAT_D65_TO_D60, xyz_d65)

    bradford_adapted = (req.source_space == "ACEScg") != (req.target_space == "ACEScg")
    cie_xyY = xyz_to_xyY(xyz_d65, WHITE_D65_XY)
    oklab = xyz_d65_to_oklab(xyz_d65)
    oklch = oklab_to_oklch(oklab)
    cielab = xyz_d65_to_cielab(xyz_d65)

    projections: list[SpaceProjection] = []
    target_lin: Vec3 = (0.0, 0.0, 0.0)
    target_enc: Vec3 = (0.0, 0.0, 0.0)
    target_in_gamut = True

    for sid in ("sRGB", "DisplayP3", "Rec2020", "ACEScg"):
        sp: ColorSpaceId = sid  # type: ignore[assignment]
        xyz_native = xyz_d60 if sp == "ACEScg" else xyz_d65
        lin = mat3_mul_vec(XYZ_TO_RGB[sp], xyz_native)
        enc = encode_space_rgb(lin, sp)
        min_c = min(lin)
        max_c = max(lin)
        in_gamut = (min_c >= -1e-4) and (max_c <= 1.0001 if sp != "ACEScg" else True)
        margin = min(min_c, 1.0 - max_c) if sp != "ACEScg" else min_c
        projections.append(
            SpaceProjection(
                space=sp,
                linear_rgb=(round(lin[0], 6), round(lin[1], 6), round(lin[2], 6)),
                encoded_rgb=(round(enc[0], 6), round(enc[1], 6), round(enc[2], 6)),
                in_gamut=in_gamut,
                gamut_margin=round(margin, 6),
            )
        )
        if sp == req.target_space:
            target_lin = lin
            target_enc = enc
            target_in_gamut = in_gamut

    return TransformColorResponse(
        source_space=req.source_space,
        target_space=req.target_space,
        bradford_adapted=bradford_adapted,
        xyz_d65=(round(xyz_d65[0], 6), round(xyz_d65[1], 6), round(xyz_d65[2], 6)),
        xyz_d60=(round(xyz_d60[0], 6), round(xyz_d60[1], 6), round(xyz_d60[2], 6)),
        cie_xyY=(round(cie_xyY[0], 6), round(cie_xyY[1], 6), round(cie_xyY[2], 6)),
        oklab=(round(oklab[0], 6), round(oklab[1], 6), round(oklab[2], 6)),
        oklch=(round(oklch[0], 6), round(oklch[1], 6), round(oklch[2], 4)),
        cielab_d65=(round(cielab[0], 4), round(cielab[1], 4), round(cielab[2], 4)),
        target_linear_rgb=(round(target_lin[0], 6), round(target_lin[1], 6), round(target_lin[2], 6)),
        target_encoded_rgb=(round(target_enc[0], 6), round(target_enc[1], 6), round(target_enc[2], 6)),
        target_in_gamut=target_in_gamut,
        projections=projections,
    )


# ---------------------------------------------------------------------------
# Endpoint 2: /api/v1/gamut-coverage
# ---------------------------------------------------------------------------


def _estimate_oklab_volume_milli(space: ColorSpaceId, steps: int) -> float:
    """
    Estimate 3D OKLab gamut volume (in 10^-3 cubic OKLab units) via Jacobian integration
    of the linear RGB unit cube mapped into D65 OKLab space.
    """
    m = RGB_TO_XYZ[space]
    if space == "ACEScg":
        m = mat3_mul(CAT_D60_TO_D65, m)
    eps = 1e-4
    inv_steps = 1.0 / steps
    cell_vol = inv_steps ** 3
    total_vol = 0.0
    for ib in range(steps):
        b = (ib + 0.5) * inv_steps
        for ig in range(steps):
            g = (ig + 0.5) * inv_steps
            for ir in range(steps):
                r = (ir + 0.5) * inv_steps
                c0 = xyz_d65_to_oklab(mat3_mul_vec(m, (r, g, b)))
                cr = xyz_d65_to_oklab(mat3_mul_vec(m, (r + eps, g, b)))
                cg = xyz_d65_to_oklab(mat3_mul_vec(m, (r, g + eps, b)))
                cb = xyz_d65_to_oklab(mat3_mul_vec(m, (r, g, b + eps)))
                j00, j10, j20 = (cr[0] - c0[0]) / eps, (cr[1] - c0[1]) / eps, (cr[2] - c0[2]) / eps
                j01, j11, j21 = (cg[0] - c0[0]) / eps, (cg[1] - c0[1]) / eps, (cg[2] - c0[2]) / eps
                j02, j12, j22 = (cb[0] - c0[0]) / eps, (cb[1] - c0[1]) / eps, (cb[2] - c0[2]) / eps
                det = (
                    j00 * (j11 * j22 - j12 * j21)
                    - j01 * (j10 * j22 - j12 * j20)
                    + j02 * (j10 * j21 - j11 * j20)
                )
                total_vol += abs(det) * cell_vol
    return total_vol * 1000.0


def _point_in_triangle(
    p: tuple[float, float],
    a: tuple[float, float],
    b: tuple[float, float],
    c: tuple[float, float],
) -> bool:
    def sign(p1: tuple[float, float], p2: tuple[float, float], p3: tuple[float, float]) -> float:
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])

    d1 = sign(p, a, b)
    d2 = sign(p, b, c)
    d3 = sign(p, c, a)
    has_neg = (d1 < -1e-12) or (d2 < -1e-12) or (d3 < -1e-12)
    has_pos = (d1 > 1e-12) or (d2 > 1e-12) or (d3 > 1e-12)
    return not (has_neg and has_pos)


def _triangle_coverage_pct(src: ColorSpaceId, dst: ColorSpaceId) -> float:
    """Deterministic barycentric grid coverage of dst triangle by src triangle."""
    s_spec = SPACE_SPECS[src]
    d_spec = SPACE_SPECS[dst]
    sa: tuple[float, float] = s_spec["r_xy"]  # type: ignore[assignment]
    sb: tuple[float, float] = s_spec["g_xy"]  # type: ignore[assignment]
    sc: tuple[float, float] = s_spec["b_xy"]  # type: ignore[assignment]
    da: tuple[float, float] = d_spec["r_xy"]  # type: ignore[assignment]
    db: tuple[float, float] = d_spec["g_xy"]  # type: ignore[assignment]
    dc: tuple[float, float] = d_spec["b_xy"]  # type: ignore[assignment]

    n = 30
    inside = 0
    total = 0
    for i in range(n):
        for j in range(n - i):
            u = (i + 1.0 / 3.0) / n
            v = (j + 1.0 / 3.0) / n
            w = 1.0 - u - v
            if w < 0.0:
                continue
            pt = (
                u * da[0] + v * db[0] + w * dc[0],
                u * da[1] + v * db[1] + w * dc[1],
            )
            total += 1
            if _point_in_triangle(pt, sa, sb, sc):
                inside += 1
    return (100.0 * inside / total) if total > 0 else 0.0


def compute_gamut_coverage(req: GamutCoverageRequest) -> GamutCoverageResponse:
    metrics: list[GamutSpaceMetrics] = []
    for sid in req.spaces:
        spec = SPACE_SPECS[sid]
        r_xy: tuple[float, float] = spec["r_xy"]  # type: ignore[assignment]
        g_xy: tuple[float, float] = spec["g_xy"]  # type: ignore[assignment]
        b_xy: tuple[float, float] = spec["b_xy"]  # type: ignore[assignment]
        area = polygon_area_xy([r_xy, g_xy, b_xy])
        cie_pct = (area / CIE_SPECTRAL_AREA) * 100.0
        vol_milli = _estimate_oklab_volume_milli(sid, req.oklab_samples_per_axis)
        m = RGB_TO_XYZ[sid]
        metrics.append(
            GamutSpaceMetrics(
                space=sid,
                white_point_name=str(spec["white_name"]),
                white_point_xy=spec["white_xy"],  # type: ignore[arg-type]
                primaries_xy={"R": r_xy, "G": g_xy, "B": b_xy},
                cie_xy_area=round(area, 6),
                cie_1931_coverage_pct=round(cie_pct, 2),
                pointers_gamut_coverage_pct=float(spec["pointers_pct"]),  # type: ignore[arg-type]
                oklab_volume_milli=round(vol_milli, 2),
                rgb_to_xyz_matrix=[[round(val, 6) for val in row] for row in m],
            )
        )

    overlaps: list[PairwiseOverlap] = []
    for src in req.spaces:
        for dst in req.spaces:
            if src == dst:
                continue
            overlaps.append(
                PairwiseOverlap(
                    source=src,
                    target=dst,
                    coverage_of_target_pct=round(_triangle_coverage_pct(src, dst), 2),
                )
            )

    return GamutCoverageResponse(
        spaces=metrics,
        pairwise_overlaps=overlaps,
        spectral_locus_xy=SPECTRAL_LOCUS_XY,
    )


# ---------------------------------------------------------------------------
# Endpoint 3: /api/v1/grade-pipeline
# ---------------------------------------------------------------------------


def _build_tone_curve_samples() -> list[ToneCurveSample]:
    samples: list[ToneCurveSample] = []
    # 34 stops from -6.5 EV to +10.0 EV in 0.5 EV increments
    for idx in range(34):
        ev = -6.5 + idx * 0.5
        scene_lin = 0.18 * (2.0 ** ev)
        sdr_n = aces20_tone_nits(scene_lin, "SDR_100")
        hdr1_n = aces20_tone_nits(scene_lin, "HDR_PQ_1000")
        hdr4_n = aces20_tone_nits(scene_lin, "HDR_PQ_4000")
        samples.append(
            ToneCurveSample(
                ev=round(ev, 2),
                scene_linear=round(scene_lin, 6),
                sdr_100_nits=round(sdr_n, 4),
                sdr_100_signal=round(srgb_oetf(clamp(sdr_n / 100.0, 0.0, 1.0)), 6),
                hdr_1000_nits=round(hdr1_n, 4),
                hdr_1000_pq=round(pq_oetf_nits(hdr1_n), 6),
                hdr_4000_nits=round(hdr4_n, 4),
                hdr_4000_pq=round(pq_oetf_nits(hdr4_n), 6),
            )
        )
    return samples


def _build_parade_scopes(
    slope: Vec3,
    offset: Vec3,
    power: Vec3,
    saturation: float,
    target: TargetDisplayId,
) -> tuple[list[ScopeColumn], float, float]:
    """Generate 48-column cinema RGB Parade & Waveform across 6 realistic mastering zones."""
    zones: list[tuple[str, Vec3]] = [
        ("Shadow Floor", (0.025, 0.028, 0.036)),
        ("Foliage Mid", (0.11, 0.19, 0.09)),
        ("Cinema Skin", (0.42, 0.27, 0.19)),
        ("Neutral 18%", (0.18, 0.18, 0.18)),
        ("Cyan Sky", (0.28, 0.58, 0.82)),
        ("Specular Key", (1.65, 1.48, 1.25)),
    ]
    cols: list[ScopeColumn] = []
    clipped = 0
    crushed = 0
    for col in range(48):
        z_idx = col // 8
        local_t = (col % 8) / 7.0
        zone_name, base = zones[z_idx]
        # Deterministic micro-modulation simulating horizontal frame luma sweep
        mod = 0.84 + 0.32 * local_t + 0.05 * math.sin(col * 0.65)
        aces_in = (base[0] * mod, base[1] * mod, base[2] * mod)
        graded = apply_cdl_acescg(aces_in, slope, offset, power, saturation)
        disp_enc, _ = aces20_tone_map_rgb(graded, target)
        r_ire = disp_enc[0] * 100.0
        g_ire = disp_enc[1] * 100.0
        b_ire = disp_enc[2] * 100.0
        luma_ire = 0.2126 * r_ire + 0.7152 * g_ire + 0.0722 * b_ire
        if max(r_ire, g_ire, b_ire) >= 98.5:
            clipped += 1
        if min(r_ire, g_ire, b_ire) <= 2.0:
            crushed += 1
        cols.append(
            ScopeColumn(
                column=col,
                zone=zone_name,
                r_ire=round(r_ire, 2),
                g_ire=round(g_ire, 2),
                b_ire=round(b_ire, 2),
                luma_ire=round(luma_ire, 2),
            )
        )
    return (cols, round(100.0 * clipped / len(cols), 2), round(100.0 * crushed / len(cols), 2))


def run_grade_pipeline(req: GradePipelineRequest) -> GradePipelineResponse:
    grade = req.grade
    slope, offset, power, sat = compute_cdl_from_grade(grade)

    patches: list[PatchDeltaEResult] = []
    de2000_list: list[float] = []
    deok_list: list[float] = []
    oog_count = 0

    for idx, (name, ref_srgb) in enumerate(MACBETH_PATCHES):
        ref_lin_srgb = (srgb_eotf(ref_srgb[0]), srgb_eotf(ref_srgb[1]), srgb_eotf(ref_srgb[2]))
        ref_xyz = mat3_mul_vec(RGB_TO_XYZ["sRGB"], ref_lin_srgb)
        ref_xyY = xyz_to_xyY(ref_xyz, WHITE_D65_XY)
        ref_oklab = xyz_d65_to_oklab(ref_xyz)
        ref_oklch = oklab_to_oklch(ref_oklab)
        ref_cielab = xyz_d65_to_cielab(ref_xyz)

        # Convert scene-referred patch into ACEScg via Bradford D65 -> D60
        aces_in = mat3_mul_vec(RGB_TO_ACESCG["sRGB"], ref_lin_srgb)
        graded_aces = apply_cdl_acescg(aces_in, slope, offset, power, sat)

        # Check whether raw graded color exceeds sRGB/Rec.709 pre-clipping
        graded_srgb_raw = mat3_mul_vec(ACESCG_TO_RGB["sRGB"], graded_aces)
        out_of_gamut = (min(graded_srgb_raw) < -0.005) or (max(graded_srgb_raw) > 1.05)
        if out_of_gamut:
            oog_count += 1

        _, preview_srgb = aces20_tone_map_rgb(graded_aces, grade.target_display)
        grd_lin_srgb = (
            srgb_eotf(preview_srgb[0]),
            srgb_eotf(preview_srgb[1]),
            srgb_eotf(preview_srgb[2]),
        )
        grd_xyz = mat3_mul_vec(RGB_TO_XYZ["sRGB"], grd_lin_srgb)
        grd_xyY = xyz_to_xyY(grd_xyz, WHITE_D65_XY)
        grd_oklab = xyz_d65_to_oklab(grd_xyz)
        grd_oklch = oklab_to_oklch(grd_oklab)
        grd_cielab = xyz_d65_to_cielab(grd_xyz)

        de00 = ciede2000(ref_cielab, grd_cielab)
        deok = delta_e_oklab(ref_oklab, grd_oklab)
        de2000_list.append(de00)
        deok_list.append(deok)

        patches.append(
            PatchDeltaEResult(
                index=idx + 1,
                name=name,
                reference_srgb=(round(ref_srgb[0], 5), round(ref_srgb[1], 5), round(ref_srgb[2], 5)),
                graded_srgb=(
                    round(preview_srgb[0], 5),
                    round(preview_srgb[1], 5),
                    round(preview_srgb[2], 5),
                ),
                reference_xyY=(round(ref_xyY[0], 5), round(ref_xyY[1], 5), round(ref_xyY[2], 5)),
                graded_xyY=(round(grd_xyY[0], 5), round(grd_xyY[1], 5), round(grd_xyY[2], 5)),
                reference_oklch=(
                    round(ref_oklch[0], 5),
                    round(ref_oklch[1], 5),
                    round(ref_oklch[2], 2),
                ),
                graded_oklch=(
                    round(grd_oklch[0], 5),
                    round(grd_oklch[1], 5),
                    round(grd_oklch[2], 2),
                ),
                delta_e_2000=round(de00, 4),
                delta_e_oklab=round(deok, 4),
                out_of_gamut=out_of_gamut,
            )
        )

    sorted_de = sorted(de2000_list)
    p95_idx = min(len(sorted_de) - 1, int(math.ceil(0.95 * len(sorted_de))) - 1)
    tone_curve = _build_tone_curve_samples()
    parade_scopes, clip_pct, crush_pct = _build_parade_scopes(
        slope, offset, power, sat, grade.target_display
    )

    lattice: list[LatticeVertex] = []
    if req.include_lattice:
        g_size = req.lattice_grid
        denom = float(g_size - 1)
        m_src_to_aces = RGB_TO_ACESCG[grade.working_space]
        v_idx = 0
        for ib in range(g_size):
            b_val = ib / denom
            for ig in range(g_size):
                g_val = ig / denom
                for ir in range(g_size):
                    r_val = ir / denom
                    lin_in = (srgb_eotf(r_val), srgb_eotf(g_val), srgb_eotf(b_val))
                    aces_v = mat3_mul_vec(m_src_to_aces, lin_in)
                    grd_aces = apply_cdl_acescg(aces_v, slope, offset, power, sat)
                    raw_srgb = mat3_mul_vec(ACESCG_TO_RGB["sRGB"], grd_aces)
                    oog = (min(raw_srgb) < -0.005) or (max(raw_srgb) > 1.05)
                    disp_enc, prev_srgb = aces20_tone_map_rgb(grd_aces, grade.target_display)
                    lin_prev = (
                        srgb_eotf(prev_srgb[0]),
                        srgb_eotf(prev_srgb[1]),
                        srgb_eotf(prev_srgb[2]),
                    )
                    ok = xyz_d65_to_oklab(mat3_mul_vec(RGB_TO_XYZ["sRGB"], lin_prev))
                    lattice.append(
                        LatticeVertex(
                            index=v_idx,
                            src_rgb=(round(r_val, 4), round(g_val, 4), round(b_val, 4)),
                            graded_rgb=(
                                round(disp_enc[0], 5),
                                round(disp_enc[1], 5),
                                round(disp_enc[2], 5),
                            ),
                            oklab_pos=(round(ok[0], 5), round(ok[1], 5), round(ok[2], 5)),
                            out_of_gamut=oog,
                        )
                    )
                    v_idx += 1

    return GradePipelineResponse(
        grade=grade,
        cdl_slope=(round(slope[0], 5), round(slope[1], 5), round(slope[2], 5)),
        cdl_offset=(round(offset[0], 5), round(offset[1], 5), round(offset[2], 5)),
        cdl_power=(round(power[0], 5), round(power[1], 5), round(power[2], 5)),
        cdl_saturation=round(sat, 5),
        mean_delta_e_2000=round(sum(de2000_list) / len(de2000_list), 4),
        max_delta_e_2000=round(max(de2000_list), 4),
        p95_delta_e_2000=round(sorted_de[p95_idx], 4),
        mean_delta_e_oklab=round(sum(deok_list) / len(deok_list), 4),
        out_of_gamut_patch_count=oog_count,
        highlight_clip_pct=clip_pct,
        shadow_crush_pct=crush_pct,
        patches=patches,
        tone_curve=tone_curve,
        parade_scopes=parade_scopes,
        lattice=lattice,
    )


# ---------------------------------------------------------------------------
# Endpoint 4: /api/v1/export-lut (Iridas 33x33x33 .cube + ASC-CDL XML)
# ---------------------------------------------------------------------------


def _escape_xml(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )


def _sanitize_cube_title(title: str) -> str:
    cleaned = "".join(ch if (ch.isalnum() or ch in " _-.") else "_" for ch in title).strip()
    return cleaned or "Prism_ACES20_Master_Grade"


def build_asc_cdl_xml(title: str, slope: Vec3, offset: Vec3, power: Vec3, saturation: float) -> str:
    safe_title = _escape_xml(title)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<ColorDecisionList xmlns="urn:ASC:CDL:v1.01">\n'
        f"  <Description>{safe_title}</Description>\n"
        '  <ColorDecision>\n'
        f'    <ColorCorrection id="{safe_title}">\n'
        "      <SOPNode>\n"
        f"        <Slope>{slope[0]:.6f} {slope[1]:.6f} {slope[2]:.6f}</Slope>\n"
        f"        <Offset>{offset[0]:.6f} {offset[1]:.6f} {offset[2]:.6f}</Offset>\n"
        f"        <Power>{power[0]:.6f} {power[1]:.6f} {power[2]:.6f}</Power>\n"
        "      </SOPNode>\n"
        "      <SatNode>\n"
        f"        <Saturation>{saturation:.6f}</Saturation>\n"
        "      </SatNode>\n"
        "    </ColorCorrection>\n"
        "  </ColorDecision>\n"
        "</ColorDecisionList>\n"
    )


def export_lut(req: ExportLutRequest) -> ExportLutResponse:
    size = req.lut_size
    safe_title = _sanitize_cube_title(req.title)
    grade = req.grade
    slope, offset, power, sat = compute_cdl_from_grade(grade)

    m_in = RGB_TO_ACESCG[grade.working_space]
    m_in00, m_in01, m_in02 = m_in[0]
    m_in10, m_in11, m_in12 = m_in[1]
    m_in20, m_in21, m_in22 = m_in[2]

    target = grade.target_display
    peak_nits, mid_nits, p_exp, toe = TONE_TARGETS[target]
    g_mid = 0.18 / (0.18 + toe)
    sigma_p = (0.18 * (((peak_nits * g_mid) / mid_nits) - 1.0) ** (1.0 / p_exp)) ** p_exp
    desat_strength = 0.18 if target == "SDR_100" else 0.10

    m_out = ACESCG_TO_RGB["sRGB"] if target == "SDR_100" else ACESCG_TO_RGB["Rec2020"]
    mo00, mo01, mo02 = m_out[0]
    mo10, mo11, mo12 = m_out[1]
    mo20, mo21, mo22 = m_out[2]

    sr, sg, sb = slope
    orr, og, ob = offset
    pr, pg, pb = power
    is_sdr = target == "SDR_100"
    inv_peak = 1.0 / peak_nits
    pivot = 0.18
    inv_pivot = 1.0 / pivot

    # Precompute 1D sRGB EOTF ramp for grid steps
    denom = float(size - 1)
    lin_ramp = [srgb_eotf(i / denom) for i in range(size)]
    raw_ramp = [i / denom for i in range(size)]

    header_lines = [
        "# Created by Prism Color Cinema v3.0 (ACES 2.0 Mastering Studio)",
        f'TITLE "{safe_title}"',
        f"# WorkingSpace: {grade.working_space} | TargetDisplay: {target}",
        f"LUT_3D_SIZE {size}",
        "DOMAIN_MIN 0.000000 0.000000 0.000000",
        "DOMAIN_MAX 1.000000 1.000000 1.000000",
    ]
    lines: list[str] = list(header_lines)

    shift_acc = 0.0
    clipped = 0
    total = size * size * size

    # Iridas .cube standard: Red varies fastest, then Green, then Blue slowest
    for ib in range(size):
        lb = lin_ramp[ib]
        rb_src = raw_ramp[ib]
        for ig in range(size):
            lg = lin_ramp[ig]
            rg_src = raw_ramp[ig]
            for ir in range(size):
                lr = lin_ramp[ir]
                rr_src = raw_ramp[ir]

                ar = m_in00 * lr + m_in01 * lg + m_in02 * lb
                ag = m_in10 * lr + m_in11 * lg + m_in12 * lb
                ab = m_in20 * lr + m_in21 * lg + m_in22 * lb

                cr = ar * sr + orr
                cg = ag * sg + og
                cb = ab * sb + ob
                cr = pivot * ((cr * inv_pivot) ** pr) if cr > 0.0 else 0.0
                cg = pivot * ((cg * inv_pivot) ** pg) if cg > 0.0 else 0.0
                cb = pivot * ((cb * inv_pivot) ** pb) if cb > 0.0 else 0.0

                luma = 0.2722287168 * cr + 0.6740817658 * cg + 0.0536895174 * cb
                cr = luma + sat * (cr - luma)
                cg = luma + sat * (cg - luma)
                cb = luma + sat * (cb - luma)
                if cr < 0.0:
                    cr = 0.0
                if cg < 0.0:
                    cg = 0.0
                if cb < 0.0:
                    cb = 0.0

                l2 = 0.2722287168 * cr + 0.6740817658 * cg + 0.0536895174 * cb
                if l2 > 1e-9:
                    dmix = (l2 / (l2 + 3.5)) * desat_strength
                    inv_dmix = 1.0 - dmix
                    cr = cr * inv_dmix + l2 * dmix
                    cg = cg * inv_dmix + l2 * dmix
                    cb = cb * inv_dmix + l2 * dmix

                    cr_p = cr ** p_exp
                    cg_p = cg ** p_exp
                    cb_p = cb ** p_exp
                    rn = peak_nits * (cr_p / (cr_p + sigma_p)) * (cr / (cr + toe))
                    gn = peak_nits * (cg_p / (cg_p + sigma_p)) * (cg / (cg + toe))
                    bn = peak_nits * (cb_p / (cb_p + sigma_p)) * (cb / (cb + toe))
                else:
                    rn = gn = bn = 0.0

                if is_sdr:
                    r_lin = (mo00 * rn + mo01 * gn + mo02 * bn) * inv_peak
                    g_lin = (mo10 * rn + mo11 * gn + mo12 * bn) * inv_peak
                    b_lin = (mo20 * rn + mo21 * gn + mo22 * bn) * inv_peak
                    if r_lin > 0.999 or g_lin > 0.999 or b_lin > 0.999 or r_lin < 0.0 or g_lin < 0.0 or b_lin < 0.0:
                        clipped += 1
                    or_e = srgb_oetf(0.0 if r_lin < 0.0 else (1.0 if r_lin > 1.0 else r_lin))
                    og_e = srgb_oetf(0.0 if g_lin < 0.0 else (1.0 if g_lin > 1.0 else g_lin))
                    ob_e = srgb_oetf(0.0 if b_lin < 0.0 else (1.0 if b_lin > 1.0 else b_lin))
                else:
                    r_n = mo00 * rn + mo01 * gn + mo02 * bn
                    g_n = mo10 * rn + mo11 * gn + mo12 * bn
                    b_n = mo20 * rn + mo21 * gn + mo22 * bn
                    if r_n < 0.0 or g_n < 0.0 or b_n < 0.0 or r_n > peak_nits or g_n > peak_nits or b_n > peak_nits:
                        clipped += 1
                    or_e = pq_oetf_nits(r_n)
                    og_e = pq_oetf_nits(g_n)
                    ob_e = pq_oetf_nits(b_n)

                shift_acc += math.sqrt(
                    (or_e - rr_src) ** 2 + (og_e - rg_src) ** 2 + (ob_e - rb_src) ** 2
                )
                lines.append(f"{or_e:.6f} {og_e:.6f} {ob_e:.6f}")

    full_cube = "\n".join(lines) + "\n"
    sha = hashlib.sha256(full_cube.encode("utf-8")).hexdigest()
    preview = "\n".join(lines[:24] + [f"# ... ({total - 24} triplets omitted) ..."] + lines[-6:]) + "\n"
    asc_cdl = build_asc_cdl_xml(safe_title, slope, offset, power, sat)

    return ExportLutResponse(
        title=safe_title,
        lut_size=size,
        entry_count=total,
        line_count=len(lines),
        sha256=sha,
        mean_rgb_shift=round(shift_acc / total, 6),
        clipped_entry_pct=round(100.0 * clipped / total, 2),
        cube_preview=preview,
        cube_content=full_cube if req.include_full_cube else None,
        asc_cdl_xml=asc_cdl,
    )


# ---------------------------------------------------------------------------
# .cube 3D LUT Parser & Exact Trilinear Interpolation
# ---------------------------------------------------------------------------


def parse_cube_lut(cube_text: str) -> tuple[int, list[Vec3]]:
    """Parse an Iridas .cube 3D LUT string into (lut_size, Red-fastest RGB table)."""
    lut_size = 0
    table: list[Vec3] = []
    for raw_line in cube_text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("LUT_3D_SIZE"):
            lut_size = int(line.split()[1])
            continue
        if line.startswith(("TITLE", "DOMAIN_MIN", "DOMAIN_MAX", "LUT_1D_SIZE")):
            continue
        parts = line.split()
        if len(parts) == 3:
            table.append((float(parts[0]), float(parts[1]), float(parts[2])))
    if lut_size < 2 or len(table) != lut_size ** 3:
        raise ValueError(
            f"Invalid .cube 3D LUT payload: size={lut_size}, entries={len(table)}"
        )
    return (lut_size, table)


def trilinear_lut_eval(table: list[Vec3], lut_size: int, rgb: Vec3) -> Vec3:
    """Evaluate a Red-fastest 3D LUT at rgb in [0,1]^3 using exact trilinear interpolation."""
    if lut_size < 2 or len(table) != lut_size ** 3:
        raise ValueError("LUT table length must equal lut_size ** 3")
    scale = float(lut_size - 1)
    rx = clamp(rgb[0], 0.0, 1.0) * scale
    gx = clamp(rgb[1], 0.0, 1.0) * scale
    bx = clamp(rgb[2], 0.0, 1.0) * scale

    r0 = int(math.floor(rx))
    g0 = int(math.floor(gx))
    b0 = int(math.floor(bx))
    r1 = min(r0 + 1, lut_size - 1)
    g1 = min(g0 + 1, lut_size - 1)
    b1 = min(b0 + 1, lut_size - 1)

    fr = rx - r0
    fg = gx - g0
    fb = bx - b0

    stride_g = lut_size
    stride_b = lut_size * lut_size

    def sample(ir: int, ig: int, ib: int) -> Vec3:
        return table[ib * stride_b + ig * stride_g + ir]

    c000 = sample(r0, g0, b0)
    c100 = sample(r1, g0, b0)
    c010 = sample(r0, g1, b0)
    c110 = sample(r1, g1, b0)
    c001 = sample(r0, g0, b1)
    c101 = sample(r1, g0, b1)
    c011 = sample(r0, g1, b1)
    c111 = sample(r1, g1, b1)

    out: list[float] = []
    for ch in range(3):
        c00 = c000[ch] + (c100[ch] - c000[ch]) * fr
        c10 = c010[ch] + (c110[ch] - c010[ch]) * fr
        c01 = c001[ch] + (c101[ch] - c001[ch]) * fr
        c11 = c011[ch] + (c111[ch] - c011[ch]) * fr
        c0 = c00 + (c10 - c00) * fg
        c1 = c01 + (c11 - c01) * fg
        out.append(c0 + (c1 - c0) * fb)
    return (out[0], out[1], out[2])


def eval_acescct_endpoint(req: AcescctRequest) -> AcescctResponse:
    inp = (req.rgb.r, req.rgb.g, req.rgb.b)
    if req.direction == "encode":
        out = acescct_encode_rgb(inp)
        ap1 = inp
    else:
        out = acescct_decode_rgb(inp)
        ap1 = out
    ap0 = mat3_mul_vec(AP1_TO_AP0, ap1)
    return AcescctResponse(
        direction=req.direction,
        input_rgb=(round(inp[0], 8), round(inp[1], 8), round(inp[2], 8)),
        output_rgb=(round(out[0], 8), round(out[1], 8), round(out[2], 8)),
        ap0_linear_rgb=(round(ap0[0], 8), round(ap0[1], 8), round(ap0[2], 8)),
        ap1_linear_rgb=(round(ap1[0], 8), round(ap1[1], 8), round(ap1[2], 8)),
    )


def eval_lut_samples(req: LutEvalRequest) -> LutEvalResponse:
    exported = export_lut(
        ExportLutRequest(
            title="Eval_Runtime_LUT",
            lut_size=req.lut_size,
            grade=req.grade,
            include_full_cube=True,
        )
    )
    assert exported.cube_content is not None
    lut_size, table = parse_cube_lut(exported.cube_content)
    slope, offset, power, sat = compute_cdl_from_grade(req.grade)
    m_in = RGB_TO_ACESCG[req.grade.working_space]

    results: list[LutEvalSampleResult] = []
    max_err = 0.0
    for s in req.samples:
        inp = (clamp(s.r, 0.0, 1.0), clamp(s.g, 0.0, 1.0), clamp(s.b, 0.0, 1.0))
        tri = trilinear_lut_eval(table, lut_size, inp)
        lin_in = (srgb_eotf(inp[0]), srgb_eotf(inp[1]), srgb_eotf(inp[2]))
        aces_in = mat3_mul_vec(m_in, lin_in)
        grd_aces = apply_cdl_acescg(aces_in, slope, offset, power, sat)
        disp_enc, _ = aces20_tone_map_rgb(grd_aces, req.grade.target_display)
        err = max(abs(tri[0] - disp_enc[0]), abs(tri[1] - disp_enc[1]), abs(tri[2] - disp_enc[2]))
        max_err = max(max_err, err)
        results.append(
            LutEvalSampleResult(
                input_rgb=(round(inp[0], 6), round(inp[1], 6), round(inp[2], 6)),
                trilinear_rgb=(round(tri[0], 6), round(tri[1], 6), round(tri[2], 6)),
                analytical_rgb=(round(disp_enc[0], 6), round(disp_enc[1], 6), round(disp_enc[2], 6)),
                max_channel_error=round(err, 6),
            )
        )
    return LutEvalResponse(
        lut_size=lut_size,
        entry_count=len(table),
        results=results,
        max_error_across_samples=round(max_err, 6),
    )
