export type Locale = "en" | "vi";

export interface TranslationCatalog {
  brandTitle: string;
  brandSubtitle: string;
  badgeVersion: string;
  tabs: {
    torus: string;
    lawson: string;
    mhd: string;
    imas: string;
  };
  presetsLabel: string;
  camera: {
    torus: string;
    cutaway: string;
    poloidal: string;
  };
  actions: {
    injectFault: string;
    engageHybrid: string;
    resetIter: string;
    copyJson: string;
    copied: string;
    downloadImas: string;
    pauseSim: string;
    playSim: string;
    resetCam: string;
  };
  shortcuts: {
    buttonLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    toggleLang: string;
    toggleHelp: string;
    closeHint: string;
  };
  kpi: {
    fusionPower: string;
    energyGain: string;
    lawsonTriple: string;
    safetyFactor: string;
    greenwaldFrac: string;
    divertorHeat: string;
    confinementTime: string;
    normalizedBeta: string;
    disruptionRisk: string;
    plasmaVolume: string;
    alphaHeating: string;
    kinkWobble: string;
  };
  regimes: {
    SUB_BREAKEVEN: string;
    BREAKEVEN: string;
    HIGH_GAIN: string;
    BURNING_PLASMA: string;
    IGNITION: string;
  };
  stability: {
    STABLE: string;
    MARGINAL: string;
    WARNING: string;
    DISRUPTION_IMMINENT: string;
  };
  verdicts: {
    PROTECTED: string;
    ELEVATED_STRESS: string;
    THERMAL_QUENCH_HAZARD: string;
  };
  mitigationModes: {
    NONE: string;
    MAGNETIC_FEEDBACK: string;
    MGI_SHATTERED_PELLET: string;
    HYBRID_AI_MGI: string;
  };
  controls: {
    deckTitle: string;
    deckHint: string;
    toroidalField: string;
    plasmaCurrent: string;
    coreTemp: string;
    electronDensity: string;
    auxHeating: string;
    zEff: string;
    elongation: string;
    mitigationMode: string;
    kinkSeed: string;
    saddleCoilCurrent: string;
    mgiInventory: string;
    aiLatency: string;
  };
  lawsonSection: {
    title: string;
    subtitle: string;
    curveTitle: string;
    poloidalTitle: string;
    radialTitle: string;
    optimalTemp: string;
    minThreshold: string;
    operatingPoint: string;
    ignitionZone: string;
    burningBand: string;
    breakevenLine: string;
    divertorLimitLabel: string;
    powerBalanceTitle: string;
  };
  mhdSection: {
    title: string;
    subtitle: string;
    controlsTitle: string;
    timelineTitle: string;
    envelopeTitle: string;
    unmitigated: string;
    mitigated: string;
    riskReduction: string;
    kinkSuppression: string;
    runawayCurrent: string;
    haloForce: string;
    radiatedFraction: string;
    troyonCeiling: string;
    aiTriggerMarker: string;
  };
  imasSection: {
    title: string;
    subtitle: string;
    shotNumber: string;
    runId: string;
    checksumLabel: string;
    schemaVersion: string;
    apiReferenceTitle: string;
    payloadTitle: string;
  };
  sceneHud: {
    helicalPitch: string;
    coilsLabel: string;
    dragHint: string;
    fallbackTitle: string;
    fallbackSub: string;
  };
  footer: string;
}

