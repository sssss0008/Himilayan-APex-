import * as THREE from 'three';

export interface TrafficSignalRig {
  group: THREE.Group;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  sampleIndex: number;
  phaseOffset: number;
  state: 'green' | 'amber' | 'red';
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  officer: TrafficOfficerRig | null;
}

export interface TrafficOfficerRig {
  root: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  phase: number;
}

export interface PoliceUnitRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  redBarMat: THREE.MeshStandardMaterial;
  blueBarMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshStandardMaterial;
  leftBlinkMat: THREE.MeshStandardMaterial;
  rightBlinkMat: THREE.MeshStandardMaterial;
  headlightBeam: THREE.Mesh;
}

export interface TrafficInfraction {
  code: string;
  title: string;
  titleNe: string;
  fineCr: number;
  starsAdded: number;
}

export const TRAFFIC_CODES: Record<'overspeed' | 'redlight' | 'collision' | 'evade', TrafficInfraction> = {
  overspeed: {
    code: 'TC-101',
    title: 'Overspeeding at Checkpost',
    titleNe: 'तीव्र गतिमा सवारी चलाएको',
    fineCr: 120,
    starsAdded: 1,
  },
  redlight: {
    code: 'TC-204',
    title: 'Red Light Violation',
    titleNe: 'रातो बत्ती उल्लंघन',
    fineCr: 180,
    starsAdded: 1,
  },
  collision: {
    code: 'TC-309',
    title: 'Reckless Highway Collision',
    titleNe: 'लापरवाहीपूर्ण दुर्घटना',
    fineCr: 250,
    starsAdded: 2,
  },
  evade: {
    code: 'TC-412',
    title: 'Evading Nepal Police',
    titleNe: 'प्रहरीलाई छलेर भागेको',
    fineCr: 350,
    starsAdded: 1,
  },
};

function createPoliceSignTex(line1: string, line2: string, bg: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(line1, 256, 62);
  ctx.fillStyle = accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(line2, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Authentic Nepal Traffic Police officer wearing sky-blue shirt, navy trousers, high-vis yellow vest & peaked cap. */
export function buildTrafficPoliceOfficer(
  disposables: Array<{ dispose: () => void }>,
  phase = 0
): TrafficOfficerRig {
  const root = new THREE.Group();
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xc28658, roughness: 0.72 }));
  const shirtMat = track(new THREE.MeshStandardMaterial({ color: 0x4b8ec4, roughness: 0.8 }));
  const pantsMat = track(new THREE.MeshStandardMaterial({ color: 0x1a2840, roughness: 0.86 }));
  const vestMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcfe828,
      emissive: 0x5c6e0e,
      emissiveIntensity: 0.28,
      roughness: 0.65,
    })
  );
  const reflectorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeaf2f8,
      emissive: 0x8090a0,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.6,
    })
  );
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.6 }));
  const bootMat = track(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.45 }));

  // Small concrete traffic podium base
  const podium = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.72, 0.24, 10)), reflectorMat);
  podium.position.y = 0.12;
  root.add(podium);
  const baseStripe = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.73, 0.73, 0.08, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0xc9261e, roughness: 0.7 }))
  );
  baseStripe.position.y = 0.08;
  root.add(baseStripe);

  // Legs
  const legGeo = track(new THREE.CylinderGeometry(0.09, 0.075, 0.76, 8));
  for (const x of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(x, 0.62, 0);
    leg.castShadow = true;
    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.11, 0.24)), bootMat);
    boot.position.set(x, 0.29, -0.04);
    root.add(leg, boot);
  }

  // Torso + High-Vis Reflective Safety Vest
  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.56, 0.26)), shirtMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  const vest = new THREE.Mesh(track(new THREE.BoxGeometry(0.47, 0.48, 0.29)), vestMat);
  vest.position.set(0, 1.22, 0);
  const stripe1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.485, 0.06, 0.305)), reflectorMat);
  stripe1.position.set(0, 1.12, 0);
  const stripe2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.485, 0.06, 0.305)), reflectorMat);
  stripe2.position.set(0, 1.28, 0);
  root.add(torso, vest, stripe1, stripe2);

  // Arms with white traffic police gloves & stop baton
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 1.44, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.3, 1.44, 0);
  const armGeo = track(new THREE.CylinderGeometry(0.064, 0.055, 0.54, 8));
  const gloveGeo = track(new THREE.SphereGeometry(0.068, 8, 6));
  for (const a of [leftArm, rightArm]) {
    const m = new THREE.Mesh(armGeo, shirtMat);
    m.position.y = -0.24;
    const g = new THREE.Mesh(gloveGeo, whiteMat);
    g.position.y = -0.52;
    a.add(m, g);
  }
  // Red/white illuminated traffic wand on right hand
  const wand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xff3b2f,
        emissive: 0xff281c,
        emissiveIntensity: 1.8,
        roughness: 0.3,
      })
    )
  );
  wand.position.set(0, -0.72, 0);
  rightArm.add(wand);
  root.add(leftArm, rightArm);

  // Head + Sunglasses + Peaked Nepal Traffic Police Cap
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), skinMat);
  head.position.set(0, 1.72, 0);
  const glasses = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.06, 0.08)), bootMat);
  glasses.position.set(0, 1.74, -0.15);
  const capDome = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.18, 0.12, 12)), pantsMat);
  capDome.position.set(0, 1.89, 0);
  const capBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 12)), whiteMat);
  capBand.position.set(0, 1.84, 0);
  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.025, 0.16)), bootMat);
  visor.position.set(0, 1.82, -0.18);
  root.add(head, glasses, capDome, capBand, visor);

  root.scale.setScalar(1.08);
  return { root, leftArm, rightArm, phase };
}

