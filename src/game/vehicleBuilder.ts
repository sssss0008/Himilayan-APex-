import * as THREE from 'three';
import type { BikeLivery, BikeSpec } from '../data/nepalCities';
import { buildMotorcycle, type BikeRig } from './bikeBuilder';
import { buildFighterJet, buildHelicopter } from './aircraftBuilder';
import { createLiveryTexture } from './textures';

interface BuildVehicleOpts {
  isPlayer?: boolean;
  isGhost?: boolean;
  riderColor?: string;
  livery?: BikeLivery;
}

const GLASS_TINTS: Record<BikeLivery['visorTint'], number> = {
  smoke: 0x0f141a,
  clear: 0x627487,
  gold: 0x997028,
  glacier: 0x2f6a8c,
};

function createDetailedWheel(
  radius: number,
  width: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  caliperMat: THREE.Material,
  isOffroad = false
): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  // Subtle tread shoulder ring
  if (isOffroad) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lug = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.92, 0.04, radius * 0.22),
        tireMat
      );
      lug.position.set(0, Math.cos(a) * radius, Math.sin(a) * radius);
      lug.rotation.x = a;
      g.add(lug);
    }
  }

  // Deep-dish alloy rim & 5 dual spokes
  const rimR = radius * 0.64;
  const rimGeo = new THREE.CylinderGeometry(rimR, rimR, width + 0.015, 16);
  rimGeo.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(rimGeo, rimMat));

  const barrelGeo = new THREE.TorusGeometry(rimR * 0.94, radius * 0.055, 8, 18);
  barrelGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const lip = new THREE.Mesh(barrelGeo, rimMat);
    lip.position.x = s * (width * 0.5 + 0.005);
    g.add(lip);
  }

  const hubMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.4, metalness: 0.8 });
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.26, width + 0.045, 10);
  hubGeo.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(hubGeo, hubMat));

  const spokeGeo = new THREE.BoxGeometry(width + 0.03, rimR * 1.65, radius * 0.07);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i / 5) * Math.PI;
    g.add(spoke);
  }

  // Brake rotor (metallic brushed steel disc) & red performance caliper
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x8e96a2, roughness: 0.28, metalness: 0.88 });
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.68, rimR * 0.68, width * 0.22, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  g.add(new THREE.Mesh(rotorGeo, rotorMat));
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.36, rimR * 0.38, rimR * 0.24),
    caliperMat
  );
  caliper.position.set(0, rimR * 0.3, -rimR * 0.34);
  g.add(caliper);

  return g;
}

function createCarbonWeaveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#232830' : '#181b22';
      ctx.fillRect(x, y, 4, 4);
      ctx.fillStyle = alt ? '#181b22' : '#2c323c';
      ctx.fillRect(x + 4, y + 4, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function createGrilleMeshTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#38404d';
  ctx.lineWidth = 2;
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 128; x += 12) {
      const ox = (y / 8) % 2 === 0 ? 0 : 6;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + 4);
      ctx.lineTo(x + ox + 4, y);
      ctx.lineTo(x + ox + 8, y);
      ctx.lineTo(x + ox + 12, y + 4);
      ctx.lineTo(x + ox + 8, y + 8);
      ctx.lineTo(x + ox + 4, y + 8);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createTireTreadBump(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#202020';
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(28, y, 8, 16);
    ctx.fillRect(92, y, 8, 16);
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(64, y + 10);
    ctx.lineTo(64, y + 14);
    ctx.lineTo(36, y + 4);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(92, y);
    ctx.lineTo(64, y + 10);
    ctx.lineTo(64, y + 14);
    ctx.lineTo(92, y + 4);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  return tex;
}

