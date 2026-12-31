import * as THREE from 'three';
import { RIDER_PRESET_BY_ID, type BikeLivery, type BikeSpec } from '../data/nepalCities';
import { createLiveryTexture } from './textures';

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
  turboFlame: THREE.Mesh;
  riderTorso: THREE.Group;
  primaryMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshPhysicalMaterial;
  helmetMat: THREE.MeshPhysicalMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
  propellers?: THREE.Object3D[];
  mainRotors?: THREE.Object3D[];
  tailRotors?: THREE.Object3D[];
  navLightMats?: THREE.MeshStandardMaterial[];
  leftBlinkMat?: THREE.MeshStandardMaterial;
  rightBlinkMat?: THREE.MeshStandardMaterial;
  updateDash: (speedKmh: number, gear: number, nitroPct: number) => void;
  applyLivery: (livery: BikeLivery) => void;
}

const VISOR_COLORS: Record<BikeLivery['visorTint'], number> = {
  smoke: 0x111418,
  clear: 0xaab6c4,
  gold: 0xc29330,
  glacier: 0x4f8cb0,
};

function createNepaliFaceTexture(
  skinHex: string,
  browHex: string,
  hasStubble: boolean
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle facial contour shading (cheekbones, forehead, jaw)
  const jawShade = ctx.createRadialGradient(128, 138, 22, 128, 138, 118);
  jawShade.addColorStop(0, 'rgba(255,220,190,0.16)');
  jawShade.addColorStop(0.7, 'rgba(0,0,0,0)');
  jawShade.addColorStop(1, 'rgba(40,20,10,0.34)');
  ctx.fillStyle = jawShade;
  ctx.fillRect(0, 0, 256, 256);

  // Warm cheek blush
  for (const cx of [86, 170]) {
    const cg = ctx.createRadialGradient(cx, 138, 4, cx, 138, 28);
    cg.addColorStop(0, 'rgba(195,92,68,0.28)');
    cg.addColorStop(1, 'rgba(195,92,68,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 32, 110, 64, 58);
  }

  // Expressive eyebrows
  ctx.strokeStyle = browHex;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(80, 102);
  ctx.quadraticCurveTo(99, 94, 114, 100);
  ctx.moveTo(142, 100);
  ctx.quadraticCurveTo(157, 94, 176, 102);
  ctx.stroke();

  // Eyes (sclera, dark iris, pupil, specular catchlight)
  for (const ex of [97, 159]) {
    ctx.fillStyle = '#f2ede6';
    ctx.beginPath();
    ctx.ellipse(ex, 118, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d1c12';
    ctx.beginPath();
    ctx.arc(ex, 118, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#110b08';
    ctx.beginPath();
    ctx.arc(ex, 118, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.8, 116, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose bridge highlight & nostrils
  ctx.fillStyle = 'rgba(255,235,215,0.22)';
  ctx.fillRect(124, 108, 8, 32);
  ctx.fillStyle = 'rgba(55,28,16,0.45)';
  ctx.beginPath();
  ctx.ellipse(121, 146, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.ellipse(135, 146, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional stubble along jawline & upper lip
  if (hasStubble) {
    ctx.fillStyle = 'rgba(30,22,18,0.24)';
    ctx.beginPath();
    ctx.ellipse(128, 186, 44, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(110, 156, 36, 7);
  }

  // Determined lips
  ctx.strokeStyle = '#783d32';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(110, 170);
  ctx.quadraticCurveTo(128, 174, 146, 170);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDhakaScarfTexture(baseHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 64);
  // Subtle Nepali Dhaka geometric diamond weave band
  for (let x = 0; x < 256; x += 24) {
    ctx.fillStyle = 'rgba(245, 224, 165, 0.45)';
    ctx.beginPath();
    ctx.moveTo(x + 12, 8);
    ctx.lineTo(x + 22, 32);
    ctx.lineTo(x + 12, 56);
    ctx.lineTo(x + 2, 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 20, 24, 0.35)';
    ctx.beginPath();
    ctx.moveTo(x + 12, 18);
    ctx.lineTo(x + 17, 32);
    ctx.lineTo(x + 12, 46);
    ctx.lineTo(x + 7, 32);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = 3;
  return tex;
}

function createNumberPlateTexture(num: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
  ctx.fillStyle = fg;
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num.slice(0, 2) || '07', c.width / 2, c.height / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTireBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#999999';
  ctx.lineWidth = 7;
  for (let x = -32; x < c.width + 32; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x, 116);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

function createBrakeDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#adb5bf';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#6c7582';
  ctx.lineWidth = 4;
  for (let r = 64; r <= 122; r += 8) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#14171d';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const rad of [82, 96, 110]) {
      const aOff = a + (rad - 82) * 0.008;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(aOff) * rad, 128 + Math.sin(aOff) * rad, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarbonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#292d36' : '#121418';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#1b1e24' : '#2f343e';
      ctx.fillRect(x, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadiatorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1a1d22';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#3d444f';
  for (let y = 0; y < 128; y += 6) ctx.fillRect(0, y, 128, 2);
  for (let x = 0; x < 128; x += 10) ctx.fillRect(x, 0, 1.5, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMotorcycle(
  spec: BikeSpec,
  shadowTexture: THREE.CanvasTexture,
  options?: { isPlayer?: boolean; isGhost?: boolean; riderColor?: string; livery?: BikeLivery }
): BikeRig {
  const root = new THREE.Group();
  const bodyLean = new THREE.Group();
  root.add(bodyLean);

  const isGhost = Boolean(options?.isGhost);
  const initialLivery: BikeLivery = options?.livery ?? {
    primaryColor: spec.primaryColor,
    accentColor: spec.accentColor,
    frameColor: spec.frameColor,
    rimColor: spec.style === 'scrambler' || spec.style === 'enduro' ? '#a68750' : '#b4bac4',
    decalStyle:
      spec.style === 'adv' || spec.style === 'tourer'
        ? 'heritage'
        : spec.style === 'sport'
        ? 'chevron'
        : spec.style === 'cruiser'
        ? 'minimal'
        : 'dakar',
    finish: spec.style === 'sport' || spec.style === 'cruiser' ? 'gloss' : 'matte',
    visorTint: 'smoke',
    riderSuitColor: options?.riderColor ?? '#1c2026',
    numberPlate: '07',
    exhaustStyle:
      spec.style === 'sport' || spec.style === 'tourer'
        ? 'dual'
        : spec.style === 'cruiser'
        ? 'stock'
        : 'rally',
    panniers: spec.style === 'adv' || spec.style === 'tourer',
  };

  // Grounded ambient occlusion contact shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: isGhost ? 0.18 : 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.75), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.032;
  root.add(shadowMesh);

  let currentLiveryTex = createLiveryTexture(initialLivery);
  let currentPlateTex = createNumberPlateTexture(
    initialLivery.numberPlate ?? '07',
    '#e8eaed',
    '#15181e'
  );
  const tireBump = createTireBumpTexture();
  const discTex = createBrakeDiscTexture();
  const carbonTex = createCarbonTexture();
  const radiatorTex = createRadiatorTexture();

  const ghostOpts = isGhost ? { transparent: true, opacity: 0.38, depthWrite: false } : {};

  const tireMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0xe5be6b : 0x151618,
    roughness: 0.9,
    metalness: 0.06,
    bumpMap: isGhost ? null : tireBump,
    bumpScale: 0.022,
    ...ghostOpts,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isGhost ? '#e5be6b' : initialLivery.rimColor),
    roughness: 0.2,
    metalness: 0.92,
    ...ghostOpts,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: isGhost ? null : discTex,
    roughness: 0.24,
    metalness: 0.94,
    ...ghostOpts,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: isGhost ? null : carbonTex,
    roughness: 0.26,
    metalness: 0.35,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    ...ghostOpts,
  });
  const radMat = new THREE.MeshStandardMaterial({
    map: isGhost ? null : radiatorTex,
    roughness: 0.55,
    metalness: 0.65,
    ...ghostOpts,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0x9e7d34,
    roughness: 0.32,
    metalness: 0.75,
    ...ghostOpts,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isGhost ? '#d49428' : initialLivery.frameColor),
    roughness: 0.44,
    metalness: 0.74,
    ...ghostOpts,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0xf5dc9d : 0xc5cbd4,
    roughness: 0.26,
    metalness: 0.92,
    ...ghostOpts,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: isGhost ? 0xf5dc9d : 0xdde2e8,
    roughness: 0.14,
    metalness: 0.96,
    ...ghostOpts,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xc29338,
    roughness: 0.2,
    metalness: 0.92,
    ...ghostOpts,
  });
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: isGhost ? 0xe5be6b : 0xffffff,
    map: isGhost ? null : currentLiveryTex,
    roughness: initialLivery.finish === 'gloss' ? 0.16 : 0.44,
    metalness: initialLivery.finish === 'gloss' ? 0.42 : 0.2,
    clearcoat: initialLivery.finish === 'gloss' ? 0.96 : 0.2,
    clearcoatRoughness: initialLivery.finish === 'gloss' ? 0.08 : 0.42,
    emissive: isGhost ? 0xd49428 : 0x000000,
    emissiveIntensity: isGhost ? 0.45 : 0,
    ...ghostOpts,
  });
  const initialPreset = RIDER_PRESET_BY_ID[initialLivery.riderPreset ?? 'pokhara-boy'];
  let currentFaceTex = createNepaliFaceTexture(
    initialPreset.skinColor,
    initialPreset.browColor,
    initialPreset.hasStubble
  );
  let currentScarfTex = createDhakaScarfTexture(
    initialLivery.scarfColor ?? initialPreset.scarfColor
  );
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(
      isGhost ? '#e5be6b' : initialLivery.helmetColor ?? initialLivery.primaryColor
    ),
    roughness: initialLivery.finish === 'gloss' ? 0.18 : 0.36,
    metalness: 0.28,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    ...ghostOpts,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isGhost ? '#f5dc9d' : initialLivery.accentColor),
    roughness: 0.32,
    metalness: 0.5,
    ...ghostOpts,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.9,
    metalness: 0.04,
    ...ghostOpts,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x18191d,
    roughness: 0.65,
    metalness: 0.15,
    ...ghostOpts,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isGhost ? '#d49428' : initialLivery.gloveColor ?? initialPreset.gloveColor),
    roughness: 0.58,
    metalness: 0.16,
    ...ghostOpts,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    map: isGhost ? null : currentScarfTex,
    color: isGhost ? 0xe5be6b : 0xffffff,
    roughness: 0.92,
    ...ghostOpts,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPreset.skinColor),
    roughness: 0.78,
    metalness: 0.02,
    ...ghostOpts,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: isGhost ? null : currentFaceTex,
    color: isGhost ? 0xe5be6b : 0xffffff,
    roughness: 0.76,
    metalness: 0.02,
    ...ghostOpts,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9eb2c2,
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: isGhost ? 0.16 : 0.34,
    clearcoat: 1,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbe6,
    emissive: 0xffeeb3,
    emissiveIntensity: isGhost ? 0.5 : 2.6,
    roughness: 0.08,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x701a16,
    emissive: isGhost ? 0xd49428 : 0xe11d1d,
    emissiveIntensity: isGhost ? 0.6 : 1.4,
    roughness: 0.2,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: VISOR_COLORS[initialLivery.visorTint],
    roughness: 0.06,
    metalness: 0.88,
    clearcoat: 1,
    transparent: isGhost || initialLivery.visorTint === 'clear',
    opacity: isGhost ? 0.32 : initialLivery.visorTint === 'clear' ? 0.42 : 1,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(
      isGhost ? '#c9973e' : initialLivery.riderSuitColor ?? options?.riderColor ?? '#1c2026'
    ),
    roughness: 0.72,
    metalness: 0.08,
    ...ghostOpts,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: currentPlateTex,
    roughness: 0.45,
    metalness: 0.12,
  });
  const pannierMat = new THREE.MeshStandardMaterial({
    color: 0x7f858d,
    roughness: 0.4,
    metalness: 0.76,
  });

  // High-detail realistic motorcycle wheel with tread, rim lip, 10 spokes, floating brake discs & caliper
  const makeWheel = (radius: number, width: number, dualDisc: boolean): THREE.Group => {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(radius - width * 0.4, width * 0.44, 18, 36),
      tireMat
    );
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = !isGhost;
    wheel.add(tire);

    const rimOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width * 0.68, 28, 1, true),
      rimMat
    );
    rimOuter.rotation.z = Math.PI / 2;
    wheel.add(rimOuter);

    const rimStripe = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.635, 0.008, 6, 32),
      accentMat
    );
    rimStripe.rotation.y = Math.PI / 2;
    rimStripe.position.x = width * 0.34;
    wheel.add(rimStripe);

    const rimStripe2 = rimStripe.clone();
    rimStripe2.position.x = -width * 0.34;
    wheel.add(rimStripe2);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width * 0.94, 16),
      frameMat
    );
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    const sides = dualDisc ? [-1, 1] : [1];
    for (const s of sides) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, 0.014, 24),
        discMat
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.x = s * (width * 0.48);
      wheel.add(disc);
    }

    const spokeCount = spec.style === 'cruiser' || spec.style === 'enduro' ? 12 : 5;
    for (let i = 0; i < spokeCount; i++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, radius * 1.15, 0.024),
        rimMat
      );
      spoke.rotation.x = (i * Math.PI) / (spokeCount / 2);
      spoke.position.x = 0;
      wheel.add(spoke);
    }
    return wheel;
  };

  const frontWheel = makeWheel(
    spec.style === 'enduro' ? 0.38 : 0.355,
    spec.style === 'enduro' ? 0.12 : 0.135,
    spec.style === 'sport' || spec.style === 'tourer'
  );
  frontWheel.position.set(0, 0.355, -0.78);
  bodyLean.add(frontWheel);

  const rearWheel = makeWheel(
    0.355,
    spec.style === 'cruiser' || spec.style === 'tourer' ? 0.215 : 0.195,
    false
  );
  rearWheel.position.set(0, 0.355, 0.74);
  bodyLean.add(rearWheel);

  // Curved front fender wrapping tightly over the front wheel
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 0.16, 18, 1, true, -0.85, 1.7),
    primaryMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontFender.position.set(0, 0.355, -0.78);
  bodyLean.add(frontFender);

  // Inverted USD steering assembly & triple clamp
  const steering = new THREE.Group();
  steering.position.set(0, 0.89, -0.5);
  bodyLean.add(steering);

  const upperClamp = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.04, 0.1), alloyMat);
  upperClamp.position.set(0, 0.0, -0.02);
  steering.add(upperClamp);

  const lowerClamp = upperClamp.clone();
  lowerClamp.position.set(0, -0.18, -0.08);
  steering.add(lowerClamp);

  const forkUpperGeo = new THREE.CylinderGeometry(0.032, 0.029, 0.36, 12);
  const forkLowerGeo = new THREE.CylinderGeometry(0.023, 0.022, 0.36, 12);
  for (const side of [-1, 1]) {
    const fu = new THREE.Mesh(forkUpperGeo, goldForkMat);
    fu.position.set(side * 0.115, -0.14, -0.08);
    fu.rotation.x = 0.42;
    steering.add(fu);
    const fl = new THREE.Mesh(forkLowerGeo, chromeMat);
    fl.position.set(side * 0.115, -0.4, -0.2);
    fl.rotation.x = 0.42;
    steering.add(fl);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.07), caliperMat);
    cal.position.set(side * 0.095, -0.46, -0.15);
    steering.add(cal);
  }

  // Swept tapered handlebars, grips, levers & mirrors
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.37, 0.04, 0.09),
    new THREE.Vector3(-0.22, 0.07, 0.03),
    new THREE.Vector3(0, 0.06, 0.02),
    new THREE.Vector3(0.22, 0.07, 0.03),
    new THREE.Vector3(0.37, 0.04, 0.09),
  ]);
  const bar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 16, 0.015, 8, false), alloyMat);
  steering.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.rotation.y = side * -0.18;
    grip.position.set(side * 0.33, 0.045, 0.08);
    steering.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.016), alloyMat);
    lever.position.set(side * 0.27, 0.048, 0.02);
    lever.rotation.y = side * -0.15;
    steering.add(lever);

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 8), frameMat);
    stalk.position.set(side * 0.29, 0.145, 0.01);
    stalk.rotation.z = side * -0.42;
    steering.add(stalk);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.058, 0.018), frameMat);
    mirror.position.set(side * 0.36, 0.225, 0.01);
    steering.add(mirror);

    if (spec.style === 'adv' || spec.style === 'enduro') {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.068, 0.06), primaryMat);
      guard.position.set(side * 0.33, 0.06, -0.005);
      steering.add(guard);
    }
  }

  // Live cockpit digital dashboard CanvasTexture
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 256;
  dashCanvas.height = 128;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  let lastDashDraw = '';

  const updateDash = (speedKmh: number, gear: number, nitroPct: number) => {
    if (isGhost) return;
    const key = `${speedKmh}-${gear}-${Math.round(nitroPct / 4)}`;
    if (key === lastDashDraw) return;
    lastDashDraw = key;
    dashCtx.fillStyle = '#0c1016';
    dashCtx.fillRect(0, 0, 256, 128);
    dashCtx.strokeStyle = '#333d4b';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(3, 3, 250, 122);
    const rpmBlocks = 12;
    const filled = Math.round(Math.min(1, speedKmh / 240) * rpmBlocks);
    for (let i = 0; i < rpmBlocks; i++) {
      dashCtx.fillStyle =
        i < filled
          ? i >= 9
            ? '#b93126'
            : i >= 6
            ? '#d49428'
            : '#8fd1a6'
          : '#202631';
      dashCtx.fillRect(16 + i * 19, 14, 15, 16);
    }
    dashCtx.fillStyle = '#f2f4f7';
    dashCtx.font = '900 58px system-ui, sans-serif';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(String(speedKmh).padStart(3, '0'), 18, 92);
    dashCtx.fillStyle = '#7e8899';
    dashCtx.font = '700 16px system-ui, sans-serif';
    dashCtx.fillText('KM/H', 132, 92);
    dashCtx.fillStyle = '#d49428';
    dashCtx.font = '900 46px system-ui, sans-serif';
    dashCtx.textAlign = 'right';
    dashCtx.fillText(`G${gear}`, 238, 86);
    dashCtx.fillStyle = '#202631';
    dashCtx.fillRect(16, 106, 224, 10);
    dashCtx.fillStyle = '#d49428';
    dashCtx.fillRect(16, 106, (224 * Math.max(0, Math.min(100, nitroPct))) / 100, 10);
    dashTex.needsUpdate = true;
  };
  updateDash(0, 1, 100);

  if (!isGhost) {
    const dashHousing = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.145, 0.042), frameMat);
    dashHousing.position.set(0, 0.145, -0.06);
    dashHousing.rotation.x = -0.58;
    steering.add(dashHousing);
    const dashScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.235, 0.118),
      new THREE.MeshBasicMaterial({ map: dashTex })
    );
    dashScreen.position.set(0, 0.15, -0.036);
    dashScreen.rotation.x = -0.58;
    steering.add(dashScreen);
  }

  // Realistic engine block with cooling fins, clutch cover & radiator
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.48), frameMat);
  engineBlock.position.set(0, 0.54, -0.02);
  engineBlock.castShadow = !isGhost;
  bodyLean.add(engineBlock);

  for (const side of [-1, 1]) {
    const clutch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.075, 16),
      alloyMat
    );
    clutch.rotation.z = Math.PI / 2;
    clutch.position.set(side * 0.155, 0.47, 0.05);
    bodyLean.add(clutch);

    // Sculpted rear swingarm beam
    const swing = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.075, 0.62), alloyMat);
    swing.position.set(side * 0.145, 0.37, 0.46);
    swing.rotation.x = 0.07;
    bodyLean.add(swing);

    // Trellis frame tubes
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.13, 0.9, -0.46),
      new THREE.Vector3(side * 0.185, 0.78, -0.04),
      new THREE.Vector3(side * 0.155, 0.46, 0.24),
    ]);
    bodyLean.add(
      new THREE.Mesh(new THREE.TubeGeometry(railCurve, 10, 0.022, 8, false), frameMat)
    );
    const subCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, 0.72, 0.1),
      new THREE.Vector3(side * 0.135, 0.85, 0.5),
      new THREE.Vector3(side * 0.12, 0.94, 0.8),
    ]);
    bodyLean.add(
      new THREE.Mesh(new THREE.TubeGeometry(subCurve, 8, 0.017, 6, false), frameMat)
    );
  }

  // Belly skid plate / lower fairing cowl (carbon-fiber lower pan)
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.11, 0.52), carbonMat);
  belly.position.set(0, 0.32, -0.14);
  belly.rotation.x = -0.12;
  bodyLean.add(belly);

  // Radiator behind front wheel with realistic cooling fin grille
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.055), radMat);
  radiator.position.set(0, 0.66, -0.34);
  radiator.rotation.x = 0.35;
  bodyLean.add(radiator);

  // Exposed rear monoshock coil spring & left-side drive chain + sprocket
  const shockSpring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.26, 12),
    accentMat
  );
  shockSpring.position.set(0, 0.56, 0.34);
  shockSpring.rotation.x = 0.55;
  bodyLean.add(shockSpring);

  const sprocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.018, 18),
    alloyMat
  );
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(-0.125, 0.355, 0.74);
  bodyLean.add(sprocket);

  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.125, 0.45, 0.14),
    new THREE.Vector3(-0.125, 0.47, 0.74),
    new THREE.Vector3(-0.125, 0.24, 0.74),
    new THREE.Vector3(-0.125, 0.38, 0.14),
  ]);
  bodyLean.add(
    new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 16, 0.014, 6, true), frameMat)
  );

  // Sculpted Fuel Tank (extruded smooth teardrop profile)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.36, -0.04);
  tankShape.bezierCurveTo(-0.34, 0.24, -0.08, 0.32, 0.06, 0.27);
  tankShape.bezierCurveTo(0.24, 0.22, 0.36, 0.06, 0.34, -0.02);
  tankShape.lineTo(-0.36, -0.04);
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: spec.style === 'cruiser' || spec.style === 'tourer' ? 0.42 : 0.35,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.045,
    bevelSegments: 4,
  });
  tankGeo.center();
  const tank = new THREE.Mesh(tankGeo, primaryMat);
  tank.rotation.y = Math.PI / 2;
  tank.position.set(0, 0.94, -0.14);
  tank.castShadow = !isGhost;
  bodyLean.add(tank);

  // Gas cap detail
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.02, 12), alloyMat);
  cap.position.set(0, 1.11, -0.18);
  bodyLean.add(cap);

  // Sculpted aerodynamic side fairing cowlings (tapered, not flat boxes)
  const cowlShape = new THREE.Shape();
  cowlShape.moveTo(-0.38, 0.0);
  cowlShape.lineTo(-0.1, 0.3);
  cowlShape.lineTo(0.28, 0.24);
  cowlShape.lineTo(0.32, -0.06);
  cowlShape.lineTo(-0.16, -0.12);
  cowlShape.closePath();
  const cowlGeo = new THREE.ExtrudeGeometry(cowlShape, {
    depth: spec.style === 'sport' || spec.style === 'tourer' ? 0.065 : 0.04,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  cowlGeo.center();
  for (const side of [-1, 1]) {
    const cowl = new THREE.Mesh(cowlGeo, primaryMat);
    cowl.rotation.y = side > 0 ? Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12;
    cowl.position.set(side * 0.21, 0.84, -0.34);
    cowl.castShadow = !isGhost;
    bodyLean.add(cowl);
  }

  // Aggressive nose cowl & dual LED projector headlights
  const noseGeo = new THREE.SphereGeometry(0.21, 16, 12);
  const nose = new THREE.Mesh(noseGeo, primaryMat);
  nose.scale.set(0.95, 0.72, 1.38);
  nose.position.set(0, 0.94, -0.58);
  nose.castShadow = !isGhost;
  bodyLean.add(nose);

  const screenHeight =
    spec.style === 'adv' || spec.style === 'tourer' ? 0.36 : spec.style === 'sport' ? 0.26 : 0.14;
  const windscreen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, screenHeight, 14, 1, true, -0.95, 1.9),
    glassMat
  );
  windscreen.position.set(0, 1.15, -0.6);
  windscreen.rotation.x = -0.52;
  bodyLean.add(windscreen);

  for (const side of spec.style === 'cruiser' ? [0] : [-1, 1]) {
    const hl = new THREE.Mesh(
      new THREE.CylinderGeometry(side === 0 ? 0.08 : 0.048, side === 0 ? 0.08 : 0.048, 0.04, 16),
      headlightMat
    );
    hl.rotation.x = Math.PI / 2;
    hl.position.set(side * 0.075, 0.91, -0.82);
    bodyLean.add(hl);
  }

  // Volumetric Night Headlight Beam Cone
  const beamGeo = new THREE.ConeGeometry(3.4, 26, 18, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const headlightBeam = new THREE.Mesh(beamGeo, beamMat);
  headlightBeam.position.set(0, 0.65, -13.6);
  bodyLean.add(headlightBeam);

  // Contoured Saddle & Tapered Tail Section
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.42, 6, 12), seatMat);
  seat.rotation.x = Math.PI / 2 + 0.05;
  seat.scale.set(1.05, 1.0, 0.46);
  seat.position.set(0, 0.84, 0.25);
  bodyLean.add(seat);

  const tailGeo = new THREE.CylinderGeometry(0.085, 0.165, 0.48, 12);
  const tail = new THREE.Mesh(tailGeo, primaryMat);
  tail.rotation.x = Math.PI / 2 - 0.25;
  tail.scale.set(1.15, 1, 0.56);
  tail.position.set(0, 0.96, 0.72);
  tail.castShadow = !isGhost;
  bodyLean.add(tail);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.048, 0.045), tailLightMat);
  tailLight.position.set(0, 1.01, 0.95);
  bodyLean.add(tailLight);

  // Working Left & Right Amber Turn Signal Indicator Pods (front + rear)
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
    const bMat = s < 0 ? leftBlinkMat : rightBlinkMat;
    const rPod = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.04, 0.045), bMat);
    rPod.position.set(s * 0.165, 0.97, 0.94);
    bodyLean.add(rPod);
    const fPod = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.04, 0.045), bMat);
    fPod.position.set(s * 0.24, 1.0, -0.56);
    steering.add(fPod);
  }

  // Rear Number Plate
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.014), plateMat);
  rearPlate.position.set(0, 0.82, 0.97);
  rearPlate.rotation.x = 0.35;
  if (!isGhost) {
    bodyLean.add(rearPlate);
  }

  // Touring Aluminum Pannier Racks
  const pannierGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.27, 0.42), pannierMat);
    box.position.set(side * 0.28, 0.75, 0.64);
    box.castShadow = !isGhost;
    pannierGroup.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.43), frameMat);
    lid.position.set(side * 0.28, 0.89, 0.64);
    pannierGroup.add(lid);
  }
  pannierGroup.visible = Boolean(initialLivery.panniers) && !isGhost;
  bodyLean.add(pannierGroup);

  // Exhaust Style Groups
  const exhaustStock = new THREE.Group();
  exhaustStock.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.4, 0.05),
          new THREE.Vector3(0.24, 0.4, 0.5),
          new THREE.Vector3(0.24, 0.46, 0.89),
        ]),
        8,
        0.044,
        10,
        false
      ),
      chromeMat
    )
  );
  bodyLean.add(exhaustStock);

  const exhaustRally = new THREE.Group();
  exhaustRally.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.42, 0.05),
          new THREE.Vector3(0.25, 0.46, 0.42),
          new THREE.Vector3(0.27, 0.74, 0.88),
        ]),
        8,
        0.048,
        10,
        false
      ),
      chromeMat
    )
  );
  const rallyCan = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.36, 12), frameMat);
  rallyCan.rotation.x = Math.PI / 2 - 0.24;
  rallyCan.position.set(0.27, 0.72, 0.74);
  exhaustRally.add(rallyCan);
  bodyLean.add(exhaustRally);

  const exhaustDual = new THREE.Group();
  for (const side of [-1, 1]) {
    exhaustDual.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.18, 0.42, 0.05),
            new THREE.Vector3(side * 0.25, 0.45, 0.44),
            new THREE.Vector3(side * 0.25, 0.62, 0.89),
          ]),
          8,
          0.04,
          10,
          false
        ),
        chromeMat
      )
    );
  }
  bodyLean.add(exhaustDual);

  const setExhaustVis = (style: BikeLivery['exhaustStyle']) => {
    const eff = style ?? 'rally';
    exhaustStock.visible = eff === 'stock';
    exhaustRally.visible = eff === 'rally';
    exhaustDual.visible = eff === 'dual';
  };
  setExhaustVis(initialLivery.exhaustStyle);

  const flameGeo = new THREE.ConeGeometry(0.1, 0.85, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nitroFlame = new THREE.Mesh(flameGeo, flameMat);
  nitroFlame.position.set(0.27, 0.73, 1.32);
  nitroFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(nitroFlame);

  // Inner blue-white plasma cone for Twin-Stage Turbo Overboost
  const turboGeo = new THREE.ConeGeometry(0.11, 1.25, 12);
  turboGeo.rotateX(Math.PI / 2);
  const turboMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const turboFlame = new THREE.Mesh(turboGeo, turboMat);
  turboFlame.position.set(0.27, 0.73, 1.55);
  turboFlame.scale.set(0.01, 0.01, 0.01);
  bodyLean.add(turboFlame);

  // ===== ARTICULATED REALISTIC MOTORCYCLE RIDER =====
  const riderTorso = new THREE.Group();
  riderTorso.position.set(0, 0.88, 0.22);
  bodyLean.add(riderTorso);

  // Pelvis seated cleanly into saddle
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), seatMat);
  pelvis.scale.set(1.12, 0.78, 1.0);
  pelvis.position.set(0, 0.04, 0.05);
  riderTorso.add(pelvis);

  // Forward-hunched armored torso & chest/shoulders
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.34, 8, 14), jacketMat);
  chest.position.set(0, 0.34, -0.14);
  chest.rotation.x = 0.64;
  chest.scale.set(1.16, 1.0, 0.84);
  chest.castShadow = !isGhost;
  riderTorso.add(chest);

  // Aerodynamic speed hump / hydration rally pack
  const hump = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 6, 10), accentMat);
  hump.position.set(0, 0.43, -0.01);
  hump.rotation.x = 0.68;
  hump.scale.set(1.15, 1.0, 0.62);
  riderTorso.add(hump);

  // Seamless curved anatomical TubeGeometry limbs (zero gaps at shoulders, elbows, knees, or ankles!)
  for (const side of [-1, 1]) {
    // Armored shoulder puck
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), jacketMat);
    shoulder.position.set(side * 0.21, 0.48, -0.24);
    riderTorso.add(shoulder);
    const puck = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), carbonMat);
    puck.position.set(side * 0.25, 0.49, -0.24);
    riderTorso.add(puck);

    // Continuous curved sleeve from shoulder -> bent elbow -> handlebar wrist
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.21, 0.47, -0.25),
      new THREE.Vector3(side * 0.3, 0.29, -0.37),
      new THREE.Vector3(side * 0.33, 0.14, -0.54),
      new THREE.Vector3(side * 0.33, 0.06, -0.635),
    ]);
    const armMesh = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 14, 0.056, 10, false),
      jacketMat
    );
    armMesh.castShadow = !isGhost;
    riderTorso.add(armMesh);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), carbonMat);
    elbowCap.position.set(side * 0.31, 0.27, -0.38);
    riderTorso.add(elbowCap);

    // Carbon-knuckle riding glove wrapped directly on handlebar grip
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.055, 6, 10), gloveMat);
    glove.rotation.z = Math.PI / 2;
    glove.position.set(side * 0.33, 0.055, -0.64);
    riderTorso.add(glove);
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.02, 0.032), carbonMat);
    knuckle.position.set(side * 0.33, 0.085, -0.64);
    riderTorso.add(knuckle);

    // Continuous sculpted leg from hip -> tank-hugging knee -> boot ankle
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.15, 0.02, 0.03),
      new THREE.Vector3(side * 0.215, -0.05, -0.24),
      new THREE.Vector3(side * 0.205, -0.24, -0.21),
      new THREE.Vector3(side * 0.195, -0.38, -0.18),
    ]);
    const legMesh = new THREE.Mesh(
      new THREE.TubeGeometry(legCurve, 16, 0.072, 10, false),
      seatMat
    );
    legMesh.castShadow = !isGhost;
    riderTorso.add(legMesh);

    // Racing knee slider puck
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), accentMat);
    kneePad.scale.set(0.8, 1.0, 1.25);
    kneePad.position.set(side * 0.255, -0.055, -0.25);
    riderTorso.add(kneePad);

    // Sculpted rounded touring/racing boot resting on footpeg
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.16, 6, 10), bootMat);
    boot.rotation.x = Math.PI / 2 - 0.1;
    boot.position.set(side * 0.195, -0.4, -0.22);
    riderTorso.add(boot);
  }

  // Spine protector ridge along hunched back
  const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 6, 10), carbonMat);
  spine.position.set(0, 0.36, -0.02);
  spine.rotation.x = 0.66;
  spine.scale.set(1.2, 1.0, 0.45);
  riderTorso.add(spine);

  // Neck collar + authentic Nepali Dhaka / Khata neck scarf
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.1, 12), skinMat);
  neck.position.set(0, 0.56, -0.34);
  neck.rotation.x = 0.25;
  riderTorso.add(neck);

  const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.038, 10, 20), scarfMat);
  scarfCollar.rotation.x = Math.PI / 2 + 0.22;
  scarfCollar.position.set(0, 0.54, -0.32);
  riderTorso.add(scarfCollar);

  // Flowing scarf tail fluttering behind shoulder
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.02), scarfMat);
  scarfTail.position.set(0.08, 0.49, -0.18);
  scarfTail.rotation.set(0.85, 0.1, -0.18);
  riderTorso.add(scarfTail);

  // Realistic Contoured Nepali Rider Head & Switchable Helmet (Full / ADV / Open)
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.69, -0.39);
  helmetGroup.rotation.x = 0.14;
  riderTorso.add(helmetGroup);

  // Inner sculpted human head with painted Nepali face texture facing forward (-Z)
  const faceHead = new THREE.Mesh(new THREE.SphereGeometry(0.132, 22, 18), faceMat);
  faceHead.scale.set(0.88, 1.0, 0.96);
  faceHead.rotation.y = Math.PI / 2; // Align texture front center toward -Z
  faceHead.position.set(0, -0.012, -0.02);
  helmetGroup.add(faceHead);

  // Outer helmet shell
  const shellFull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 18), helmetMat);
  shellFull.scale.set(0.92, 1.0, 1.18);
  shellFull.castShadow = !isGhost;
  helmetGroup.add(shellFull);

  // Open-face 3/4 shell (exposes rider's Nepali face clearly)
  const shellOpen = new THREE.Mesh(
    new THREE.SphereGeometry(0.158, 22, 16, -Math.PI * 0.18, Math.PI * 1.36, 0, Math.PI * 0.72),
    helmetMat
  );
  shellOpen.rotation.y = Math.PI;
  shellOpen.scale.set(0.94, 1.02, 1.12);
  shellOpen.castShadow = !isGhost;
  helmetGroup.add(shellOpen);

  const chinBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.13, 6, 10), helmetMat);
  chinBar.rotation.z = Math.PI / 2;
  chinBar.position.set(0, -0.074, -0.115);
  helmetGroup.add(chinBar);

  // Rear aerodynamic helmet spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.095), carbonMat);
  spoiler.position.set(0, 0.08, 0.165);
  spoiler.rotation.x = 0.32;
  helmetGroup.add(spoiler);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.153, 0.155, 0.115, 20, 1, true, Math.PI - 0.98, 1.96),
    visorMat
  );
  visor.position.set(0, 0.012, -0.022);
  helmetGroup.add(visor);

  // Adventure motocross brow peak (ADV style)
  const peak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.16), primaryMat);
  peak.position.set(0, 0.125, -0.13);
  peak.rotation.x = -0.18;
  helmetGroup.add(peak);

  const applyHelmetStyle = (style?: BikeLivery['helmetStyle']) => {
    const eff =
      style ?? (spec.style === 'adv' || spec.style === 'enduro' || spec.style === 'scrambler' ? 'adv' : 'full');
    const isOpen = eff === 'open';
    shellFull.visible = !isOpen;
    chinBar.visible = !isOpen;
    shellOpen.visible = isOpen;
    peak.visible = eff === 'adv';
    visor.visible = !isOpen || true;
    visor.scale.y = isOpen ? 0.58 : 1.0;
    visor.position.y = isOpen ? 0.055 : 0.012;
  };
  applyHelmetStyle(initialLivery.helmetStyle);

  const applyLivery = (livery: BikeLivery) => {
    if (isGhost) return;
    const preset = RIDER_PRESET_BY_ID[livery.riderPreset ?? 'pokhara-boy'];

    const nextTex = createLiveryTexture(livery);
    primaryMat.map = nextTex;
    primaryMat.roughness = livery.finish === 'gloss' ? 0.16 : 0.44;
    primaryMat.metalness = livery.finish === 'gloss' ? 0.42 : 0.2;
    primaryMat.clearcoat = livery.finish === 'gloss' ? 0.96 : 0.2;
    primaryMat.clearcoatRoughness = livery.finish === 'gloss' ? 0.08 : 0.42;
    primaryMat.needsUpdate = true;
    currentLiveryTex.dispose();
    currentLiveryTex = nextTex;

    const nextPlate = createNumberPlateTexture(livery.numberPlate ?? '07', '#e8eaed', '#15181e');
    plateMat.map = nextPlate;
    plateMat.needsUpdate = true;
    currentPlateTex.dispose();
    currentPlateTex = nextPlate;

    const nextFace = createNepaliFaceTexture(preset.skinColor, preset.browColor, preset.hasStubble);
    faceMat.map = nextFace;
    faceMat.needsUpdate = true;
    currentFaceTex.dispose();
    currentFaceTex = nextFace;
    skinMat.color.set(preset.skinColor);

    const nextScarf = createDhakaScarfTexture(livery.scarfColor ?? preset.scarfColor);
    scarfMat.map = nextScarf;
    scarfMat.needsUpdate = true;
    currentScarfTex.dispose();
    currentScarfTex = nextScarf;

    accentMat.color.set(livery.accentColor);
    frameMat.color.set(livery.frameColor);
    rimMat.color.set(livery.rimColor);
    helmetMat.color.set(livery.helmetColor ?? livery.primaryColor);
    helmetMat.roughness = livery.finish === 'gloss' ? 0.18 : 0.36;
    jacketMat.color.set(livery.riderSuitColor ?? preset.suitColor);
    gloveMat.color.set(livery.gloveColor ?? preset.gloveColor);
    visorMat.color.setHex(VISOR_COLORS[livery.visorTint]);
    visorMat.transparent = livery.visorTint === 'clear';
    visorMat.opacity = livery.visorTint === 'clear' ? 0.42 : 1;
    visorMat.needsUpdate = true;

    applyHelmetStyle(livery.helmetStyle);
    pannierGroup.visible = Boolean(livery.panniers);
    setExhaustVis(livery.exhaustStyle);
  };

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
    updateDash,
    applyLivery,
  };
}
