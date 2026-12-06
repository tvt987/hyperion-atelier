import * as THREE from 'three';
import type { Model3DKind } from '../engine/types';

export interface ProductSculptRig {
  readonly root: THREE.Group;
  readonly primaryMaterials: THREE.MeshStandardMaterial[];
  readonly accentMaterials: THREE.MeshStandardMaterial[];
  readonly surfaceMaterials: THREE.MeshStandardMaterial[];
  readonly explodeParts: { readonly mesh: THREE.Object3D; readonly basePos: THREE.Vector3; readonly offset: THREE.Vector3 }[];
  readonly pulseRings: THREE.Mesh[];
  readonly disposeTextures: () => void;
}

function makeWatchDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, 256, 256);

  // Outer activity rings (Apple Watch Ultra style)
  const rings = [
    { r: 102, color: '#EE4D2D', end: 1.75 },
    { r: 84, color: '#10B981', end: 1.5 },
    { r: 66, color: '#38BDF8', end: 1.9 },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 11;
    ctx.arc(128, 128, ring.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = ring.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 11;
    ctx.arc(128, 128, ring.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * ring.end);
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('19:20', 128, 132);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('72 BPM · 8.4K', 128, 160);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePressureGaugeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FAF6EE';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Green espresso sweet-spot arc (8-11 bar)
  ctx.beginPath();
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 10;
  ctx.arc(64, 64, 44, -Math.PI * 0.72, -Math.PI * 0.28);
  ctx.stroke();

  ctx.strokeStyle = '#EE4D2D';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(84, 34);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('9 BAR', 64, 96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildStudioPedestal(scene: THREE.Scene, segScale: number): {
  pedestalRing: THREE.Mesh;
  floorMat: THREE.MeshStandardMaterial;
} {
  const seg = Math.max(24, Math.round(64 * segScale));

  const floorGeo = new THREE.CircleGeometry(14, seg);
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#F3EFEA',
    roughness: 0.72,
    metalness: 0.06,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.35;
  floor.receiveShadow = true;
  scene.add(floor);

  const baseGroup = new THREE.Group();
  baseGroup.position.y = -1.24;

  const lowerTier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.38, 0.22, seg),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.26, metalness: 0.12 }),
  );
  lowerTier.receiveShadow = true;
  lowerTier.castShadow = true;
  baseGroup.add(lowerTier);

  const upperPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.88, 0.14, seg),
    new THREE.MeshStandardMaterial({ color: '#FAF6F0', roughness: 0.22, metalness: 0.18 }),
  );
  upperPlinth.position.y = 0.16;
  upperPlinth.receiveShadow = true;
  baseGroup.add(upperPlinth);

  const champagneRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.83, 0.032, 12, seg),
    new THREE.MeshStandardMaterial({ color: '#EE4D2D', roughness: 0.25, metalness: 0.78, emissive: '#EE4D2D', emissiveIntensity: 0.18 }),
  );
  champagneRim.rotation.x = Math.PI / 2;
  champagneRim.position.y = 0.22;
  baseGroup.add(champagneRim);

  const outerOrbit = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.016, 10, seg),
    new THREE.MeshStandardMaterial({ color: '#FDBA74', roughness: 0.35, metalness: 0.65 }),
  );
  outerOrbit.rotation.x = Math.PI / 2;
  outerOrbit.position.y = -0.06;
  baseGroup.add(outerOrbit);

  scene.add(baseGroup);
  return { pedestalRing: champagneRim, floorMat };
}