function createTruckLiveryTexture(primary: string, accent: string, numberText = '501'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 256);

  // Diagonal Dakar rally stripes
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(40, 256);
  ctx.lineTo(150, 0);
  ctx.lineTo(250, 0);
  ctx.lineTo(140, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = 'italic 900 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('APEX DAKAR', 482, 74);

  ctx.fillStyle = '#f0b43b';
  ctx.font = 'italic 800 22px "Barlow Condensed", sans-serif';
  ctx.fillText('HIMALAYA RALLY TEAM', 482, 104);

  // Number plate panel
  ctx.fillStyle = '#f5f5f0';
  ctx.fillRect(360, 128, 122, 92);
  ctx.fillStyle = '#14171d';
  ctx.font = 'italic 900 66px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(numberText, 421, 194);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlateTexture(num: string, bg = '#f4f4f1', fg = '#14171d'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 96);
  ctx.strokeStyle = '#c9261e';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 154, 90);
  ctx.fillStyle = fg;
  ctx.font = 'italic 900 58px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num.slice(0, 3), 80, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFourWheelVehicle(spec: BikeSpec, shadowTex: THREE.CanvasTexture, opts: BuildVehicleOpts): BikeRig {
  const isGhost = Boolean(opts.isGhost);
  const isTruck = spec.vehicleClass === 'truck';
  const isSuv = spec.vehicleClass === 'suv';
  const isRallyCar = spec.style === 'rallycar';
  const initLiv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: isTruck ? '#4b5563' : '#cfd4dc',
    decalStyle: isTruck || isSuv ? 'dakar' : isRallyCar ? 'chevron' : 'heritage',
    finish: isTruck || isSuv ? 'matte' : 'gloss',
    visorTint: 'smoke',
    numberPlate: isTruck ? '501' : isSuv ? '77' : isRallyCar ? '42' : '01',
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);

  const steering = new THREE.Group();
  const riderTorso = new THREE.Group();
  bodyLean.add(riderTorso);

  let paintTex = createLiveryTexture(initLiv);
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: isGhost ? 0x66ccff : 0xffffff,
    map: isGhost ? undefined : paintTex,
    roughness: initLiv.finish === 'matte' ? 0.56 : 0.16,
    metalness: initLiv.finish === 'matte' ? 0.25 : 0.55,
    clearcoat: initLiv.finish === 'matte' ? 0.22 : 1.0,
    clearcoatRoughness: initLiv.finish === 'matte' ? 0.48 : 0.08,
    transparent: isGhost,
    opacity: isGhost ? 0.36 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.accentColor),
    roughness: 0.34,
    metalness: 0.48,
    transparent: isGhost,
    opacity: isGhost ? 0.3 : 1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.frameColor),
    roughness: 0.58,
    metalness: 0.65,
    transparent: isGhost,
    opacity: isGhost ? 0.28 : 1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.rimColor),
    roughness: 0.22,
    metalness: 0.9,
    transparent: isGhost,
    opacity: isGhost ? 0.28 : 1,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: GLASS_TINTS[initLiv.visorTint],
    roughness: 0.06,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: isGhost ? 0.2 : 0.86,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initLiv.helmetColor ?? initLiv.primaryColor),
    roughness: 0.25,
    metalness: 0.35,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.riderSuitColor ?? '#1b1f26'),
    roughness: 0.78,
  });
  const tireBump = createTireTreadBump();
  const carbonTex = createCarbonWeaveTexture();
  const grilleTex = createGrilleMeshTexture();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    bumpMap: tireBump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.05,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: isGhost ? undefined : carbonTex,
    color: isGhost ? 0x66ccff : 0xffffff,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    transparent: isGhost,
    opacity: isGhost ? 0.28 : 1,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.45,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd9dfe7, roughness: 0.14, metalness: 0.96 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd9261c, roughness: 0.26, metalness: 0.68 });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0x9bd6ff,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0cc,
    emissiveIntensity: 3.1,
    roughness: 0.08,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2820,
    emissive: 0xff1e14,
    emissiveIntensity: 2.0,
    roughness: 0.18,
  });
  const plateTex = createPlateTexture(initLiv.numberPlate ?? '01');
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.42 });

  // Ground contact shadow
  const shadowW = isTruck ? 3.4 : isSuv ? 2.8 : 2.65;
  const shadowL = isTruck ? 7.8 : isSuv ? 5.6 : 5.4;
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: isGhost ? 0 : 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // Wheel axle groups (spinning around X axis moves forward along -Z)
  const frontWheel = new THREE.Group();
  const rearWheel = new THREE.Group();
  let truckSideMat: THREE.MeshStandardMaterial | null = null;

  let flameZ = 2.45;
  let flameY = 0.36;
  let flameXSpread = 0.38;
  let beamZ = -2.6;
  let beamY = 0.55;

  if (isTruck) {
    // ===== DAKAR TITAN 6x6 TURBO RACE TRUCK =====
    const wR = 0.62;
    const wW = 0.42;
    frontWheel.position.set(0, wR, -2.0);
    rearWheel.position.set(0, wR, 1.5);
    for (const side of [-1, 1]) {
      const fw = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, true);
      fw.position.x = side * 1.16;
      frontWheel.add(fw);

      const rw1 = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, true);
      rw1.position.set(side * 1.16, 0, -0.35);
      const rw2 = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, true);
      rw2.position.set(side * 1.16, 0, 1.0);
      rearWheel.add(rw1, rw2);
    }
    root.add(frontWheel, rearWheel);

    // Armored ladder chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 6.2), frameMat);
    chassis.position.set(0, 0.84, 0.15);
    chassis.castShadow = true;
    bodyLean.add(chassis);

    // Fuel tanks & side steps
    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 1.65), chromeMat);
      tank.position.set(side * 1.18, 0.86, -0.2);
      bodyLean.add(tank);
    }

    // Forward cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.78, 2.15), primaryMat);
    cab.position.set(0, 1.92, -1.85);
    cab.castShadow = true;
    bodyLean.add(cab);

    // Windshield & side windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.72, 0.12), visorMat);
    windshield.position.set(0, 2.26, -2.92);
    bodyLean.add(windshield);
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 1.05), visorMat);
      sw.position.set(side * 1.2, 2.24, -1.78);
      bodyLean.add(sw);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), carbonMat);
      mirror.position.set(side * 1.38, 2.15, -2.35);
      bodyLean.add(mirror);
    }

    // Heavy front bumper + bullbar + quad LED headlights
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.56, 0.44), carbonMat);
    bumper.position.set(0, 0.94, -3.02);
    bodyLean.add(bumper);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.72, 0.1), grilleMat);
    grille.position.set(0, 1.56, -2.94);
    bodyLean.add(grille);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.12), chromeMat);
    grilleBar.position.set(0, 1.56, -2.96);
    bodyLean.add(grilleBar);
    // Windshield wipers
    for (const wx of [-0.46, 0.46]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.06), carbonMat);
      wiper.position.set(wx, 1.94, -2.99);
      wiper.rotation.z = 0.08;
      bodyLean.add(wiper);
    }
    for (const x of [-0.92, -0.68, 0.68, 0.92]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.1), headlightMat);
      hl.position.set(x, 0.98, -3.24);
      bodyLean.add(hl);
    }
    // Roof rally lightbar
    const barFrame = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 0.22), carbonMat);
    barFrame.position.set(0, 2.9, -2.4);
    const barGlow = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.08), headlightMat);
    barGlow.position.set(0, 2.9, -2.51);
    bodyLean.add(barFrame, barGlow);

    // Exoskeleton roll-cage pipes from roof to rear box
    for (const side of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), accentMat);
      pipe.position.set(side * 1.15, 2.75, -0.78);
      pipe.rotation.x = Math.PI / 2;
      bodyLean.add(pipe);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.2, 8), chromeMat);
      stack.position.set(side * 1.18, 2.08, -0.65);
      bodyLean.add(stack);
    }

    // Slanted Dakar cargo bay box with crisp painted decals
    const boxGeo = new THREE.BoxGeometry(2.44, 1.98, 3.85);
    const tTex = createTruckLiveryTexture(initLiv.primaryColor, initLiv.accentColor, initLiv.numberPlate ?? '501');
    truckSideMat = new THREE.MeshStandardMaterial({ map: tTex, roughness: 0.44, metalness: 0.24 });
    const rearBox = new THREE.Mesh(boxGeo, [
      truckSideMat,
      truckSideMat,
      primaryMat,
      frameMat,
      plateMat,
      primaryMat,
    ]);
    rearBox.position.set(0, 2.04, 1.25);
    rearBox.castShadow = true;
    bodyLean.add(rearBox);

    // Rear taillights & spoiler lip
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.1), tailLightMat);
    tailBar.position.set(0, 0.96, 3.22);
    bodyLean.add(tailBar);

    flameZ = 3.45;
    flameY = 0.78;
    flameXSpread = 0.62;
    beamZ = -3.3;
    beamY = 0.95;
  } else if (isSuv) {
    // ===== MUSTANG 4×4 EXPEDITION SUV =====
    const wR = 0.48;
    const wW = 0.34;
    frontWheel.position.set(0, wR, -1.48);
    rearWheel.position.set(0, wR, 1.44);
    for (const side of [-1, 1]) {
      const fw = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, true);
      fw.position.x = side * 0.96;
      frontWheel.add(fw);
      const rw = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, true);
      rw.position.x = side * 0.96;
      rearWheel.add(rw);
    }
    root.add(frontWheel, rearWheel);

    // Lower armored chassis & wheel arches
    const under = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 4.35), frameMat);
    under.position.set(0, 0.68, 0);
    under.castShadow = true;
    bodyLean.add(under);

    // Main boxy SUV body shell
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.72, 4.28), primaryMat);
    lowerBody.position.set(0, 1.06, 0);
    lowerBody.castShadow = true;
    bodyLean.add(lowerBody);

    // Upright expedition cabin greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 2.75), primaryMat);
    cabin.position.set(0, 1.72, 0.36);
    cabin.castShadow = true;
    bodyLean.add(cabin);

    const glassWrap = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.52, 2.52), visorMat);
    glassWrap.position.set(0, 1.72, 0.36);
    bodyLean.add(glassWrap);

    // Steel front bullbar, grille, headlights & snorkel
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 0.24), carbonMat);
    bullbar.position.set(0, 0.88, -2.26);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.4, 0.08), grilleMat);
    grille.position.set(0, 1.08, -2.15);
    const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.1), chromeMat);
    grilleTrim.position.set(0, 1.26, -2.16);
    bodyLean.add(bullbar, grille, grilleTrim);
    // Windshield A-pillars & B-pillars so cabin glass reads as real automotive glazing
    for (const side of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.12), carbonMat);
      aPillar.position.set(side * 0.94, 1.72, -0.9);
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.14), carbonMat);
      bPillar.position.set(side * 0.96, 1.72, 0.25);
      bodyLean.add(aPillar, bPillar);
    }
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.08), headlightMat);
      hl.position.set(side * 0.78, 1.1, -2.15);
      bodyLean.add(hl);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.9), carbonMat);
      step.position.set(side * 1.08, 0.52, 0);
      bodyLean.add(step);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.12), carbonMat);
      mirror.position.set(side * 1.08, 1.48, -0.78);
      bodyLean.add(mirror);
    }
    const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.05, 8), carbonMat);
    snorkel.position.set(1.03, 1.56, -0.82);
    bodyLean.add(snorkel);

    // Expedition roof rack + LED lightbar + cargo duffel
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 2.2), carbonMat);
    rack.position.set(0, 2.13, 0.42);
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 0.1), headlightMat);
    ledBar.position.set(0, 2.18, -0.66);
    const duffel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 1.15), accentMat);
    duffel.position.set(0, 2.31, 0.65);
    bodyLean.add(rack, ledBar, duffel);

    // Rear spare wheel & LED taillights
    const spare = createDetailedWheel(0.42, 0.26, rimMat, tireMat, caliperMat, true);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.24, 2.26);
    bodyLean.add(spare);
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.08), tailLightMat);
      tl.position.set(side * 0.82, 1.14, 2.16);
      bodyLean.add(tl);
    }

    flameZ = 2.28;
    flameY = 0.56;
    flameXSpread = 0.46;
    beamZ = -2.25;
    beamY = 0.9;
  } else {
    // ===== ASPHALT SUPERCAR (Apex GT-R V10) OR RALLY COUPE (Pokhara WRC) =====
    const wR = isRallyCar ? 0.38 : 0.37;
    const wW = isRallyCar ? 0.29 : 0.34;
    frontWheel.position.set(0, wR, -1.42);
    rearWheel.position.set(0, wR, 1.38);
    for (const side of [-1, 1]) {
      const fw = createDetailedWheel(wR, wW, rimMat, tireMat, caliperMat, isRallyCar);
      fw.position.x = side * (isRallyCar ? 0.92 : 0.98);
      frontWheel.add(fw);
      const rw = createDetailedWheel(wR, wW * 1.12, rimMat, tireMat, caliperMat, isRallyCar);
      rw.position.x = side * (isRallyCar ? 0.92 : 1.0);
      rearWheel.add(rw);
    }
    root.add(frontWheel, rearWheel);

    // Sculpted low-slung chassis profile extruded along X for crisp aerodynamic silhouette
    const shape = new THREE.Shape();
    shape.moveTo(-2.22, 0.16);
    shape.lineTo(-2.26, 0.48);
    shape.lineTo(-1.32, isRallyCar ? 0.78 : 0.68);
    shape.lineTo(-0.48, isRallyCar ? 1.28 : 1.08);
    shape.lineTo(0.86, isRallyCar ? 1.28 : 1.08);
    shape.lineTo(1.76, isRallyCar ? 0.98 : 0.78);
    shape.lineTo(2.26, 0.8);
    shape.lineTo(2.24, 0.22);
    shape.lineTo(-2.22, 0.16);

    const extWidth = isRallyCar ? 1.88 : 2.04;
    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: extWidth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    bodyGeo.translate(0, 0, -extWidth / 2);
    bodyGeo.rotateY(Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
    bodyMesh.position.y = 0.06;
    bodyMesh.castShadow = true;
    bodyLean.add(bodyMesh);

    // Dark carbon aerodynamic splitter, side skirts & rear diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(extWidth + 0.12, 0.08, 0.56), carbonMat);
    splitter.position.set(0, 0.2, -2.14);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(extWidth + 0.04, 0.2, 0.36), carbonMat);
    diffuser.position.set(0, 0.26, 2.2);
    bodyLean.add(splitter, diffuser);
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 2.35), carbonMat);
      skirt.position.set(side * (extWidth * 0.5 + 0.04), 0.24, 0);
      bodyLean.add(skirt);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.14), accentMat);
      mirror.position.set(side * (extWidth * 0.5 + 0.14), 0.9, -0.58);
      bodyLean.add(mirror);
    }

    // Smoked glass wraparound cockpit canopy
    const canopyW = isRallyCar ? 1.62 : 1.56;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(canopyW, isRallyCar ? 0.42 : 0.32, isRallyCar ? 1.72 : 1.68),
      visorMat
    );
    canopy.position.set(0, isRallyCar ? 1.12 : 0.98, 0.18);
    canopy.rotation.x = 0.03;
    bodyLean.add(canopy);

    // Aggressive swan-neck GT rear wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(extWidth + 0.22, 0.06, 0.38), carbonMat);
    wingBlade.position.set(0, isRallyCar ? 1.38 : 1.24, 2.02);
    wingBlade.rotation.x = 0.14;
    bodyLean.add(wingBlade);
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.18), accentMat);
      pylon.position.set(side * 0.48, isRallyCar ? 1.12 : 0.98, 1.98);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.42), accentMat);
      endplate.position.set(side * (extWidth * 0.5 + 0.11), isRallyCar ? 1.38 : 1.24, 2.02);
      bodyLean.add(pylon, endplate);
    }

    // Hood air intake scoop + racing number plate on nose
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), carbonMat);
    scoop.position.set(0, isRallyCar ? 1.36 : 0.72, isRallyCar ? -0.15 : -1.25);
    const nosePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), plateMat);
    nosePlate.rotation.x = -Math.PI / 2 + 0.22;
    nosePlate.position.set(0, 0.74, -1.68);
    bodyLean.add(scoop, nosePlate);

    // Sharp Asphalt-style dual LED headlights, cyan DRL brows & front radiator grille mesh
    const frontGrille = new THREE.Mesh(
      new THREE.BoxGeometry(extWidth * 0.56, 0.24, 0.12),
      grilleMat
    );
    frontGrille.position.set(0, 0.36, -2.28);
    bodyLean.add(frontGrille);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.14), headlightMat);
      hl.position.set(side * 0.68, 0.58, -2.26);
      hl.rotation.y = side * -0.18;
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.032, 0.15), drlMat);
      drl.position.set(side * 0.68, 0.64, -2.27);
      drl.rotation.y = side * -0.18;
      // Roof canopy side rails / A-pillars
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.14), carbonMat);
      pillar.position.set(side * (canopyW * 0.49), isRallyCar ? 1.12 : 0.98, -0.58);
      bodyLean.add(hl, drl, pillar);
    }
    const rearLightBar = new THREE.Mesh(
      new THREE.BoxGeometry(extWidth - 0.18, 0.1, 0.1),
      tailLightMat
    );
    rearLightBar.position.set(0, 0.68, 2.28);
    bodyLean.add(rearLightBar);

    // Quad titanium exhaust tips
    for (const x of [-0.46, -0.3, 0.3, 0.46]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.26, 10), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(x, 0.32, 2.34);
      bodyLean.add(tip);
    }

    flameZ = 2.46;
    flameY = 0.32;
    flameXSpread = 0.38;
    beamZ = -2.35;
    beamY = 0.52;
  }

  // Headlight road glow cone (subtle additive pool visible in dusk/night/rain)
  const beamGeo = new THREE.PlaneGeometry(isTruck ? 5.2 : 4.2, isTruck ? 18 : 15);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfff3d4,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  headlightBeam.position.set(0, 0.06, beamZ - 7.2);
  bodyLean.add(headlightBeam);

  // Twin-Stage Nitro (amber-gold) and Turbo (electric cyan-blue) flame cones
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(flameXSpread * 0.48, isTruck ? 1.8 : 1.3, 10),
    new THREE.MeshBasicMaterial({
      color: 0xffb830,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, flameY, flameZ + 0.55);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(nitroFlame);

  const turboFlame = new THREE.Mesh(
    new THREE.ConeGeometry(flameXSpread * 0.62, isTruck ? 2.5 : 1.85, 12),
    new THREE.MeshBasicMaterial({
      color: 0x4fb8ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  turboFlame.rotation.x = Math.PI / 2;
  turboFlame.position.set(0, flameY, flameZ + 0.85);
  turboFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(turboFlame);

  // Suppress unused warning on beamY while keeping clean signature
  void beamY;

  const leftBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const rightBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const bxOff = isTruck ? 1.15 : isSuv ? 0.98 : 0.94;
  const bzFront = isTruck ? -3.45 : isSuv ? -2.28 : -2.22;
  const bzRear = isTruck ? 3.52 : isSuv ? 2.28 : 2.24;
  const byBlink = isTruck ? 1.08 : isSuv ? 1.04 : 0.72;
  for (const s of [-1, 1]) {
    const bMat = s < 0 ? leftBlinkMat : rightBlinkMat;
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.09), bMat);
    fb.position.set(s * bxOff, byBlink, bzFront);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.09), bMat);
    rb.position.set(s * bxOff, byBlink, bzRear);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.18), bMat);
    sb.position.set(s * (bxOff + 0.08), byBlink + 0.34, -0.55);
    bodyLean.add(fb, rb, sb);
  }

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
    leftBlinkMat,
    rightBlinkMat,
    updateDash: () => {},
    applyLivery: (liv: BikeLivery) => {
      if (isGhost) return;
      paintTex.dispose();
      paintTex = createLiveryTexture(liv);
      primaryMat.map = paintTex;
      primaryMat.roughness = liv.finish === 'matte' ? 0.56 : 0.16;
      primaryMat.metalness = liv.finish === 'matte' ? 0.25 : 0.55;
      primaryMat.clearcoat = liv.finish === 'matte' ? 0.22 : 1.0;
      primaryMat.needsUpdate = true;
      accentMat.color.set(liv.accentColor);
      frameMat.color.set(liv.frameColor);
      rimMat.color.set(liv.rimColor);
      visorMat.color.setHex(GLASS_TINTS[liv.visorTint] ?? 0x0f141a);
      if (truckSideMat) {
        truckSideMat.map?.dispose();
        truckSideMat.map = createTruckLiveryTexture(
          liv.primaryColor,
          liv.accentColor,
          liv.numberPlate ?? '501'
        );
        truckSideMat.needsUpdate = true;
      }
    },
  };
}

function createBusSideWindowsTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181e26';
  ctx.fillRect(0, 0, 1024, 256);
  const cols = 7;
  const pad = 16;
  const w = (1024 - pad * (cols + 1)) / cols;
  for (let i = 0; i < cols; i++) {
    const x = pad + i * (w + pad);
    const g = ctx.createLinearGradient(0, 20, 0, 236);
    g.addColorStop(0, '#3e5d75');
    g.addColorStop(0.5, '#192633');
    g.addColorStop(1, '#0e161e');
    ctx.fillStyle = g;
    ctx.fillRect(x, 20, w, 216);
    ctx.fillStyle = 'rgba(200,230,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 12, 20);
    ctx.lineTo(x + w * 0.56, 20);
    ctx.lineTo(x + w * 0.24, 236);
    ctx.lineTo(x, 236);
    ctx.closePath();
    ctx.fill();
    // Seat silhouettes & crimson curtains
    ctx.fillStyle = 'rgba(12,16,22,0.58)';
    ctx.fillRect(x + 18, 160, 28, 60);
    ctx.fillRect(x + w - 46, 160, 28, 60);
    ctx.fillStyle = 'rgba(176,40,32,0.48)';
    ctx.fillRect(x, 20, 13, 216);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBusSignTex(line1: string, line2: string, bg: string, accent: string): THREE.CanvasTexture {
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
  ctx.font = 'italic 900 42px system-ui, sans-serif';
  ctx.fillText(line1, 256, 62);
  ctx.fillStyle = accent;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(line2, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaneTailTex(primary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);
  // Diagonal Himalayan swooshes
  ctx.fillStyle = '#183a68';
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(256, 110);
  ctx.lineTo(256, 256);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 210);
  ctx.lineTo(256, 55);
  ctx.lineTo(256, 125);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();
  // Stylized white Everest crest emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(86, 178);
  ctx.lineTo(132, 96);
  ctx.lineTo(162, 148);
  ctx.lineTo(186, 116);
  ctx.lineTo(214, 178);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBusVehicle(spec: BikeSpec, shadowTex: THREE.CanvasTexture, opts: BuildVehicleOpts): BikeRig {
  const isGhost = Boolean(opts.isGhost);
  const initLiv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#aeb6c2',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'smoke',
    numberPlate: '108',
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);
  const steering = new THREE.Group();
  const riderTorso = new THREE.Group();
  bodyLean.add(riderTorso);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: isGhost ? 0x66ccff : new THREE.Color(initLiv.primaryColor),
    roughness: 0.22,
    metalness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    transparent: isGhost,
    opacity: isGhost ? 0.34 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.accentColor),
    roughness: 0.32,
    metalness: 0.38,
    transparent: isGhost,
    opacity: isGhost ? 0.3 : 1,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(initLiv.frameColor), roughness: 0.62, metalness: 0.68 });
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(initLiv.rimColor), roughness: 0.24, metalness: 0.88 });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: GLASS_TINTS[initLiv.visorTint],
    roughness: 0.06,
    metalness: 0.4,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.8 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe0e8, roughness: 0.14, metalness: 0.95 });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15171b,
    bumpMap: createTireTreadBump(),
    bumpScale: 0.04,
    roughness: 0.92,
  });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xc9261e, roughness: 0.3, metalness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0b43b, roughness: 0.34, metalness: 0.45 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cc, emissiveIntensity: 2.8 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xff2820, emissive: 0xff1e14, emissiveIntensity: 2.0 });

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 10.6),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: isGhost ? 0 : 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  const frontWheel = new THREE.Group();
  const rearWheel = new THREE.Group();
  frontWheel.position.set(0, 0.54, -3.1);
  rearWheel.position.set(0, 0.54, 2.55);
  for (const s of [-1, 1]) {
    const fw = createDetailedWheel(0.54, 0.36, rimMat, tireMat, caliperMat, false);
    fw.position.x = s * 1.2;
    frontWheel.add(fw);
    const rw1 = createDetailedWheel(0.54, 0.42, rimMat, tireMat, caliperMat, false);
    rw1.position.set(s * 1.15, 0, -0.3);
    const rw2 = createDetailedWheel(0.54, 0.42, rimMat, tireMat, caliperMat, false);
    rw2.position.set(s * 1.15, 0, 0.92);
    rearWheel.add(rw1, rw2);
  }
  root.add(frontWheel, rearWheel);

  // Main tourist coach hull & livery skirting
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.75, 9.8), primaryMat);
  hull.position.set(0, 1.94, 0);
  hull.castShadow = true;
  bodyLean.add(hull);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.62, 9.84), accentMat);
  skirt.position.set(0, 1.08, 0);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.14, 9.86), goldMat);
  goldTrim.position.set(0, 1.48, 0);
  bodyLean.add(skirt, goldTrim);

  // Individual curtained panoramic passenger windows
  const sideWinMat = new THREE.MeshPhysicalMaterial({
    map: createBusSideWindowsTex(),
    roughness: 0.12,
    metalness: 0.55,
    clearcoat: 0.9,
  });
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.98, 8.95), sideWinMat);
  sideWin.position.set(0, 2.42, 0.18);
  bodyLean.add(sideWin);

  // Front panoramic split windshield + LED destination board + chrome grille + wipers
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.24, 0.1), visorMat);
  ws.position.set(0, 2.3, -4.92);
  const wsDiv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.26, 0.12), frameMat);
  wsDiv.position.set(0, 2.3, -4.93);
  bodyLean.add(ws, wsDiv);
  for (const wx of [-0.52, 0.52]) {
    const wp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.06), frameMat);
    wp.position.set(wx, 1.82, -4.97);
    wp.rotation.z = 0.08;
    bodyLean.add(wp);
  }
  const isSajha = spec.id === 'sajha-ev-bus';
  const destBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 0.38),
    new THREE.MeshBasicMaterial({
      map: createBusSignTex(
        isSajha ? 'SAJHA EV' : 'POKHARA EXPRESS',
        isSajha ? 'ZERO EMISSION · KATHMANDU' : 'KATHMANDU ⇄ LAKESIDE',
        isSajha ? '#0d3b26' : '#10161e',
        isSajha ? '#7ef2c2' : '#f5c24b'
      ),
    })
  );
  destBoard.position.set(0, 3.08, -4.92);
  destBoard.rotation.y = Math.PI;
  const rearBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.18, 0.52),
    new THREE.MeshStandardMaterial({
      map: createBusSignTex(
        isSajha ? 'SAJHA YATAYAT' : 'TOURIST COACH',
        isSajha ? 'ELECTRIC · NEPAL GREEN' : 'HORN OK · NEPAL TOURS',
        isSajha ? '#175e3c' : '#8a231a',
        isSajha ? '#a8ffd6' : '#f0b43b'
      ),
      roughness: 0.48,
    })
  );
  rearBoard.position.set(0, 1.56, 4.92);
  bodyLean.add(destBoard, rearBoard);

  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.32, 0.28), frameMat);
  fBumper.position.set(0, 0.68, -4.96);
  const fGrille = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 0.08), chromeMat);
  fGrille.position.set(0, 1.04, -4.92);
  bodyLean.add(fBumper, fGrille);

  // Roof luggage rack, strapped travel bags & twin AC pods
  const rack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 6.2), frameMat);
  rack.position.set(0, 3.38, 0.78);
  const ac = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.32, 1.85), primaryMat);
  ac.position.set(0, 3.44, -2.55);
  const bag1 = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.46, 2.3), new THREE.MeshStandardMaterial({ color: 0x2f4b66, roughness: 0.9 }));
  bag1.position.set(0, 3.68, 0.2);
  const bag2 = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.42, 1.65), new THREE.MeshStandardMaterial({ color: 0x6e472d, roughness: 0.9 }));
  bag2.position.set(0, 3.64, 2.5);
  bodyLean.add(rack, ac, bag1, bag2);

  const leftBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const rightBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.08), headlightMat);
    hl.position.set(s * 0.94, 0.98, -4.93);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.08), tailLightMat);
    tl.position.set(s * 0.98, 1.08, 4.93);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), frameMat);
    arm.position.set(s * 1.44, 2.56, -4.76);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.16), frameMat);
    mir.position.set(s * 1.58, 2.42, -4.74);
    const bMat = s < 0 ? leftBlinkMat : rightBlinkMat;
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.1), bMat);
    fb.position.set(s * 1.22, 0.98, -4.94);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.1), bMat);
    rb.position.set(s * 1.22, 1.08, 4.94);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.24), bMat);
    sb.position.set(s * 1.32, 1.32, -2.5);
    bodyLean.add(hl, tl, arm, mir, fb, rb, sb);
  }

  const beamGeo = new THREE.PlaneGeometry(5.6, 20);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: 0xfff3d4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  headlightBeam.position.set(0, 0.06, -12.6);
  bodyLean.add(headlightBeam);

  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 2.0, 10),
    new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 0.65, 5.5);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 2.8, 12),
    new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  turboFlame.rotation.x = Math.PI / 2;
  turboFlame.position.set(0, 0.65, 5.9);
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
    leftBlinkMat,
    rightBlinkMat,
    updateDash: () => {},
    applyLivery: (liv: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(liv.primaryColor);
      accentMat.color.set(liv.accentColor);
      frameMat.color.set(liv.frameColor);
      rimMat.color.set(liv.rimColor);
    },
  };
}

