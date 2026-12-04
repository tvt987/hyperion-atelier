import type { FormationType, Language } from '../engine/types';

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
  cameras: {
    AIRSPACE: string;
    CHASE: string;
    'TOP-DOWN': string;
  };
  statusBar: {
    fleet: string;
    minSep: string;
    uwbRmse: string;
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
    on: string;
    off: string;
  };
  scene: {
    viewportTag: string;
    cameraLabel: string;
    webglFallbackNote: string;
    legendHealthy: string;
    legendUwbFallback: string;
    legendLeader: string;
    legendQuarantined: string;
    legendJammer: string;
    legendUwbMesh: string;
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
    downloadPlan: string;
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
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appCode: 'STRATOS // C2-SWARM',
    appTitle: 'Stratos Drone Swarm',
    appSubtitle: '3D Boids/ORCA Formation, GPS-Denied UWB SLAM & Anti-Jamming Consensus Twin',
    engineBadge: 'v3.0 DETERMINISTIC TWIN',
    tabs: {
      airspace: '01 3D Airspace Swarm',
      orcaSlam: '02 ORCA & UWB SLAM',
      consensus: '03 Anti-Jamming Consensus',
      mavlink: '04 MAVLink & Export',
    },
    formations: {
      v_wedge: {
        label: 'V-Wedge',
        short: 'ECHELON',
        role: 'Swept chevron with altitude downwash staggering for tactical corridor transit.',
      },
      geodesic_dome: {
        label: 'Geodesic Dome',
        short: 'SHIELD',
        role: 'Fibonacci hemispheric coverage shell maintaining omnidirectional UWB geometry.',
      },
      search_grid: {
        label: 'Search Grid',
        short: 'SAR-GRID',
        role: 'Dual-altitude checkerboard matrix for wide-area EO/IR & SAR sweep overlap.',
      },
      orbit_ring: {
        label: 'Orbit Ring',
        short: 'PERIMETER',
        role: 'Counter-rotating dual concentric loiter rings with continuous cross-range baseline.',
      },
    },
    cameras: {
      AIRSPACE: 'AIRSPACE',
      CHASE: 'CHASE',
      'TOP-DOWN': 'TOP-DOWN',
    },
    statusBar: {
      fleet: 'FLEET',
      minSep: 'MIN SEP',
      uwbRmse: 'UWB RMSE',
      quorum: 'QUORUM',
      safe: 'SAFE',
      degraded: 'ALERT',
      collisionFree: 'CLEAR',
      alert: 'BREACH',
    },
    controls: {
      missionDeck: 'TACTICAL MISSION CONTROL',
      formationHeading: 'SWARM FORMATION',
      fleetSize: 'Fleet Size (UAVs)',
      safetyEnvelope: 'ORCA Safety Envelope',
      rfJammingDome: 'RF JAMMING SPHERE (GPS L1)',
      jammingActive: 'JAMMER ACTIVE',
      jammingStandby: 'CLEAR SPECTRUM',
      jammerPower: 'Jammer ERP',
      jammerRadius: 'NFZ Dome Radius',
      jammerSector: 'Threat Sector',
      sectorCenter: 'Core',
      sectorEast: 'East Wing',
      sectorApex: 'Lead Apex',
      byzantineSpoofers: 'Byzantine Spoofers',
      liveMotion: 'Live 3D Kinematics',
      running: 'RUNNING',
      paused: 'PAUSED',
      reseedMission: 'Reseed',
      uwbLinksToggle: 'UWB Mesh Links',
      on: 'VISIBLE',
      off: 'HIDDEN',
    },
    scene: {
      viewportTag: 'LIVE 3D TACTICAL AIRSPACE // ENU METERS',
      cameraLabel: 'CAM',
      webglFallbackNote: '2D Tactical Radar Projection (WebGL Unavailable)',
      legendHealthy: 'GPS Fused',
      legendUwbFallback: 'UWB SLAM Fallback',
      legendLeader: 'Raft Leader',
      legendQuarantined: 'Byzantine Isolated',
      legendJammer: 'RF Jamming NFZ',
      legendUwbMesh: 'UWB DS-TWR Link',
    },
    kpis: {
      minSeparation: 'Min Inter-Drone Separation',
      vsEnvelope: 'Safety Envelope',
      orcaInterventions: 'ORCA Velocity Corrections',
      reciprocalCorrections: 'Reciprocal half-plane projections',
      uwbVsGps: 'UWB SLAM vs Jammed GPS',
      resilienceGain: 'Resilience Gain',
      meshAndGdop: 'UWB Mesh & GDOP',
      activeAnchors: 'Base Anchors + Peer Links',
      raftConsensus: 'Raft-Gossip Consensus',
      quarantinedTag: 'Quarantined',
      fleetEndurance: 'Fleet Endurance & Battery',
      avgBattery: 'Avg Pack SoC',
    },
    orcaTab: {
      title: 'ORCA Collision Avoidance & UWB SLAM Telemetry',
      subtitle:
        'Deterministic inter-UAV safety clearance margins and 3x3 Fisher Information covariance under narrowband GPS L1 denial.',
      sepChartTitle: 'Min Inter-Drone Separation Distance (m) vs Safety Envelope',
      sepChartDesc: 'Pairwise Euclidean floor across every simulation tick with ORCA correction load',
      rmseChartTitle: 'UWB Localization RMSE (cm) under GPS Jamming',
      rmseChartDesc: 'GPS L1 C/A degradation vs 6.5 GHz cooperative UWB DS-TWR EKF estimator',
      actualMinSep: 'Min Separation (m)',
      safetyEnvelopeLine: 'ORCA Envelope (m)',
      hardFloorLine: 'Hard Collision Floor',
      gpsRmseSeries: 'GPS L1 RMSE (cm)',
      uwbSlamSeries: 'UWB SLAM RMSE (cm)',
      jammingWindow: 'RF Jamming Active',
      covMatrixTitle: '3x3 UWB EKF Position Covariance Matrix',
      covMatrixSub: 'Analytical inverse of weighted Fisher Information Matrix I = H^T W H + P_imu^-1',
      axisX: 'East Variance (P_xx)',
      axisY: 'Altitude Variance (P_yy)',
      axisZ: 'North Variance (P_zz)',
      trace: 'Covariance Trace',
      rmse3d: '3D RMS Error',
      gdopLabel: 'GDOP',
      hdopLabel: 'HDOP',
      vdopLabel: 'VDOP',
      droneInspectorTitle: 'Per-UAV Flight & Navigation Telemetry',
      filterAll: 'All UAVs',
      filterUwb: 'UWB Fallback',
      filterQuarantined: 'Quarantined',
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
      title: 'Decentralized Anti-Jamming Raft-Gossip Consensus',
      subtitle:
        'Physical-layer UWB ranging residual verification isolating spoofed Byzantine nodes while preserving honest jammed UAVs.',
      quorumCardTitle: 'BFT Quorum Safety Envelope',
      bftInvariant: 'Invariant: f <= floor((N - 1) / 3)',
      leaderCardTitle: 'Active Raft Coordinator',
      termLabel: 'Term',
      epochLabel: 'Formation Epoch',
      gossipLatency: 'Gossip Convergence',
      attackBenchTitle: 'Baseline vs Contested RF Jamming & Byzantine Stress Delta',
      attackBenchSub:
        'Exact same deterministic seed comparing clear spectrum against active RF dome + Byzantine equivocation',
      runStressTest: 'Inject Peak Jamming (54 dBm)',
      baselineCol: 'Clear Baseline',
      underAttackCol: 'Under Jamming + BFT',
      metricMinSep: 'Min Separation (m)',
      metricGpsRmse: 'GPS L1 RMSE (cm)',
      metricUwbRmse: 'UWB SLAM RMSE (cm)',
      metricResilience: 'UWB Resilience Gain',
      metricFallbackDrones: 'UAVs on UWB Fallback',
      metricOrcaReroutes: 'ORCA Reroute Corrections',
      metricLeaderFailover: 'Leader Failover',
      metricQuarantined: 'Quarantined Nodes',
      yes: 'TRIGGERED',
      no: 'STABLE',
      none: 'NONE',
      residualChartTitle: 'UWB Range Residual Cross-Check (m) by UAV',
      residualChartSub:
        'Nodes exceeding 2.40 m residual for 2 consecutive rounds are quarantined from formation gossip & ORCA trust',
      thresholdLabel: 'Quarantine Threshold (2.40 m)',
      auditLogTitle: 'Decentralized Raft-Gossip Consensus Event Log',
      roundCol: 'Rnd',
      termCol: 'Term',
      eventCol: 'Event',
      actorCol: 'Actor',
      votesCol: 'Quorum',
      detailCol: 'Protocol Detail',
    },
    mavlinkTab: {
      title: 'MAVLink v2 / QGroundControl Mission Exporter',
      subtitle:
        'Converts ENU swarm waypoints and active RF jamming exclusion spheres to WGS-84 QGroundControl .plan JSON with SHA-256 verification.',
      datumPanelTitle: 'WGS-84 Datum & Flight Parameters',
      presetAirfields: 'Sector Presets',
      homeLat: 'Home Latitude (deg)',
      homeLon: 'Home Longitude (deg)',
      homeAlt: 'Home Elevation AMSL (m)',
      cruiseSpeed: 'ORCA Cruise Speed (m/s)',
      checksumLabel: 'SHA-256 Integrity Digest',
      waypointsLabel: 'Mission Items',
      nfzGeofence: 'RF NFZ Exclusion Circle',
      included: 'EMBEDDED',
      omitted: 'DISABLED',
      copyJson: 'Copy .plan JSON',
      copied: 'Copied',
      downloadPlan: 'Download .plan',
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
      architectureNote: 'STRATOS v3.0 // FastAPI Python 3.12 + React 19 + Three.js WebGL',
      deterministicParity: '1:1 Deterministic LCG-32 Physics Parity // Zero External Telemetry',
    },
    shortcuts: {
      fpsLabel: 'FRAME TELEMETRY',
      title: 'Studio Shortcuts',
      tabs: 'Switch Tactical Tabs',
      playPause: 'Play / Pause Swarm',
      resetCam: 'Reset 3D Camera',
      language: 'Toggle EN / VI',
      toggleLegend: 'Toggle Legend',
      close: 'Close',
    },
  },
  vi: {
    appCode: 'STRATOS // CHI HUY BAY BAY',
    appTitle: 'Stratos Drone Swarm',
    appSubtitle: 'Doi hinh 3D Boids/ORCA, Dinh vi UWB SLAM Mat GPS & Dong thuan Chong Nhieu',
    engineBadge: 'v3.0 BAN SAO SO QUYET DINH',
    tabs: {
      airspace: '01 Khong phan 3D',
      orcaSlam: '02 ORCA & UWB SLAM',
      consensus: '03 Dong thuan Chong nhieu',
      mavlink: '04 MAVLink & Xuat ke hoach',
    },
    formations: {
      v_wedge: {
        label: 'Doi hinh Chu V',
        short: 'MUI TEN',
        role: 'Doi hinh mui ten phan tang do cao tranh luong gio canh quat khi xuyen vung tac chien.',
      },
      geodesic_dome: {
        label: 'Vom Trac dia',
        short: 'LA CHAN',
        role: 'Ban cau Fibonacci bao phu 360 do duy tri hinh hoc do khoang cach UWB toi uu.',
      },
      search_grid: {
        label: 'Luoi Tim kiem',
        short: 'LUOI SAR',
        role: 'Ma tran ban co 2 tang do cao cho quet radar SAR va quang dien dien rong.',
      },
      orbit_ring: {
        label: 'Vong Quy dao',
        short: 'VANH DAI',
        role: 'Hai vong quy dao quay nguoc chieu bao ve chu vi voi duong co so UWB lien tuc.',
      },
    },
    cameras: {
      AIRSPACE: 'KHONG PHAN',
      CHASE: 'BAM DUOI',
      'TOP-DOWN': 'TU TREN',
    },
    statusBar: {
      fleet: 'DOI BAY',
      minSep: 'KHOANG CACH',
      uwbRmse: 'SAI SO UWB',
      quorum: 'DONG THUAN',
      safe: 'AN TOAN',
      degraded: 'CANH BAO',
      collisionFree: 'KHONG VA CHAM',
      alert: 'VI PHAM',
    },
    controls: {
      missionDeck: 'DIEU KHIEN NHIEM VU TAC CHIEN',
      formationHeading: 'DOI HINH BAY BAY',
      fleetSize: 'So luong UAV',
      safetyEnvelope: 'Vong an toan ORCA',
      rfJammingDome: 'VUNG GAY NHIEU RF (GPS L1)',
      jammingActive: 'DANG GAY NHIEU',
      jammingStandby: 'PHO SACH',
      jammerPower: 'Cong suat gay nhieu',
      jammerRadius: 'Ban kinh vung cam',
      jammerSector: 'Vi tri vung nhieu',
      sectorCenter: 'Trung tam',
      sectorEast: 'Canh Dong',
      sectorApex: 'Mui Dan dau',
      byzantineSpoofers: 'Nut gia mao Byzantine',
      liveMotion: 'Dong hoc 3D truc tiep',
      running: 'DANG CHAY',
      paused: 'TAM DUNG',
      reseedMission: 'Tao lai hat giong',
      uwbLinksToggle: 'Lien ket mang UWB',
      on: 'HIEN THI',
      off: 'AN',
    },
    scene: {
      viewportTag: 'KHONG PHAN 3D TRUC TIEP // HE TOA DO ENU (M)',
      cameraLabel: 'GOC NHIN',
      webglFallbackNote: 'Chieu Radar 2D Tac chien (Khong ho tro WebGL)',
      legendHealthy: 'Khoa GPS Chuan',
      legendUwbFallback: 'Du phong UWB SLAM',
      legendLeader: 'Thu linh Raft',
      legendQuarantined: 'Cach ly Byzantine',
      legendJammer: 'Vung Nhieu RF',
      legendUwbMesh: 'Lien ket UWB DS-TWR',
    },
    kpis: {
      minSeparation: 'Khoang cach Gian cach Nho nhat',
      vsEnvelope: 'Vong An toan',
      orcaInterventions: 'Hieu chinh Van toc ORCA',
      reciprocalCorrections: 'Phep chieu nua mat phang doi ung',
      uwbVsGps: 'UWB SLAM so voi GPS bi nhieu',
      resilienceGain: 'Do loi Chong nhieu',
      meshAndGdop: 'Mang UWB & Chi so GDOP',
      activeAnchors: 'Tram neo + Lien ket ngang hang',
      raftConsensus: 'Dong thuan Raft-Gossip',
      quarantinedTag: 'Da cach ly',
      fleetEndurance: 'Thoi luong Bay & Pin Doi bay',
      avgBattery: 'Pin Trung binh',
    },
    orcaTab: {
      title: 'Tranh va cham ORCA & Do luong UWB SLAM',
      subtitle:
        'Khoang cach an toan giua cac UAV va ma tran hiep phuong sai Fisher 3x3 khi GPS L1 bi che ap.',
      sepChartTitle: 'Khoang cach Gian cach Nho nhat (m) so voi Vong An toan',
      sepChartDesc: 'Khoang cach Euclid nho nhat qua tung buoc mo phong va tan suat can thiep ORCA',
      rmseChartTitle: 'Sai so Dinh vi UWB RMSE (cm) khi bi Gay nhieu GPS',
      rmseChartDesc: 'Suy giam GPS L1 C/A so voi bo uoc luong EKF UWB 6.5 GHz hop tac',
      actualMinSep: 'Gian cach thuc te (m)',
      safetyEnvelopeLine: 'Vong ORCA (m)',
      hardFloorLine: 'Nguong va cham cung',
      gpsRmseSeries: 'Sai so GPS L1 (cm)',
      uwbSlamSeries: 'Sai so UWB SLAM (cm)',
      jammingWindow: 'Giai doan gay nhieu RF',
      covMatrixTitle: 'Ma tran Hiep phuong sai Vi tri UWB EKF 3x3',
      covMatrixSub: 'Nghich dao giai tich ma tran thong tin Fisher I = H^T W H + P_imu^-1',
      axisX: 'Phuong sai Dong (P_xx)',
      axisY: 'Phuong sai Do cao (P_yy)',
      axisZ: 'Phuong sai Bac (P_zz)',
      trace: 'Vet Ma tran',
      rmse3d: 'Sai so RMS 3D',
      gdopLabel: 'GDOP',
      hdopLabel: 'HDOP',
      vdopLabel: 'VDOP',
      droneInspectorTitle: 'Bang Giam sat Tung UAV',
      filterAll: 'Tat ca UAV',
      filterUwb: 'Du phong UWB',
      filterQuarantined: 'Da cach ly',
      colId: 'Ma UAV',
      colRole: 'Vai tro',
      colNav: 'Che do Dinh vi',
      colSep: 'Gan nhat',
      colGps: 'GPS RMSE',
      colUwb: 'UWB RMSE',
      colJs: 'Nhieu J/S',
      colBattery: 'Pin',
      colResidual: 'Du UWB',
      noMatchingDrones: 'Khong co UAV nao khop bo loc hien tai.',
    },
    consensusTab: {
      title: 'Dong thuan Phi tap trung Raft-Gossip Chong nhieu',
      subtitle:
        'Xac thuc cheo phan du khoang cach UWB lop vat ly de cach ly nut Byzantine va bao ve nut trung thuc bi nhieu.',
      quorumCardTitle: 'Bien do An toan Dong thuan BFT',
      bftInvariant: 'Bat bien: f <= floor((N - 1) / 3)',
      leaderCardTitle: 'Nut Dieu phoi Raft Hien tai',
      termLabel: 'Nhiem ky',
      epochLabel: 'Ky Doi hinh',
      gossipLatency: 'Hoi tu Gossip',
      attackBenchTitle: 'So sanh Pho sach voi Tan cong Gay nhieu RF & Byzantine',
      attackBenchSub:
        'Cung hat giong quyet dinh so sanh moi truong sach voi vung nhieu RF + nut gia mao',
      runStressTest: 'Kich hoat Nhieu dinh (54 dBm)',
      baselineCol: 'Nen Pho sach',
      underAttackCol: 'Bi Nhieu + BFT',
      metricMinSep: 'Gian cach nho nhat (m)',
      metricGpsRmse: 'Sai so GPS L1 (cm)',
      metricUwbRmse: 'Sai so UWB SLAM (cm)',
      metricResilience: 'He so Chong nhieu UWB',
      metricFallbackDrones: 'So UAV chay UWB SLAM',
      metricOrcaReroutes: 'So lan ORCA doi huong',
      metricLeaderFailover: 'Chuyen doi Thu linh',
      metricQuarantined: 'Nut da cach ly',
      yes: 'DA KICH HOAT',
      no: 'ON DINH',
      none: 'KHONG CO',
      residualChartTitle: 'Phan du Kiem tra Cheo UWB (m) theo tung UAV',
      residualChartSub:
        'Nut co phan du vuot 2.40 m trong 2 vong lien tiep bi cach ly khoi mang gossip & ORCA',
      thresholdLabel: 'Nguong Cach ly (2.40 m)',
      auditLogTitle: 'Nhat ky Su kien Dong thuan Raft-Gossip',
      roundCol: 'Vong',
      termCol: 'Ky',
      eventCol: 'Su kien',
      actorCol: 'Nut',
      votesCol: 'Phieu',
      detailCol: 'Chi tiet Giao thuc',
    },
    mavlinkTab: {
      title: 'Trinh xuat Ke hoach bay MAVLink v2 / QGroundControl',
      subtitle:
        'Chuyen doi diem bay ENU va vung cam nhieu RF sang tep JSON QGroundControl .plan chuan WGS-84 kem ma bam SHA-256.',
      datumPanelTitle: 'He toa do WGS-84 & Thong so Hanh trinh',
      presetAirfields: 'Bai cat canh mau',
      homeLat: 'Vi do Goc (do)',
      homeLon: 'Kinh do Goc (do)',
      homeAlt: 'Do cao AMSL (m)',
      cruiseSpeed: 'Toc do Hanh trinh ORCA (m/s)',
      checksumLabel: 'Ma kiem toan SHA-256',
      waypointsLabel: 'So lenh Bay',
      nfzGeofence: 'Vung cam bay NFZ RF',
      included: 'DA NHUNG',
      omitted: 'TAT',
      copyJson: 'Sao chep JSON',
      copied: 'Da sao chep',
      downloadPlan: 'Tai tep .plan',
      tableTitle: 'Chuoi Lenh MAVLink v2 da Bien dich',
      colSeq: 'STT',
      colCommand: 'MAV_CMD',
      colLabel: 'Nhan Diem bay',
      colAlt: 'Do cao',
      colCoords: 'Toa do WGS-84',
      jsonViewerTitle: 'Du lieu JSON QGroundControl .plan',
      curlTitle: 'Lenh goi API FastAPI (OpenAPI 3.1.0)',
    },
    footer: {
      architectureNote: 'STRATOS v3.0 // FastAPI Python 3.12 + React 19 + Three.js WebGL',
      deterministicParity: 'Dong bo Vat ly LCG-32 1:1 // Khong thu thap du lieu ngoai',
    },
    shortcuts: {
      fpsLabel: 'NHIP KHUNG HINH',
      title: 'Phim tat Studio',
      tabs: 'Chuyen The Tac chien',
      playPause: 'Chay / Tam dung Bay bay',
      resetCam: 'Dat lai Goc nhin 3D',
      language: 'Doi Ngon ngu EN / VI',
      toggleLegend: 'An / Hien Bang Phim',
      close: 'Dong',
    },
  },
};
