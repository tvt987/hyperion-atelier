import type { CameraPreset, FormationType, Language } from '../engine/types';

export interface Translations {
  appCode: string;
  appTitle: string;
  appSubtitle: string;
  engineBadge: string;
  tabs: {
    airspace: string;
    orcaSlam: string;
    consensus: string;
    mavlink: string;
  };
  formations: Record<FormationType, { label: string; short: string; role: string }>;
  cameras: Record<CameraPreset, string>;
  atmosphere: {
    predawn: string;
    noon: string;
    nvgNight: string;
  };
  statusBar: {
    fleet: string;
    minSep: string;
    uwbRmse: string;
    lambda2: string;
    quorum: string;
    safe: string;
    degraded: string;
    collisionFree: string;
    alert: string;
  };
  controls: {
    missionDeck: string;
    formationHeading: string;
    fleetSize: string;
    safetyEnvelope: string;
    rfJammingDome: string;
    jammingActive: string;
    jammingStandby: string;
    jammerPower: string;
    jammerRadius: string;
    jammerSector: string;
    sectorCenter: string;
    sectorEast: string;
    sectorApex: string;
    byzantineSpoofers: string;
    liveMotion: string;
    running: string;
    paused: string;
    reseedMission: string;
    uwbLinksToggle: string;
    lidarWindToggle: string;
    injectByzantineBtn: string;
    clearFaultsBtn: string;
    on: string;
    off: string;
  };
  scene: {
    viewportTag: string;
    cameraLabel: string;
    vioCutawayBtn: string;
    clickHint: string;
    webglFallbackNote: string;
    legendHealthy: string;
    legendUwbFallback: string;
    legendLeader: string;
    legendQuarantined: string;
    legendJammer: string;
    legendUwbMesh: string;
  };
  activityDirector: {
    barLabel: string;
    autoOn: string;
    autoOff: string;
    phases: {
      swarm_launch: string;
      lidar_sar_sweep: string;
      cbf_evade: string;
      target_rtb: string;
    };
  };
  tour: {
    startBtn: string;
    stopBtn: string;
    badgePrefix: string;
    prevBtn: string;
    nextBtn: string;
    ariaLabel: string;
    stops: {
      swarm_hive_ridge: string;
      swarm_cbf_formation: string;
      lidar_canyon_sweep: string;
      tactical_overview: string;
    };
  };
  audio: {
    soundOff: string;
    soundOn: string;
    ariaLabel: string;
  };
  kpis: {
    minSeparation: string;
    vsEnvelope: string;
    orcaInterventions: string;
    reciprocalCorrections: string;
    uwbVsGps: string;
    resilienceGain: string;
    meshAndGdop: string;
    activeAnchors: string;
    raftConsensus: string;
    quarantinedTag: string;
    fleetEndurance: string;
    avgBattery: string;
  };
  deepLabs: {
    heading: string;
    subtitle: string;
    allModules: string;
    orcaLab: string;
    bftLab: string;
    exportLab: string;
    hungarianTitle: string;
    lambda2Title: string;
    cbfTitle: string;
    enduranceTitle: string;
  };
  orcaTab: {
    title: string;
    subtitle: string;
    sepChartTitle: string;
    sepChartDesc: string;
    rmseChartTitle: string;
    rmseChartDesc: string;
    actualMinSep: string;
    safetyEnvelopeLine: string;
    hardFloorLine: string;
    gpsRmseSeries: string;
    uwbSlamSeries: string;
    jammingWindow: string;
    covMatrixTitle: string;
    covMatrixSub: string;
    axisX: string;
    axisY: string;
    axisZ: string;
    trace: string;
    rmse3d: string;
    gdopLabel: string;
    hdopLabel: string;
    vdopLabel: string;
    droneInspectorTitle: string;
    filterAll: string;
    filterUwb: string;
    filterQuarantined: string;
    colId: string;
    colRole: string;
    colNav: string;
    colSep: string;
    colGps: string;
    colUwb: string;
    colJs: string;
    colBattery: string;
    colResidual: string;
    noMatchingDrones: string;
  };
  consensusTab: {
    title: string;
    subtitle: string;
    quorumCardTitle: string;
    bftInvariant: string;
    leaderCardTitle: string;
    termLabel: string;
    epochLabel: string;
    gossipLatency: string;
    attackBenchTitle: string;
    attackBenchSub: string;
    runStressTest: string;
    baselineCol: string;
    underAttackCol: string;
    metricMinSep: string;
    metricGpsRmse: string;
    metricUwbRmse: string;
    metricResilience: string;
    metricFallbackDrones: string;
    metricOrcaReroutes: string;
    metricLeaderFailover: string;
    metricQuarantined: string;
    yes: string;
    no: string;
    none: string;
    residualChartTitle: string;
    residualChartSub: string;
    thresholdLabel: string;
    auditLogTitle: string;
    roundCol: string;
    termCol: string;
    eventCol: string;
    actorCol: string;
    votesCol: string;
    detailCol: string;
    chaosSloTitle: string;
    chaosSloSub: string;
    burnAlertLabel: string;
    hdrP50P999Label: string;
    errorBudgetLabel: string;
    failoverMttrLabel: string;
  };
  mavlinkTab: {
    title: string;
    subtitle: string;
    datumPanelTitle: string;
    presetAirfields: string;
    homeLat: string;
    homeLon: string;
    homeAlt: string;
    cruiseSpeed: string;
    checksumLabel: string;
    waypointsLabel: string;
    nfzGeofence: string;
    included: string;
    omitted: string;
    copyJson: string;
    copied: string;
    copyReplayUrl: string;
    replayCopied: string;
    downloadPlan: string;
    downloadGeoJson: string;
    printDebriefPdf: string;
    tableTitle: string;
    colSeq: string;
    colCommand: string;
    colLabel: string;
    colAlt: string;
    colCoords: string;
    jsonViewerTitle: string;
    curlTitle: string;
  };
  footer: {
    architectureNote: string;
    deterministicParity: string;
  };
  shortcuts: {
    fpsLabel: string;
    title: string;
    tabs: string;
    playPause: string;
    resetCam: string;
    language: string;
    toggleLegend: string;
    close: string;
  };
  docs: {
    launcherLabel: string;
    launcherTitle: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appCode: 'STRATOS // C2-SWARM',
    appTitle: 'Stratos Alpine Swarm',
    appSubtitle: '3D ORCA/CBF Swarm, GPS-Denied UWB-VIO SLAM & Anti-Jamming Consensus',
    engineBadge: 'DETERMINISTIC TWIN',
    tabs: {
      airspace: '01 Canyon 3D',
      orcaSlam: '02 ORCA & UWB',
      consensus: '03 BFT Quorum',
      mavlink: '04 MAVLink & PDF',
    },
    formations: {
      v_wedge: {
        label: 'V-Wedge',
        short: 'ECHELON',
        role: 'Swept chevron with altitude downwash stagger for canyon transit.',
      },
      geodesic_dome: {
        label: 'Geodesic',
        short: 'SHIELD',
        role: 'Fibonacci hemispheric shell for omnidirectional UWB geometry.',
      },
      search_grid: {
        label: 'SAR Grid',
        short: 'SAR-GRID',
        role: 'Dual-altitude checkerboard matrix for alpine SAR sweep overlap.',
      },
      orbit_ring: {
        label: 'Orbit Ring',
        short: 'PERIMETER',
        role: 'Counter-rotating dual loiter rings with continuous UWB baseline.',
      },
    },
    cameras: {
      CANYON_HERO: 'Canyon Hero',
      CHASE: 'Chase POV',
      JAMMER_MACRO: 'Jammer Macro',
      TOP_DOWN: 'Top-Down',
    },
    atmosphere: {
      predawn: '05:45 Dawn',
      noon: '12:30 Noon',
      nvgNight: '21:00 NVG',
    },
    statusBar: {
      fleet: 'FLEET',
      minSep: 'MIN SEP',
      uwbRmse: 'UWB RMSE',
      lambda2: 'LAMBDA-2',
      quorum: 'QUORUM',
      safe: 'SAFE',
      degraded: 'ALERT',
      collisionFree: 'CLEAR',
      alert: 'BREACH',
    },
    controls: {
      missionDeck: 'TACTICAL C2 DECK',
      formationHeading: 'FORMATION',
      fleetSize: 'Fleet Size',
      safetyEnvelope: 'ORCA Safety',
      rfJammingDome: 'RF JAMMER (GPS L1)',
      jammingActive: 'JAMMER ON',
      jammingStandby: 'CLEAR RF',
      jammerPower: 'Jammer ERP',
      jammerRadius: 'Dome Radius',
      jammerSector: 'Threat Sector',
      sectorCenter: 'Core',
      sectorEast: 'East',
      sectorApex: 'Apex',
      byzantineSpoofers: 'Byzantine Faults',
      liveMotion: 'Live Kinematics',
      running: 'RUNNING',
      paused: 'PAUSED',
      reseedMission: 'Reseed',
      uwbLinksToggle: 'UWB Mesh',
      lidarWindToggle: 'LiDAR + Wind',
      injectByzantineBtn: 'Inject Fault',
      clearFaultsBtn: 'Clear Faults',
      on: 'ON',
      off: 'OFF',
    },
    scene: {
      viewportTag: 'ALPINE CANYON 3D',
      cameraLabel: 'Camera Presets',
      vioCutawayBtn: 'VIO Cutaway',
      clickHint: 'Click terrain: move 8x8 Jammer | Click UAV: Byzantine fault',
      webglFallbackNote: '2D Tactical Radar Projection (WebGL Unavailable)',
      legendHealthy: 'GPS Fused',
      legendUwbFallback: 'UWB-VIO Fallback',
      legendLeader: 'Raft Leader',
      legendQuarantined: 'Quarantined',
      legendJammer: 'EW RF Dome',
      legendUwbMesh: 'UWB Link',
    },
    activityDirector: {
      barLabel: 'LIVE OPS',
      autoOn: 'Auto: ON',
      autoOff: 'Auto: OFF',
      phases: {
        swarm_launch: '01 Hive Launch',
        lidar_sar_sweep: '02 LiDAR & UGV Sweep',
        cbf_evade: '03 Anti-Jam CBF Evade',
        target_rtb: '04 Target Lock & RTB',
      },
    },
    tour: {
      startBtn: 'Tour',
      stopBtn: 'Stop Tour',
      badgePrefix: 'TOUR',
      prevBtn: 'Prev',
      nextBtn: 'Next',
      ariaLabel: '4-Stop Guided Cinematic Camera Tour',
      stops: {
        swarm_hive_ridge: '01 Autonomous Swarm Hive & Anti-Jam Radar Ridge',
        swarm_cbf_formation: '02 Quadcopter Swarm CBF Formation',
        lidar_canyon_sweep: '03 LiDAR Canyon Sweep & UGV Laser Sync',
        tactical_overview: '04 Tactical Airspace Overview',
      },
    },
    audio: {
      soundOff: 'Sound: OFF',
      soundOn: 'Sound: ON',
      ariaLabel: 'Toggle Procedural Alpine UAV & LiDAR SAR Foley',
    },
    kpis: {
      minSeparation: 'Min Separation & CBF',
      vsEnvelope: 'Envelope',
      orcaInterventions: 'ORCA & Hungarian Opt',
      reciprocalCorrections: 'Slot transit saved',
      uwbVsGps: 'UWB-VIO vs Jammed GPS',
      resilienceGain: 'Resilience Gain',
      meshAndGdop: 'Mesh Lambda-2 & GDOP',
      activeAnchors: 'Anchors + Peer Links',
      raftConsensus: 'Raft-Gossip Quorum',
      quarantinedTag: 'Isolated',
      fleetEndurance: 'Hover / Cruise Endur',
      avgBattery: 'Avg Pack SoC',
    },
    deepLabs: {
      heading: 'DEEP AUTONOMY TELEMETRY & EXPORT WORKBENCH',
      subtitle: 'Coupled ORCA/CBF kinematics, Hungarian assignment, UWB-VIO covariance, Raft-Gossip BFT & MAVLink/GeoJSON/PDF.',
      allModules: 'All Labs',
      orcaLab: 'ORCA & UWB Lab',
      bftLab: 'BFT Quorum Lab',
      exportLab: 'MAVLink & Export',
      hungarianTitle: 'Hungarian Optimal Slot Cost',
      lambda2Title: 'RF Algebraic Connectivity (lambda_2)',
      cbfTitle: 'CBF Safety Barrier Margin',
      enduranceTitle: 'Multi-Rotor Endurance Profile',
    },
    orcaTab: {
      title: 'ORCA / CBF Collision Avoidance & UWB-VIO SLAM Lab',
      subtitle: 'Pairwise Euclidean clearance, Hungarian slot optimization, and 3x3 Fisher covariance under GPS L1 denial.',
      sepChartTitle: 'Min Inter-UAV Separation (m) vs ORCA Safety Envelope',
      sepChartDesc: 'Deterministic pairwise floor with unilateral Byzantine avoidance escalation',
      rmseChartTitle: 'UWB-VIO Localization RMSE (cm) vs Jammed GPS',
      rmseChartDesc: 'GPS L1 C/A degradation vs 6.5 GHz cooperative UWB DS-TWR EKF estimator',
      actualMinSep: 'Min Separation (m)',
      safetyEnvelopeLine: 'ORCA Envelope (m)',
      hardFloorLine: 'Hard Collision Floor',
      gpsRmseSeries: 'GPS L1 RMSE (cm)',
      uwbSlamSeries: 'UWB-VIO RMSE (cm)',
      jammingWindow: 'RF Jamming Active',
      covMatrixTitle: '3x3 UWB EKF Covariance & Graph Connectivity',
      covMatrixSub: 'Analytical inverse of Fisher Information I = H^T W H + P_imu^-1 + Laplacian lambda_2',
      axisX: 'East Var (P_xx)',
      axisY: 'Alt Var (P_yy)',
      axisZ: 'North Var (P_zz)',
      trace: 'Cov Trace',
      rmse3d: '3D RMS Error',
      gdopLabel: 'GDOP',
      hdopLabel: 'HDOP',
      vdopLabel: 'VDOP',
      droneInspectorTitle: 'Per-UAV Flight, VIO & Trust Telemetry',
      filterAll: 'All UAVs',
      filterUwb: 'UWB-VIO',
      filterQuarantined: 'Isolated',
      colId: 'UAV ID',
      colRole: 'Consensus',
      colNav: 'Nav Mode',
      colSep: 'Min Dist',
      colGps: 'GPS RMSE',
      colUwb: 'UWB RMSE',
      colJs: 'Jam J/S',
      colBattery: 'Battery',
      colResidual: 'UWB Resid',
      noMatchingDrones: 'No UAVs match the active telemetry filter.',
    },
    consensusTab: {
      title: 'Decentralized Anti-Jamming Raft-Gossip BFT Quorum Lab',
      subtitle: 'Physical-layer UWB ranging residual verification isolating Byzantine spoofers while protecting jammed peers.',
      quorumCardTitle: 'BFT Quorum Safety Envelope',
      bftInvariant: 'Invariant: f < N / 3',
      leaderCardTitle: 'Active Raft Coordinator',
      termLabel: 'Term',
      epochLabel: 'Epoch',
      gossipLatency: 'Gossip Conv',
      attackBenchTitle: 'Clear Spectrum vs Contested RF Jamming + BFT Stress',
      attackBenchSub: 'Same deterministic LCG-32 seed comparing clear baseline against active EW dome + spoofers',
      runStressTest: 'Inject Peak Jamming (54 dBm)',
      baselineCol: 'Clear Baseline',
      underAttackCol: 'Jamming + BFT',
      metricMinSep: 'Min Separation (m)',
      metricGpsRmse: 'GPS L1 RMSE (cm)',
      metricUwbRmse: 'UWB-VIO RMSE (cm)',
      metricResilience: 'UWB Resilience Gain',
      metricFallbackDrones: 'UAVs on UWB-VIO',
      metricOrcaReroutes: 'ORCA Corrections',
      metricLeaderFailover: 'Leader Failover',
      metricQuarantined: 'Quarantined Nodes',
      yes: 'TRIGGERED',
      no: 'STABLE',
      none: 'NONE',
      residualChartTitle: 'UWB Range Residual Cross-Check (m) by UAV',
      residualChartSub: 'Nodes exceeding 2.40 m residual for 2 rounds are quarantined from gossip & ORCA trust',
      thresholdLabel: 'Quarantine Threshold (2.40 m)',
      auditLogTitle: 'Decentralized Raft-Gossip Event Audit Log',
      roundCol: 'Rnd',
      termCol: 'Term',
      eventCol: 'Event',
      actorCol: 'Actor',
      votesCol: 'Quorum',
      detailCol: 'Protocol Detail',
      chaosSloTitle: 'Gil Tene HDR Latency & Quorum Error-Budget Burn-Rate (SRE v5)',
      chaosSloSub: 'Deterministic SplitMix32 UWB-VIO + Raft-Gossip fault injector (240 ticks) under RF jamming & Byzantine loss',
      burnAlertLabel: 'SRE Multi-Window Alert',
      hdrP50P999Label: 'HDR Latency (p50 / p99 / p99.9)',
      errorBudgetLabel: '99.9% Quorum Budget Left',
      failoverMttrLabel: 'Leader Failover MTTR',
    },
    mavlinkTab: {
      title: 'MAVLink v2 .plan, RFC 7946 GeoJSON & A4 Debrief Exporter',
      subtitle: 'Converts ENU swarm corridors and RF NFZ domes into signed QGroundControl .plan, GeoJSON & A4 tactical PDF.',
      datumPanelTitle: 'WGS-84 Datum & Flight Parameters',
      presetAirfields: 'Sector Presets',
      homeLat: 'Home Latitude (deg)',
      homeLon: 'Home Longitude (deg)',
      homeAlt: 'Home Elevation AMSL (m)',
      cruiseSpeed: 'ORCA Cruise Speed (m/s)',
      checksumLabel: 'SHA-256 Integrity Digest',
      waypointsLabel: 'Mission Items',
      nfzGeofence: 'RF NFZ Circle',
      included: 'EMBEDDED',
      omitted: 'DISABLED',
      copyJson: 'Copy .plan',
      copied: 'Copied',
      copyReplayUrl: 'Copy ?replay= Proof',
      replayCopied: 'Replay URL Copied',
      downloadPlan: 'Download .plan',
      downloadGeoJson: 'Download GeoJSON',
      printDebriefPdf: 'A4 Debrief PDF',
      tableTitle: 'Compiled MAVLink v2 Command Sequence',
      colSeq: 'Seq',
      colCommand: 'MAV_CMD',
      colLabel: 'Waypoint Label',
      colAlt: 'Rel Alt',
      colCoords: 'WGS-84 Coordinates',
      jsonViewerTitle: 'QGroundControl .plan JSON Artifact',
      curlTitle: 'FastAPI Backend Export Request (OpenAPI 3.1.0)',
    },
    footer: {
      architectureNote: 'STRATOS v5.0 // FastAPI Python 3.12 + React 19 + Three.js WebGL2',
      deterministicParity: '1:1 LCG-32, ORCA/CBF, Hungarian, HDR SLO & ?replay= SHA-256 // Zero External CDN',
    },
    shortcuts: {
      fpsLabel: 'FRAME TELEMETRY',
      title: 'Studio Shortcuts',
      tabs: 'Switch Camera Presets (1-4)',
      playPause: 'Play / Pause Swarm',
      resetCam: 'Reset 3D Camera',
      language: 'Toggle EN / VI',
      toggleLegend: 'Toggle Shortcuts',
      close: 'Close',
    },
    docs: {
      launcherLabel: 'Docs & Tech',
      launcherTitle: 'Open Engineering Documentation Dossier (4 Docs)',
    },
  },
  vi: {
    appCode: 'STRATOS // CHI HUY BAY',
    appTitle: 'Stratos Alpine Swarm',
    appSubtitle: 'Doi hinh 3D ORCA/CBF, UWB-VIO Mat GPS & Dong thuan BFT',
    engineBadge: 'BAN SAO SO',
    tabs: {
      airspace: '01 Hem nui 3D',
      orcaSlam: '02 ORCA & UWB',
      consensus: '03 BFT Quorum',
      mavlink: '04 MAVLink & PDF',
    },
    formations: {
      v_wedge: {
        label: 'Chu V',
        short: 'MUI TEN',
        role: 'Doi hinh mui ten phan tang do cao xuyen hem nui.',
      },
      geodesic_dome: {
        label: 'Vom Cau',
        short: 'LA CHAN',
        role: 'Ban cau Fibonacci toi uu hinh hoc do khoang cach UWB.',
      },
      search_grid: {
        label: 'Luoi SAR',
        short: 'LUOI SAR',
        role: 'Ma tran ban co 2 tang quet tim kiem cuu nan vung nui.',
      },
      orbit_ring: {
        label: 'Quy dao',
        short: 'VANH DAI',
        role: 'Hai vong quay nguoc chieu bao ve chu vi lien tuc.',
      },
    },
    cameras: {
      CANYON_HERO: 'Hem nui',
      CHASE: 'Bam duoi',
      JAMMER_MACRO: 'Xe nhieu',
      TOP_DOWN: 'Tu tren',
    },
    atmosphere: {
      predawn: '05:45 Sang',
      noon: '12:30 Trua',
      nvgNight: '21:00 NVG',
    },
    statusBar: {
      fleet: 'DOI BAY',
      minSep: 'GIAN CACH',
      uwbRmse: 'SAI SO UWB',
      lambda2: 'LAMBDA-2',
      quorum: 'QUORUM',
      safe: 'AN TOAN',
      degraded: 'CANH BAO',
      collisionFree: 'AN TOAN',
      alert: 'VI PHAM',
    },
    controls: {
      missionDeck: 'BANG DIEU KHIEN C2',
      formationHeading: 'DOI HINH',
      fleetSize: 'So luong UAV',
      safetyEnvelope: 'Vong ORCA',
      rfJammingDome: 'GAY NHIEU RF (L1)',
      jammingActive: 'BAT NHIEU',
      jammingStandby: 'PHO SACH',
      jammerPower: 'Cong suat ERP',
      jammerRadius: 'Ban kinh vom',
      jammerSector: 'Vi tri nhieu',
      sectorCenter: 'Tam',
      sectorEast: 'Dong',
      sectorApex: 'Mui',
      byzantineSpoofers: 'Loi Byzantine',
      liveMotion: 'Dong hoc 3D',
      running: 'DANG CHAY',
      paused: 'TAM DUNG',
      reseedMission: 'Seed moi',
      uwbLinksToggle: 'Mang UWB',
      lidarWindToggle: 'LiDAR + Gio',
      injectByzantineBtn: 'Tiem loi',
      clearFaultsBtn: 'Xoa loi',
      on: 'BAT',
      off: 'TAT',
    },
    scene: {
      viewportTag: 'HEM NUI ALPINE 3D',
      cameraLabel: 'Goc nhin 3D',
      vioCutawayBtn: 'Cat lop VIO',
      clickHint: 'Bam dia hinh: doi xe nhieu 8x8 | Bam UAV: tiem loi Byzantine',
      webglFallbackNote: 'Radar 2D du phong (Khong co WebGL)',
      legendHealthy: 'Khoa GPS',
      legendUwbFallback: 'UWB-VIO',
      legendLeader: 'Thu linh',
      legendQuarantined: 'Cach ly',
      legendJammer: 'Vom nhieu RF',
      legendUwbMesh: 'Lien ket UWB',
    },
    activityDirector: {
      barLabel: 'TRỰC CHIẾN',
      autoOn: 'Tự động: BẬT',
      autoOff: 'Tự động: TẮT',
      phases: {
        swarm_launch: '01 Phóng Trạm Hive',
        lidar_sar_sweep: '02 Quét LiDAR & UGV',
        cbf_evade: '03 Kháng Nhiễu CBF',
        target_rtb: '04 Khóa Mục Tiêu & RTB',
      },
    },
    tour: {
      startBtn: 'Tour 3D',
      stopBtn: 'Dừng Tour',
      badgePrefix: 'TOUR',
      prevBtn: 'Trước',
      nextBtn: 'Tiếp',
      ariaLabel: 'Hành Trình Camera Điện Ảnh 4 Điểm Dừng',
      stops: {
        swarm_hive_ridge: '01 Trạm Phóng UAV Tự Hành & Radar Chống Nhiễu',
        swarm_cbf_formation: '02 Đội Hình UAV & Rào An Toàn CBF',
        lidar_canyon_sweep: '03 Quét LiDAR Hẻm Núi & Laser UGV',
        tactical_overview: '04 Toàn Cảnh Không Phận Chiến Thuật',
      },
    },
    audio: {
      soundOff: 'Âm Thanh: TẮT',
      soundOn: 'Âm Thanh: BẬT',
      ariaLabel: 'Bật/Tắt Âm Thanh UAV & LiDAR Thủ Tục',
    },
    kpis: {
      minSeparation: 'Gian cach & CBF',
      vsEnvelope: 'Vong ORCA',
      orcaInterventions: 'ORCA & Hungarian',
      reciprocalCorrections: 'Tiet kiem duong bay',
      uwbVsGps: 'UWB-VIO vs GPS Nhieu',
      resilienceGain: 'Do loi chong nhieu',
      meshAndGdop: 'Mang Lambda-2 & GDOP',
      activeAnchors: 'Tram neo + Lien ket',
      raftConsensus: 'Dong thuan Raft BFT',
      quarantinedTag: 'Cach ly',
      fleetEndurance: 'Thoi luong Bay / Pin',
      avgBattery: 'Pin trung binh',
    },
    deepLabs: {
      heading: 'PHONG THI NGHIEM DO LUONG & XUAT KE HOACH BAY',
      subtitle: 'Dong bo ORCA/CBF, toi uu Hungarian, hiep phuong sai UWB-VIO, BFT Quorum & MAVLink/GeoJSON/PDF.',
      allModules: 'Tat ca',
      orcaLab: 'ORCA & UWB',
      bftLab: 'BFT Quorum',
      exportLab: 'MAVLink & PDF',
      hungarianTitle: 'Chi phi Gan vi tri Hungarian',
      lambda2Title: 'Lien thong Dai so RF (lambda_2)',
      cbfTitle: 'Bien do Rao an toan CBF',
      enduranceTitle: 'Thoi luong Bay Da canh',
    },
    orcaTab: {
      title: 'Phong thi nghiem ORCA / CBF & Dinh vi UWB-VIO SLAM',
      subtitle: 'Khoang cach an toan Euclid, phan cong Hungarian va hiep phuong sai Fisher 3x3 khi mat GPS.',
      sepChartTitle: 'Khoang cach Gian cach Nho nhat (m) vs Vong ORCA',
      sepChartDesc: 'Bien do tranh va cham tu dong voi tranh don phuong nut Byzantine',
      rmseChartTitle: 'Sai so Dinh vi UWB-VIO (cm) khi GPS bi Nhieu',
      rmseChartDesc: 'Suy giam GPS L1 so voi bo loc EKF UWB 6.5 GHz hop tac',
      actualMinSep: 'Gian cach (m)',
      safetyEnvelopeLine: 'Vong ORCA (m)',
      hardFloorLine: 'Nguong cung',
      gpsRmseSeries: 'GPS L1 (cm)',
      uwbSlamSeries: 'UWB-VIO (cm)',
      jammingWindow: 'Dang gay nhieu RF',
      covMatrixTitle: 'Hiep phuong sai UWB EKF 3x3 & Lien thong Do thi',
      covMatrixSub: 'Nghich dao Ma tran Fisher I = H^T W H + P_imu^-1 + Tri rieng lambda_2',
      axisX: 'Dong (P_xx)',
      axisY: 'Do cao (P_yy)',
      axisZ: 'Bac (P_zz)',
      trace: 'Vet Ma tran',
      rmse3d: 'RMS 3D',
      gdopLabel: 'GDOP',
      hdopLabel: 'HDOP',
      vdopLabel: 'VDOP',
      droneInspectorTitle: 'Bang Giam sat Tung UAV',
      filterAll: 'Tat ca',
      filterUwb: 'UWB-VIO',
      filterQuarantined: 'Cach ly',
      colId: 'Ma UAV',
      colRole: 'Vai tro',
      colNav: 'Dinh vi',
      colSep: 'Gan nhat',
      colGps: 'GPS RMSE',
      colUwb: 'UWB RMSE',
      colJs: 'Nhieu J/S',
      colBattery: 'Pin',
      colResidual: 'Du UWB',
      noMatchingDrones: 'Khong co UAV nao khop bo loc.',
    },
    consensusTab: {
      title: 'Dong thuan Chong nhieu Raft-Gossip BFT',
      subtitle: 'Xac thuc phan du UWB lop vat ly cach ly nut Byzantine va bao ve UAV bi nhieu.',
      quorumCardTitle: 'Bien do An toan BFT Quorum',
      bftInvariant: 'Bat bien: f < N / 3',
      leaderCardTitle: 'Nut Dieu phoi Raft',
      termLabel: 'Nhiem ky',
      epochLabel: 'Ky',
      gossipLatency: 'Hoi tu Gossip',
      attackBenchTitle: 'So sanh Pho sach vs Gay nhieu RF & Byzantine',
      attackBenchSub: 'Cung hat giong LCG-32 so sanh nen sach voi vom nhieu EW + nut gia mao',
      runStressTest: 'Kich hoat Nhieu dinh (54 dBm)',
      baselineCol: 'Pho sach',
      underAttackCol: 'Bi Nhieu + BFT',
      metricMinSep: 'Gian cach (m)',
      metricGpsRmse: 'GPS L1 RMSE (cm)',
      metricUwbRmse: 'UWB-VIO RMSE (cm)',
      metricResilience: 'He so Chong nhieu',
      metricFallbackDrones: 'UAV chay UWB-VIO',
      metricOrcaReroutes: 'Hieu chinh ORCA',
      metricLeaderFailover: 'Doi Thu linh',
      metricQuarantined: 'Nut cach ly',
      yes: 'KICH HOAT',
      no: 'ON DINH',
      none: 'KHONG',
      residualChartTitle: 'Phan du Kiem tra Cheo UWB (m)',
      residualChartSub: 'Nut vuot nguong 2.40 m trong 2 vong bi cach ly khoi mang gossip',
      thresholdLabel: 'Nguong Cach ly (2.40 m)',
      auditLogTitle: 'Nhat ky Su kien Raft-Gossip',
      roundCol: 'Vong',
      termCol: 'Ky',
      eventCol: 'Su kien',
      actorCol: 'Nut',
      votesCol: 'Phieu',
      detailCol: 'Chi tiet Giao thuc',
      chaosSloTitle: 'Do tre Gil Tene HDR & Toc do Dot Ngan sach Loi Quorum (SRE v5)',
      chaosSloSub: 'Bo tiem loi UWB-VIO + Raft-Gossip tat dinh SplitMix32 (240 chu ky) duoi vom nhieu RF & Byzantine',
      burnAlertLabel: 'Canh bao Da cua so SRE',
      hdrP50P999Label: 'Do tre HDR (p50 / p99 / p99.9)',
      errorBudgetLabel: 'Ngan sach 99.9% Con lai',
      failoverMttrLabel: 'MTTR Chuyen giao Thu linh',
    },
    mavlinkTab: {
      title: 'Xuat Ke hoach MAVLink v2, GeoJSON & Bao cao A4 PDF',
      subtitle: 'Chuyen doi hanh lang bay ENU va vung cam RF sang tep .plan, GeoJSON & PDF tac chien.',
      datumPanelTitle: 'He toa do WGS-84 & Thong so Bay',
      presetAirfields: 'Khu vuc mau',
      homeLat: 'Vi do Goc (do)',
      homeLon: 'Kinh do Goc (do)',
      homeAlt: 'Do cao AMSL (m)',
      cruiseSpeed: 'Toc do ORCA (m/s)',
      checksumLabel: 'Ma kiem toan SHA-256',
      waypointsLabel: 'So lenh Bay',
      nfzGeofence: 'Vung cam NFZ',
      included: 'DA NHUNG',
      omitted: 'TAT',
      copyJson: 'Sao chep',
      copied: 'Da chep',
      copyReplayUrl: 'Chep ?replay= SHA-256',
      replayCopied: 'Da chep URL Replay',
      downloadPlan: 'Tai .plan',
      downloadGeoJson: 'Tai GeoJSON',
      printDebriefPdf: 'In Bao cao A4',
      tableTitle: 'Chuoi Lenh MAVLink v2',
      colSeq: 'STT',
      colCommand: 'MAV_CMD',
      colLabel: 'Nhan Diem bay',
      colAlt: 'Do cao',
      colCoords: 'Toa do WGS-84',
      jsonViewerTitle: 'Tep JSON QGroundControl .plan',
      curlTitle: 'Lenh goi API FastAPI (OpenAPI 3.1.0)',
    },
    footer: {
      architectureNote: 'STRATOS v5.0 // FastAPI Python 3.12 + React 19 + Three.js WebGL2',
      deterministicParity: 'Dong bo LCG-32, ORCA/CBF, Hungarian, HDR SLO & ?replay= SHA-256 // 0 CDN Ngoai',
    },
    shortcuts: {
      fpsLabel: 'NHIP KHUNG HINH',
      title: 'Phim tat Studio',
      tabs: 'Chuyen Goc nhin 3D (1-4)',
      playPause: 'Chay / Tam dung',
      resetCam: 'Dat lai Camera',
      language: 'Doi EN / VI',
      toggleLegend: 'Bang Phim tat',
      close: 'Dong',
    },
    docs: {
      launcherLabel: 'Tài Liệu',
      launcherTitle: 'Mở Hồ Sơ Tài Liệu Kỹ Thuật (4 Tài Liệu)',
    },
  },
};