function buildTwinOtterPlane(spec: BikeSpec, shadowTex: THREE.CanvasTexture, opts: BuildVehicleOpts): BikeRig {
  const isGhost = Boolean(opts.isGhost);
  const initLiv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#c7cfd9',
    decalStyle: 'chevron',
    finish: 'gloss',
    visorTint: 'glacier',
    numberPlate: '9NA',
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);
  const steering = new THREE.Group();
  const riderTorso = new THREE.Group();
  bodyLean.add(riderTorso);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: isGhost ? 0x66ccff : new THREE.Color(initLiv.primaryColor),
    roughness: 0.2,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: isGhost,
    opacity: isGhost ? 0.32 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.accentColor),
    roughness: 0.28,
    metalness: 0.35,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initLiv.frameColor),
    roughness: 0.45,
    metalness: 0.65,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(initLiv.rimColor), roughness: 0.25, metalness: 0.85 });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x162b3d,
    roughness: 0.05,
    metalness: 0.45,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.8 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.92 });
  const propMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.35, metalness: 0.8 });
  const propTipMat = new THREE.MeshStandardMaterial({ color: 0xf5c24b, roughness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe0e8, roughness: 0.14, metalness: 0.96 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d4, emissiveIntensity: 3.0 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xff2820, emissive: 0xff241c, emissiveIntensity: 2.2 });
  const greenNavMat = new THREE.MeshStandardMaterial({ color: 0x18e05a, emissive: 0x14d652, emissiveIntensity: 2.6 });
  const redNavMat = new THREE.MeshStandardMaterial({ color: 0xff3028, emissive: 0xff261e, emissiveIntensity: 2.6 });

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 8.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: isGhost ? 0 : 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  // Main fuselage (oriented forward along -Z)
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.82, 6.2), primaryMat);
  fuse.position.set(0, 1.9, 0);
  fuse.castShadow = true;
  bodyLean.add(fuse);

  const bellyStripe = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.36, 6.22), accentMat);
  bellyStripe.position.set(0, 1.38, 0);
  const cheatLine = new THREE.Mesh(new THREE.BoxGeometry(1.81, 0.12, 6.24), frameMat);
  cheatLine.position.set(0, 1.62, 0);
  bodyLean.add(bellyStripe, cheatLine);

  // Tapered STOL nose cone + weather radar tip
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 8), primaryMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.68, -4.1);
  const radarTip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), frameMat);
  radarTip.position.set(0, 1.62, -5.05);
  bodyLean.add(nose, radarTip);

  // Wrap-around angled cockpit windshield
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 1.08), visorMat);
  cockpit.position.set(0, 2.38, -2.96);
  cockpit.rotation.x = -0.34;
  bodyLean.add(cockpit);

  // Cabin passenger windows along both flanks
  for (const s of [-1, 1]) {
    for (let wi = 0; wi < 5; wi++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.56), visorMat);
      win.position.set(s * 0.89, 2.18, -1.6 + wi * 0.92);
      bodyLean.add(win);
    }
  }

  // Tapered rear tail boom
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 1.05, 3.6, 8), primaryMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 2.12, 4.7);
  bodyLean.add(boom);

  // High-mounted wide Twin Otter STOL wing (9.8m visual wingspan)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.22, 1.75), primaryMat);
  wing.position.set(0, 2.86, -0.55);
  wing.castShadow = true;
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 1.55), accentMat);
  wingTipL.position.set(-5.45, 2.88, -0.55);
  const wingTipR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 1.55), accentMat);
  wingTipR.position.set(5.45, 2.88, -0.55);
  bodyLean.add(wing, wingTipL, wingTipR);

  // Diagonal wing bracing struts
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.05, 0.12), frameMat);
    strut.position.set(s * 1.9, 1.95, -0.45);
    strut.rotation.z = s * -0.78;
    bodyLean.add(strut);
  }

  // Wingtip navigation & anti-collision strobe lights
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), redNavMat);
  navL.position.set(-5.76, 2.9, -0.95);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), greenNavMat);
  navR.position.set(5.76, 2.9, -0.95);
  bodyLean.add(navL, navR);

  // Towering swept vertical tail fin with custom Himalayan flag livery
  const tailTex = createPlaneTailTex(initLiv.primaryColor, initLiv.accentColor);
  const tailMat = new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.26, metalness: 0.25 });
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 1.75), [
    tailMat,
    tailMat,
    accentMat,
    accentMat,
    accentMat,
    accentMat,
  ]);
  tailFin.position.set(0, 3.55, 5.55);
  tailFin.rotation.x = -0.22;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.96), primaryMat);
  hStab.position.set(0, 2.7, 5.75);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), tailLightMat);
  beacon.position.set(0, 4.92, 5.78);
  bodyLean.add(tailFin, hStab, beacon);

  // Twin under-wing PT6 turboprop engine nacelles + spinning 3-blade propellers
  const propellers: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 2.05, 12), primaryMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(s * 2.15, 2.62, -1.25);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), frameMat);
    intake.rotation.x = Math.PI / 2;
    intake.position.set(s * 2.15, 2.62, -2.28);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 10), chromeMat);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(s * 2.15, 2.62, -2.62);
    bodyLean.add(nacelle, intake, spinner);

    const propGrp = new THREE.Group();
    propGrp.position.set(s * 2.15, 2.62, -2.42);
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.38, 0.04), propMat);
      blade.position.y = 0.68;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.18, 0.044), propTipMat);
      tip.position.y = 1.28;
      bladeWrap.add(blade, tip);
      propGrp.add(bladeWrap);
    }
    bodyLean.add(propGrp);
    propellers.push(propGrp);
  }

  // Fixed rugged tricycle STOL landing gear
  const frontWheel = new THREE.Group();
  const rearWheel = new THREE.Group();
  frontWheel.position.set(0, 0.36, -3.55);
  rearWheel.position.set(0, 0.42, 0.25);
  const fStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8), frameMat);
  fStrut.position.set(0, 0.85, -3.55);
  bodyLean.add(fStrut);
  const fTire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), tireMat);
  fTire.rotation.z = Math.PI / 2;
  frontWheel.add(fTire);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.2), frameMat);
    leg.position.set(s * 1.15, 0.85, 0.25);
    leg.rotation.z = s * 0.42;
    bodyLean.add(leg);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.x = s * 1.48;
    rearWheel.add(tire);
  }
  root.add(frontWheel, rearWheel);

  // Twin amphibious pontoon floats for the Phewa Seaplane / Hydroplane
  if (spec.id === 'phewa-seaplane') {
    const floatMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initLiv.accentColor || '#f0b43b'),
      roughness: 0.28,
      metalness: 0.32,
      clearcoat: 0.85,
    });
    for (const s of [-1, 1]) {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 6.2), floatMat);
      hull.position.set(s * 1.28, 0.38, -0.35);
      hull.castShadow = true;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.25, 8), floatMat);
      bow.rotation.x = -Math.PI / 2;
      bow.position.set(s * 1.28, 0.42, -4.05);
      const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8), frameMat);
      strutF.position.set(s * 1.15, 0.92, -1.35);
      strutF.rotation.z = s * 0.28;
      const strutR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8), frameMat);
      strutR.position.set(s * 1.15, 0.92, 0.85);
      strutR.rotation.z = s * 0.28;
      bodyLean.add(hull, bow, strutF, strutR);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.09, 0.14), frameMat);
    crossBar.position.set(0, 0.56, -0.8);
    bodyLean.add(crossBar);
  }

  // Nose landing light cone
  const landingLight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.1), headlightMat);
  landingLight.position.set(0, 1.18, -3.65);
  bodyLean.add(landingLight);
  const beamGeo = new THREE.PlaneGeometry(5.5, 22);
  beamGeo.rotateX(-Math.PI / 2);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: 0xfff3d4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  headlightBeam.position.set(0, 0.08, -14.5);
  bodyLean.add(headlightBeam);

  // Twin afterburner boost cones
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 1.9, 10),
    new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 1.8, 7.1);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 2.7, 12),
    new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  turboFlame.rotation.x = Math.PI / 2;
  turboFlame.position.set(0, 1.8, 7.5);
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
    propellers,
    navLightMats: [redNavMat, greenNavMat, tailLightMat],
    updateDash: () => {},
    applyLivery: (liv: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(liv.primaryColor);
      accentMat.color.set(liv.accentColor);
      frameMat.color.set(liv.frameColor);
      tailMat.map?.dispose();
      tailMat.map = createPlaneTailTex(liv.primaryColor, liv.accentColor);
      tailMat.needsUpdate = true;
    },
  };
}