export function buildSculptedProduct(
  kind: Model3DKind,
  colors: { primaryHex: string; accentHex: string; surfaceHex: string },
  segScale: number,
): ProductSculptRig {
  const root = new THREE.Group();
  const primaryMat = new THREE.MeshStandardMaterial({
    color: colors.primaryHex,
    roughness: 0.26,
    metalness: 0.62,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: colors.accentHex,
    roughness: 0.22,
    metalness: 0.55,
    emissive: colors.accentHex,
    emissiveIntensity: 0.18,
  });
  const surfaceMat = new THREE.MeshStandardMaterial({
    color: colors.surfaceHex,
    roughness: 0.58,
    metalness: 0.15,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    roughness: 0.14,
    metalness: 0.92,
  });

  const explodeParts: ProductSculptRig['explodeParts'] = [];
  const pulseRings: THREE.Mesh[] = [];
  const textures: THREE.Texture[] = [];

  const register = (mesh: THREE.Object3D, offset: [number, number, number]) => {
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    root.add(mesh);
    explodeParts.push({
      mesh,
      basePos: mesh.position.clone(),
      offset: new THREE.Vector3(...offset),
    });
  };

  const s = (n: number) => Math.max(10, Math.round(n * segScale));

  if (kind === 'headphones') {
    // Sculpted arched titanium headband
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.96, 0.12, 0),
      new THREE.Vector3(-0.92, 0.92, 0),
      new THREE.Vector3(0, 1.38, 0),
      new THREE.Vector3(0.92, 0.92, 0),
      new THREE.Vector3(0.96, 0.12, 0),
    ]);
    const band = new THREE.Mesh(new THREE.TubeGeometry(archCurve, s(42), 0.125, s(14), false), primaryMat);
    register(band, [0, 0.45, 0]);

    const topCushionCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.74, 1.05, 0),
      new THREE.Vector3(0, 1.29, 0),
      new THREE.Vector3(0.74, 1.05, 0),
    ]);
    const cushion = new THREE.Mesh(new THREE.TubeGeometry(topCushionCurve, s(28), 0.085, s(12), false), surfaceMat);
    register(cushion, [0, 0.65, 0]);

    for (const side of [-1, 1] as const) {
      const cupGroup = new THREE.Group();
      cupGroup.position.set(side * 0.95, -0.18, 0);
      cupGroup.rotation.z = side * -0.11;

      const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.52, s(16)), chromeMat);
      slider.position.set(side * 0.04, 0.48, 0);
      cupGroup.add(slider);

      const outerShell = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.24, s(36)), primaryMat);
      outerShell.rotation.z = Math.PI / 2;
      outerShell.position.x = side * 0.16;
      cupGroup.add(outerShell);

      const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.47, s(28), s(16), 0, Math.PI * 2, 0, Math.PI * 0.5), primaryMat);
      domeCap.rotation.z = side * -Math.PI / 2;
      domeCap.position.x = side * 0.27;
      domeCap.scale.set(1, 0.42, 1);
      cupGroup.add(domeCap);

      const ancRing = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.028, 12, s(32)), accentMat);
      ancRing.rotation.y = Math.PI / 2;
      ancRing.position.x = side * 0.28;
      cupGroup.add(ancRing);
      pulseRings.push(ancRing);

      const earPad = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.16, 14, s(32)), surfaceMat);
      earPad.rotation.y = Math.PI / 2;
      earPad.position.x = side * -0.04;
      cupGroup.add(earPad);

      const driverGrille = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.04, s(24)),
        new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.7, metalness: 0.3 }),
      );
      driverGrille.rotation.z = Math.PI / 2;
      driverGrille.position.x = side * -0.02;
      cupGroup.add(driverGrille);

      register(cupGroup, [side * 0.42, -0.08, 0]);
    }
    root.position.y = 0.05;
  } else if (kind === 'sneaker') {
    const shoeGroup = new THREE.Group();
    // Sculpted PEBAX rocker midsole
    const midsoleShape = new THREE.Shape();
    midsoleShape.moveTo(-1.32, -0.22);
    midsoleShape.quadraticCurveTo(-1.45, 0.05, -1.18, 0.16);
    midsoleShape.lineTo(0.88, 0.14);
    midsoleShape.quadraticCurveTo(1.38, 0.12, 1.46, -0.04);
    midsoleShape.quadraticCurveTo(1.42, -0.26, 0.92, -0.28);
    midsoleShape.quadraticCurveTo(-0.2, -0.34, -1.32, -0.22);

    const midsoleGeo = new THREE.ExtrudeGeometry(midsoleShape, {
      depth: 0.84,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.08,
      bevelSegments: 4,
    });
    midsoleGeo.center();
    const midsole = new THREE.Mesh(midsoleGeo, surfaceMat);
    midsole.position.set(0, -0.45, 0);
    register(midsole, [0, -0.35, 0]);

    // Exposed Carbon Fiber Propulsion Plate
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.055, 0.88),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.25, metalness: 0.82 }),
    );
    plate.position.set(0.02, -0.28, 0);
    plate.rotation.z = -0.04;
    register(plate, [0, -0.15, 0]);

    // Aerodynamic Knit Upper
    const upperShape = new THREE.Shape();
    upperShape.moveTo(-1.18, 0);
    upperShape.quadraticCurveTo(-1.28, 0.56, -0.82, 0.92);
    upperShape.quadraticCurveTo(-0.56, 0.62, -0.24, 0.72);
    upperShape.quadraticCurveTo(0.32, 0.55, 1.08, 0.28);
    upperShape.quadraticCurveTo(1.36, 0.18, 1.32, -0.02);
    upperShape.lineTo(-1.18, 0);

    const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
      depth: 0.74,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 5,
    });
    upperGeo.center();
    const upper = new THREE.Mesh(upperGeo, primaryMat);
    upper.position.set(-0.02, 0.14, 0);
    register(upper, [0, 0.34, 0]);

    // Dynamic Accent Speed Wing Stripes on both sides
    for (const side of [-1, 1] as const) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.13, 0.05), accentMat);
      stripe.position.set(0.12, 0.08, side * 0.49);
      stripe.rotation.z = -0.18;
      register(stripe, [0, 0.2, side * 0.34]);
    }

    // Lace Bridge Bars
    const laceGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 10), chromeMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(-0.18 + i * 0.24, 0.46 - i * 0.09, 0);
      laceGroup.add(bar);
    }
    register(laceGroup, [0, 0.52, 0]);
    shoeGroup.rotation.set(0.08, -0.32, 0.12);
    root.add(shoeGroup);
    root.rotation.set(0.05, -0.35, 0.08);
    root.position.y = 0.06;
  } else if (kind === 'smartwatch') {
    const dialTex = makeWatchDialTexture();
    textures.push(dialTex);

    // Titanium Grade-5 Chassis
    const chassisGeo = new THREE.BoxGeometry(1.18, 1.36, 0.36);
    const chassis = new THREE.Mesh(chassisGeo, primaryMat);
    register(chassis, [0, 0, 0]);

    // Raised Bezel + Sapphire Live Dial
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.24, 0.08), chromeMat);
    bezel.position.z = 0.2;
    register(bezel, [0, 0, 0.26]);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 1.12),
      new THREE.MeshBasicMaterial({ map: dialTex }),
    );
    screen.position.z = 0.246;
    register(screen, [0, 0, 0.36]);

    // Digital Crown & Action Button
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, s(20)), accentMat);
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.65, 0.26, 0.02);
    register(crown, [0.35, 0, 0]);

    const actionBtn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.14), accentMat);
    actionBtn.position.set(-0.62, 0.05, 0.02);
    register(actionBtn, [-0.35, 0, 0]);

    // Curved Fluoroelastomer Sport Straps (top & bottom)
    for (const dir of [-1, 1] as const) {
      const strapGroup = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const segMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.11), surfaceMat);
        const angle = dir * (k + 1) * 0.22;
        segMesh.position.set(0, dir * (0.76 + k * 0.21), -k * k * 0.045);
        segMesh.rotation.x = angle;
        strapGroup.add(segMesh);
      }
      register(strapGroup, [0, dir * 0.32, -0.15]);
    }
    root.rotation.set(-0.12, 0.28, 0);
    root.position.y = 0.06;
  } else if (kind === 'espresso') {
    const gaugeTex = makePressureGaugeTexture();
    textures.push(gaugeTex);

    // Main Brushed Stainless Chassis
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.84, 1.08), primaryMat);
    tower.position.set(0, 0.02, -0.16);
    register(tower, [0, 0.12, -0.2]);

    // Group Head Hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.56, 1.48), primaryMat);
    hood.position.set(0, 0.68, 0.08);
    register(hood, [0, 0.38, 0.1]);

    // Analog Pressure Gauge
    const gaugeFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, s(24)), chromeMat);
    gaugeFrame.rotation.x = Math.PI / 2;
    gaugeFrame.position.set(0, 0.72, 0.83);
    register(gaugeFrame, [0, 0.38, 0.32]);

    const gaugeFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.19, s(24)),
      new THREE.MeshBasicMaterial({ map: gaugeTex }),
    );
    gaugeFace.position.set(0, 0.72, 0.875);
    register(gaugeFace, [0, 0.38, 0.36]);

    // Portafilter + Rosewood Handle
    const pfGroup = new THREE.Group();
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.16, s(24)), chromeMat);
    basket.position.set(0, 0.28, 0.45);
    pfGroup.add(basket);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.085, 0.72, s(16)),
      new THREE.MeshStandardMaterial({ color: '#7C2D12', roughness: 0.42, metalness: 0.12 }),
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0.28, 0.94);
    pfGroup.add(handle);
    register(pfGroup, [0, 0.05, 0.42]);

    // Drip Tray + Ceramic Crema Espresso Cup
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.18, 1.56), surfaceMat);
    tray.position.set(0, -0.94, 0.06);
    register(tray, [0, -0.25, 0.12]);

    const cupGroup = new THREE.Group();
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.17, 0.38, s(24)),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.15, metalness: 0.05 }),
    );
    cup.position.set(0, -0.66, 0.45);
    cupGroup.add(cup);
    const crema = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.03, s(20)),
      new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.28, metalness: 0.08 }),
    );
    crema.position.set(0, -0.49, 0.45);
    cupGroup.add(crema);
    register(cupGroup, [0, -0.15, 0.42]);

    // Steam Wand
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 12), chromeMat);
    wand.position.set(0.56, -0.02, 0.42);
    wand.rotation.z = -0.16;
    register(wand, [0.3, 0, 0.2]);

    root.position.y = 0.02;
  } else if (kind === 'speaker') {
    // Cylindrical Acoustic Mesh Body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 1.72, s(40)), primaryMat);
    register(body, [0, 0, 0]);

    // Top & Bottom Anodized Caps
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.76, 0.14, s(36)), surfaceMat);
    topCap.position.y = 0.9;
    register(topCap, [0, 0.4, 0]);

    const ledHalo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.042, 12, s(36)), accentMat);
    ledHalo.rotation.x = Math.PI / 2;
    ledHalo.position.y = 0.96;
    register(ledHalo, [0, 0.56, 0]);
    pulseRings.push(ledHalo);

    const bassRadiator = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.08, s(28)), chromeMat);
    bassRadiator.position.y = 0.99;
    register(bassRadiator, [0, 0.72, 0]);

    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.14, s(36)), chromeMat);
    baseRing.position.y = -0.9;
    register(baseRing, [0, -0.32, 0]);

    const acousticRingMid = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.022, 10, s(36)), accentMat);
    acousticRingMid.rotation.x = Math.PI / 2;
    acousticRingMid.position.y = -0.12;
    register(acousticRingMid, [0, 0, 0]);
    pulseRings.push(acousticRingMid);

    root.position.y = 0.04;
  } else {
    // Faceted Crystal Perfume Flacon ('perfume')
    const outerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.66, 1.46, 8),
      new THREE.MeshPhysicalMaterial({
        color: '#FFFDF9',
        roughness: 0.06,
        metalness: 0.05,
        transmission: 0.68,
        thickness: 0.55,
        transparent: true,
        opacity: 0.88,
      }),
    );
    outerGlass.position.y = -0.12;
    register(outerGlass, [0, 0, 0]);

    const elixirCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.52, 1.08, 8),
      primaryMat,
    );
    elixirCore.position.y = -0.18;
    register(elixirCore, [0, -0.05, 0]);

    const labelPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.52, 0.04),
      new THREE.MeshStandardMaterial({ color: '#FAF6F0', roughness: 0.35, metalness: 0.1 }),
    );
    labelPlaque.position.set(0, -0.12, 0.65);
    register(labelPlaque, [0, 0, 0.35]);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, s(24)), chromeMat);
    collar.position.y = 0.7;
    register(collar, [0, 0.28, 0]);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.44, 8), accentMat);
    cap.position.y = 1.02;
    register(cap, [0, 0.58, 0]);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.018, 10, s(32)), accentMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.62;
    register(halo, [0, -0.22, 0]);
    pulseRings.push(halo);

    root.position.y = 0.04;
  }

  return {
    root,
    primaryMaterials: [primaryMat],
    accentMaterials: [accentMat],
    surfaceMaterials: [surfaceMat],
    explodeParts,
    pulseRings,
    disposeTextures: () => {
      for (const t of textures) t.dispose();
    },
  };
}
