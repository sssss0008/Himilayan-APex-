import * as THREE from 'three';
import type { BikeLivery, BikeSpec } from '../data/nepalCities';
import type { BikeRig } from './bikeBuilder';

interface BuildAircraftOpts {
  isPlayer?: boolean;
  isGhost?: boolean;
  livery?: BikeLivery;
}

const VISOR_TINTS: Record<BikeLivery['visorTint'], number> = {
  smoke: 0x0f1620,
  clear: 0x7a96b2,
  gold: 0xc2912b,
  glacier: 0x39769a,
};

function createHeliTailTex(label: string, primary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 92, 256, 18);
  // Crisp Nepal flag triangles badge
  ctx.fillStyle = '#c81d25';
  ctx.beginPath();
  ctx.moveTo(22, 16);
  ctx.lineTo(66, 52);
  ctx.lineTo(40, 52);
  ctx.lineTo(74, 84);
  ctx.lineTo(22, 84);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1b3d8f';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(label, 240, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Realistic Alpine Rescue H125 / Heavy Mi-17 Helicopter with sculpted fuselage, glass canopy, skids & spinning rotors. */
export function buildHelicopter(
  spec: BikeSpec,
  shadowTex: THREE.CanvasTexture,
  opts: BuildAircraftOpts = {}
): BikeRig {
  const isGhost = !!opts.isGhost;
  const isHeavy = spec.id === 'annapurna-mi17-heli';
  const scale = isHeavy ? 1.24 : 1.0;

  const initLiv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#9fa8b5',
    decalStyle: 'heritage',
    finish: isHeavy ? 'matte' : 'gloss',
    visorTint: 'smoke',
    numberPlate: isHeavy ? 'NP-17' : '9N-H1',
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);
  const steering = new THREE.Group();
  bodyLean.add(steering);
  const riderTorso = new THREE.Group();
  bodyLean.add(riderTorso);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6 * scale, 8.8 * scale),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: isGhost ? 0 : 0.45,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: initLiv.primaryColor,
    roughness: initLiv.finish === 'matte' ? 0.56 : 0.22,
    metalness: 0.35,
    clearcoat: initLiv.finish === 'matte' ? 0.1 : 0.78,
    clearcoatRoughness: 0.14,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initLiv.accentColor,
    roughness: 0.3,
    metalness: 0.3,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: initLiv.frameColor,
    roughness: 0.52,
    metalness: 0.72,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: initLiv.rimColor,
    roughness: 0.28,
    metalness: 0.85,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: VISOR_TINTS[initLiv.visorTint],
    roughness: 0.06,
    metalness: 0.35,
    clearcoat: 1.0,
    transparent: true,
    opacity: isGhost ? 0.35 : 0.82,
  });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.38, metalness: 0.55 });
  const bladeTipMat = new THREE.MeshStandardMaterial({
    color: 0xf5b82e,
    emissive: 0x8f620c,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xe6eaf0, roughness: 0.2 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x202733, roughness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffefc0,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xff2218,
    emissiveIntensity: 2.4,
    roughness: 0.18,
  });
  const redNavMat = new THREE.MeshStandardMaterial({
    color: 0xff3028,
    emissive: 0xff1e16,
    emissiveIntensity: 2.8,
  });
  const greenNavMat = new THREE.MeshStandardMaterial({
    color: 0x28ff7a,
    emissive: 0x14d45e,
    emissiveIntensity: 2.8,
  });

  // Main teardrop cabin fuselage
  const cabinLen = isHeavy ? 5.2 : 3.6;
  const cabinW = isHeavy ? 1.48 : 1.18;
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(cabinW, 18, 14), primaryMat);
  cabin.scale.set(1.0, 0.96, cabinLen / (cabinW * 2));
  cabin.position.set(0, 1.85, -0.35);
  cabin.castShadow = true;
  bodyLean.add(cabin);

  // Side accent racing stripe & rescue door panels
  const stripeTex = createHeliTailTex(isHeavy ? 'ARMY' : 'RESCUE', initLiv.primaryColor, initLiv.accentColor);
  const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.3, metalness: 0.25 });
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, isHeavy ? 2.8 : 1.85), stripeMat);
    panel.position.set(s * (cabinW * 0.92), 1.68, -0.1);
    bodyLean.add(panel);
  }

  // Panoramic wrap-around glass cockpit bubble
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(cabinW * 0.88, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), visorMat);
  canopy.rotation.x = Math.PI * 0.36;
  canopy.scale.set(0.95, 0.98, 1.18);
  canopy.position.set(0, 1.98, isHeavy ? -1.8 : -1.25);
  bodyLean.add(canopy);

  // Twin overhead turbine engine cowling + exhaust nozzles
  const cowling = new THREE.Mesh(new THREE.BoxGeometry(isHeavy ? 1.55 : 0.98, 0.62, isHeavy ? 2.9 : 2.1), primaryMat);
  cowling.position.set(0, 2.95, 0.25);
  cowling.castShadow = true;
  bodyLean.add(cowling);
  for (const s of [-1, 1]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.56, 10), frameMat);
    ex.rotation.x = Math.PI * 0.44;
    ex.position.set(s * (isHeavy ? 0.5 : 0.28), 2.98, isHeavy ? 1.75 : 1.32);
    bodyLean.add(ex);
  }

  // Long tapered tail boom + horizontal stabilizer + vertical fin
  const boomLen = isHeavy ? 5.6 : 4.7;
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.52, boomLen, 10), primaryMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 2.12, boomLen * 0.5 + 1.1);
  boom.castShadow = true;
  bodyLean.add(boom);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, isHeavy ? 2.2 : 1.85, 0.96), accentMat);
  fin.position.set(0, 2.55, boomLen + 1.05);
  fin.rotation.x = -0.22;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.52), accentMat);
  hStab.position.set(0, 2.15, boomLen * 0.72 + 1.1);
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), tailLightMat);
  tailBeacon.position.set(0, isHeavy ? 3.7 : 3.5, boomLen + 1.25);
  bodyLean.add(fin, hStab, tailBeacon);

  // Heavy weapon/expedition stub wings + rescue winch on Mi-17
  if (isHeavy) {
    const stubWing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 0.95), primaryMat);
    stubWing.position.set(0, 1.98, -0.1);
    bodyLean.add(stubWing);
    for (const s of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.55, 10), frameMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(s * 2.35, 1.62, -0.2);
      bodyLean.add(pod);
    }
  } else {
    // External ski-basket rescue winch pod on H125
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 1.25), accentMat);
    pod.position.set(1.26, 1.1, -0.1);
    bodyLean.add(pod);
  }

  // Navigation strobes
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), redNavMat);
  navL.position.set(-(isHeavy ? 2.8 : 1.35), 1.98, -0.1);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), greenNavMat);
  navR.position.set(isHeavy ? 2.8 : 1.35, 1.98, -0.1);
  bodyLean.add(navL, navR);

  // Spinning Main Rotor Mast & Blades (3 blades on H125, 5 blades on Mi-17)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.65, 10), frameMat);
  mast.position.set(0, 3.48, 0.0);
  bodyLean.add(mast);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.82, 0.0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12), rimMat);
  mainRotor.add(hub);
  const bladeCount = isHeavy ? 5 : 3;
  const bladeLen = isHeavy ? 6.2 : 4.8;
  for (let b = 0; b < bladeCount; b++) {
    const bw = new THREE.Group();
    bw.rotation.y = (b / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.05, 0.28), bladeMat);
    blade.position.x = bladeLen * 0.5;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.055, 0.29), bladeTipMat);
    tip.position.x = bladeLen - 0.25;
    bw.add(blade, tip);
    mainRotor.add(bw);
  }
  bodyLean.add(mainRotor);

  // Spinning Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.24, 2.75, boomLen + 1.15);
  for (let b = 0; b < 4; b++) {
    const tb = new THREE.Group();
    tb.rotation.x = (b / 4) * Math.PI * 2;
    const bm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.45, 0.14), bladeMat);
    bm.position.y = 0.0;
    tb.add(bm);
    tailRotor.add(tb);
  }
  bodyLean.add(tailRotor);

  // Tubular aluminum landing skids
  const frontWheel = new THREE.Group();
  const rearWheel = new THREE.Group();
  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 4.6, 10), frameMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(s * 1.12, 0.12, -0.35);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.72, 10), frameMat);
    tip.rotation.x = Math.PI * 0.28;
    tip.position.set(s * 1.12, 0.3, -2.75);
    for (const sz of [-1.25, 0.7]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.08, 8), frameMat);
      strut.position.set(s * 0.92, 0.62, sz);
      strut.rotation.z = s * 0.34;
      bodyLean.add(strut);
    }
    bodyLean.add(skid, tip);
  }
  root.add(frontWheel, rearWheel);

  // Searchlight cone & under-nose landing spotlight
  const searchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), headlightMat);
  searchLamp.position.set(0, 1.05, isHeavy ? -2.45 : -1.85);
  bodyLean.add(searchLamp);
  const beamGeo = new THREE.PlaneGeometry(5.2, 22);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfff5d4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  headlightBeam.position.set(0, 0.08, -13.5);
  bodyLean.add(headlightBeam);

  // Subtle boost flame plumes (hidden when idle)
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.6, 10),
    new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 2.9, 2.6);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 2.3, 12),
    new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  turboFlame.rotation.x = Math.PI / 2;
  turboFlame.position.set(0, 2.9, 2.9);
  turboFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(nitroFlame, turboFlame);

  bodyLean.scale.setScalar(scale);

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
    turboFlame,
    riderTorso,
    primaryMat,
    accentMat,
    frameMat,
    rimMat,
    visorMat,
    helmetMat,
    jacketMat,
    shadowMesh,
    mainRotors: [mainRotor],
    tailRotors: [tailRotor],
    navLightMats: [redNavMat, greenNavMat, tailLightMat],
    updateDash: () => {},
    applyLivery: (liv: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(liv.primaryColor);
      accentMat.color.set(liv.accentColor);
      frameMat.color.set(liv.frameColor);
      stripeMat.map?.dispose();
      stripeMat.map = createHeliTailTex(isHeavy ? 'ARMY' : 'RESCUE', liv.primaryColor, liv.accentColor);
      stripeMat.needsUpdate = true;
    },
  };
}