/** Authentic 3-wheeled Kathmandu Safa Tempo (electric blue/white) & Pokhara Auto-Rickshaw (green/yellow Tuk-Tuk) */
function buildThreeWheelerVehicle(
  spec: BikeSpec,
  shadowTex: THREE.CanvasTexture,
  opts: BuildVehicleOpts = {}
): BikeRig {
  const isGhost = Boolean(opts.isGhost);
  const isTempo = spec.style === 'tempo';
  const liv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#c4cbd4',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'clear',
    numberPlate: isTempo ? 'BA 1 HA' : 'GA 1 HA',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.85,
    finalDrive: 0.92,
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(liv.primaryColor),
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.72,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(liv.accentColor),
    roughness: 0.35,
    metalness: 0.2,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(liv.frameColor),
    roughness: 0.52,
    metalness: 0.72,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(liv.rimColor),
    roughness: 0.28,
    metalness: 0.82,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.9 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xc9261e, roughness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad4ec,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.46,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2a1f1c, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e8, roughness: 0.18, metalness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cc, emissiveIntensity: 1.5 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xcc2018, emissive: 0xff2218, emissiveIntensity: 0.9 });
  const visorMat = glassMat;
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0x1d232c, roughness: 0.45, clearcoat: 0.3 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x26384d, roughness: 0.8 });

  const bodyLen = isTempo ? 3.25 : 2.65;
  const bodyW = isTempo ? 1.48 : 1.34;
  const cabH = isTempo ? 1.88 : 1.72;

  // Floor chassis & lower body tub
  const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 0.22, bodyLen), frameMat);
  floor.position.set(0, 0.34, 0);
  floor.castShadow = true;
  bodyLean.add(floor);

  // Curved nose cowling (iconic 3-wheeler snout!)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, 0.78, 0.72), primaryMat);
  nose.position.set(0, 0.76, -bodyLen * 0.5 + 0.34);
  nose.castShadow = true;
  bodyLean.add(nose);

  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.9, 0.18, 0.75), accentMat);
  noseStripe.position.set(0, 0.84, -bodyLen * 0.5 + 0.34);
  bodyLean.add(noseStripe);

  // Front chrome bumper guard
  const bumper = new THREE.Mesh(new THREE.TorusGeometry(bodyW * 0.42, 0.035, 8, 16, Math.PI), chromeMat);
  bumper.rotation.x = Math.PI / 2;
  bumper.rotation.z = Math.PI;
  bumper.position.set(0, 0.46, -bodyLen * 0.5 + 0.12);
  bodyLean.add(bumper);

  // Windshield & frame
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.82, 0.62, 0.06), glassMat);
  windshield.position.set(0, 1.38, -bodyLen * 0.5 + 0.56);
  windshield.rotation.x = -0.18;
  bodyLean.add(windshield);

  // Side lower panels + open Nepali passenger cabin with facing wooden/vinyl side benches!
  const sideLen = bodyLen - 0.78;
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, sideLen), primaryMat);
    panel.position.set(s * (bodyW * 0.46), 0.74, 0.32);
    panel.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.15, sideLen), accentMat);
    stripe.position.set(s * (bodyW * 0.46), 0.88, 0.32);
    bodyLean.add(panel, stripe);

    // Side passenger bench (Safa Tempo signature!)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, sideLen * 0.72), seatMat);
    bench.position.set(s * (bodyW * 0.28), 0.68, 0.48);
    bodyLean.add(bench);

    // Roof support pillars
    for (const pz of [-bodyLen * 0.5 + 0.62, 0.18, bodyLen * 0.5 - 0.14]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, cabH - 0.88, 8), frameMat);
      pil.position.set(s * (bodyW * 0.44), 0.94 + (cabH - 0.88) * 0.5, pz);
      bodyLean.add(pil);
    }
  }

  // Roof canopy (hard white/blue EV Safa Tempo roof vs arched yellow Tuk-Tuk canvas canopy)
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW * 0.96, 0.14, bodyLen * 0.88),
    isTempo ? accentMat : accentMat
  );
  roof.position.set(0, cabH, 0.12);
  roof.castShadow = true;
  bodyLean.add(roof);

  // Rear boarding step & hand-grab rails
  const rearStep = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.65, 0.08, 0.28), chromeMat);
  rearStep.position.set(0, 0.26, bodyLen * 0.5 + 0.12);
  bodyLean.add(rearStep);

  // Driver torso inside front cab
  const riderTorso = new THREE.Group();
  const driverBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.46, 10), jacketMat);
  driverBody.position.set(0, 1.02, -bodyLen * 0.5 + 1.02);
  const driverHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc2875c, roughness: 0.7 })
  );
  driverHead.position.set(0, 1.35, -bodyLen * 0.5 + 1.02);
  riderTorso.add(driverBody, driverHead);
  bodyLean.add(riderTorso);

  // Front steering fork + single centered front wheel (classic 3-wheeler!)
  const steering = new THREE.Group();
  steering.position.set(0, 0.34, -bodyLen * 0.5 + 0.22);
  const frontWheel = createDetailedWheel(0.32, 0.18, rimMat, tireMat, caliperMat, false);
  steering.add(frontWheel);
  const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.22, 12, 1, true, -0.8, 1.6), primaryMat);
  fender.rotation.z = Math.PI / 2;
  steering.add(fender);
  bodyLean.add(steering);

  // Dual rear wheels
  const rearWheel = new THREE.Group();
  rearWheel.position.set(0, 0.34, bodyLen * 0.5 - 0.52);
  for (const s of [-1, 1]) {
    const rw = createDetailedWheel(0.33, 0.2, rimMat, tireMat, caliperMat, false);
    rw.position.x = s * (bodyW * 0.48);
    rearWheel.add(rw);
  }
  bodyLean.add(rearWheel);

  // Headlight(s) & taillights
  const hlGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12);
  hlGeo.rotateX(Math.PI / 2);
  if (isTempo) {
    for (const s of [-0.36, 0.36]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(s, 0.74, -bodyLen * 0.5 - 0.03);
      bodyLean.add(hl);
    }
  } else {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(0, 0.76, -bodyLen * 0.5 - 0.03);
    bodyLean.add(hl);
  }
  for (const s of [-0.46, 0.46]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.06), tailLightMat);
    tl.position.set(s, 0.62, bodyLen * 0.5 + 0.02);
    bodyLean.add(tl);
  }

  const headlightBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfff0c8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  headlightBeam.rotation.x = -Math.PI / 2;
  headlightBeam.position.set(0, 0.08, -bodyLen * 0.5 - 6.2);
  bodyLean.add(headlightBeam);

  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.65, 8),
    new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 0.34, bodyLen * 0.5 + 0.35);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = nitroFlame.clone();
  bodyLean.add(nitroFlame, turboFlame);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(bodyW + 0.9, bodyLen + 0.9),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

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
    updateDash: () => {},
    applyLivery: (next: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(next.primaryColor);
      accentMat.color.set(next.accentColor);
      frameMat.color.set(next.frameColor);
      rimMat.color.set(next.rimColor);
    },
  };
}

