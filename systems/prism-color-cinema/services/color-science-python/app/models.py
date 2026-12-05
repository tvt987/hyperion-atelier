"""Pydantic v2 request and response schemas for Prism Color Cinema API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ColorSpaceId = Literal["sRGB", "DisplayP3", "Rec2020", "ACEScg"]
TargetDisplayId = Literal["SDR_100", "HDR_PQ_1000", "HDR_PQ_4000"]


class RGBTriplet(BaseModel):
    r: float = Field(..., ge=-2.0, le=64.0, description="Red channel (linear or encoded)")
    g: float = Field(..., ge=-2.0, le=64.0, description="Green channel (linear or encoded)")
    b: float = Field(..., ge=-2.0, le=64.0, description="Blue channel (linear or encoded)")


class GradeParameters(BaseModel):
    exposure_ev: float = Field(0.0, ge=-4.0, le=4.0, description="Scene exposure shift in stops (EV)")
    temperature_k: float = Field(6500.0, ge=2500.0, le=12000.0, description="Color temperature in Kelvin")
    tint: float = Field(0.0, ge=-1.0, le=1.0, description="Green-magenta white balance tint")
    lift: tuple[float, float, float] = Field((0.0, 0.0, 0.0), description="Shadow lift RGB offset [-0.5..0.5]")
    gamma: tuple[float, float, float] = Field((1.0, 1.0, 1.0), description="Midtone gamma RGB [0.3..3.0]")
    gain: tuple[float, float, float] = Field((1.0, 1.0, 1.0), description="Highlight gain RGB [0.2..3.0]")
    saturation: float = Field(1.0, ge=0.0, le=2.5, description="Chroma saturation multiplier")
    contrast: float = Field(1.0, ge=0.5, le=2.0, description="Mid-gray (0.18) pivot contrast")
    working_space: ColorSpaceId = Field("ACEScg", description="Scene-referred working gamut")
    target_display: TargetDisplayId = Field("SDR_100", description="ACES 2.0 Output Transform target")


class TransformColorRequest(BaseModel):
    rgb: RGBTriplet
    source_space: ColorSpaceId = Field("sRGB", description="Input RGB color space")
    target_space: ColorSpaceId = Field("ACEScg", description="Target RGB color space")
    input_is_linear: bool = Field(False, description="True if input RGB is already scene-linear")


class SpaceProjection(BaseModel):
    space: ColorSpaceId
    linear_rgb: tuple[float, float, float]
    encoded_rgb: tuple[float, float, float]
    in_gamut: bool
    gamut_margin: float


class TransformColorResponse(BaseModel):
    source_space: ColorSpaceId
    target_space: ColorSpaceId
    bradford_adapted: bool
    xyz_d65: tuple[float, float, float]
    xyz_d60: tuple[float, float, float]
    cie_xyY: tuple[float, float, float]
    oklab: tuple[float, float, float]
    oklch: tuple[float, float, float]
    cielab_d65: tuple[float, float, float]
    target_linear_rgb: tuple[float, float, float]
    target_encoded_rgb: tuple[float, float, float]
    target_in_gamut: bool
    projections: list[SpaceProjection]


class GamutCoverageRequest(BaseModel):
    spaces: list[ColorSpaceId] = Field(
        default_factory=lambda: ["sRGB", "DisplayP3", "Rec2020", "ACEScg"],
        min_length=1,
        max_length=4,
    )
    oklab_samples_per_axis: int = Field(9, ge=5, le=17)


class GamutSpaceMetrics(BaseModel):
    space: ColorSpaceId
    white_point_name: str
    white_point_xy: tuple[float, float]
    primaries_xy: dict[str, tuple[float, float]]
    cie_xy_area: float
    cie_1931_coverage_pct: float
    pointers_gamut_coverage_pct: float
    oklab_volume_milli: float
    rgb_to_xyz_matrix: list[list[float]]


class PairwiseOverlap(BaseModel):
    source: ColorSpaceId
    target: ColorSpaceId
    coverage_of_target_pct: float


class GamutCoverageResponse(BaseModel):
    spaces: list[GamutSpaceMetrics]
    pairwise_overlaps: list[PairwiseOverlap]
    spectral_locus_xy: list[tuple[int, float, float]]


class PatchDeltaEResult(BaseModel):
    index: int
    name: str
    reference_srgb: tuple[float, float, float]
    graded_srgb: tuple[float, float, float]
    reference_xyY: tuple[float, float, float]
    graded_xyY: tuple[float, float, float]
    reference_oklch: tuple[float, float, float]
    graded_oklch: tuple[float, float, float]
    delta_e_2000: float
    delta_e_oklab: float
    out_of_gamut: bool


class ToneCurveSample(BaseModel):
    ev: float
    scene_linear: float
    sdr_100_nits: float
    sdr_100_signal: float
    hdr_1000_nits: float
    hdr_1000_pq: float
    hdr_4000_nits: float
    hdr_4000_pq: float


class ScopeColumn(BaseModel):
    column: int
    zone: str
    r_ire: float
    g_ire: float
    b_ire: float
    luma_ire: float


class LatticeVertex(BaseModel):
    index: int
    src_rgb: tuple[float, float, float]
    graded_rgb: tuple[float, float, float]
    oklab_pos: tuple[float, float, float]
    out_of_gamut: bool


class GradePipelineRequest(BaseModel):
    grade: GradeParameters = Field(default_factory=GradeParameters)
    include_lattice: bool = Field(True, description="Include 9x9x9 deformable LUT lattice vertices")
    lattice_grid: int = Field(9, ge=3, le=11)


class GradePipelineResponse(BaseModel):
    grade: GradeParameters
    cdl_slope: tuple[float, float, float]
    cdl_offset: tuple[float, float, float]
    cdl_power: tuple[float, float, float]
    cdl_saturation: float
    mean_delta_e_2000: float
    max_delta_e_2000: float
    p95_delta_e_2000: float
    mean_delta_e_oklab: float
    out_of_gamut_patch_count: int
    highlight_clip_pct: float
    shadow_crush_pct: float
    patches: list[PatchDeltaEResult]
    tone_curve: list[ToneCurveSample]
    parade_scopes: list[ScopeColumn]
    lattice: list[LatticeVertex]


class ExportLutRequest(BaseModel):
    title: str = Field("Prism_ACES20_Master_Grade", min_length=1, max_length=80)
    lut_size: Literal[17, 33] = Field(33, description="3D LUT cube resolution per axis (17 or 33)")
    grade: GradeParameters = Field(default_factory=GradeParameters)
    include_full_cube: bool = Field(True, description="Return complete .cube text payload")


class ExportLutResponse(BaseModel):
    title: str
    lut_size: int
    entry_count: int
    line_count: int
    sha256: str
    mean_rgb_shift: float
    clipped_entry_pct: float
    cube_preview: str
    cube_content: str | None
    asc_cdl_xml: str


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    aces_pipeline: str
    supported_spaces: list[ColorSpaceId]
    supported_targets: list[TargetDisplayId]
    colorchecker_patches: int


class AcescctRequest(BaseModel):
    rgb: RGBTriplet
    direction: Literal["encode", "decode"] = Field("encode", description="Encode scene-linear AP1 -> ACEScct or decode back")


class AcescctResponse(BaseModel):
    direction: Literal["encode", "decode"]
    input_rgb: tuple[float, float, float]
    output_rgb: tuple[float, float, float]
    ap0_linear_rgb: tuple[float, float, float]
    ap1_linear_rgb: tuple[float, float, float]


class LutEvalSampleResult(BaseModel):
    input_rgb: tuple[float, float, float]
    trilinear_rgb: tuple[float, float, float]
    analytical_rgb: tuple[float, float, float]
    max_channel_error: float


class LutEvalRequest(BaseModel):
    lut_size: Literal[17, 33] = Field(17, description="3D LUT cube size for trilinear evaluation")
    grade: GradeParameters = Field(default_factory=GradeParameters)
    samples: list[RGBTriplet] = Field(..., min_length=1, max_length=64)


class LutEvalResponse(BaseModel):
    lut_size: int
    entry_count: int
    results: list[LutEvalSampleResult]
    max_error_across_samples: float
