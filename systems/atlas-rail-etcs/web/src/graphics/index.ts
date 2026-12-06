export {
  DIURNAL_CROSSOVER_HOURS,
  DIURNAL_KEYFRAME_HOURS,
  evaluateDiurnalAtmosphere,
  SkyDiurnalPMREM,
  type DiurnalSeason,
  type DiurnalKeyframe,
  type DiurnalAtmosphereState,
  type DiurnalLightRig,
} from './proceduralPmrem';

export {
  DisposableRegistry,
  createArchitecturalConcretePbr,
  createGotthardGranitePbr,
  createAlpineBallastPbr,
  createBrushedMetalPbr,
  normalizeBoxProjectedUvs,
  clamp01,
  fbmPeriodic,
  hash2DPeriodic,
  lerp,
  valueNoisePeriodic,
  type DisposableResource,
  type PbrTextureStack,
  type PbrGeneratorOptions,
  type BrushedMetalPreset,
  type BrushedMetalOptions,
} from './proceduralPbrFoundry';

export {
  TERRAIN_SPLAT_FOG_VERTEX_SHADER,
  TERRAIN_SPLAT_FOG_FRAGMENT_SHADER,
  createTerrainSplatFogMaterial,
  updateTerrainSplatUniforms,
  WATER_FRESNEL_VERTEX_SHADER,
  WATER_FRESNEL_FRAGMENT_SHADER,
  createWaterFresnelMaterial,
  updateWaterUniforms,
  ATMOSPHERIC_SKY_VERTEX_SHADER,
  ATMOSPHERIC_SKY_FRAGMENT_SHADER,
  createAtmosphericSkyMaterial,
  updateSkyUniforms,
  VOLUMETRIC_FIELD_VERTEX_SHADER,
  VOLUMETRIC_FIELD_FRAGMENT_SHADER,
  createVolumetricFieldMaterial,
  updateVolumetricFieldUniforms,
  type VolumetricFieldMode,
  type VolumetricFieldOptions,
} from './glslShaderLibrary';

export {
  detectRenderTier,
  createScratchPool,
  clampDeltaTime,
  dampFactor,
  dampValue,
  dampVector3,
  inspectSceneTelemetry,
  publishStageMetrics,
  StudioStageRuntime,
  type RenderTier,
  type StageRenderMode,
  type TvtStageMetrics,
  type RenderTierProfile,
  type StageScratchPool,
  type StudioStageRuntimeOptions,
  type StageFrameCallback,
} from './studioStageRuntime';

export {
  projectWorldToViewport,
  HoverCalloutManager,
  type Vec3Tuple,
  type ProjectedPoint2D,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type CalloutFilterState,
} from './spatialToolsOverlay';

export {
  ACTIVE_BALISE_XS,
  DISPATCH_PLATFORM_POS,
  LivingRailActorsRig,
  type LivingActorsUpdateInput,
} from './livingRailActors';