/** Realistic Himalayan Mountain Bicycle (MTB Cycle) with tubular diamond frame, spoked wheels & cyclist */
function buildBicycleVehicle(
  spec: BikeSpec,
  shadowTex: THREE.CanvasTexture,
  opts: BuildVehicleOpts = {}
): BikeRig {
  const isGhost = Boolean(opts.isGhost);
  const liv: BikeLivery = opts.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: '#c0c7d1',
    decalStyle: 'minimal',
    finish: 'matte',
    visorTint: 'clear',
    numberPlate: 'MTB',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.78,
    finalDrive: 0.85,
  };

  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(liv.primaryColor),
    roughness: 0.34,
    metalness: 0.45,
    clearcoat: 0.45,
    transparent: isGhost,
    opacity: isGhost ? 0.45 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(liv.accentColor), roughness: 0.4 });
  const frameMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(liv.frameColor), roughness: 0.45, metalness: 0.75 });
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(liv.rimColor), roughness: 0.25, metalness: 0.88 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cc, emissiveIntensity: 1.2 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xd9241c, emissive: 0xff2218, emissiveIntensity: 0.9 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.7, clearcoat: 0.6 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(liv.accentColor), roughness: 0.32, clearcoat: 0.5 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.75 });

  const makeSpokedWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 8, 24), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.018, 6, 22), rimMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(tire, rim);
    const spokeGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.64, 4);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (i / 6) * Math.PI;
      wg.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 8), frameMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    return wg;
  };

  // Helper tube between two 3D points
  const addTube = (p1: THREE.Vector3, p2: THREE.Vector3, r: number, mat: THREE.Material, parent: THREE.Object3D) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    tube.position.copy(p1).add(p2).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    tube.castShadow = true;
    parent.add(tube);
  };

  // Diamond MTB frame geometry
  const bb = new THREE.Vector3(0, 0.36, 0.06);
  const seatTop = new THREE.Vector3(0, 0.92, 0.24);
  const headTop = new THREE.Vector3(0, 0.98, -0.54);
  const headBot = new THREE.Vector3(0, 0.82, -0.58);
  const rearAxleL = new THREE.Vector3(-0.06, 0.38, 0.68);
  const rearAxleR = new THREE.Vector3(0.06, 0.38, 0.68);

  addTube(bb, seatTop, 0.024, primaryMat, bodyLean);
  addTube(seatTop, headTop, 0.022, primaryMat, bodyLean);
  addTube(bb, headBot, 0.028, primaryMat, bodyLean);
  addTube(headBot, headTop, 0.028, frameMat, bodyLean);
  addTube(bb, rearAxleL, 0.015, frameMat, bodyLean);
  addTube(bb, rearAxleR, 0.015, frameMat, bodyLean);
  addTube(seatTop, rearAxleL, 0.014, primaryMat, bodyLean);
  addTube(seatTop, rearAxleR, 0.014, primaryMat, bodyLean);

  // Saddle & crankset
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.28), frameMat);
  saddle.position.set(0, 1.02, 0.27);
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 14), rimMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.set(0.05, 0.36, 0.06);
  bodyLean.add(saddle, chainring);

  // Steering front fork + MTB flat handlebars + bell & LED lamp
  const steering = new THREE.Group();
  steering.position.set(0, 0.92, -0.56);
  addTube(new THREE.Vector3(-0.06, 0.04, 0), new THREE.Vector3(-0.06, -0.54, -0.14), 0.02, frameMat, steering);
  addTube(new THREE.Vector3(0.06, 0.04, 0), new THREE.Vector3(0.06, -0.54, -0.14), 0.02, frameMat, steering);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.74, 8), frameMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.14, 0.02);
  steering.add(bar);
  // Brass bicycle bell on right handlebar!
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), accentMat);
  bell.position.set(0.18, 0.17, 0.02);
  steering.add(bell);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), headlightMat);
  lamp.position.set(0, 0.12, -0.05);
  steering.add(lamp);

  const frontWheel = makeSpokedWheel();
  frontWheel.position.set(0, -0.54, -0.14);
  steering.add(frontWheel);
  bodyLean.add(steering);

  const rearWheel = makeSpokedWheel();
  rearWheel.position.set(0, 0.38, 0.68);
  bodyLean.add(rearWheel);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), tailLightMat);
  tailLight.position.set(0, 0.96, 0.42);
  bodyLean.add(tailLight);

  // Realistic athletic cyclist in riding posture with cycling helmet & jersey
  const riderTorso = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc48b60, roughness: 0.68 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.85 });
  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.5, 10), jacketMat);
  torsoMesh.position.set(0, 1.32, 0.08);
  torsoMesh.rotation.x = 0.56;
  torsoMesh.castShadow = true;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), skinMat);
  headMesh.position.set(0, 1.64, -0.12);
  const helmetMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmetMat);
  helmetMesh.position.set(0, 1.67, -0.13);
  helmetMesh.scale.set(0.95, 0.9, 1.2);
  riderTorso.add(torsoMesh, headMesh, helmetMesh);

  for (const s of [-1, 1]) {
    addTube(new THREE.Vector3(s * 0.18, 1.46, -0.04), new THREE.Vector3(s * 0.31, 1.07, -0.52), 0.042, jacketMat, riderTorso);
    addTube(new THREE.Vector3(s * 0.11, 1.06, 0.24), new THREE.Vector3(s * 0.11, 0.68, 0.04), 0.06, shortsMat, riderTorso);
    addTube(new THREE.Vector3(s * 0.11, 0.68, 0.04), new THREE.Vector3(s * 0.1, 0.38, 0.08), 0.048, skinMat, riderTorso);
  }
  bodyLean.add(riderTorso);

  const headlightBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xfff0c8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  headlightBeam.rotation.x = -Math.PI / 2;
  headlightBeam.position.set(0, 0.06, -4.5);
  bodyLean.add(headlightBeam);

  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.25, 6),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  nitroFlame.rotation.x = Math.PI / 2;
  nitroFlame.position.set(0, 0.4, 1.0);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  const turboFlame = nitroFlame.clone();
  bodyLean.add(nitroFlame, turboFlame);

  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 2.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.65, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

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
    updateDash: () => {},
    applyLivery: (next: BikeLivery) => {
      if (isGhost) return;
      primaryMat.color.set(next.primaryColor);
      accentMat.color.set(next.accentColor);
      frameMat.color.set(next.frameColor);
      rimMat.color.set(next.rimColor);
    },
  };
}

export function buildPlayableVehicle(
  spec: BikeSpec,
  shadowTex: THREE.CanvasTexture,
  opts: BuildVehicleOpts = {}
): BikeRig {
  if (spec.style === 'tempo' || spec.style === 'rickshaw') {
    return buildThreeWheelerVehicle(spec, shadowTex, opts);
  }
  if (spec.style === 'cycle') {
    return buildBicycleVehicle(spec, shadowTex, opts);
  }
  if (spec.vehicleClass === 'heli') {
    return buildHelicopter(spec, shadowTex, opts);
  }
  if (spec.vehicleClass === 'jet') {
    return buildFighterJet(spec, shadowTex, opts);
  }
  if (spec.vehicleClass === 'plane') {
    return buildTwinOtterPlane(spec, shadowTex, opts);
  }
  if (spec.vehicleClass === 'bus') {
    return buildBusVehicle(spec, shadowTex, opts);
  }
  if (
    spec.vehicleClass === 'car' ||
    spec.vehicleClass === 'suv' ||
    spec.vehicleClass === 'truck'
  ) {
    return buildFourWheelVehicle(spec, shadowTex, opts);
  }
  return buildMotorcycle(spec, shadowTex, opts);
}
