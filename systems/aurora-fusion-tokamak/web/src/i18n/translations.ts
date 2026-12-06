export type Locale = "en" | "vi";

export interface TranslationCatalog {
  brandTitle: string;
  brandSubtitle: string;
  badgeVersion: string;
  twinModeBadge: string;
  tabs: {
    torus: string;
    lawson: string;
    compare: string;
    mhd: string;
    imas: string;
  };
  presetsLabel: string;
  camera: {
    hero: string;
    poloidal: string;
    divertor: string;
    nbiTop: string;
  };
  lighting: {
    burn: string;
    inspection: string;
    cryoQuench: string;
  };
  visualModes: {
    burn: string;
    flux: string;
    elm: string;
    quench: string;
  };
  actions: {
    injectFault: string;
    engageHybrid: string;
    resetIter: string;
    cutawayOn: string;
    cutawayOff: string;
    deepLab: string;
    closeDrawer: string;
    printReport: string;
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
    visualModeLabel: string;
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
  compareSection: {
    title: string;
    subtitle: string;
    loadBtn: string;
    activeTag: string;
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
  activityDirector: {
    barLabel: string;
    autoCycleOn: string;
    autoCycleOff: string;
    phases: {
      coil_charge: string;
      nbi_heating: string;
      elm_stabilize: string;
      ignition_q10: string;
    };
  };
  stageTools: {
    soundOff: string;
    soundOn: string;
    soundUnavailable: string;
    tourOff: string;
    tourOn: string;
    tourStops: {
      cryostat: string;
      physicist: string;
      nbi_injectors: string;
      plasma_core: string;
    };
  };
  footer: string;
}

export const TRANSLATIONS: Record<Locale, TranslationCatalog> = {
  en: {
    brandTitle: "AURORA FUSION",
    brandSubtitle: "Cadarache ITER Tokamak & MHD Disruption Studio",
    badgeVersion: "CADARACHE v4",
    twinModeBadge: "DETERMINISTIC TWIN",
    tabs: {
      torus: "3D Tokamak",
      lawson: "Lawson Q>10",
      compare: "4-Machine Compare",
      mhd: "MHD Quench Lab",
      imas: "IMAS & A4 Report",
    },
    presetsLabel: "REACTOR BASELINE",
    camera: {
      hero: "Hero",
      poloidal: "Cutaway",
      divertor: "Divertor",
      nbiTop: "Top View",
    },
    lighting: {
      burn: "Burn Mode",
      inspection: "Hall Noon",
      cryoQuench: "Cryo Quench",
    },
    visualModes: {
      burn: "Plasma Burn",
      flux: "Flux Surfaces",
      elm: "ELM Kink",
      quench: "Neon MGI",
    },
    actions: {
      injectFault: "Inject 2/1 Kink",
      engageHybrid: "Fire Neon MGI",
      resetIter: "Reset ITER",
      cutawayOn: "Cutaway 270",
      cutawayOff: "Closed 360",
      deepLab: "Deep Lab",
      closeDrawer: "Close",
      printReport: "Print A4 Pulse PDF",
      copyJson: "Copy IMAS JSON",
      copied: "Copied",
      downloadImas: "Download .json",
      pauseSim: "Pause",
      playSim: "Play",
      resetCam: "Reset Cam",
    },
    shortcuts: {
      buttonLabel: "Keys",
      title: "Studio Keyboard Shortcuts",
      tabs: "Switch 4 camera presets (1-4)",
      playPause: "Play / Pause plasma simulation",
      resetCam: "Reset 3D sector camera",
      toggleLang: "Toggle EN / VI language",
      toggleHelp: "Toggle shortcut legend",
      closeHint: "Press Esc to close",
    },
    kpi: {
      fusionPower: "Fusion P_fus",
      energyGain: "Gain (Q)",
      lawsonTriple: "Lawson n*T*tau",
      safetyFactor: "Safety q95",
      greenwaldFrac: "Greenwald f_G",
      divertorHeat: "Divertor q_div",
      confinementTime: "IPB98 tau_E",
      normalizedBeta: "Troyon beta_N",
      disruptionRisk: "MHD Risk",
      plasmaVolume: "Plasma Volume",
      alphaHeating: "Alpha Heating",
      kinkWobble: "Kink Wobble",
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
      DISRUPTION_IMMINENT: "DISRUPTION ALERT",
    },
    verdicts: {
      PROTECTED: "VESSEL PROTECTED",
      ELEVATED_STRESS: "ELEVATED STRESS",
      THERMAL_QUENCH_HAZARD: "QUENCH HAZARD",
    },
    mitigationModes: {
      NONE: "Open-Loop",
      MAGNETIC_FEEDBACK: "3D Saddle AI",
      MGI_SHATTERED_PELLET: "MGI / SPI Neon",
      HYBRID_AI_MGI: "Hybrid AI+MGI",
    },
    controls: {
      deckTitle: "Plasma & Magnetics Deck",
      deckHint: "Bosch-Hale D-T + IPB98(y,2) + Eich Divertor",
      toroidalField: "Toroidal Field B_T",
      plasmaCurrent: "Plasma Current I_p",
      coreTemp: "Core Ion Temp T_i0",
      electronDensity: "Density n_e",
      auxHeating: "NBI / Aux P_aux",
      zEff: "Impurity Z_eff",
      elongation: "Elongation kappa",
      mitigationMode: "MHD Mitigation Mode",
      kinkSeed: "MHD Kink Seed",
      saddleCoilCurrent: "Saddle-Coil Current",
      mgiInventory: "MGI Neon Inventory",
      aiLatency: "AI Trigger Latency",
      visualModeLabel: "3D Plasma Physics Overlay",
    },
    lawsonSection: {
      title: "Lawson Triple-Product Ignition & Flux Equilibrium",
      subtitle: "Bosch-Hale D-T reactivity, 4.4 keV Bremsstrahlung wall & Miller D-shaped equilibrium",
      curveTitle: "Lawson Ignition Curve (n*T*tau_E vs T_i)",
      poloidalTitle: "Poloidal Flux Surfaces & Divertor Load",
      radialTitle: "1D Radial Plasma Profiles (rho=0 to rho=1)",
      optimalTemp: "Optimal Temp",
      minThreshold: "Min Ignition",
      operatingPoint: "Active Shot",
      ignitionZone: "Ignition (Q=inf)",
      burningBand: "Burning (Q=10)",
      breakevenLine: "Breakeven (Q=1)",
      divertorLimitLabel: "Tungsten Steady Limit 10 MW/m^2",
      powerBalanceTitle: "Thermal Power Balance & IPB98(y,2)",
    },
    compareSection: {
      title: "4-Machine Fusion Physics Comparator",
      subtitle: "Side-by-side Bosch-Hale + IPB98(y,2) benchmark across ITER, SPARC, JET DTE2 & EU-DEMO",
      loadBtn: "Load Preset",
      activeTag: "ACTIVE",
    },
    mhdSection: {
      title: "Greenwald & MHD Disruption Control Lab",
      subtitle: "3D Saddle-Coil RWM feedback + cryogenic Neon MGI/SPI quenching over 0-50 ms",
      controlsTitle: "Disruption Actuators",
      timelineTitle: "0-50 ms Quench Heat Flux & Kink Damping",
      envelopeTitle: "MHD Stability Envelope (q95, f_G, beta_N)",
      unmitigated: "Unmitigated",
      mitigated: "AI + MGI Active",
      riskReduction: "Risk Reduction",
      kinkSuppression: "Kink Suppression",
      runawayCurrent: "Runaway Current",
      haloForce: "EM Halo Force",
      radiatedFraction: "Radiated Fraction",
      troyonCeiling: "Troyon Limit",
      aiTriggerMarker: "AI Trigger",
    },
    imasSection: {
      title: "ITER IMAS IDS 3.41.0 & A4 Pulse Report",
      subtitle: "Deterministic IMAS JSON with RFC 8785 SHA-256 verification digest & printable A4 brief",
      shotNumber: "Shot Number",
      runId: "Run ID",
      checksumLabel: "Canonical SHA-256 Digest",
      schemaVersion: "IMAS DD",
      apiReferenceTitle: "FastAPI Physics Service Endpoints (Python 3.12)",
      payloadTitle: "IMAS IDS JSON Payload",
    },
    sceneHud: {
      helicalPitch: "Helical q95",
      coilsLabel: "18x Nb3Sn D-Coils",
      dragHint: "Click Plasma/MGI · Drag Orbit · Ctrl+Wheel Zoom",
      fallbackTitle: "Tokamak Torus Projection",
      fallbackSub: "WebGL fallback active",
    },
    activityDirector: {
      barLabel: "LIVING STAGE",
      autoCycleOn: "Auto: ON",
      autoCycleOff: "Auto: OFF",
      phases: {
        coil_charge: "01 Coil Charge",
        nbi_heating: "02 NBI Heating",
        elm_stabilize: "03 ELM Stabilize",
        ignition_q10: "04 Ignition Q>10",
      },
    },
    stageTools: {
      soundOff: "Sound: OFF",
      soundOn: "Sound: ON",
      soundUnavailable: "Sound: N/A",
      tourOff: "Tour",
      tourOn: "Tour: ON",
      tourStops: {
        cryostat: "Cryostat 270",
        physicist: "Chief Physicist",
        nbi_injectors: "Dual NBI Ports",
        plasma_core: "Burning Core",
      },
    },
    footer: "Aurora Fusion v4.0 | Cadarache ITER/SPARC Digital Twin | WebGPU 50K MHD + Bosch-Hale 1992 + IPB98(y,2)",
  },
  vi: {
    brandTitle: "AURORA FUSION",
    brandSubtitle: "Lo Tokamak Cadarache & Kiem Soat MHD",
    badgeVersion: "CADARACHE v4",
    twinModeBadge: "BAN SAO TAT DINH",
    tabs: {
      torus: "Tokamak 3D",
      lawson: "Danh Lua Q>10",
      compare: "So Sanh 4 Lo",
      mhd: "Phong Thu MHD",
      imas: "IMAS & Bao Cao A4",
    },
    presetsLabel: "CAU HINH LO",
    camera: {
      hero: "Tong",
      poloidal: "Mat Cat",
      divertor: "Divertor",
      nbiTop: "Tren",
    },
    lighting: {
      burn: "Chay Lo",
      inspection: "Den Ham",
      cryoQuench: "Phun Lanh",
    },
    visualModes: {
      burn: "Plasma Chay",
      flux: "Mat Tu Thong",
      elm: "Loi ELM/Kink",
      quench: "Phun Neon",
    },
    actions: {
      injectFault: "Kich Loi 2/1",
      engageHybrid: "Phun MGI Neon",
      resetIter: "Dat ITER",
      cutawayOn: "Cat 270",
      cutawayOff: "Dong 360",
      deepLab: "Phong Lab",
      closeDrawer: "Dong",
      printReport: "In Bao Cao A4",
      copyJson: "Chep JSON",
      copied: "Da Chep",
      downloadImas: "Tai .json",
      pauseSim: "Dung",
      playSim: "Chay",
      resetCam: "Dat Goc",
    },
    shortcuts: {
      buttonLabel: "Phim",
      title: "Phim Tat Studio",
      tabs: "Chuyen 4 goc camera (1-4)",
      playPause: "Chay / Dung mo phong plasma",
      resetCam: "Dat lai goc nhin 3D",
      toggleLang: "Doi ngon ngu EN / VI",
      toggleHelp: "Bat / Tat bang phim tat",
      closeHint: "Nhan Esc de dong",
    },
    kpi: {
      fusionPower: "Cong Suat P_fus",
      energyGain: "He So Q",
      lawsonTriple: "Tich Lawson",
      safetyFactor: "An Toan q95",
      greenwaldFrac: "Greenwald f_G",
      divertorHeat: "Tai q_div",
      confinementTime: "Giam Giu tau_E",
      normalizedBeta: "Troyon beta_N",
      disruptionRisk: "Rui Ro MHD",
      plasmaVolume: "The Tich",
      alphaHeating: "Nhiet Alpha",
      kinkWobble: "Dao Dong Kink",
    },
    regimes: {
      SUB_BREAKEVEN: "DUOI HOA VON",
      BREAKEVEN: "HOA VON Q>=1",
      HIGH_GAIN: "CAO Q>=5",
      BURNING_PLASMA: "CHAY Q>=10",
      IGNITION: "TU DUY TRI",
    },
    stability: {
      STABLE: "MHD ON DINH",
      MARGINAL: "CAN BIEN",
      WARNING: "CANH BAO MHD",
      DISRUPTION_IMMINENT: "NGUY CO CAO",
    },
    verdicts: {
      PROTECTED: "BUONG AN TOAN",
      ELEVATED_STRESS: "AP LUC TANG",
      THERMAL_QUENCH_HAZARD: "SOC NHIET CAO",
    },
    mitigationModes: {
      NONE: "Vong Ho",
      MAGNETIC_FEEDBACK: "Cuon AI 3D",
      MGI_SHATTERED_PELLET: "Phun MGI Neon",
      HYBRID_AI_MGI: "AI + MGI",
    },
    controls: {
      deckTitle: "Dieu Khien Tu Truong",
      deckHint: "Bosch-Hale D-T + IPB98(y,2) + Divertor",
      toroidalField: "Tu Truong B_T",
      plasmaCurrent: "Dong Plasma I_p",
      coreTemp: "Nhiet Ion T_i0",
      electronDensity: "Mat Do n_e",
      auxHeating: "Gia Nhiet P_aux",
      zEff: "Tap Chat Z_eff",
      elongation: "Keo Dai kappa",
      mitigationMode: "Giam Thieu Dut Gay MHD",
      kinkSeed: "Nhieu Kink MHD",
      saddleCoilCurrent: "Dong Cuon AI",
      mgiInventory: "Luong Neon MGI",
      aiLatency: "Do Tre AI",
      visualModeLabel: "Che Do Hien Thi Plasma 3D",
    },
    lawsonSection: {
      title: "Tich Ba Lawson & Can Bang Mat Tu Thong",
      subtitle: "Do phan ung Bosch-Hale D-T, rao buc xa 4.4 keV & tiet dien D Miller",
      curveTitle: "Duong Cong Danh Lua Lawson (n*T*tau_E)",
      poloidalTitle: "Mat Tu Thong & Tai Nhiet Divertor",
      radialTitle: "Bien Dang Xuyen Tam 1D (rho=0 den rho=1)",
      optimalTemp: "Nhiet Toi Uu",
      minThreshold: "Nguong Min",
      operatingPoint: "Luot Hien Tai",
      ignitionZone: "Danh Lua (Q=inf)",
      burningBand: "Chay (Q=10)",
      breakevenLine: "Hoa Von (Q=1)",
      divertorLimitLabel: "Gioi Han Vonfram 10 MW/m^2",
      powerBalanceTitle: "Can Bang Cong Suat & IPB98(y,2)",
    },
    compareSection: {
      title: "So Sanh Vat Ly 4 Lo Nhiet Hach",
      subtitle: "Doi chieu Bosch-Hale + IPB98(y,2) giua ITER, SPARC, JET DTE2 & EU-DEMO",
      loadBtn: "Nap Lo",
      activeTag: "DANG CHON",
    },
    mhdSection: {
      title: "Phong Lab Chong Dut Gay Greenwald & MHD",
      subtitle: "Cuon yen ngua AI 3D + phun khi Neon MGI/SPI giam soc nhiet 0-50 ms",
      controlsTitle: "Bo Chap Hanh Giam Thieu",
      timelineTitle: "Dien Bien Soc Nhiet & Kink (0-50 ms)",
      envelopeTitle: "Mien On Dinh MHD (q95, f_G, beta_N)",
      unmitigated: "Khong Can Thiep",
      mitigated: "AI + MGI",
      riskReduction: "Giam Rui Ro",
      kinkSuppression: "Triet Kink",
      runawayCurrent: "Dong Chay Tron",
      haloForce: "Luc Halo EM",
      radiatedFraction: "Buc Xa Neon",
      troyonCeiling: "Tran Troyon",
      aiTriggerMarker: "Kich AI",
    },
    imasSection: {
      title: "Xuat Ho So ITER IMAS 3.41.0 & Bao Cao A4",
      subtitle: "Du lieu JSON IMAS kem ma bam SHA-256 tat dinh va ban in bao cao xung A4",
      shotNumber: "So Luot",
      runId: "Ma Phien",
      checksumLabel: "Ma Bam SHA-256 Chuan",
      schemaVersion: "IMAS DD",
      apiReferenceTitle: "Cong API Vat Ly FastAPI (Python 3.12)",
      payloadTitle: "Du Lieu IMAS IDS JSON",
    },
    sceneHud: {
      helicalPitch: "Xoan q95",
      coilsLabel: "18 Cuon Nb3Sn",
      dragHint: "Bam Plasma/MGI · Keo Xoay · Ctrl+Cuon",
      fallbackTitle: "Hinh Chieu Xuyen Tokamak",
      fallbackSub: "Che do du phong WebGL",
    },
    activityDirector: {
      barLabel: "KỊCH BẢN",
      autoCycleOn: "Tự Động: BẬT",
      autoCycleOff: "Tự Động: TẮT",
      phases: {
        coil_charge: "01 Nạp Từ Trường Siêu Dẫn",
        nbi_heating: "02 Bơm Chùm Hạt 150M °C",
        elm_stabilize: "03 Ổn Định Bất Ổn MHD",
        ignition_q10: "04 Đánh Lửa Nhiệt Hạch Q>10",
      },
    },
    stageTools: {
      soundOff: "Âm: TẮT",
      soundOn: "Âm: BẬT",
      soundUnavailable: "Âm: N/A",
      tourOff: "Tham Quan",
      tourOn: "Tham Quan: BẬT",
      tourStops: {
        cryostat: "Vỏ Lạnh Cryostat",
        physicist: "Chuyên Gia Plasma",
        nbi_injectors: "Chùm Hạt NBI Kép",
        plasma_core: "Lõi Plasma Q>10",
      },
    },
    footer: "Aurora Fusion v4.0 | Lo Tokamak Cadarache | WebGPU 50K MHD + Bosch-Hale 1992 + IPB98(y,2)",
  },
};
