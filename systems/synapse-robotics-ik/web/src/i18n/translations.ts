export type Locale = 'en' | 'vi';

export interface Translations {
  appTitle: string;
  appSubtitle: string;
  badgeStandard: string;
  presetLabel: string;
  tabs: {
    arm3d: string;
    trajectory: string;
    torque: string;
    exportUrdf: string;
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
    pause: string;
    resume: string;
    resetCam: string;
    modeSweep: string;
    modeTarget: string;
    dragHint: string;
    fallbackBanner: string;
    legendArm: string;
    legendLaser: string;
    legendObstacle: string;
    legendRibbon: string;
    waypointsLabel: string;
    waypoints: {
      wp_pick: string;
      wp_inspect: string;
      wp_vault: string;
      wp_place: string;
    };
  };
  controls: {
    panelTitle: string;
    panelSubtitle: string;
    solverMode: string;
    solverDls: string;
    solverFabrik: string;
    profileLabel: string;
    profileQuintic: string;
    profileCubic: string;
    targetX: string;
    targetY: string;
    targetZ: string;
    targetYaw: string;
    dampingLambda: string;
    payloadMass: string;
    obstacleRadius: string;
    safetyMargin: string;
    durationS: string;
    jointReadoutTitle: string;
    tcpCoords: string;
  };
  trajectoryTab: {
    title: string;
    subtitle: string;
    anglesChartTitle: string;
    velocitiesChartTitle: string;
    clearanceChartTitle: string;
    obstacleControlsTitle: string;
    obsX: string;
    obsY: string;
    obsZ: string;
    obsRadius: string;
    obsMargin: string;
    startLabel: string;
    goalLabel: string;
    collisionFree: string;
    collisionRisk: string;
    viaPoint: string;
    peakVel: string;
    minClearance: string;
  };
  torqueTab: {
    title: string;
    subtitle: string;
    torqueChartTitle: string;
    thermalTitle: string;
    spectrumTitle: string;
    matrixTitle: string;
    colJoint: string;
    colAngle: string;
    colGravity: string;
    colPayload: string;
    colTotal: string;
    colLimit: string;
    colUtil: string;
    colTemp: string;
    colStatus: string;
    powerSummary: string;
    ellipsoidSummary: string;
    continuousThreshold: string;
  };
  exportTab: {
    title: string;
    subtitle: string;
    tabUrdf: string;
    tabRos2: string;
    tabApi: string;
    copyBtn: string;
    copiedBtn: string;
    downloadUrdf: string;
    downloadRos2: string;
    dhTableTitle: string;
    dhJoint: string;
    dhRosName: string;
    dhA: string;
    dhD: string;
    dhAlpha: string;
    dhLimits: string;
    dhPeak: string;
    dhMass: string;
    robotNameLabel: string;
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
    appTitle: 'Synapse Robotics v3.0',
    appSubtitle: '6-DOF Articulated Cobot Inverse Kinematics, Collision-Free Trajectory & Torque Lab',
    badgeStandard: '6-DOF DH | DLS + FABRIK',
    presetLabel: 'Workcell Preset',
    tabs: {
      arm3d: '01 3D 6-DOF Arm & IK',
      trajectory: '02 Trajectory & Obstacles',
      torque: '03 Joint Torque & Singularity',
      exportUrdf: '04 URDF / ROS 2 Export',
    },
    presets: {
      cleanroom_pick: 'Cleanroom Pick & Place',
      obstacle_vault: 'Obstacle Avoidance Vault',
      heavy_pallet: '8.5 kg Heavy Pallet',
      singularity_probe: 'Singularity Boundary Probe',
    },
    kpis: {
      ikResidual: 'IK TCP Residual',
      ikConverged: 'Converged',
      ikClamped: 'Damped Reach Limit',
      manipulability: 'Yoshikawa Index w',
      condNumber: 'Cond k',
      clearance: 'Obstacle Clearance',
      detourActive: '3D Bezier Detour',
      directPath: 'Direct Chord',
      peakTorque: 'Peak Joint Torque',
      thermalPeak: 'Peak Winding Temp',
      cycleDuration: 'Min-Jerk Cycle',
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
      title: '3D Ceramic Cleanroom Robotic Workcell',
      subtitle: 'Interactive 6-DOF articulated arm with harmonic cobalt rings, emerald laser TCP, obstacle shell, and live trajectory ribbon',
      camCell: 'CELL',
      camWrist: 'WRIST',
      camTop: 'TOP-DOWN',
      pause: 'Pause',
      resume: 'Resume',
      resetCam: 'Reset View',
      modeSweep: 'Trajectory Sweep',
      modeTarget: 'Lock IK Target',
      dragHint: 'Orbit: Drag | Zoom: Scroll | Click waypoint beacons to snap IK target',
      fallbackBanner: 'Synapse Robotics 6-DOF Workcell (2D Schematic Fallback)',
      legendArm: '6-DOF Servo Arm',
      legendLaser: 'Emerald Laser TCP',
      legendObstacle: 'Obstacle Safety Shell',
      legendRibbon: 'Minimum-Jerk Ribbon',
      waypointsLabel: 'Target Waypoints',
      waypoints: {
        wp_pick: 'WP-1 Pick',
        wp_inspect: 'WP-2 Inspect',
        wp_vault: 'WP-3 Vault',
        wp_place: 'WP-4 Place',
      },
    },
    controls: {
      panelTitle: 'IK & Workcell Telemetry Controls',
      panelSubtitle: 'Live 1:1 Denavit-Hartenberg + Damped Least-Squares / FABRIK solver',
      solverMode: 'IK Solver Kernel',
      solverDls: 'DLS Levenberg-Marquardt',
      solverFabrik: 'FABRIK + DLS Hybrid',
      profileLabel: 'Time-Scaling Law',
      profileQuintic: 'Quintic Min-Jerk',
      profileCubic: 'Cubic Spline',
      targetX: 'Target X (m)',
      targetY: 'Target Y (m)',
      targetZ: 'Target Z (m)',
      targetYaw: 'Tool Yaw (deg)',
      dampingLambda: 'Damping Lambda',
      payloadMass: 'TCP Payload (kg)',
      obstacleRadius: 'Obstacle Radius (m)',
      safetyMargin: 'Safety Margin (m)',
      durationS: 'Cycle Duration (s)',
      jointReadoutTitle: 'Active Joint Angles (J1-J6)',
      tcpCoords: 'Solved TCP Pose',
    },
    trajectoryTab: {
      title: 'Collision-Free Trajectory & 3D Obstacle Avoidance',
      subtitle: 'Joint angle, velocity, and spherical clearance profiles across minimum-jerk waypoints',
      anglesChartTitle: '6-Joint Angle Profiles Over Time (deg)',
      velocitiesChartTitle: '6-Joint Angular Velocity Profiles (deg/s)',
      clearanceChartTitle: 'Signed Link-to-Obstacle Safety Clearance (m)',
      obstacleControlsTitle: '3D Spherical Obstacle Geometry',
      obsX: 'Obstacle Center X (m)',
      obsY: 'Obstacle Center Y (m)',
      obsZ: 'Obstacle Center Z (m)',
      obsRadius: 'Sphere Radius (m)',
      obsMargin: 'Safety Buffer (m)',
      startLabel: 'Start TCP',
      goalLabel: 'Goal TCP',
      collisionFree: 'Collision-Free Envelope Verified',
      collisionRisk: 'Safety Shell Intrusion Detected',
      viaPoint: 'Bezier Via Control',
      peakVel: 'Peak Joint Velocity',
      minClearance: 'Min Link Clearance',
    },
    torqueTab: {
      title: 'Joint Torque Utilization, Thermal Load & Singularity Analysis',
      subtitle: 'Static gravity + payload virtual-work moments, Class-F motor winding thermal duty, and Yoshikawa singular spectrum',
      torqueChartTitle: 'Joint Torque Magnitude vs Peak Servo Limit (N.m)',
      thermalTitle: 'Class-F Motor Winding Thermal Load (28 C Ambient / 110 C Max)',
      spectrumTitle: 'Jacobian Singular Value Spectrum (sigma_1 .. sigma_6)',
      matrixTitle: 'End-Effector 4x4 Homogeneous Transform T_06',
      colJoint: 'Joint',
      colAngle: 'Angle',
      colGravity: 'Link Grav',
      colPayload: 'Payload',
      colTotal: 'Total Torque',
      colLimit: 'Peak Limit',
      colUtil: 'Util %',
      colTemp: 'Winding C',
      colStatus: 'State',
      powerSummary: 'Total Servo Electrical Power',
      ellipsoidSummary: 'Translational Ellipsoid Semi-Axes (m/rad)',
      continuousThreshold: '65% Continuous Duty',
    },
    exportTab: {
      title: 'URDF XML & ROS 2 MoveIt2 Trajectory Export',
      subtitle: 'Production-ready robot description model, MoveIt2 JointTrajectory payload, and FastAPI REST contract',
      tabUrdf: 'URDF XML Model',
      tabRos2: 'ROS 2 MoveIt2 JSON',
      tabApi: 'REST API Curl',
      copyBtn: 'Copy Payload',
      copiedBtn: 'Copied',
      downloadUrdf: 'Download .urdf',
      downloadRos2: 'Download MoveIt .json',
      dhTableTitle: 'Standard Denavit-Hartenberg Kinematic Parameter Table',
      dhJoint: 'Joint',
      dhRosName: 'ROS 2 Joint Name',
      dhA: 'a_i (m)',
      dhD: 'd_i (m)',
      dhAlpha: 'alpha_i (deg)',
      dhLimits: 'Limits (deg)',
      dhPeak: 'Peak (N.m)',
      dhMass: 'Mass (kg)',
      robotNameLabel: 'URDF Robot Identifier',
    },
    shortcuts: {
      buttonLabel: 'Shortcuts',
      title: 'Precision Lab Keyboard Shortcuts',
      subtitle: 'Disabled automatically while typing inside form inputs',
      close: 'Close',
      keys: {
        tabs: 'Switch between modules 01-04',
        space: 'Pause / resume 3D trajectory playback',
        reset: 'Smoothly reset 3D camera to CELL view',
        lang: 'Toggle English / Vietnamese interface',
        help: 'Open or close this keyboard shortcut legend',
        esc: 'Dismiss active modal overlay',
      },
    },
    loadingChunk: 'Loading precision robotics module...',
    footerMeta: 'Synapse Robotics v3.0 | 6-DOF DH Kinematics, DLS/FABRIK IK & MoveIt2 Digital Twin',
  },
  vi: {
    appTitle: 'Synapse Robotics v3.0',
    appSubtitle: 'Phòng Thí Nghiệm Động Học Ngược Cánh Tay Robot 6-DOF, Quỹ Đạo Tránh Vật Cản & Mô-men Khớp',
    badgeStandard: '6-DOF DH | DLS + FABRIK',
    presetLabel: 'Kịch Bản Buồng Robot',
    tabs: {
      arm3d: '01 Cánh Tay 6-DOF 3D & IK',
      trajectory: '02 Quỹ Đạo & Vật Cản',
      torque: '03 Mô-men Khớp & Kỳ Dị',
      exportUrdf: '04 Xuất URDF / ROS 2',
    },
    presets: {
      cleanroom_pick: 'Gắp Đặt Phòng Sạch',
      obstacle_vault: 'Vượt Vật Cản 3D',
      heavy_pallet: 'Tải Nặng 8.5 kg',
      singularity_probe: 'Kiểm Tra Biên Kỳ Dị',
    },
    kpis: {
      ikResidual: 'Sai Số Vị Trí TCP',
      ikConverged: 'Hội Tụ Chính Xác',
      ikClamped: 'Giới Hạn Tầm Với',
      manipulability: 'Chỉ Số Yoshikawa w',
      condNumber: 'Hệ Số k',
      clearance: 'Khoảng Cách Vật Cản',
      detourActive: 'Vòng Tránh Bezier 3D',
      directPath: 'Tuyến Thẳng',
      peakTorque: 'Mô-men Khớp Cực Đại',
      thermalPeak: 'Nhiệt Cuộn Dây Max',
      cycleDuration: 'Chu Kỳ Min-Jerk',
      pathLength: 'Chiều Dài Cung',
    },
    singularityLabels: {
      nominal: 'Linh Hoạt Tối Ưu',
      caution: 'Cảnh Báo Cận Kỳ Dị',
      critical: 'Kỳ Dị Nguy Hiểm',
    },
    torqueStatusLabels: {
      nominal: 'Ổn Định',
      elevated: 'Tải Cao',
      overload: 'Quá Tải',
    },
    viewport: {
      title: 'Buồng Làm Việc Robot 6-DOF Phòng Sạch 3D',
      subtitle: 'Cánh tay 6 bậc tự do với vòng servo xanh cobalt, tia laser lục bảo TCP, vùng vật cản cam và dải quỹ đạo trực tiếp',
      camCell: 'TOÀN CẢNH',
      camWrist: 'CỔ TAY',
      camTop: 'TỪ TRÊN',
      pause: 'Tạm Dừng',
      resume: 'Tiếp Tục',
      resetCam: 'Đặt Lại Góc',
      modeSweep: 'Chạy Quỹ Đạo',
      modeTarget: 'Khóa Điểm IK',
      dragHint: 'Xoay: Kéo chuột | Thu phóng: Cuộn | Bấm mốc mục tiêu để giải IK ngay',
      fallbackBanner: 'Mô Phỏng Buồng Robot 6-DOF (Chế Độ Dự Phòng 2D SVG)',
      legendArm: 'Cánh Tay Servo 6-DOF',
      legendLaser: 'Tia Laser Lục Bảo TCP',
      legendObstacle: 'Vùng An Toàn Vật Cản',
      legendRibbon: 'Dải Quỹ Đạo Min-Jerk',
      waypointsLabel: 'Mốc Mục Tiêu',
      waypoints: {
        wp_pick: 'Mốc 1 Gắp',
        wp_inspect: 'Mốc 2 Kiểm Tra',
        wp_vault: 'Mốc 3 Vượt Cao',
        wp_place: 'Mốc 4 Đặt',
      },
    },
    controls: {
      panelTitle: 'Bảng Điều Khiển IK & Thông Số Buồng',
      panelSubtitle: 'Bộ giải động học DH + Damped Least-Squares / FABRIK 1:1 thời gian thực',
      solverMode: 'Thuật Toán Giải IK',
      solverDls: 'DLS Levenberg-Marquardt',
      solverFabrik: 'Lai FABRIK + DLS',
      profileLabel: 'Quy Luật Thời Gian',
      profileQuintic: 'Bậc 5 Min-Jerk',
      profileCubic: 'Đường Cong Bậc 3',
      targetX: 'Mục Tiêu X (m)',
      targetY: 'Mục Tiêu Y (m)',
      targetZ: 'Mục Tiêu Z (m)',
      targetYaw: 'Góc Xoay Đầu Yaw (độ)',
      dampingLambda: 'Hệ Số Giảm Chấn Lambda',
      payloadMass: 'Tải Trọng Đầu TCP (kg)',
      obstacleRadius: 'Bán Kính Vật Cản (m)',
      safetyMargin: 'Biên An Toàn (m)',
      durationS: 'Thời Gian Chu Kỳ (s)',
      jointReadoutTitle: 'Góc 6 Khớp Hiện Tại (J1-J6)',
      tcpCoords: 'Tọa Độ Đầu Công Tác TCP',
    },
    trajectoryTab: {
      title: 'Hoạch Định Quỹ Đạo Tránh Vật Cản 3D',
      subtitle: 'Biểu đồ góc khớp, vận tốc góc và khoảng cách an toàn qua từng mốc min-jerk',
      anglesChartTitle: 'Biểu Đồ Góc 6 Khớp Theo Thời Gian (độ)',
      velocitiesChartTitle: 'Biểu Đồ Vận Tốc Góc 6 Khớp (độ/s)',
      clearanceChartTitle: 'Khoảng Cách An Toàn Từ Cánh Tay Tới Vật Cản (m)',
      obstacleControlsTitle: 'Cấu Hình Hình Cầu Vật Cản 3D',
      obsX: 'Tâm Vật Cản X (m)',
      obsY: 'Tâm Vật Cản Y (m)',
      obsZ: 'Tâm Vật Cản Z (m)',
      obsRadius: 'Bán Kính Cầu (m)',
      obsMargin: 'Đệm An Toàn (m)',
      startLabel: 'Điểm Đầu TCP',
      goalLabel: 'Điểm Đích TCP',
      collisionFree: 'Quỹ Đạo Không Va Chạm Hợp Lệ',
      collisionRisk: 'Phát Hiện Xâm Phạm Vùng An Toàn',
      viaPoint: 'Điểm Điều Khiển Bezier',
      peakVel: 'Vận Tốc Khớp Cực Đại',
      minClearance: 'Khoảng Cách Nhỏ Nhất',
    },
    torqueTab: {
      title: 'Phân Tích Mô-men Khớp, Nhiệt Động Cơ & Điểm Kỳ Dị',
      subtitle: 'Mô-men trọng trường + tải trọng, mức tải nhiệt cuộn dây Class-F và phổ giá trị kỳ dị Yoshikawa',
      torqueChartTitle: 'Mô-men Khớp So Với Ngưỡng Servo Cực Đại (N.m)',
      thermalTitle: 'Tải Nhiệt Cuộn Dây Động Cơ Class-F (Môi Trường 28 C / Giới Hạn 110 C)',
      spectrumTitle: 'Phổ Giá Trị Kỳ Dị Ma Trận Jacobian (sigma_1 .. sigma_6)',
      matrixTitle: 'Ma Trận Chuyển Đổi Đồng Nhất 4x4 T_06',
      colJoint: 'Khớp',
      colAngle: 'Góc',
      colGravity: 'Trọng Lực',
      colPayload: 'Tải Trọng',
      colTotal: 'Tổng Mô-men',
      colLimit: 'Giới Hạn',
      colUtil: 'Tỷ Lệ %',
      colTemp: 'Nhiệt Độ C',
      colStatus: 'Trạng Thái',
      powerSummary: 'Tổng Công Suất Điện Servo',
      ellipsoidSummary: 'Bán Trục Elip Linh Hoạt Tịnh Tiến (m/rad)',
      continuousThreshold: 'Ngưỡng Liên Tục 65%',
    },
    exportTab: {
      title: 'Xuất Mô Hình URDF XML & Quỹ Đạo ROS 2 MoveIt2',
      subtitle: 'Tệp mô tả robot chuẩn URDF, gói tin JointTrajectory MoveIt2 và mẫu API FastAPI',
      tabUrdf: 'Mô Hình URDF XML',
      tabRos2: 'JSON ROS 2 MoveIt2',
      tabApi: 'Mẫu REST API Curl',
      copyBtn: 'Sao Chép Dữ Liệu',
      copiedBtn: 'Đã Sao Chép',
      downloadUrdf: 'Tải Tệp .urdf',
      downloadRos2: 'Tải MoveIt .json',
      dhTableTitle: 'Bảng Tham Số Động Học Chuẩn Denavit-Hartenberg',
      dhJoint: 'Khớp',
      dhRosName: 'Tên Khớp ROS 2',
      dhA: 'a_i (m)',
      dhD: 'd_i (m)',
      dhAlpha: 'alpha_i (độ)',
      dhLimits: 'Giới Hạn (độ)',
      dhPeak: 'Cực Đại (N.m)',
      dhMass: 'Khối Lượng (kg)',
      robotNameLabel: 'Tên Định Danh Robot URDF',
    },
    shortcuts: {
      buttonLabel: 'Phím Tắt',
      title: 'Phím Tắt Điều Khiển Phòng Lab',
      subtitle: 'Tự động tắt khi đang nhập liệu trong ô input hoặc form',
      close: 'Đóng',
      keys: {
        tabs: 'Chuyển nhanh giữa 4 phân hệ 01-04',
        space: 'Tạm dừng hoặc tiếp tục chạy quỹ đạo 3D',
        reset: 'Đưa camera 3D mượt mà về góc TOÀN CẢNH',
        lang: 'Chuyển đổi nhanh ngôn ngữ Anh / Việt',
        help: 'Mở hoặc đóng bảng hướng dẫn phím tắt',
        esc: 'Đóng hộp thoại đang mở',
      },
    },
    loadingChunk: 'Đang tải mô-đun điều khiển robot...',
    footerMeta: 'Synapse Robotics v3.0 | Động Học DH 6-DOF, Giải IK DLS/FABRIK & Bản Sao Số MoveIt2',
  },
};