/** Realistic highway overhead traffic light gantry with zebra crossing & checkpoint booth. */
export function buildTrafficSignal(
  position: THREE.Vector3,
  tangent: THREE.Vector3,
  halfWidth: number,
  sampleIndex: number,
  phaseOffset: number,
  disposables: Array<{ dispose: () => void }>
): TrafficSignalRig {
  const group = new THREE.Group();
  group.position.copy(position);
  group.rotation.y = Math.atan2(-tangent.x, -tangent.z);

  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x3a424d, roughness: 0.42, metalness: 0.8 }));
  const houseMat = track(new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.55, metalness: 0.4 }));
  const whitePaint = track(
    new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Twin steel gantry towers & crossbar spanning road
  const span = halfWidth * 2 + 2.4;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.24, 7.6, 10)), poleMat);
    post.position.set(s * (halfWidth + 1.2), 3.8, 0);
    post.castShadow = true;
    group.add(post);
  }
  const cross = new THREE.Mesh(track(new THREE.BoxGeometry(span, 0.36, 0.36)), poleMat);
  cross.position.set(0, 7.35, 0);
  cross.castShadow = true;
  group.add(cross);

  // "TRAFFIC CHECK POST" overhead signboard
  const signTex = createPoliceSignTex('NEPAL TRAFFIC POLICE', 'SIGNAL AHEAD · SPEED LIMIT 120', '#0c2340', '#f5c24b');
  disposables.push(signTex);
  const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
  const sign = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 1.05, 0.14)), signMat);
  sign.position.set(0, 7.38, -0.22);
  group.add(sign);

  // Emissive Red / Amber / Green signal lamps (shared across twin heads)
  const redMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b0a0a, emissive: 0xff2218, emissiveIntensity: 0.1, roughness: 0.18 })
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2806, emissive: 0xffb31a, emissiveIntensity: 0.1, roughness: 0.18 })
  );
  const greenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x093319, emissive: 0x1ee86a, emissiveIntensity: 2.8, roughness: 0.18 })
  );

  const lensGeo = track(new THREE.SphereGeometry(0.22, 12, 10));
  const housingGeo = track(new THREE.BoxGeometry(0.68, 1.9, 0.45));
  for (const hx of [-halfWidth * 0.56, halfWidth * 0.56]) {
    const housing = new THREE.Mesh(housingGeo, houseMat);
    housing.position.set(hx, 6.2, 0.18);
    group.add(housing);
    const r = new THREE.Mesh(lensGeo, redMat);
    r.position.set(hx, 6.72, 0.36);
    const a = new THREE.Mesh(lensGeo, amberMat);
    a.position.set(hx, 6.2, 0.36);
    const g = new THREE.Mesh(lensGeo, greenMat);
    g.position.set(hx, 5.68, 0.36);
    group.add(r, a, g);
  }

  // Painted Zebra Pedestrian Crossing & Stop Bar right across the highway
  const stripeGeo = track(new THREE.PlaneGeometry(0.68, 3.0));
  stripeGeo.rotateX(-Math.PI / 2);
  for (let zx = -halfWidth + 0.9; zx <= halfWidth - 0.9; zx += 1.45) {
    const st = new THREE.Mesh(stripeGeo, whitePaint);
    st.position.set(zx, 0.045, 2.2);
    group.add(st);
  }
  const stopBarGeo = track(new THREE.PlaneGeometry(halfWidth * 2 - 0.4, 0.42));
  stopBarGeo.rotateX(-Math.PI / 2);
  const stopBar = new THREE.Mesh(stopBarGeo, whitePaint);
  stopBar.position.set(0, 0.046, 4.4);
  group.add(stopBar);

  // Roadside Traffic Police Officer directing traffic on the right curb
  const officer = buildTrafficPoliceOfficer(disposables, phaseOffset);
  officer.root.position.set(halfWidth + 1.45, 0, 2.8);
  officer.root.rotation.y = Math.PI * 0.5;
  group.add(officer.root);

  // Compact striped police checkpoint booth beside the officer
  const booth = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.1, 2.4, 2.1)),
    track(new THREE.MeshStandardMaterial({ color: 0x204d82, roughness: 0.55 }))
  );
  booth.position.set(halfWidth + 3.8, 1.2, 2.5);
  booth.castShadow = true;
  const boothRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.5, 0.24, 2.5)),
    track(new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.5 }))
  );
  boothRoof.position.set(halfWidth + 3.8, 2.5, 2.5);
  group.add(booth, boothRoof);

  return {
    group,
    position: position.clone(),
    tangent: tangent.clone(),
    sampleIndex,
    phaseOffset,
    state: 'green',
    redMat,
    amberMat,
    greenMat,
    officer,
  };
}

