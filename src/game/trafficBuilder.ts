import * as THREE from 'three';

export interface TrafficVehicleRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  kind: 'truck' | 'jeep' | 'bus' | 'yak';
}

/** Builds realistic Nepali highway traffic: cargo truck, hill jeep, tourist bus, and crossing Himalayan yak. */
export function buildNepaliTraffic(
  kind: 'truck' | 'jeep' | 'bus' | 'yak',
  shadowTexture: THREE.CanvasTexture
): TrafficVehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: kind === 'yak' ? 0.42 : 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(
      kind === 'bus' ? 3.2 : kind === 'truck' ? 3.1 : kind === 'jeep' ? 2.4 : 1.5,
      kind === 'bus' ? 10.6 : kind === 'truck' ? 7.6 : kind === 'jeep' ? 4.8 : 2.3
    ),
    shadowMat
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.038;
  root.add(shadow);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.35, metalness: 0.78 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d2933,
    roughness: 0.09,
    metalness: 0.75,
    clearcoat: 0.9,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x701a16,
    emissive: 0xdc2626,
    emissiveIntensity: 1.25,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xffefc2,
    emissiveIntensity: 1.7,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
  });

  const makeWheel = (r: number, w: number) => {
    const wg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), tireMat);
    wg.rotation.z = Math.PI / 2;
    wg.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, w + 0.02, 12), rimMat);
    wg.add(hub);
    wheels.push(wg);
    return wg;
  };

  if (kind === 'yak') {
    // Authentic shaggy dark Himalayan Yak hazard crossing the pass
    const furMat = new THREE.MeshStandardMaterial({ color: 0x221d1a, roughness: 0.98 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xc8bfb0, roughness: 0.65 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xc29338, metalness: 0.85, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.95, 6, 12), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.95, 0);
    body.castShadow = true;
    root.add(body);

    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), furMat);
    hump.position.set(0, 1.28, -0.32);
    root.add(hump);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.5), furMat);
    head.position.set(0, 1.08, -0.82);
    head.rotation.x = 0.25;
    root.add(head);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.42, 8), hornMat);
      horn.position.set(side * 0.25, 1.28, -0.78);
      horn.rotation.z = side * -0.95;
      horn.rotation.x = -0.3;
      root.add(horn);

      for (const lz of [-0.45, 0.45]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.72, 8), furMat);
        leg.position.set(side * 0.26, 0.36, lz);
        root.add(leg);
      }
    }

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), bellMat);
    bell.position.set(0, 0.84, -0.68);
    root.add(bell);
    return { root, wheels, kind };
  }

  if (kind === 'bus') {
    // Long painted Nepali Tourist Coach (Kathmandu - Pokhara highway style!)
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6e7e9,
      roughness: 0.32,
      metalness: 0.22,
      clearcoat: 0.65,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xa92d22, roughness: 0.45 });
    const stripe2Mat = new THREE.MeshStandardMaterial({ color: 0xd49428, roughness: 0.45 });
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.7, metalness: 0.6 });
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x3a4c5e, roughness: 0.9 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.7, 9.8), bodyMat);
    hull.position.set(0, 1.9, 0);
    hull.castShadow = true;
    root.add(hull);

    const lowerStripe = new THREE.Mesh(new THREE.BoxGeometry(2.59, 0.56, 9.82), stripeMat);
    lowerStripe.position.set(0, 1.15, 0);
    root.add(lowerStripe);

    const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 9.84), stripe2Mat);
    goldStripe.position.set(0, 1.52, 0);
    root.add(goldStripe);

    // Tinted panoramic side windows
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.88, 8.7), glassMat);
    sideGlass.position.set(0, 2.38, 0.15);
    root.add(sideGlass);

    // Front panoramic windshield
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.2, 0.08), glassMat);
    ws.position.set(0, 2.28, -4.91);
    root.add(ws);

    // Roof luggage carrier with tarped travel bags
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 6.2), rackMat);
    rack.position.set(0, 3.34, 0.6);
    root.add(rack);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 4.4), bagMat);
    bag.position.set(0, 3.65, 0.5);
    root.add(bag);

    for (const side of [-1, 1]) {
      const wf = makeWheel(0.52, 0.34);
      wf.position.set(side * 1.18, 0.52, -3.15);
      root.add(wf);
      const wr1 = makeWheel(0.52, 0.42);
      wr1.position.set(side * 1.16, 0.52, 2.35);
      root.add(wr1);
      const wr2 = makeWheel(0.52, 0.42);
      wr2.position.set(side * 1.16, 0.52, 3.55);
      root.add(wr2);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.08), tailMat);
      tl.position.set(side * 0.96, 1.05, 4.91);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.08), headMat);
      hl.position.set(side * 0.9, 0.98, -4.91);
      root.add(hl);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), amberMat);
      marker.position.set(side * 1.05, 3.15, -4.91);
      root.add(marker);
    }
    return { root, wheels, kind };
  }

  if (kind === 'truck') {
    const cabMat = new THREE.MeshPhysicalMaterial({
      color: 0xc27b25,
      roughness: 0.38,
      metalness: 0.28,
      clearcoat: 0.5,
    });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x7c2d23, roughness: 0.78, metalness: 0.1 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.55 });
    const tarpMat = new THREE.MeshStandardMaterial({ color: 0x3b4f5c, roughness: 0.92 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.7, metalness: 0.5 });

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.02, 1.92), cabMat);
    cab.position.set(0, 1.72, -2.05);
    cab.castShadow = true;
    root.add(cab);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.92, 0.96), cabMat);
    hood.position.set(0, 1.18, -3.1);
    root.add(hood);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.32, 0.22), bumperMat);
    bumper.position.set(0, 0.68, -3.56);
    root.add(bumper);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.74, 0.08), glassMat);
    windshield.position.set(0, 2.1, -3.0);
    root.add(windshield);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.65, 4.45), bedMat);
    bed.position.set(0, 1.62, 1.05);
    bed.castShadow = true;
    root.add(bed);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.49, 0.22, 4.47), trimMat);
    stripe.position.set(0, 1.55, 1.05);
    root.add(stripe);

    const tarp = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 4.18, 12, 1, false, 0, Math.PI), tarpMat);
    tarp.rotation.z = Math.PI / 2;
    tarp.rotation.y = Math.PI / 2;
    tarp.position.set(0, 2.42, 1.05);
    root.add(tarp);

    for (const side of [-1, 1]) {
      const wFront = makeWheel(0.52, 0.32);
      wFront.position.set(side * 1.12, 0.52, -2.25);
      root.add(wFront);
      const wRear = makeWheel(0.52, 0.42);
      wRear.position.set(side * 1.1, 0.52, 1.65);
      root.add(wRear);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), tailMat);
      tl.position.set(side * 0.92, 0.95, 3.28);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), headMat);
      hl.position.set(side * 0.85, 1.05, -3.58);
      root.add(hl);
    }
    return { root, wheels, kind };
  }

  // Rugged hill SUV / Scorpio-style jeep
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dad6,
    roughness: 0.3,
    metalness: 0.28,
    clearcoat: 0.6,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.72 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.88, 4.15), bodyMat);
  chassis.position.set(0, 0.9, 0);
  chassis.castShadow = true;
  root.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.82, 2.65), bodyMat);
  cabin.position.set(0, 1.7, 0.35);
  cabin.castShadow = true;
  root.add(cabin);

  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 2.38), glassMat);
  glassBand.position.set(0, 1.74, 0.35);
  root.add(glassBand);

  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 1.85), trimMat);
  rack.position.set(0, 2.18, 0.45);
  root.add(rack);

  // Rear door spare tire
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), tireMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.05, 2.14);
  root.add(spare);

  for (const side of [-1, 1]) {
    const wf = makeWheel(0.4, 0.25);
    wf.position.set(side * 0.92, 0.4, -1.25);
    root.add(wf);
    const wr = makeWheel(0.4, 0.25);
    wr.position.set(side * 0.92, 0.4, 1.25);
    root.add(wr);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), tailMat);
    tl.position.set(side * 0.72, 0.96, 2.08);
    root.add(tl);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), headMat);
    hl.position.set(side * 0.68, 0.96, -2.08);
    root.add(hl);
  }

  return { root, wheels, kind };
}
