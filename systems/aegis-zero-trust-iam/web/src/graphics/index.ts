export {
  ClinicalDaylightPMREM,
  AtelierSoftboxPMREM,
  type StudioPmremRig,
} from "./proceduralPmrem";

export {
  DisposableRegistry,
  createItalianTravertinePbr,
  createArchitecturalConcretePbr,
  createBrushedMetalPbr,
  createCurtainWallMullionPbr,
  createOpticalBreadboardPbr,
  type PbrTextureStack,
} from "./proceduralPbrFoundry";

export {
  createSectionCutawayMaterial,
  updateSectionCutawayUniforms,
  createVolumetricFieldMaterial,
  updateVolumetricFieldUniforms,
} from "./glslShaderLibrary";

export {
  createAirlockGateShockwaveMaterial,
  createSvidTokenStreamMaterial,
  createRotundaSkylightMaterial,
} from "./citadelShaders";

export {
  StudioStageRuntime,
  detectRenderTier,
  clampDeltaTime,
  dampFactor,
  dampValue,
  dampVector3,
  inspectSceneTelemetry,
  publishStageMetrics,
  type RenderTier,
  type RenderTierProfile,
  type TvtStageMetrics,
  type StageScratchPool,
} from "./studioStageRuntime";

export {
  isIntegratedGpuRenderer,
  shouldEnableLazyBloom,
  loadLazyDiscreteBloom,
  type LazyBloomPipeline,
  type LazyBloomOptions,
} from "./lazyDiscreteBloom";

export {
  projectWorldToViewport,
  type Vec3Tuple,
  type ProjectedPoint2D,
} from "./spatialToolsOverlay";

export {
  createLivingCitadelActors,
  type LivingCitadelEnsemble,
} from "./livingCitadelActors";
