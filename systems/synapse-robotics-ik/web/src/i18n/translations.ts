export type Locale = 'en' | 'vi';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  badgeStandard: string;
  presetLabel: string;
  apiModeTwin: string;
  apiModeLive: string;
  lightingDaylight: string;
  lightingNightShift: string;
  docsLauncher: string;
  inspectorTabs: {
    ikDiff: string;
    optimizer: string;
    torqueT06: string;
    exportCert: string;
  };
  presets: {
    cleanroom_pick: string;
    obstacle_vault: string;
    heavy_pallet: string;
    singularity_probe: string;
  };
  kpis: {
    ikResidual: string;
    ikConverged: string;
    ikClamped: string;
    manipulability: string;
    condNumber: string;
    clearance: string;
    detourActive: string;
    directPath: string;
    peakTorque: string;
    thermalPeak: string;
    cycleDuration: string;
    pathLength: string;
  };
  singularityLabels: {
    nominal: string;
    caution: string;
    critical: string;
  };
  torqueStatusLabels: {
    nominal: string;
    elevated: string;
    overload: string;
  };
  viewport: {
    title: string;
    subtitle: string;
    camCell: string;
    camWrist: string;
    camTop: string;
    camIso: string;
    pause: string;
    resume: string;
    resetCam: string;
    modeSweep: string;
    modeTarget: string;
    thermalCutawayBtn: string;
    solverDiffBtn: string;
    ellipsoidBtn: string;
    sdfBtn: string;
    toolOrbit: string;
    toolDragTarget: string;
    toolDragObstacle: string;
    toolRuler: string;
    dragHint: string;
    fallbackBanner: string;
    waypointsLabel: string;
    waypoints: {
      wp_pick: string;
      wp_lift: string;
      wp_inspect: string;
      wp_vault: string;
      wp_align: string;
      wp_place: string;
    };
    activityLabel: string;
    autoCycleOn: string;
    autoCycleOff: string;
    activityPhases: {
      conveyor_feed: string;
      six_dof_pick: string;
      iso_safe_guard: string;
      qc_pass: string;
    };
    tourBtn: string;
    tourStopBtn: string;
    tourNextBtn: string;
    tourLabel: string;
    tourStops: {
      wrist_effector: string;
      amr_vision_gantry: string;
      conveyor_curtain: string;
      workcell_overview: string;
    };
    soundOn: string;
    soundOff: string;
    soundLabel: string;
  };
  tree: {
    title: string;
    collapse: string;
    expand: string;
    kinematicChain: string;
    tcpNode: string;
    waypointSequencer: string;
    nextWaypoint: string;
    obstaclesSection: string;
    obstaclePylon: string;
    clearState: string;
    intrusionState: string;
  };
  oscilloscope: {
    title: string;
    channelAngle: string;
    channelVel: string;
    channelTorque: string;
    channelJerk: string;
    channelTemp: string;
    channelClearance: string;
    stepBack: string;
    stepForward: string;
    shellLimit: string;
    thermalLimit: string;
    peakJerkLabel: string;
    energyLabel: string;
  };
  controls: {
    panelTitle: string;
    solverMode: string;
    solverDls: string;
    solverFabrik: string;
    abDiffTitle: string;
    abResidual: string;
    abIterations: string;
    abCondK: string;
    abYoshikawa: string;
    abMaxJointDelta: string;
    abRecommended: string;
    abToggleGhost: string;
    profileLabel: string;
    profileQuintic: string;
    profileCubic: string;
    targetSection: string;
    obstacleSection: string;
    targetX: string;
    targetY: string;
    targetZ: string;
    targetYaw: string;
    dampingLambda: string;
    oriWeight: string;
    payloadMass: string;
    ambientTemp: string;
    obsX: string;
    obsY: string;
    obsZ: string;
    obstacleRadius: string;
    safetyMargin: string;
    durationS: string;
  };
  optimizer: {
    title: string;
    subtitle: string;
    maxUtilLabel: string;
    maxTempLabel: string;
    minClearanceLabel: string;
    optimalCycleLabel: string;
    applyOptimalBtn: string;
    feasibleBadge: string;
    constrainedBadge: string;
    frontierChartTitle: string;
    colDur: string;
    colTorque: string;
    colUtil: string;
    colTemp: string;
    colScore: string;
  };
  torquePanel: {
    title: string;
    torqueChartTitle: string;
    thermalTitle: string;
    spectrumTitle: string;
    matrixTitle: string;
    powerSummary: string;
    thermalCutawayTrigger: string;
    continuousThreshold: string;
  };
  exportPanel: {
    title: string;
    tabUrdf: string;
    tabYaml: string;
    tabRos2: string;
    tabDh: string;
    tabReport: string;
    copyBtn: string;
    copiedBtn: string;
    downloadUrdf: string;
    downloadYaml: string;
    downloadRos2: string;
    downloadReport: string;
    robotNameLabel: string;
    dhJoint: string;
    dhRosName: string;
    dhA: string;
    dhD: string;
    dhAlpha: string;
    dhPeak: string;
    dhMass: string;
  };
  shortcuts: {
    buttonLabel: string;
    title: string;
    subtitle: string;
    close: string;
    keys: {
      tabs: string;
      space: string;
      reset: string;
      thermal: string;
      diff: string;
      lighting: string;
      lang: string;
      help: string;
      esc: string;
    };
  };
  loadingChunk: string;
  footerMeta: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    appTitle: 'Synapse Robotics v4.0',
    appSubtitle: 'ISO-4 Cleanroom 6-DOF Cobot CAD/CAE Studio',
    badgeStandard: '6-DOF DH | DLS + FABRIK',
    presetLabel: 'Workcell Preset',
    apiModeTwin: 'DETERMINISTIC TWIN',
    apiModeLive: 'LIVE FASTAPI',
    lightingDaylight: 'Daylight Cleanroom',
    lightingNightShift: 'Night-Shift Thermal',
    docsLauncher: 'Docs & Tech',
    inspectorTabs: {
      ikDiff: 'IK & A/B Diff',
      optimizer: 'Optimizer',
      torqueT06: 'Torque & T06',
      exportCert: 'Export & Cert',
    },
    presets: {
      cleanroom_pick: 'Cleanroom Pick & Place',
      obstacle_vault: 'Obstacle Vault',
      heavy_pallet: '8.5 kg Heavy Pallet',
      singularity_probe: 'Singularity Probe',
    },
    kpis: {
      ikResidual: 'IK Residual',
      ikConverged: 'Converged',
      ikClamped: 'Reach Limit',
      manipulability: 'Yoshikawa w',
      condNumber: 'Cond k',
      clearance: 'SDF Clearance',
      detourActive: 'Bezier Detour',
      directPath: 'Direct Chord',
      peakTorque: 'Peak Torque',
      thermalPeak: 'Winding Peak',
      cycleDuration: 'Cycle Time',
      pathLength: 'Arc Length',
    },
    singularityLabels: {
      nominal: 'Nominal Dexterity',
      caution: 'Singularity Caution',
      critical: 'Critical Singularity',
    },
    torqueStatusLabels: {
      nominal: 'Nominal',
      elevated: 'Elevated',
      overload: 'Overload',
    },
    viewport: {
      title: 'ISO-5 Lights-Out Ceramic Cleanroom 6-DOF Robotic Workcell',
      subtitle: 'Machined optical breadboard, 6-DOF cobot, autonomous AMR wafer shuttle, stereoscopic vision gantry & ISO-15066 laser pillars',
      camCell: 'CELL',
      camWrist: 'WRIST',
      camTop: 'TOP-DOWN',
      camIso: 'CLOSE-UP',
      pause: 'Pause',
      resume: 'Play',
      resetCam: 'Reset',
      modeSweep: 'Sweep',
      modeTarget: 'IK Lock',
      thermalCutawayBtn: 'Thermal Cutaway',
      solverDiffBtn: 'A/B Solver Diff',
      ellipsoidBtn: 'Ellipsoid',
      sdfBtn: 'SDF Shell',
      toolOrbit: 'Orbit / Pick',
      toolDragTarget: 'Drag Target',
      toolDragObstacle: 'Drag Obstacle',
      toolRuler: '3D Ruler',
      dragHint: 'Drag Target or Obstacle in 3D | Click Joint or Waypoint | Scroll Zoom',
      fallbackBanner: 'Synapse Robotics 6-DOF Workcell (2D Schematic Fallback)',
      waypointsLabel: 'Target Waypoints',
      waypoints: {
        wp_pick: 'WP-1 Pick Wafer',
        wp_lift: 'WP-2 Retract',
        wp_inspect: 'WP-3 Optical Inspect',
        wp_vault: 'WP-4 Vault Apex',
        wp_align: 'WP-5 Pre-Align',
        wp_place: 'WP-6 Place Nest',
      },
      activityLabel: 'Lights-Out Workcell Choreography',
      autoCycleOn: 'Auto: ON',
      autoCycleOff: 'Auto: OFF',
      activityPhases: {
        conveyor_feed: '01 AMR Conveyor Feed',
        six_dof_pick: '02 6-DOF Vision Pick',
        iso_safe_guard: '03 ISO Safe Guard',
        qc_pass: '04 0.02mm QC Pass',
      },
      tourBtn: 'Tour',
      tourStopBtn: 'Stop Tour',
      tourNextBtn: 'Next Stop',
      tourLabel: 'Guided 4-Stop Camera Tour',
      tourStops: {
        wrist_effector: '01 6-DOF Cobot Wrist & End-Effector',
        amr_vision_gantry: '02 Autonomous AMR Shuttle & Vision Gantry',
        conveyor_curtain: '03 Conveyor & ISO-15066 Laser Curtain Pillars',
        workcell_overview: '04 Full Lights-Out Cleanroom Workcell',
      },
      soundOn: 'Sound: ON',
      soundOff: 'Sound: OFF',
      soundLabel: 'Procedural Cleanroom Cobot Audio Foley',
    },
    tree: {
      title: 'Workcell Tree',
      collapse: 'Collapse Tree',
      expand: 'Expand Tree',
      kinematicChain: 'Kinematic Chain (6-DOF)',
      tcpNode: 'Tool0 TCP Laser',
      waypointSequencer: 'Waypoint Sequencer (WP-1..6)',
      nextWaypoint: 'Step Next WP',
      obstaclesSection: 'Collision Envelopes',
      obstaclePylon: 'OB-1 Metrology Pylon',
      clearState: 'CLEAR',
      intrusionState: 'INTRUSION',
    },
    oscilloscope: {
      title: 'Minimum-Jerk Trajectory Playback & 6-Axis Oscilloscope',
      channelAngle: 'Angles (deg)',
      channelVel: 'Velocity (deg/s)',
      channelTorque: 'Torque (N.m)',
      channelJerk: 'Jerk (deg/s3)',
      channelTemp: 'Winding (C)',
      channelClearance: 'SDF Clearance (m)',
      stepBack: 'Prev Frame',
      stepForward: 'Next Frame',
      shellLimit: '0.00m SDF SHELL',
      thermalLimit: '110C CLASS-F',
      peakJerkLabel: 'Peak Jerk',
      energyLabel: 'Cycle Energy',
    },
    controls: {
      panelTitle: 'CAD/CAE Solver Inspector',
      solverMode: 'Active IK Kernel',
      solverDls: 'DLS Levenberg-Marquardt',
      solverFabrik: 'FABRIK + DLS Hybrid',
      abDiffTitle: 'A/B Solver Diff (DLS vs FABRIK+DLS)',
      abResidual: 'TCP Residual',
      abIterations: 'Iterations',
      abCondK: 'Condition k',
      abYoshikawa: 'Yoshikawa w',
      abMaxJointDelta: 'Max Joint Delta',
      abRecommended: 'Recommended',
      abToggleGhost: '3D Ghost Diff',
      profileLabel: 'Time-Scaling Law',
      profileQuintic: 'Quintic Min-Jerk',
      profileCubic: 'Cubic Spline',
      targetSection: 'Direct TCP Target Pose',
      obstacleSection: 'Obstacle Pylon Geometry (OB-1)',
      targetX: 'Target X (m)',
      targetY: 'Target Y (m)',
      targetZ: 'Target Z (m)',
      targetYaw: 'Tool Yaw (deg)',
      dampingLambda: 'Damping Lambda',
      oriWeight: 'Orientation Weight',
      payloadMass: 'TCP Payload (kg)',
      ambientTemp: 'Cleanroom Temp (C)',
      obsX: 'Pylon X (m)',
      obsY: 'Pylon Y (m)',
      obsZ: 'Pylon Z (m)',
      obstacleRadius: 'Radius (m)',
      safetyMargin: 'SDF Buffer (m)',
      durationS: 'Cycle Duration (s)',
    },
    optimizer: {
      title: 'Payload & Cycle-Time Safety Optimizer',
      subtitle: 'Sweeps candidate cycle times against servo peak duty, Class-F winding ceiling, and SDF obstacle buffer',
      maxUtilLabel: 'Max Servo (%)',
      maxTempLabel: 'Max Temp (C)',
      minClearanceLabel: 'Min SDF Clearance (mm)',
      optimalCycleLabel: 'Optimal Safe Cycle',
      applyOptimalBtn: 'Apply Optimal Cycle',
      feasibleBadge: 'ALL CONSTRAINTS PASS',
      constrainedBadge: 'MARGIN CONSTRAINED',
      frontierChartTitle: 'Torque Utilization vs Cycle Time Frontier',
      colDur: 'Cycle',
      colTorque: 'Peak Nm',
      colUtil: 'Util %',
      colTemp: 'Temp C',
      colScore: 'Margin',
    },
    torquePanel: {
      title: 'Joint Torque, Class-F Thermal & T06 Kinematics',
      torqueChartTitle: 'Joint Torque vs Servo Peak Limit',
      thermalTitle: 'Class-F Motor Winding Temperature (110 C Max)',
      spectrumTitle: 'Jacobian Singular Spectrum (sigma_1 .. sigma_6)',
      matrixTitle: 'Homogeneous Transform T_06',
      powerSummary: 'Total Servo Electrical Power',
      thermalCutawayTrigger: 'Toggle 3D Thermal Cutaway',
      continuousThreshold: '65% Cont. Duty',
    },
    exportPanel: {
      title: 'Production Standards Export & Commissioning',
      tabUrdf: 'URDF XML',
      tabYaml: 'MoveIt YAML',
      tabRos2: 'MoveIt JSON',
      tabDh: 'DH Table',
      tabReport: 'Cert Report',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      downloadUrdf: '.urdf',
      downloadYaml: '.yaml',
      downloadRos2: '.json',
      downloadReport: 'Report .md',
      robotNameLabel: 'Robot ID',
      dhJoint: 'Joint',
      dhRosName: 'ROS 2 Name',
      dhA: 'a (m)',
      dhD: 'd (m)',
      dhAlpha: 'alpha',
      dhPeak: 'Peak Nm',
      dhMass: 'Mass kg',
    },
    shortcuts: {
      buttonLabel: 'Keys',
      title: 'CAD/CAE Studio Keyboard Shortcuts',
      subtitle: 'Automatically disabled while typing inside form inputs',
      close: 'Close',
      keys: {
        tabs: 'Switch right CAD inspector module (1-4)',
        space: 'Play / pause minimum-jerk trajectory',
        reset: 'Smoothly reset camera to CELL framing',
        thermal: 'Toggle 3D Joint Torque Thermal Cutaway',
        diff: 'Toggle 3D DLS vs FABRIK Ghost Diff Overlay',
        lighting: 'Switch Daylight Cleanroom / Night-Shift Thermal',
        lang: 'Toggle English / Vietnamese interface',
        help: 'Open or close shortcut reference',
        esc: 'Dismiss active modal overlay',
      },
    },
    loadingChunk: 'Initializing ISO-4 cleanroom workcell...',
    footerMeta: 'Synapse Robotics v4.0 | ISO-4 Cleanroom 6-DOF CAD/CAE Studio & MoveIt2 Digital Twin',
  },
  vi: {
    appTitle: 'Synapse Robotics v4.0',
    appSubtitle: 'Studio CAD/CAE Cánh Tay Robot 6-DOF Phòng Sạch ISO-4',
    badgeStandard: '6-DOF DH | DLS + FABRIK',
    presetLabel: 'Kịch Bản Buồng',
    apiModeTwin: 'BẢN SAO XÁC ĐỊNH',
    apiModeLive: 'FASTAPI TRỰC TIẾP',
    lightingDaylight: 'Phòng Sạch Ban Ngày',
    lightingNightShift: 'Ca Đêm Nhiệt Học',
    docsLauncher: 'Tài Liệu',
    inspectorTabs: {
      ikDiff: 'IK & A/B',
      optimizer: 'Tối Ưu',
      torqueT06: 'Mô-men',
      exportCert: 'Xuất URDF',
    },
    presets: {
      cleanroom_pick: 'Gắp Đặt Wafer ISO-4',
      obstacle_vault: 'Vượt Trụ Đo Quang',
      heavy_pallet: 'Tải Nặng 8.5 kg',
      singularity_probe: 'Kiểm Tra Kỳ Dị',
    },
    kpis: {
      ikResidual: 'Sai Số TCP',
      ikConverged: 'Hội Tụ',
      ikClamped: 'Giới Hạn Tầm',
      manipulability: 'Yoshikawa w',
      condNumber: 'Hệ Số k',
      clearance: 'Khoảng Cách SDF',
      detourActive: 'Vòng Bezier 3D',
      directPath: 'Tuyến Thẳng',
      peakTorque: 'Mô-men Đỉnh',
      thermalPeak: 'Nhiệt Đỉnh',
      cycleDuration: 'Chu Kỳ',
      pathLength: 'Dài Quỹ Đạo',
    },
    singularityLabels: {
      nominal: 'Linh Hoạt Tối Ưu',
      caution: 'Cận Biên Kỳ Dị',
      critical: 'Kỳ Dị Nguy Hiểm',
    },
    torqueStatusLabels: {
      nominal: 'Ổn Định',
      elevated: 'Tải Cao',
      overload: 'Quá Tải',
    },
    viewport: {
      title: 'Buồng Làm Việc Robot 6-DOF Tự Hành Phòng Sạch ISO-5',
      subtitle: 'Bàn quang học CNC, cánh tay 6-DOF, xe tự hành AMR nâng khay wafer, giàn quét quang học và trụ rèm laser ISO-15066',
      camCell: 'TOÀN CẢNH',
      camWrist: 'CỔ TAY',
      camTop: 'TỪ TRÊN',
      camIso: 'CẬN CẢNH',
      pause: 'Dừng',
      resume: 'Chạy',
      resetCam: 'Đặt Lại',
      modeSweep: 'Quỹ Đạo',
      modeTarget: 'Khóa IK',
      thermalCutawayBtn: 'Phủ Nhiệt',
      solverDiffBtn: 'So Sánh A/B',
      ellipsoidBtn: 'Elip',
      sdfBtn: 'Vỏ SDF',
      toolOrbit: 'Xoay / Chọn',
      toolDragTarget: 'Kéo Điểm Đích',
      toolDragObstacle: 'Kéo Vật Cản',
      toolRuler: 'Thước Đo 3D',
      dragHint: 'Kéo Đích hoặc Vật Cản trong 3D | Bấm Khớp hoặc Mốc | Cuộn Thu Phóng',
      fallbackBanner: 'Buồng Làm Việc Robot 6-DOF (Chế Độ Dự Phòng 2D SVG)',
      waypointsLabel: 'Các Mốc Mục Tiêu',
      waypoints: {
        wp_pick: 'WP-1 Gắp Wafer',
        wp_lift: 'WP-2 Nâng An Toàn',
        wp_inspect: 'WP-3 Kiểm Tra Quang',
        wp_vault: 'WP-4 Đỉnh Vượt',
        wp_align: 'WP-5 Căn Chỉnh',
        wp_place: 'WP-6 Đặt Khay Đo',
      },
      activityLabel: 'Kịch Bản Buồng Robot Tự Hành',
      autoCycleOn: 'Tự Động: BẬT',
      autoCycleOff: 'Tự Động: TẮT',
      activityPhases: {
        conveyor_feed: '01 Nạp Wafer AMR & Băng Tải',
        six_dof_pick: '02 Gắp 6-DOF & Quét Quang',
        iso_safe_guard: '03 Rèm Laser ISO-15066',
        qc_pass: '04 Kiểm Định 0.02mm',
      },
      tourBtn: 'Tham Quan',
      tourStopBtn: 'Dừng Tour',
      tourNextBtn: 'Điểm Tiếp',
      tourLabel: 'Hành Trình Camera 4 Góc Nhìn',
      tourStops: {
        wrist_effector: '01 Cổ Tay 6-DOF & Đầu Gắp Laser',
        amr_vision_gantry: '02 Xe Tự Hành AMR & Giàn Quét Quang Học',
        conveyor_curtain: '03 Băng Tải & Trụ Rèm Laser ISO-15066',
        workcell_overview: '04 Toàn Cảnh Buồng Robot Tự Hành ISO-5',
      },
      soundOn: 'Âm Thanh: BẬT',
      soundOff: 'Âm Thanh: TẮT',
      soundLabel: 'Âm Thanh Cơ Khí Robot Phòng Sạch',
    },
    tree: {
      title: 'Cây Buồng Robot',
      collapse: 'Thu Gọn Cây',
      expand: 'Mở Rộng Cây',
      kinematicChain: 'Chuỗi Động Học (6-DOF)',
      tcpNode: 'Đầu Laser Tool0 TCP',
      waypointSequencer: 'Trình Tự Mốc (WP-1..6)',
      nextWaypoint: 'Mốc Kế Tiếp',
      obstaclesSection: 'Vùng Tránh Va Chạm',
      obstaclePylon: 'OB-1 Trụ Đo Quang',
      clearState: 'AN TOÀN',
      intrusionState: 'XÂM PHẠM',
    },
    oscilloscope: {
      title: 'Trình Phát Quỹ Đạo Min-Jerk & Dao Động Ký 6 Trục',
      channelAngle: 'Góc Khớp (độ)',
      channelVel: 'Vận Tốc (độ/s)',
      channelTorque: 'Mô-men (N.m)',
      channelJerk: 'Độ Giật (độ/s3)',
      channelTemp: 'Nhiệt Cuộn (C)',
      channelClearance: 'Khoảng Cách SDF (m)',
      stepBack: 'Khung Trước',
      stepForward: 'Khung Sau',
      shellLimit: '0.00m BIÊN SDF',
      thermalLimit: '110C CLASS-F',
      peakJerkLabel: 'Độ Giật Đỉnh',
      energyLabel: 'Năng Lượng Chu Kỳ',
    },
    controls: {
      panelTitle: 'Bảng Tham Số CAD/CAE',
      solverMode: 'Bộ Giải IK Hiện Tại',
      solverDls: 'DLS Levenberg-Marquardt',
      solverFabrik: 'Lai FABRIK + DLS',
      abDiffTitle: 'So Sánh A/B (DLS và FABRIK+DLS)',
      abResidual: 'Sai Số TCP',
      abIterations: 'Số Vòng Lặp',
      abCondK: 'Hệ Số Điều Kiện k',
      abYoshikawa: 'Chỉ Số Yoshikawa',
      abMaxJointDelta: 'Lệch Góc Khớp Max',
      abRecommended: 'Khuyến Nghị',
      abToggleGhost: 'Bóng Ma 3D A/B',
      profileLabel: 'Quy Luật Thời Gian',
      profileQuintic: 'Bậc 5 Min-Jerk',
      profileCubic: 'Đường Cong Bậc 3',
      targetSection: 'Tọa Độ Đầu TCP Trực Tiếp',
      obstacleSection: 'Hình Học Trụ Vật Cản (OB-1)',
      targetX: 'Mục Tiêu X (m)',
      targetY: 'Mục Tiêu Y (m)',
      targetZ: 'Mục Tiêu Z (m)',
      targetYaw: 'Góc Xoay Yaw (độ)',
      dampingLambda: 'Giảm Chấn Lambda',
      oriWeight: 'Trọng Số Hướng',
      payloadMass: 'Tải Trọng TCP (kg)',
      ambientTemp: 'Nhiệt Phòng Sạch (C)',
      obsX: 'Tâm Trụ X (m)',
      obsY: 'Tâm Trụ Y (m)',
      obsZ: 'Tâm Trụ Z (m)',
      obstacleRadius: 'Bán Kính (m)',
      safetyMargin: 'Đệm SDF (m)',
      durationS: 'Thời Gian Chu Kỳ (s)',
    },
    optimizer: {
      title: 'Bộ Tối Ưu Tải Trọng & Biên An Toàn Chu Kỳ',
      subtitle: 'Quét thời gian chu kỳ theo giới hạn mô-men servo, trần nhiệt Class-F và khoảng cách vật cản SDF',
      maxUtilLabel: 'Tải Đỉnh (%)',
      maxTempLabel: 'Nhiệt Trần (C)',
      minClearanceLabel: 'Khoảng Cách Min (mm)',
      optimalCycleLabel: 'Chu Kỳ An Toàn Tối Ưu',
      applyOptimalBtn: 'Áp Dụng Chu Kỳ Tối Ưu',
      feasibleBadge: 'ĐẠT MỌI RÀNG BUỘC',
      constrainedBadge: 'GIỚI HẠN BIÊN AN TOÀN',
      frontierChartTitle: 'Đường Biên Tải Mô-men Theo Chu Kỳ',
      colDur: 'Chu Kỳ',
      colTorque: 'Đỉnh Nm',
      colUtil: 'Tải %',
      colTemp: 'Nhiệt C',
      colScore: 'Điểm Biên',
    },
    torquePanel: {
      title: 'Mô-men Khớp, Nhiệt Class-F & Ma Trận T06',
      torqueChartTitle: 'Mô-men Khớp So Với Ngưỡng Đỉnh',
      thermalTitle: 'Nhiệt Độ Cuộn Dây Class-F (Trần 110 C)',
      spectrumTitle: 'Phổ Giá Trị Kỳ Dị Jacobian (sigma_1 .. sigma_6)',
      matrixTitle: 'Ma Trận Đồng Nhất 4x4 T_06',
      powerSummary: 'Tổng Công Suất Điện Servo',
      thermalCutawayTrigger: 'Bật/Tắt Phủ Nhiệt 3D',
      continuousThreshold: 'Ngưỡng 65%',
    },
    exportPanel: {
      title: 'Xuất Chuẩn Sản Xuất & Biên Bản Nghiệm Thu',
      tabUrdf: 'URDF XML',
      tabYaml: 'MoveIt YAML',
      tabRos2: 'MoveIt JSON',
      tabDh: 'Bảng DH',
      tabReport: 'Biên Bản',
      copyBtn: 'Sao Chép',
      copiedBtn: 'Đã Chép',
      downloadUrdf: '.urdf',
      downloadYaml: '.yaml',
      downloadRos2: '.json',
      downloadReport: 'Báo Cáo .md',
      robotNameLabel: 'Mã Robot',
      dhJoint: 'Khớp',
      dhRosName: 'Tên ROS 2',
      dhA: 'a (m)',
      dhD: 'd (m)',
      dhAlpha: 'alpha',
      dhPeak: 'Đỉnh Nm',
      dhMass: 'Khối kg',
    },
    shortcuts: {
      buttonLabel: 'Phím',
      title: 'Phím Tắt Studio CAD/CAE',
      subtitle: 'Tự động vô hiệu hóa khi đang gõ trong ô nhập liệu',
      close: 'Đóng',
      keys: {
        tabs: 'Chuyển mô-đun thanh kiểm tra phải (1-4)',
        space: 'Chạy / tạm dừng phát quỹ đạo min-jerk',
        reset: 'Đưa camera 3D về góc TOÀN CẢNH',
        thermal: 'Bật / tắt chế độ Phủ Nhiệt Mô-men 3D',
        diff: 'Bật / tắt bóng ma so sánh A/B DLS vs FABRIK',
        lighting: 'Chuyển ánh sáng Phòng Sạch / Ca Đêm Nhiệt Học',
        lang: 'Chuyển đổi ngôn ngữ Anh / Việt',
        help: 'Mở hoặc đóng bảng phím tắt',
        esc: 'Đóng hộp thoại đang mở',
      },
    },
    loadingChunk: 'Đang khởi tạo buồng robot phòng sạch ISO-4...',
    footerMeta: 'Synapse Robotics v4.0 | Studio CAD/CAE Cánh Tay Robot 6-DOF & Bản Sao Số MoveIt2',
  },
};