export function updateTrafficSignals(signals: TrafficSignalRig[], timeSec: number) {
  const cycle = 22; // 11s green, 3s amber, 8s red
  for (const sig of signals) {
    const t = (timeSec + sig.phaseOffset) % cycle;
    if (t < 11) {
      sig.state = 'green';
      sig.greenMat.emissiveIntensity = 3.2;
      sig.amberMat.emissiveIntensity = 0.08;
      sig.redMat.emissiveIntensity = 0.08;
    } else if (t < 14) {
      sig.state = 'amber';
      sig.greenMat.emissiveIntensity = 0.08;
      sig.amberMat.emissiveIntensity = 3.2;
      sig.redMat.emissiveIntensity = 0.08;
    } else {
      sig.state = 'red';
      sig.greenMat.emissiveIntensity = 0.08;
      sig.amberMat.emissiveIntensity = 0.08;
      sig.redMat.emissiveIntensity = 3.8;
    }

    if (sig.officer) {
      const p = timeSec * 4.5 + sig.officer.phase;
      if (sig.state === 'red') {
        // Right arm raised high holding illuminated red STOP wand
        sig.officer.rightArm.rotation.x = -2.6;
        sig.officer.leftArm.rotation.x = -1.45 + Math.sin(p) * 0.28;
      } else {
        // Beckoning wave gesture for green/amber traffic flow
        sig.officer.rightArm.rotation.x = -0.8 + Math.sin(p * 1.4) * 0.5;
        sig.officer.leftArm.rotation.x = -0.3 + Math.cos(p) * 0.2;
      }
    }
  }
}

