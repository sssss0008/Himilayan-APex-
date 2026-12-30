import * as THREE from 'three';
import type { BikeSpec } from '../data/nepalCities';

export interface BikeRig {
  root: THREE.Group;
  bodyLean: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  steering: THREE.Group;
  tailLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightBeam: THREE.Mesh;
  nitroFlame: THREE.Mesh;
  riderTorso: THREE.Group;
  primaryMat: THREE.MeshPhysicalMaterial;
  shadowMesh: THREE.Mesh;
}

export function buildMotorcycle(
  spec: BikeSpec,
  shadowTexture: THREE.CanvasTexture,
  options?: { isPlayer?: boolean; riderColor?: string }
): BikeRig {
  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);

  // Soft radial contact shadow flush at ground (y = 0.03)
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.75), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.035;
  root.add(shadowMesh);

  // Shared materials with varied roughness/metalness across adjacent parts
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17191e,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.style === 'scrambler' ? 0xc09a52 : 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.92,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.frameColor),
    roughness: 0.45,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.96,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd9a13b,
    roughness: 0.2,
    metalness: 0.92,
  });
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.primaryColor),
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.95,
    clearcoatRoughness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    roughness: 0.3,
    metalness: 0.45,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1f242c,
    roughness: 0.88,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfff7cc,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // Helper to build a detailed wheel assembly (tire + rim + hub + brake disc + spokes)
  const makeWheel = (radius: number, width: number): THREE.Group => {
    const wheel = new THREE.Group();
    const tireGeo = new THREE.TorusGeometry(radius - width * 0.42, width * 0.45, 12, 26);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.65, 18, 1, true),
      rimMat
    );
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width * 0.9, 12),
      frameMat
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, 0.018, 16),
      discMat
    );
    disc.rotation.z = Math.PI / 2;
    disc.position.x = width * 0.46;
    wheel.add(disc);

    // 6 radial spokes so wheel rotation reads clearly
    const spokeGeo = new THREE.BoxGeometry(0.025, radius * 1.18, 0.032);
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (i * Math.PI) / 3;
      wheel.add(spoke);
    }

    return wheel;
  };

  // Bike forward direction is -Z
  const frontWheel = makeWheel(0.36, 0.14);
  frontWheel.position.set(0, 0.36, -0.78);
  bodyLean.add(frontWheel);

  const rearWheel = makeWheel(0.36, 0.19);
  rearWheel.position.set(0, 0.36, 0.74);
  bodyLean.add(rearWheel);

  // Steering fork assembly
  const steering = new THREE.Group();
  steering.position.set(0, 0.88, -0.52);
  bodyLean.add(steering);

  const forkGeo = new THREE.CylinderGeometry(0.028, 0.024, 0.62, 10);
  const leftFork = new THREE.Mesh(forkGeo, goldForkMat);
  leftFork.position.set(-0.11, -0.26, -0.14);
  leftFork.rotation.x = 0.42;
  steering.add(leftFork);

  const rightFork = new THREE.Mesh(forkGeo, goldForkMat);
  rightFork.position.set(0.11, -0.26, -0.14);
  rightFork.rotation.x = 0.42;
  steering.add(rightFork);

  // Handlebars + grips + handguards
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.06, 0.04);
  steering.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 8), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.33, 0.06, 0.055);
    steering.add(grip);

    if (spec.style === 'adv') {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.06), primaryMat);
      guard.position.set(side * 0.32, 0.07, -0.02);
      steering.add(guard);
    }
  }

  // Sculpted chassis core / engine block
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.62), frameMat);
  engine.position.set(0, 0.56, 0.02);
  engine.castShadow = true;
  bodyLean.add(engine);

  // Aluminum twin-spar frame rails
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, 0.88, -0.48),
      new THREE.Vector3(side * 0.19, 0.76, -0.05),
      new THREE.Vector3(side * 0.16, 0.42, 0.25),
      new THREE.Vector3(side * 0.14, 0.36, 0.74),
    ]);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.026, 6, false), chromeMat);
    bodyLean.add(rail);
  }

  // Sculpted beveled fuel tank (ExtrudeGeometry)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.34, 0);
  tankShape.quadraticCurveTo(-0.32, 0.24, -0.05, 0.28);
  tankShape.quadraticCurveTo(0.24, 0.28, 0.34, 0.06);
  tankShape.lineTo(-0.34, 0);
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  tankGeo.center();
  const tank = new THREE.Mesh(tankGeo, primaryMat);
  tank.rotation.y = Math.PI / 2;
  tank.position.set(0, 0.94, -0.18);
  tank.castShadow = true;
  bodyLean.add(tank);

  // Accent fairing stripe / side shrouds
  const fairingHeight = spec.style === 'sport' ? 0.34 : 0.26;
  const frontFairing = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, fairingHeight, 0.48),
    primaryMat
  );
  frontFairing.position.set(0, 0.92, -0.52);
  frontFairing.rotation.x = 0.25;
  frontFairing.castShadow = true;
  bodyLean.add(frontFairing);

  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.28), accentMat);
  noseStripe.position.set(0, 0.97, -0.58);
  noseStripe.rotation.x = 0.25;
  bodyLean.add(noseStripe);

  // Windscreen visor
  const screenHeight = spec.style === 'adv' ? 0.32 : spec.style === 'sport' ? 0.24 : 0.14;
  const windscreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, screenHeight, 0.04),
    glassMat
  );
  windscreen.position.set(0, 1.15, -0.64);
  windscreen.rotation.x = -0.52;
  bodyLean.add(windscreen);

  // Headlight & volumetric light beam (for dusk/night)
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), headlightMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.9, -0.78);
  bodyLean.add(headlight);

  const beamGeo = new THREE.ConeGeometry(2.2, 16, 16, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(0, 0.72, -8.8);
  bodyLean.add(headlightBeam);

  // Sculpted seat & rear tail section
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.62), seatMat);
  seat.position.set(0, 0.85, 0.28);
  seat.rotation.x = 0.08;
  bodyLean.add(seat);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.44), primaryMat);
  tail.position.set(0, 0.94, 0.74);
  tail.rotation.x = 0.24;
  tail.castShadow = true;
  bodyLean.add(tail);

  // Tail brake light strip
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.06), tailLightMat);
  tailLight.position.set(0, 0.98, 0.95);
  bodyLean.add(tailLight);

  // Adventure panniers/exhaust canister
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.42, 0.05),
    new THREE.Vector3(0.25, 0.44, 0.42),
    new THREE.Vector3(0.27, 0.68, 0.88),
  ]);
  const exhaust = new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 8, 0.048, 8, false), chromeMat);
  bodyLean.add(exhaust);

  // Nitro exhaust flame cone (scaled up when boosting)
  const flameGeo = new THREE.ConeGeometry(0.11, 0.88, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nitroFlame = new THREE.Mesh(flameGeo, flameMat);
  nitroFlame.position.set(0.27, 0.73, 1.32);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(nitroFlame);

  // Animated Rider
  const riderTorso = new THREE.Group();
  riderTorso.position.set(0, 0.9, 0.22);
  bodyLean.add(riderTorso);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.riderColor ?? (options?.isPlayer ? '#1e293b' : spec.accentColor)),
    roughness: 0.72,
    metalness: 0.08,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 12), jacketMat);
  torso.position.set(0, 0.36, -0.14);
  torso.rotation.x = 0.56;
  torso.castShadow = true;
  riderTorso.add(torso);

  // Backpack on ADV rider
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.14), accentMat);
  pack.position.set(0, 0.42, 0.04);
  pack.rotation.x = 0.56;
  riderTorso.add(pack);

  // Arms reaching forward to handlebars
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.48, 8), jacketMat);
    arm.position.set(side * 0.24, 0.3, -0.36);
    arm.rotation.x = 1.25;
    arm.rotation.z = side * 0.26;
    riderTorso.add(arm);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.48, 8), seatMat);
    leg.position.set(side * 0.2, -0.05, -0.06);
    leg.rotation.x = -0.35;
    riderTorso.add(leg);
  }

  // Helmet + glossy reflective visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), primaryMat);
  helmet.position.set(0, 0.66, -0.34);
  helmet.scale.set(0.95, 1.0, 1.12);
  helmet.castShadow = true;
  riderTorso.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 10, -0.9, 1.8, 0.9, 0.8),
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1,
    })
  );
  visor.position.set(0, 0.66, -0.36);
  visor.rotation.y = Math.PI;
  riderTorso.add(visor);

  return {
    root,
    bodyLean,
    frontWheel,
    rearWheel,
    steering,
    tailLightMat,
    headlightMat,
    headlightBeam,
    nitroFlame,
    riderTorso,
    primaryMat,
    shadowMesh,
  };
}