/** Supersonic Delta-Wing Fighter Jet (Himalaya F-16 Viper) with bubble canopy, wingtip missiles & afterburner nozzle. */
export function buildFighterJet(
  spec: BikeSpec,
  shadowTex: THREE.CanvasTexture,
  opts: BuildAircraftOpts = {}
): BikeRig {
  const isGhost = !!opts.isGhost;
  const initLiv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#b8c3d1',
    decalStyle: 'chevron',
    finish: 'matte',
    visorTint: 'gold',
    numberPlate: 'AF-01',
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);
  const steering = new THREE.Group();
  bodyLean.add(steering);
  const riderTorso = new THREE.Group();
  bodyLean.add(riderTorso);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 12.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: isGhost ? 0 : 0.44,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: initLiv.primaryColor,
    roughness: 0.4,
    metalness: 0.58,
    clearcoat: 0.35,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initLiv.accentColor,
    roughness: 0.28,
    metalness: 0.45,
    transparent: isGhost,
    opacity: isGhost ? 0.35 : 1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: initLiv.frameColor,
    roughness: 0.45,
    metalness: 0.78,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: initLiv.rimColor, roughness: 0.26, metalness: 0.85 });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: VISOR_TINTS[initLiv.visorTint],
    roughness: 0.04,
    metalness: 0.65,
    clearcoat: 1.0,
    transparent: true,
    opacity: isGhost ? 0.35 : 0.88,
  });
  const missileMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.35, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.9 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xd9e0ea, roughness: 0.2 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffefc0,
    emissiveIntensity: 2.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff4b26,
    emissive: 0xff3b18,
    emissiveIntensity: 2.8,
  });
  const redNavMat = new THREE.MeshStandardMaterial({ color: 0xff2b22, emissive: 0xff1e16, emissiveIntensity: 3.0 });
  const greenNavMat = new THREE.MeshStandardMaterial({ color: 0x24ff76, emissive: 0x12d85a, emissiveIntensity: 3.0 });

  // Sleek tapered fuselage body & razor-sharp nose cone + pitot probe
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 7.6, 12), primaryMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.12, 0.72, 1.0);
  body.position.set(0, 1.48, 0.2);
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.8, 12), frameMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1.06, 1.0, 0.72);
  nose.position.set(0, 1.45, -5.45);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.2, 6), rimMat);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, 1.44, -7.85);
  bodyLean.add(body, nose, pitot);

  // Gold-tinted teardrop bubble cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), visorMat);
  canopy.scale.set(0.9, 0.76, 2.8);
  canopy.position.set(0, 2.04, -2.15);
  bodyLean.add(canopy);

  // Under-belly supersonic air intake scoop
  const intake = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 2.8), frameMat);
  intake.position.set(0, 0.96, -1.7);
  bodyLean.add(intake);

  // Swept Delta Main Wings (extruded triangular wings)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.65, -1.4);
  wingShape.lineTo(4.75, 1.65);
  wingShape.lineTo(4.75, 2.55);
  wingShape.lineTo(0.65, 2.65);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.14, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);

  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, primaryMat);
    w.position.set(0, 1.46, 0.2);
    w.scale.x = s;
    w.castShadow = true;
    bodyLean.add(w);

    // Wingtip Sidewinder air-to-air missiles
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), missileMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(s * 4.82, 1.44, 1.9);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 8), accentMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(s * 4.82, 1.44, 0.55);
    bodyLean.add(rail, tip);

    // Rear horizontal tailplanes
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.45), primaryMat);
    hTail.position.set(s * 1.75, 1.42, 3.65);
    hTail.rotation.y = s * -0.35;
    bodyLean.add(hTail);
  }

  // Swept vertical tail fin with accent stripe + Nepal marking
  const tailTex = createHeliTailTex('NP-01', initLiv.primaryColor, initLiv.accentColor);
  const tailMat = new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.3, metalness: 0.35 });
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 1.95), [
    tailMat,
    tailMat,
    accentMat,
    accentMat,
    accentMat,
    accentMat,
  ]);
  tailFin.position.set(0, 2.68, 3.25);
  tailFin.rotation.x = -0.34;
  bodyLean.add(tailFin);

  // Navigation strobes
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), redNavMat);
  navL.position.set(-4.82, 1.56, 2.2);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), greenNavMat);
  navR.position.set(4.82, 1.56, 2.2);
  bodyLean.add(navL, navR);

  // Serrated exhaust nozzle + dramatic dual afterburner cones
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 1.15, 14), frameMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 1.46, 4.4);
  const burnerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.14, 12), tailLightMat);
  burnerCore.rotation.x = Math.PI / 2;
  burnerCore.position.set(0, 1.46, 4.96);
  bodyLean.add(nozzle, burnerCore);

  // Tricycle landing gear
  const frontWheel = new THREE.Group();
  const rearWheel = new THREE.Group();
  frontWheel.position.set(0, 0.28, -2.9);
  rearWheel.position.set(0, 0.34, 1.15);
  const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12), tireMat);
  fw.rotation.z = Math.PI / 2;
  frontWheel.add(fw);
  for (const s of [-1, 1]) {
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14), tireMat);
    rw.rotation.z = Math.PI / 2;
    rw.position.x = s * 1.18;
    rearWheel.add(rw);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 8), rimMat);
    leg.position.set(s * 1.05, 0.85, 1.15);
    bodyLean.add(leg);
  }
  root.add(frontWheel, rearWheel);

  const beamGeo = new THREE.PlaneGeometry(5.8, 28);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfff5d4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  headlightBeam.position.set(0, 0.08, -17.5);
  bodyLean.add(headlightBeam);

  // Massive Supersonic Afterburner Plumes
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 3.6, 12),
    new THREE.MeshBasicMaterial({ color: 0xff9f28, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 1.46, 6.85);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 5.2, 14),
    new THREE.MeshBasicMaterial({ color: 0x4fc8ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  turboFlame.rotation.x = Math.PI / 2;
  turboFlame.position.set(0, 1.46, 7.65);
  turboFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(nitroFlame, turboFlame);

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
    turboFlame,
    riderTorso,
    primaryMat,
    accentMat,
    frameMat,
    rimMat,
    visorMat,
    helmetMat,
    jacketMat,
    shadowMesh,
    navLightMats: [redNavMat, greenNavMat, tailLightMat],
    updateDash: () => {},
    applyLivery: (liv: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(liv.primaryColor);
      accentMat.color.set(liv.accentColor);
      frameMat.color.set(liv.frameColor);
      tailMat.map?.dispose();
      tailMat.map = createHeliTailTex('NP-01', liv.primaryColor, liv.accentColor);
      tailMat.needsUpdate = true;
    },
  };
}