/** Playable-quality Nepal Police Highway Interceptor SUV with flashing Red/Blue roof lightbar. */
export function buildPoliceCruiser(shadowTex: THREE.CanvasTexture): PoliceUnitRig {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 5.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.036;
  root.add(shadow);

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f4f8,
    roughness: 0.22,
    metalness: 0.2,
    clearcoat: 0.9,
  });
  const navyMat = new THREE.MeshPhysicalMaterial({
    color: 0x10284c,
    roughness: 0.24,
    metalness: 0.28,
    clearcoat: 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c2028, roughness: 0.62, metalness: 0.62 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc2cad6, roughness: 0.22, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x14222f,
    roughness: 0.06,
    metalness: 0.65,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cc, emissiveIntensity: 2.8 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x701510, emissive: 0xff2218, emissiveIntensity: 1.2 });
  const leftBlinkMat = new THREE.MeshStandardMaterial({ color: 0x6b4506, emissive: 0xffa812, emissiveIntensity: 0.1 });
  const rightBlinkMat = new THREE.MeshStandardMaterial({ color: 0x6b4506, emissive: 0xffa812, emissiveIntensity: 0.1 });
  const redBarMat = new THREE.MeshStandardMaterial({ color: 0xff2820, emissive: 0xff1e14, emissiveIntensity: 3.4 });
  const blueBarMat = new THREE.MeshStandardMaterial({ color: 0x1e88ff, emissive: 0x1470ff, emissiveIntensity: 3.4 });

  // Lower chassis + Navy Police side striping
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.82, 4.46), whiteMat);
  body.position.set(0, 0.86, 0);
  body.castShadow = true;
  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.07, 0.28, 4.48), navyMat);
  sideStripe.position.set(0, 0.72, 0);
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 1.35), navyMat);
  hoodStripe.position.set(0, 1.28, -1.35);
  root.add(body, sideStripe, hoodStripe);

  // Cabin + wrap windshield
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.74, 2.55), whiteMat);
  cab.position.set(0, 1.62, 0.34);
  cab.castShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.52, 2.28), glassMat);
  glass.position.set(0, 1.66, 0.34);
  root.add(cab, glass);

  // Door "NEPAL POLICE 100" livery plaque
  const doorTex = createPoliceSignTex('NEPAL POLICE', 'EMERGENCY · 100', '#10284c', '#ffd466');
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.35 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.44), doorMat);
    p.position.set(s * 1.035, 0.86, 0.12);
    p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(p);
  }

  // Heavy front pursuit push-bar
  const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.46, 0.22), darkMat);
  pushBar.position.set(0, 0.78, -2.32);
  root.add(pushBar);

  // Roof-mounted Red / Blue LED pursuit lightbar
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.1, 0.32), darkMat);
  barBase.position.set(0, 2.04, 0.18);
  const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.26), redBarMat);
  redPod.position.set(-0.36, 2.1, 0.18);
  const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.26), blueBarMat);
  bluePod.position.set(0.36, 2.1, 0.18);
  root.add(barBase, redPod, bluePod);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12);
  rimGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    for (const z of [-1.36, 1.36]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(s * 0.98, 0.42, z);
      w.castShadow = true;
      w.add(new THREE.Mesh(rimGeo, rimMat));
      root.add(w);
      wheels.push(w);
    }
    // Headlights, brake lights & left/right turn blinkers
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat);
    hl.position.set(s * 0.72, 0.98, -2.24);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), brakeMat);
    tl.position.set(s * 0.72, 0.98, 2.24);
    const blinkMat = s < 0 ? leftBlinkMat : rightBlinkMat;
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.09), blinkMat);
    fb.position.set(s * 0.92, 0.96, -2.23);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.09), blinkMat);
    rb.position.set(s * 0.92, 0.96, 2.23);
    root.add(hl, tl, fb, rb);
  }

  const beamGeo = new THREE.PlaneGeometry(4.5, 16);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  headlightBeam.position.set(0, 0.06, -10.5);
  root.add(headlightBeam);

  return {
    root,
    wheels,
    redBarMat,
    blueBarMat,
    brakeMat,
    leftBlinkMat,
    rightBlinkMat,
    headlightBeam,
  };
}

export function updatePoliceLightbar(unit: PoliceUnitRig, timeSec: number, pursuing: boolean) {
  if (!pursuing) {
    unit.redBarMat.emissiveIntensity = 0.25;
    unit.blueBarMat.emissiveIntensity = 0.25;
    return;
  }
  const flash = Math.sin(timeSec * 16) > 0;
  unit.redBarMat.emissiveIntensity = flash ? 5.2 : 0.2;
  unit.blueBarMat.emissiveIntensity = flash ? 0.2 : 5.2;
}