export const TRANSLATIONS: Record<Locale, TranslationCatalog> = {
  en: {
    brandTitle: "AURORA FUSION",
    brandSubtitle: "Magnetic Confinement Tokamak & MHD Disruption Twin",
    badgeVersion: "v3.0 OBSIDIAN",
    tabs: {
      torus: "01 3D Tokamak Torus",
      lawson: "02 Lawson Ignition Q>10",
      mhd: "03 MHD Disruption Control",
      imas: "04 IMAS Discharge Export",
    },
    presetsLabel: "REACTOR BASELINE",
    camera: {
      torus: "TORUS",
      cutaway: "CUTAWAY",
      poloidal: "POLOIDAL",
    },
    actions: {
      injectFault: "Inject Kink Fault",
      engageHybrid: "Engage AI + MGI",
      resetIter: "Reset ITER Q=10",
      copyJson: "Copy IMAS JSON",
      copied: "Copied to Clipboard",
      downloadImas: "Download IDS .json",
      pauseSim: "Pause",
      playSim: "Play",
      resetCam: "Reset Cam",
    },
    shortcuts: {
      buttonLabel: "Shortcuts",
      title: "Studio Keyboard Shortcuts",
      tabs: "Switch diagnostics tabs",
      playPause: "Play / Pause plasma simulation",
      resetCam: "Reset 3D torus camera",
      toggleLang: "Toggle EN / VI language",
      toggleHelp: "Toggle shortcut legend",
      closeHint: "Press Esc to close",
    },
    kpi: {
      fusionPower: "Fusion Power (P_fus)",
      energyGain: "Energy Gain (Q)",
      lawsonTriple: "Lawson n*T*tau_E",
      safetyFactor: "Safety Factor (q95)",
      greenwaldFrac: "Greenwald (f_G)",
      divertorHeat: "Divertor Load (q_div)",
      confinementTime: "IPB98 Confinement",
      normalizedBeta: "Troyon Beta (beta_N)",
      disruptionRisk: "MHD Disruption Risk",
      plasmaVolume: "Plasma Volume",
      alphaHeating: "Alpha Self-Heating",
      kinkWobble: "Kink Displacement",
    },
    regimes: {
      SUB_BREAKEVEN: "SUB-BREAKEVEN",
      BREAKEVEN: "BREAKEVEN Q>=1",
      HIGH_GAIN: "HIGH-GAIN Q>=5",
      BURNING_PLASMA: "BURNING Q>=10",
      IGNITION: "IGNITION Q>=25",
    },
    stability: {
      STABLE: "MHD STABLE",
      MARGINAL: "MARGINAL",
      WARNING: "MHD WARNING",
      DISRUPTION_IMMINENT: "DISRUPTION IMMINENT",
    },
    verdicts: {
      PROTECTED: "VESSEL PROTECTED",
      ELEVATED_STRESS: "ELEVATED THERMAL STRESS",
      THERMAL_QUENCH_HAZARD: "THERMAL QUENCH HAZARD",
    },
    mitigationModes: {
      NONE: "Open-Loop (Unmitigated)",
      MAGNETIC_FEEDBACK: "3D Saddle-Coil AI Feedback",
      MGI_SHATTERED_PELLET: "MGI / SPI Neon Radiative",
      HYBRID_AI_MGI: "Hybrid AI Coils + MGI/SPI",
    },
    controls: {
      deckTitle: "Magnetic & Kinetic Diagnostics",
      deckHint: "Real-time Bosch-Hale D-T + IPB98(y,2) solver",
      toroidalField: "Toroidal Field B_T",
      plasmaCurrent: "Plasma Current I_p",
      coreTemp: "Core Ion Temp T_i0",
      electronDensity: "Electron Density n_e",
      auxHeating: "Auxiliary Heating P_aux",
      zEff: "Effective Charge Z_eff",
      elongation: "Elongation kappa",
      mitigationMode: "MHD Disruption Control",
      kinkSeed: "MHD Kink Seed Perturbation",
      saddleCoilCurrent: "3D Saddle-Coil Current",
      mgiInventory: "MGI Neon/D2 Inventory",
      aiLatency: "AI Precursor Trigger Latency",
    },
    lawsonSection: {
      title: "Lawson Triple-Product Ignition & Flux Equilibrium",
      subtitle: "Bosch-Hale D-T reactivity, Bremsstrahlung boundary & Miller D-shaped poloidal equilibrium",
      curveTitle: "Lawson Triple Product Ignition Curve (n*T*tau_E vs T_i)",
      poloidalTitle: "Poloidal Flux Surfaces & Divertor Heat Load",
      radialTitle: "1D Radial Plasma Profiles (Core rho=0 to Separatrix rho=1)",
      optimalTemp: "Optimal Ignition Temp",
      minThreshold: "Min Ignition Threshold",
      operatingPoint: "Active Discharge",
      ignitionZone: "Self-Sustained Ignition (Q=inf)",
      burningBand: "Burning Plasma (Q=10)",
      breakevenLine: "Scientific Breakeven (Q=1)",
      divertorLimitLabel: "Tungsten Steady Limit 10 MW/m^2",
      powerBalanceTitle: "Thermal Power Balance & IPB98(y,2) Confinement",
    },
    mhdSection: {
      title: "MHD Disruption Forecast & Active Quench Defense",
      subtitle: "Coupled Greenwald density limit, Troyon RWM beta ceiling & sub-10 ms AI saddle-coil + MGI mitigation",
      controlsTitle: "Disruption Mitigation Actuators",
      timelineTitle: "0-50 ms Thermal Quench Heat Load & Kink Attenuation",
      envelopeTitle: "MHD Stability Envelope (q95, Greenwald f_G, Troyon beta_N)",
      unmitigated: "Unmitigated Quench",
      mitigated: "Active AI + MGI Control",
      riskReduction: "Disruption Risk Reduction",
      kinkSuppression: "Kink Wobble Suppression",
      runawayCurrent: "Runaway Electron Current",
      haloForce: "Vessel EM Halo Force",
      radiatedFraction: "Isotropic Radiated Fraction",
      troyonCeiling: "Effective Troyon Limit",
      aiTriggerMarker: "AI Trigger",
    },
    imasSection: {
      title: "ITER IMAS IDS 3.41.0 Discharge Export",
      subtitle: "Deterministic Integrated Modelling & Analysis Suite JSON with canonical SHA-256 verification digest",
      shotNumber: "Discharge Shot Number",
      runId: "IMAS Run ID",
      checksumLabel: "Canonical SHA-256 Digest",
      schemaVersion: "IMAS Data Dictionary",
      apiReferenceTitle: "FastAPI Physics Service Endpoints (Python 3.12)",
      payloadTitle: "Structured IMAS IDS JSON Payload",
    },
    sceneHud: {
      helicalPitch: "Helical Field Pitch q95",
      coilsLabel: "18 Superconducting D-Coils",
      dragHint: "Drag to orbit | Scroll to zoom",
      fallbackTitle: "Tokamak Torus Vector Projection",
      fallbackSub: "Deterministic SVG magnetic-field fallback active",
    },
    footer: "Aurora Fusion v3.0 | ITER/SPARC D-T Physics Twin | Bosch-Hale 1992 + IPB98(y,2) + IMAS 3.41.0",
  },
  vi: {
    brandTitle: "AURORA FUSION",
    brandSubtitle: "Mo Phong Lo Tokamak Giam Giu Tu Truong & Chong Dut Gay MHD",
    badgeVersion: "v3.0 OBSIDIAN",
    tabs: {
      torus: "01 Xuyen Plasma Tokamak 3D",
      lawson: "02 Danh Lua Lawson Q>10",
      mhd: "03 Dieu Khien Dut Gay MHD",
      imas: "04 Xuat Ho So IMAS",
    },
    presetsLabel: "CAU HINH LO PHAN UNG",
    camera: {
      torus: "XUYEN 3D",
      cutaway: "MAT CAT",
      poloidal: "TIET DIEN",
    },
    actions: {
      injectFault: "Kich Hoat Loi Kink",
      engageHybrid: "Bat AI + Khi MGI",
      resetIter: "Dat Lai ITER Q=10",
      copyJson: "Sao Chep IMAS JSON",
      copied: "Da Sao Chep",
      downloadImas: "Tai Tep IDS .json",
      pauseSim: "Tam Dung",
      playSim: "Chay 3D",
      resetCam: "Dat Lai Goc",
    },
    shortcuts: {
      buttonLabel: "Phim Tat",
      title: "Phim Tat Studio",
      tabs: "Chuyen 4 the chan doan",
      playPause: "Chay / Tam dung mo phong plasma",
      resetCam: "Dat lai goc nhin xuyen 3D",
      toggleLang: "Chuyen doi ngon ngu EN / VI",
      toggleHelp: "Bat / Tat bang phim tat",
      closeHint: "Nhan Esc de dong",
    },
    kpi: {
      fusionPower: "Cong Suat Nhiet Hach",
      energyGain: "He So Khuech Dai (Q)",
      lawsonTriple: "Tich Ba Lawson",
      safetyFactor: "He So An Toan (q95)",
      greenwaldFrac: "Ty Le Greenwald (f_G)",
      divertorHeat: "Tai Nhiet Divertor",
      confinementTime: "Thoi Gian Giam Giu IPB98",
      normalizedBeta: "Beta Chuan Hoa (beta_N)",
      disruptionRisk: "Rui Ro Dut Gay MHD",
      plasmaVolume: "The Tich Plasma",
      alphaHeating: "Tu Gia Nhiet Alpha",
      kinkWobble: "Bien Do Dao Dong Kink",
    },
    regimes: {
      SUB_BREAKEVEN: "DUOI HOA VON",
      BREAKEVEN: "HOA VON Q>=1",
      HIGH_GAIN: "HIEU SUAT CAO Q>=5",
      BURNING_PLASMA: "PLASMA CHAY Q>=10",
      IGNITION: "TU DUY TRI Q>=25",
    },
    stability: {
      STABLE: "MHD ON DINH",
      MARGINAL: "CAN BIEN",
      WARNING: "CANH BAO MHD",
      DISRUPTION_IMMINENT: "NGUY CO DUT GAY CAO",
    },
    verdicts: {
      PROTECTED: "BUONG CHAN KHONG AN TOAN",
      ELEVATED_STRESS: "AP LUC NHIET TANG CAO",
      THERMAL_QUENCH_HAZARD: "NGUY CO SOC NHIET DIVERTOR",
    },
    mitigationModes: {
      NONE: "Vong Ho (Khong Can Thiep)",
      MAGNETIC_FEEDBACK: "Cuon Yen Ngua 3D AI",
      MGI_SHATTERED_PELLET: "Phun Khi Neon MGI / SPI",
      HYBRID_AI_MGI: "Ket Hop Cuon AI + MGI/SPI",
    },
    controls: {
      deckTitle: "Chan Doan Tu Truong & Dong Hoc",
      deckHint: "Bo giai Bosch-Hale D-T + IPB98(y,2) thoi gian thuc",
      toroidalField: "Tu Truong Xuyen B_T",
      plasmaCurrent: "Dong Dien Plasma I_p",
      coreTemp: "Nhiet Do Ion Loi T_i0",
      electronDensity: "Mat Do Electron n_e",
      auxHeating: "Gia Nhiet Phu P_aux",
      zEff: "Dien Tich Hieu Dung Z_eff",
      elongation: "Do Keo Dai kappa",
      mitigationMode: "Che Do Giam Thieu MHD",
      kinkSeed: "Nhieu Kich Kink MHD",
      saddleCoilCurrent: "Dong Cuon Yen Ngua 3D",
      mgiInventory: "Luong Khi Neon/D2 MGI",
      aiLatency: "Do Tre Phat Hien AI",
    },
    lawsonSection: {
      title: "Tich Ba Lawson & Can Bang Mat Tu Thong",
      subtitle: "Do phan ung Bosch-Hale D-T, rao buc xa Bremsstrahlung & tiet dien chu D Miller",
      curveTitle: "Duong Cong Danh Lua Lawson (n*T*tau_E theo T_i)",
      poloidalTitle: "Mat Tu Thong Tiet Dien & Tai Nhiet Divertor",
      radialTitle: "Bien Dang Xuyen Tam 1D (Loi rho=0 den Bien rho=1)",
      optimalTemp: "Nhiet Do Danh Lua Toi Uu",
      minThreshold: "Nguong Danh Lua Toi Thieu",
      operatingPoint: "Diem Van Hanh Hien Tai",
      ignitionZone: "Vung Tu Duy Tri (Q=vo cuc)",
      burningBand: "Plasma Chay (Q=10)",
      breakevenLine: "Nguong Hoa Von (Q=1)",
      divertorLimitLabel: "Gioi Han Vonfram 10 MW/m^2",
      powerBalanceTitle: "Can Bang Cong Suat Nhiet & Giam Giu IPB98(y,2)",
    },
    mhdSection: {
      title: "Du Bao Dut Gay MHD & Phong Thu Soc Nhiet",
      subtitle: "Ket hop gioi han mat do Greenwald, tran Troyon beta_N & cuon AI + phun khi MGI duoi 10 ms",
      controlsTitle: "Bo Chap Hanh Giam Thieu Dut Gay",
      timelineTitle: "Dien Bien Soc Nhiet & Dao Dong Kink (0-50 ms)",
      envelopeTitle: "Mien On Dinh MHD (q95, Greenwald f_G, Troyon beta_N)",
      unmitigated: "Khong Giam Thieu",
      mitigated: "Dieu Khien AI + MGI",
      riskReduction: "Giam Rui Ro Dut Gay",
      kinkSuppression: "Triet Tieu Dao Dong Kink",
      runawayCurrent: "Dong Electron Chay Tron",
      haloForce: "Luc Tu Truong Halo",
      radiatedFraction: "Ty Le Buc Xa Dang Huong",
      troyonCeiling: "Tran Troyon Hieu Dung",
      aiTriggerMarker: "Kich Hoat AI",
    },
    imasSection: {
      title: "Xuat Ho So Phong Dien ITER IMAS IDS 3.41.0",
      subtitle: "Du lieu JSON chuan hoa IMAS kem ma kiem tra toan ven SHA-256 tat dinh",
      shotNumber: "So Hieu Luot Phong Dien",
      runId: "Ma Phien Chay IMAS",
      checksumLabel: "Ma Bam SHA-256 Chuan",
      schemaVersion: "Tu Dien Du Lieu IMAS",
      apiReferenceTitle: "Cong API Vat Ly FastAPI (Python 3.12)",
      payloadTitle: "Cau Truc Du Lieu IMAS IDS JSON",
    },
    sceneHud: {
      helicalPitch: "Buoc Xoan Tu Truong q95",
      coilsLabel: "18 Cuon Sieu Dan Hinh Chu D",
      dragHint: "Keo de xoay 3D | Cuon de thu phong",
      fallbackTitle: "Hinh Chieu Vector Xuyen Tokamak",
      fallbackSub: "Che do du phong SVG tu truong tat dinh",
    },
    footer: "Aurora Fusion v3.0 | Mo Phong Vat Ly ITER/SPARC D-T | Bosch-Hale 1992 + IPB98(y,2) + IMAS 3.41.0",
  },
};
