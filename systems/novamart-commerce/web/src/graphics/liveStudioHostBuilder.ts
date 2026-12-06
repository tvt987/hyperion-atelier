import * as THREE from 'three';

export interface LiveHostRig {
  readonly root: THREE.Group;
  readonly hostGroup: THREE.Group;
  readonly torsoGroup: THREE.Group;
  readonly headGroup: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly rightHandAnchor: THREE.Group;
  readonly mouthMesh: THREE.Mesh;
  readonly eyelids: THREE.Mesh[];
  readonly onAirSign: THREE.Mesh;
  readonly ringLightMesh: THREE.Mesh;
  readonly productCarrier: THREE.Group;
  readonly productStandMount: THREE.Group;
  readonly handHaloRing: THREE.Mesh;
  readonly handHaloMat: THREE.MeshBasicMaterial;
  readonly standNeon: THREE.Mesh;
  readonly standNeonMat: THREE.MeshStandardMaterial;
  readonly deskTrimMat: THREE.MeshStandardMaterial;
  readonly deskHaloSweep: THREE.Group;
  readonly deskHaloSweepMat: THREE.MeshBasicMaterial;
  readonly studioArcMat: THREE.MeshStandardMaterial;
  readonly plinthRestPos: THREE.Vector3;
  readonly disposeTextures: () => void;
}

function makeOnAirBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 160);
  grad.addColorStop(0, '#1B1432');
  grad.addColorStop(1, '#2D153B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#FE2C55';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);

  // Red LIVE pill with crisp vector dot
  ctx.fillStyle = '#FE2C55';
  ctx.beginPath();
  ctx.roundRect(26, 26, 146, 44, 22);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(48, 48, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.fillText('ON AIR', 64, 56);

  ctx.fillStyle = '#FDE047';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('LIVE STUDIO v5.0', 190, 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText('NOVAMART LIVE', 26, 122);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText('-10% + 35K', 362, 121);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a complete bright-warm broadcast livestream studio with an animated 3D MC Host
 * ("MC Bảo Trâm · NovaLive v5.0") capable of turning toward the display plinth, lifting and
 * presenting the active 3D product silhouette in her hand, with a sweeping luminous studio
 * rim halo across the marble broadcast desk (0 PointLights).
 */
export function buildLiveStudioWithHost(scene: THREE.Scene, segScale: number): LiveHostRig {
  const root = new THREE.Group();
  const s = (n: number) => Math.max(10, Math.round(n * segScale));

  const onAirTex = makeOnAirBannerTexture();

  // 1. STUDIO ROOM BACKDROP (Warm luxury boutique studio wall, oak slats & backlit shelves)
  const wallMat = new THREE.MeshStandardMaterial({ color: '#261E38', roughness: 0.78, metalness: 0.08 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), wallMat);
  backWall.position.set(0, 1.5, -2.55);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Studio Overhead Rim Halo Arc (emissive architectural light arch — 0 PointLights)
  const studioArcMat = new THREE.MeshStandardMaterial({
    color: '#F59E0B',
    emissive: '#F59E0B',
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.3,
  });
  const studioArc = new THREE.Mesh(
    new THREE.TorusGeometry(2.38, 0.036, 10, s(42), Math.PI),
    studioArcMat,
  );
  studioArc.position.set(0, -0.35, -2.35);
  root.add(studioArc);

  // Acoustic slatted warm oak feature panels flanking the host
  const oakMat = new THREE.MeshStandardMaterial({ color: '#B07B4F', roughness: 0.55, metalness: 0.08 });
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.2, 0.08), oakMat);
      slat.position.set(side * (2.05 + i * 0.24), 1.4, -2.48);
      root.add(slat);
    }
  }

  // Illuminated retail product display shelves behind host
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.35, metalness: 0.1 });
  const shelfLedMat = new THREE.MeshStandardMaterial({
    color: '#FDBA74',
    emissive: '#FB923C',
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const propColors = ['#EE4D2D', '#38BDF8', '#F59E0B', '#10B981', '#EC4899'];
  for (const side of [-1, 1] as const) {
    for (let tier = 0; tier < 2; tier++) {
      const y = 0.75 + tier * 1.1;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.44), shelfMat);
      shelf.position.set(side * 1.95, y, -2.25);
      root.add(shelf);

      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.025, 0.04), shelfLedMat);
      ledStrip.position.set(side * 1.95, y - 0.04, -2.18);
      root.add(ledStrip);

      // Decorative luxury gift boxes & boutique bottles on shelves
      for (let k = 0; k < 3; k++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.32 + (k % 2) * 0.14, 0.24),
          new THREE.MeshStandardMaterial({
            color: propColors[(k + tier * 2 + (side > 0 ? 1 : 0)) % propColors.length],
            roughness: 0.35,
            metalness: 0.2,
          }),
        );
        box.position.set(side * 1.95 + (k - 1) * 0.42, y + 0.22, -2.24);
        root.add(box);
      }
    }
  }

  // ON AIR MEGA LIVE Studio Sign centered cleanly below top HUD pills
  const onAirSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.18, 0.68),
    new THREE.MeshBasicMaterial({ map: onAirTex }),
  );
  onAirSign.position.set(0, 1.92, -2.38);
  root.add(onAirSign);

  // 2. LIVESTREAM STUDIO DESK (White veined marble top + sweeping luminous rim halo!)
  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, -0.68, 0.35);
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.14, 1.48),
    new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.22, metalness: 0.08 }),
  );
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  deskGroup.add(deskTop);

  const deskFront = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.82, 1.24),
    new THREE.MeshStandardMaterial({ color: '#3B2848', roughness: 0.6, metalness: 0.12 }),
  );
  deskFront.position.y = -0.48;
  deskGroup.add(deskFront);

  const deskTrimMat = new THREE.MeshStandardMaterial({
    color: '#EE4D2D',
    emissive: '#EE4D2D',
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.58,
  });
  const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.045, 1.5), deskTrimMat);
  deskTrim.position.y = -0.09;
  deskGroup.add(deskTrim);

  // Sweeping Luminous Studio Rim Halo across the marble broadcast desk
  const deskHaloSweep = new THREE.Group();
  deskHaloSweep.position.set(0, 0.075, 0.72);
  const deskHaloSweepMat = new THREE.MeshBasicMaterial({
    color: '#F59E0B',
    transparent: true,
    opacity: 0.86,
  });
  const sweepFrontBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.032, 0.045), deskHaloSweepMat);
  sweepFrontBar.position.set(0, -0.06, 0.03);
  deskHaloSweep.add(sweepFrontBar);

  const sweepTopRibbon = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.26), deskHaloSweepMat);
  sweepTopRibbon.rotation.x = -Math.PI / 2;
  sweepTopRibbon.position.set(0, 0.004, -0.14);
  deskHaloSweep.add(sweepTopRibbon);

  const sweepCorePill = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.018, 0.72, 4, 10),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9 }),
  );
  sweepCorePill.rotation.z = Math.PI / 2;
  sweepCorePill.position.set(0, -0.06, 0.056);
  deskHaloSweep.add(sweepCorePill);

  deskGroup.add(deskHaloSweep);
  root.add(deskGroup);

  // 3. STUDIO RING LIGHT & BROADCAST CONDENSER MIC ON BOOM ARM
  const metalDark = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.75 });
  const ringPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 2.8, s(12)), metalDark);
  ringPole.position.set(-1.32, 0.32, 0.28);
  root.add(ringPole);

  const ringLightMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 12, s(32)),
    new THREE.MeshStandardMaterial({
      color: '#FFFBEB',
      emissive: '#FFF7ED',
      emissiveIntensity: 1.25,
      roughness: 0.15,
    }),
  );
  ringLightMesh.position.set(-1.3, 1.56, 0.36);
  ringLightMesh.rotation.y = 0.58;
  root.add(ringLightMesh);

  // Condenser Mic on right desk corner
  const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.055, s(16)), metalDark);
  micBase.position.set(1.28, -0.58, 0.44);
  root.add(micBase);
  const micArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 10), metalDark);
  micArm.position.set(1.14, -0.28, 0.4);
  micArm.rotation.z = 0.38;
  root.add(micArm);
  const micCapsule = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.06, 0.13, 8, s(14)),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.25, metalness: 0.85 }),
  );
  micCapsule.position.set(1.0, 0.02, 0.36);
  micCapsule.rotation.z = 0.48;
  root.add(micCapsule);
  const micPopRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.011, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#FE2C55', emissive: '#FE2C55', emissiveIntensity: 0.55 }),
  );
  micPopRing.position.set(0.97, 0.04, 0.36);
  micPopRing.rotation.x = Math.PI / 2;
  root.add(micPopRing);

  // 4. SCULPTED 3D HOST CHARACTER ("MC BẢO TRÂM · NOVALIVE")
  const hostGroup = new THREE.Group();
  hostGroup.position.set(-0.42, -0.62, -0.44);

  const torsoGroup = new THREE.Group();
  hostGroup.add(torsoGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#F9D6C1', roughness: 0.44, metalness: 0.03 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#331E16', roughness: 0.34, metalness: 0.16 });
  const blazerMat = new THREE.MeshStandardMaterial({ color: '#EE4D2D', roughness: 0.42, metalness: 0.1 });
  const blouseMat = new THREE.MeshStandardMaterial({ color: '#FFFDF9', roughness: 0.48, metalness: 0.04 });
  const pearlMat = new THREE.MeshStandardMaterial({ color: '#FFFBEB', roughness: 0.18, metalness: 0.38 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#FBBF24', roughness: 0.22, metalness: 0.82 });

  // Torso (tailored coral blazer + ivory silk blouse V-neck)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 1.05, s(24)), blazerMat);
  torso.position.y = 0.52;
  torso.scale.set(1.15, 1, 0.72);
  torso.castShadow = true;
  torsoGroup.add(torso);

  const blouseV = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.72, s(16)), blouseMat);
  blouseV.position.set(0, 0.65, 0.2);
  blouseV.scale.set(1, 1, 0.45);
  torsoGroup.add(blouseV);

  // Lapels + subtle pearl necklace + gold lapel pin
  for (const side of [-1, 1] as const) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.06), blazerMat);
    lapel.position.set(side * 0.16, 0.72, 0.27);
    lapel.rotation.z = side * -0.22;
    torsoGroup.add(lapel);
  }
  const lapelPin = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), goldMat);
  lapelPin.position.set(-0.2, 0.82, 0.31);
  torsoGroup.add(lapelPin);

  const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, s(20), Math.PI), pearlMat);
  necklace.position.set(0, 1.0, 0.14);
  necklace.rotation.x = Math.PI * 0.85;
  torsoGroup.add(necklace);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.26, s(16)), skinMat);
  neck.position.y = 1.12;
  torsoGroup.add(neck);

  // Head Group (100% open expressive sculpted 3D face, blinking lids, talking smile, back-tilted wavy hair)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0.02);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.33, s(28), s(22)), skinMat);
  headSphere.scale.set(0.95, 1.06, 0.96);
  headSphere.castShadow = true;
  headGroup.add(headSphere);

  // Expressive 3D sculpted eyes, eyebrows, ring-light catchlights, cheeks & nose
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.18, metalness: 0.05 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#26140D', roughness: 0.14, metalness: 0.12 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const browMat = new THREE.MeshStandardMaterial({ color: '#3B2318', roughness: 0.5 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: '#F48FB1',
    transparent: true,
    opacity: 0.34,
    roughness: 0.75,
  });

  const eyelids: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), scleraMat);
    sclera.position.set(side * 0.105, 0.032, 0.285);
    sclera.scale.set(1.18, 0.92, 0.55);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), irisMat);
    iris.position.set(side * 0.105, 0.032, 0.304);
    iris.scale.set(1.0, 1.05, 0.5);
    headGroup.add(iris);

    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), catchlightMat);
    sparkle.position.set(side * 0.105 + 0.012, 0.044, 0.322);
    headGroup.add(sparkle);

    const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.072, 4, 8), browMat);
    lash.rotation.z = Math.PI / 2 - side * 0.12;
    lash.position.set(side * 0.105, 0.072, 0.305);
    headGroup.add(lash);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.088, 4, 8), browMat);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    brow.position.set(side * 0.108, 0.118, 0.292);
    headGroup.add(brow);

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 8), skinMat);
    lid.position.set(side * 0.105, 0.062, 0.296);
    lid.scale.set(1.22, 0.04, 0.65);
    headGroup.add(lid);
    eyelids.push(lid);

    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), blushMat);
    blush.position.set(side * 0.168, -0.042, 0.272);
    blush.rotation.y = side * 0.42;
    headGroup.add(blush);

    const earring = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), goldMat);
    earring.position.set(side * 0.315, -0.05, 0.02);
    headGroup.add(earring);
  }

  // Delicate sculpted nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), skinMat);
  nose.position.set(0, -0.024, 0.322);
  nose.scale.set(0.82, 1.15, 0.95);
  headGroup.add(nose);

  // Animated talking smiling coral lips
  const mouthMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.024, 0.068, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#E11D48', roughness: 0.28, metalness: 0.12 }),
  );
  mouthMesh.rotation.z = Math.PI / 2;
  mouthMesh.position.set(0, -0.112, 0.306);
  headGroup.add(mouthMesh);

  // Back-tilted wavy hair crown (thetaLength = PI * 0.5, rotation.x = -0.58, z = -0.085 -> 100% open bright face!)
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.355, s(24), s(16), 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairMat,
  );
  hairCrown.position.set(0, 0.07, -0.085);
  hairCrown.rotation.x = -0.58;
  hairCrown.scale.set(1.02, 1.04, 1.05);
  headGroup.add(hairCrown);

  // Soft side-parted forehead bangs well ABOVE eyebrows
  const bangLeft = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 8, 12), hairMat);
  bangLeft.position.set(-0.14, 0.265, 0.165);
  bangLeft.rotation.z = 1.18;
  bangLeft.rotation.y = 0.28;
  headGroup.add(bangLeft);

  const bangRight = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.19, 8, 12), hairMat);
  bangRight.position.set(0.15, 0.255, 0.155);
  bangRight.rotation.z = -1.12;
  bangRight.rotation.y = -0.28;
  headGroup.add(bangRight);

  // Full glossy brunette back hair volume + cheek-framing waves
  const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.62, 10, s(18)), hairMat);
  hairBack.position.set(0, -0.2, -0.24);
  hairBack.scale.set(1.16, 1, 0.72);
  headGroup.add(hairBack);

  for (const side of [-1, 1] as const) {
    const hairWave = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.5, 8, s(14)), hairMat);
    hairWave.position.set(side * 0.31, -0.16, -0.075);
    hairWave.rotation.z = side * 0.12;
    headGroup.add(hairWave);
  }

  // Studio wireless headset microphone clip
  const earClip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.036, 12), metalDark);
  earClip.rotation.z = Math.PI / 2;
  earClip.position.set(-0.33, -0.02, -0.01);
  headGroup.add(earClip);

  torsoGroup.add(headGroup);

  // Articulated Arms (Left arm welcoming/gesturing; Right arm reaches plinth & lifts active 3D product!)
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.46, 0.94, 0.02);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 8, s(14)), blazerMat);
    upper.position.set(side * 0.08, -0.22, 0.12);
    upper.rotation.x = -0.58;
    upper.rotation.z = side * 0.24;
    upper.castShadow = true;
    shoulder.add(upper);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 8, s(14)), blazerMat);
    forearm.position.set(side * 0.14, -0.44, 0.44);
    forearm.rotation.x = -1.25;
    forearm.rotation.y = side * -0.35;
    shoulder.add(forearm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 6, 16), goldMat);
    cuff.position.set(side * 0.13, -0.43, 0.63);
    cuff.rotation.y = side * -0.25;
    shoulder.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, s(14), s(12)), skinMat);
    hand.position.set(side * 0.12, -0.42, 0.73);
    hand.scale.set(0.92, 0.62, 1.28);
    shoulder.add(hand);

    return shoulder;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  rightArm.rotation.y = -0.22;

  // Palm anchor attached to MC's presenting hand (+X side facing plinth)
  const rightHandAnchor = new THREE.Group();
  rightHandAnchor.position.set(0.14, -0.31, 0.78);
  rightArm.add(rightHandAnchor);

  torsoGroup.add(leftArm);
  torsoGroup.add(rightArm);
  root.add(hostGroup);

  // 5. ILLUMINATED TURNTABLE DISPLAY PLINTH ON DESK
  const standGroup = new THREE.Group();
  standGroup.position.set(0.56, -0.58, 0.48);

  const standBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.6, 0.095, s(28)),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.2, metalness: 0.18 }),
  );
  standBase.receiveShadow = true;
  standGroup.add(standBase);

  const standNeonMat = new THREE.MeshStandardMaterial({
    color: '#FE2C55',
    emissive: '#FE2C55',
    emissiveIntensity: 0.78,
    roughness: 0.2,
  });
  const standNeon = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 10, s(28)), standNeonMat);
  standNeon.rotation.x = Math.PI / 2;
  standNeon.position.y = 0.038;
  standGroup.add(standNeon);

  root.add(standGroup);

  // 6. MOBILE PRODUCT CARRIER (smoothly lifts from turntable plinth into MC Bao Tram's presenting hand!)
  const plinthRestPos = new THREE.Vector3(0.56, -0.06, 0.48);
  const productCarrier = new THREE.Group();
  productCarrier.position.copy(plinthRestPos);

  const productStandMount = new THREE.Group();
  productStandMount.scale.setScalar(0.39);
  productCarrier.add(productStandMount);

  // Luminous presentation halo hovering cleanly beneath the lifted 3D product silhouette
  const handHaloMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const handHaloRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.31, s(28)), handHaloMat);
  handHaloRing.rotation.x = -Math.PI / 2;
  handHaloRing.position.set(0, -0.24, 0);
  productCarrier.add(handHaloRing);

  root.add(productCarrier);
  scene.add(root);

  return {
    root,
    hostGroup,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    rightHandAnchor,
    mouthMesh,
    eyelids,
    onAirSign,
    ringLightMesh,
    productCarrier,
    productStandMount,
    handHaloRing,
    handHaloMat,
    standNeon,
    standNeonMat,
    deskTrimMat,
    deskHaloSweep,
    deskHaloSweepMat,
    studioArcMat,
    plinthRestPos,
    disposeTextures: () => {
      onAirTex.dispose();
    },
  };
}
