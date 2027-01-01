import * as THREE from 'three';
import type { NepalEcoZone } from './nepalHeritage';

export interface AnimatedVillager {
  root: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  basePos: THREE.Vector3;
  walkDir: THREE.Vector3;
  walkRange: number;
  speed: number;
  phase: number;
  behavior: 'walk' | 'cheer';
}

interface AttirePalette {
  topColor: number;
  bottomColor: number;
  accentColor: number;
  hatColor: number;
  skinHex: string;
  skinColor: number;
  hatKind: 'dhaka' | 'sherpa' | 'shawl' | 'pagdi' | 'modern';
  hasBasket?: boolean;
  isDress?: boolean;
  isFemale?: boolean;
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
let sharedDhakaTex: THREE.CanvasTexture | null = null;

function createDhakaTopiTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 128, 64);
  const colors = ['#c9261e', '#f0b43b', '#1c7c54', '#f8fafc'];
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = colors[(x / 16) % colors.length];
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 8, 8);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 8, 56);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Realistic canvas-painted human face map (eyes, irises, brows, nose shadow, lips, cheek warmth, optional bindi/tika) */
function getHumanFaceTexture(skinHex: string, isFemale: boolean): THREE.CanvasTexture {
  const key = `${skinHex}-${isFemale ? 'f' : 'm'}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Base warm natural skin tone
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle ambient face shading (forehead warmth, cheeks, jaw shadow)
  const cheekGrad = ctx.createRadialGradient(64, 66, 8, 64, 66, 54);
  cheekGrad.addColorStop(0, 'rgba(255, 224, 200, 0.16)');
  cheekGrad.addColorStop(0.7, 'rgba(110, 62, 34, 0.06)');
  cheekGrad.addColorStop(1, 'rgba(65, 36, 20, 0.22)');
  ctx.fillStyle = cheekGrad;
  ctx.fillRect(0, 0, 128, 128);

  // Face center lies around u=0.5 (x=64), v=0.5 (y=64) when rotated toward +Z/-Z
  // Eyebrows
  ctx.strokeStyle = '#1b1410';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 52);
  ctx.quadraticCurveTo(53, 48, 59, 51);
  ctx.moveTo(69, 51);
  ctx.quadraticCurveTo(75, 48, 82, 52);
  ctx.stroke();

  // Sclera & dark warm brown irises + specular catchlight
  for (const ex of [53, 75]) {
    ctx.fillStyle = '#f5f2ed';
    ctx.beginPath();
    ctx.ellipse(ex, 60, 5.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#23160f';
    ctx.beginPath();
    ctx.arc(ex, 60, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 0.9, 59.1, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional traditional Nepali red Tika on forehead
  if (isFemale) {
    ctx.fillStyle = '#c81e1e';
    ctx.beginPath();
    ctx.arc(64, 48, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose bridge & nostril shading
  ctx.strokeStyle = 'rgba(72, 40, 22, 0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.lineTo(63, 71);
  ctx.lineTo(66, 72);
  ctx.stroke();

  // Warm natural smile / lips
  ctx.fillStyle = isFemale ? '#a6443d' : '#8c4e3e';
  ctx.beginPath();
  ctx.moveTo(56, 81);
  ctx.quadraticCurveTo(64, 86, 72, 81);
  ctx.quadraticCurveTo(64, 79, 56, 81);
  ctx.fill();

  // Light subtle beard/mustache on some men
  if (!isFemale) {
    ctx.fillStyle = 'rgba(30, 22, 18, 0.25)';
    ctx.beginPath();
    ctx.ellipse(64, 77.5, 7.5, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTextureCache.set(key, tex);
  return tex;
}

function pickRegionalAttire(zone: NepalEcoZone, idx: number): AttirePalette {
  const skinOptions = [
    { hex: '#c89066', col: 0xc89066 },
    { hex: '#b87d52', col: 0xb87d52 },
    { hex: '#d4a076', col: 0xd4a076 },
    { hex: '#a46c44', col: 0xa46c44 },
  ];
  const sk = skinOptions[idx % skinOptions.length];

  if (zone === 'everest-alpine' || zone === 'mustang-arid') {
    return idx % 2 === 0
      ? {
          topColor: 0x5c2222,
          bottomColor: 0x2b2524,
          accentColor: 0xd9a038,
          hatColor: 0x3b2820,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: 'sherpa',
          isDress: true,
          isFemale: true,
        }
      : {
          topColor: 0x28435e,
          bottomColor: 0x1e252e,
          accentColor: 0xc9261e,
          hatColor: 0x702520,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: 'sherpa',
          hasBasket: idx % 4 === 1,
          isFemale: false,
        };
  }

  if (zone === 'terai-jungle' || zone === 'lumbini-sacred') {
    return idx % 2 === 0
      ? {
          topColor: 0xe6e4dc,
          bottomColor: 0xf0ece3,
          accentColor: 0xc9261e,
          hatColor: 0xd97706,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: 'shawl',
          isDress: true,
          isFemale: true,
        }
      : {
          topColor: 0xded9cf,
          bottomColor: 0x2e3640,
          accentColor: 0x167855,
          hatColor: 0xf4f4f0,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: idx % 4 === 1 ? 'pagdi' : 'modern',
          isFemale: false,
        };
  }

  if (zone === 'valley-heritage') {
    return idx % 2 === 0
      ? {
          topColor: 0x1a1c22,
          bottomColor: 0x17181d,
          accentColor: 0xc9261e,
          hatColor: 0xb9221c,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: 'shawl',
          isDress: true,
          isFemale: true,
        }
      : {
          topColor: idx % 4 === 1 ? 0x26384d : 0xe8e4da,
          bottomColor: 0x2c313a,
          accentColor: 0x8f241e,
          hatColor: 0xc9261e,
          skinHex: sk.hex,
          skinColor: sk.col,
          hatKind: idx % 4 === 1 ? 'modern' : 'dhaka',
          isFemale: false,
        };
  }

  return idx % 2 === 0
    ? {
        topColor: 0x9e1f2d,
        bottomColor: 0x21362a,
        accentColor: 0xf0b43b,
        hatColor: 0xc9261e,
        skinHex: sk.hex,
        skinColor: sk.col,
        hatKind: 'shawl',
        isDress: true,
        isFemale: true,
        hasBasket: zone === 'tea-hills',
      }
    : {
        topColor: 0xded9cf,
        bottomColor: 0x3b4048,
        accentColor: 0xa62620,
        hatColor: 0xc9261e,
        skinHex: sk.hex,
        skinColor: sk.col,
        hatKind: 'dhaka',
        isFemale: false,
        hasBasket: zone === 'tea-hills' || idx % 5 === 1,
      };
}

/** Builds a realistic, anatomically proportioned Nepali person with sculpted head, facial features & natural limbs. */
export function createNepalVillager(
  zone: NepalEcoZone,
  idx: number,
  disposables: Array<{ dispose: () => void }>,
  behavior: 'walk' | 'cheer'
): AnimatedVillager {
  const palette = pickRegionalAttire(zone, idx);
  if (!sharedDhakaTex) {
    sharedDhakaTex = createDhakaTopiTexture();
  }

  const root = new THREE.Group();
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const skinMat = track(new THREE.MeshStandardMaterial({ color: palette.skinColor, roughness: 0.68 }));
  const faceMat = track(
    new THREE.MeshStandardMaterial({
      map: getHumanFaceTexture(palette.skinHex, Boolean(palette.isFemale)),
      roughness: 0.65,
    })
  );
  const topMat = track(new THREE.MeshStandardMaterial({ color: palette.topColor, roughness: 0.84 }));
  const bottomMat = track(new THREE.MeshStandardMaterial({ color: palette.bottomColor, roughness: 0.88 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: palette.accentColor, roughness: 0.8 }));
  const hairMat = track(new THREE.MeshStandardMaterial({ color: 0x181310, roughness: 0.86 }));
  const shoeMat = track(new THREE.MeshStandardMaterial({ color: 0x221f1d, roughness: 0.78 }));

  // Sculpted pelvis/hips connector
  const pelvis = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.17, 0.16, 12)), bottomMat);
  pelvis.position.set(0, 0.84, 0);
  pelvis.scale.set(1.12, 1, 0.78);
  root.add(pelvis);

  // Anatomically tapered legs (thigh + knee + calf + sculpted foot/shoe)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.105, 0.82, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.105, 0.82, 0);
  const thighGeo = track(new THREE.CylinderGeometry(0.082, 0.068, 0.39, 10));
  const calfGeo = track(new THREE.CylinderGeometry(0.065, 0.052, 0.37, 10));
  const shoeGeo = track(new THREE.CapsuleGeometry(0.055, 0.11, 4, 8));
  shoeGeo.rotateX(Math.PI / 2);

  for (const lGrp of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(thighGeo, bottomMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    const calf = new THREE.Mesh(calfGeo, bottomMat);
    calf.position.y = -0.56;
    calf.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.76, 0.035);
    lGrp.add(thigh, calf, shoe);
    root.add(lGrp);
  }

  // Draped Sari / Haku Patasi / Gunyo Cholo / Sherpa Chuba skirt
  if (palette.isDress) {
    const skirt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.32, 0.74, 14)), bottomMat);
    skirt.position.set(0, 0.52, 0);
    skirt.castShadow = true;
    const border = new THREE.Mesh(track(new THREE.CylinderGeometry(0.305, 0.33, 0.11, 14)), accentMat);
    border.position.set(0, 0.2, 0);
    root.add(skirt, border);
  }

  // Sculpted anatomical torso (natural tapered waist-to-shoulders silhouette, NOT a flat box!)
  const torso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.16, 0.52, 12)), topMat);
  torso.position.set(0, 1.14, 0);
  torso.scale.set(1.12, 1, 0.72);
  torso.castShadow = true;
  root.add(torso);

  // Rounded shoulder yoke & collar
  const shoulders = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.095, 0.32, 6, 10)), topMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.set(0, 1.36, 0);
  shoulders.castShadow = true;
  root.add(shoulders);

  // Waist Patuka sash / jacket belt
  const sash = new THREE.Mesh(track(new THREE.CylinderGeometry(0.175, 0.178, 0.1, 12)), accentMat);
  sash.position.set(0, 0.92, 0);
  sash.scale.set(1.12, 1, 0.76);
  root.add(sash);

  // Draped diagonal Majetro shawl on traditional dress
  if (palette.hatKind === 'shawl' || palette.isDress) {
    const shawl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.21, 0.2, 0.14, 12)), accentMat);
    shawl.position.set(0, 1.24, 0);
    shawl.scale.set(1.14, 1, 0.76);
    shawl.rotation.z = 0.32;
    root.add(shawl);
  }

  // Sculpted neck
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.068, 0.14, 10)), skinMat);
  neck.position.set(0, 1.46, 0);
  root.add(neck);

  // Articulated anatomical arms (upper arm + elbow + forearm + hand)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.245, 1.36, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.245, 1.36, 0);
  const upperArmGeo = track(new THREE.CylinderGeometry(0.058, 0.05, 0.27, 9));
  const foreArmGeo = track(new THREE.CylinderGeometry(0.048, 0.039, 0.26, 9));
  const handGeo = track(new THREE.SphereGeometry(0.046, 8, 7));

  for (const aGrp of [leftArm, rightArm]) {
    const upper = new THREE.Mesh(upperArmGeo, topMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    const fore = new THREE.Mesh(foreArmGeo, palette.isFemale ? skinMat : topMat);
    fore.position.y = -0.39;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.54;
    hand.scale.set(0.85, 1.15, 0.72);
    aGrp.add(upper, fore, hand);
    root.add(aGrp);
  }

  // Realistic sculpted oval head with painted facial features facing +Z (direction of travel!)
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 16, 14)), faceMat);
  head.position.set(0, 1.62, 0);
  head.scale.set(0.92, 1.08, 0.96);
  // Rotate sphere so UV u=0.5 aligns cleanly with +Z front face!
  head.rotation.y = -Math.PI / 2;
  head.castShadow = true;
  root.add(head);

  // Subtle sculpted ears
  const earGeo = track(new THREE.SphereGeometry(0.028, 7, 6));
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * 0.135, 1.62, 0);
    ear.scale.set(0.55, 1.2, 0.85);
    root.add(ear);
  }

  // Natural hair cap (plus bun/braid for women)
  const hair = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hair.position.set(0, 1.645, -0.015);
  hair.scale.set(0.94, 1.06, 0.98);
  root.add(hair);

  if (palette.isFemale) {
    const bun = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), hairMat);
    bun.position.set(0, 1.59, -0.15);
    root.add(bun);
  }

  // Authentic Nepali headwear (Dhaka Topi, Sherpa hat, Pagdi)
  if (palette.hatKind === 'dhaka') {
    const topiMat = track(new THREE.MeshStandardMaterial({ map: sharedDhakaTex, roughness: 0.82 }));
    const topi = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.155, 0.13, 14)), topiMat);
    topi.position.set(0, 1.75, -0.01);
    topi.rotation.x = -0.1;
    root.add(topi);
  } else if (palette.hatKind === 'sherpa') {
    const capMat = track(new THREE.MeshStandardMaterial({ color: palette.hatColor, roughness: 0.9 }));
    const brim = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.038, 8, 14)), accentMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.set(0, 1.72, 0);
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 12, 8)), capMat);
    dome.position.set(0, 1.75, 0);
    root.add(brim, dome);
  } else if (palette.hatKind === 'pagdi') {
    const turbMat = track(new THREE.MeshStandardMaterial({ color: palette.hatColor, roughness: 0.86 }));
    const turb = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.052, 8, 14)), turbMat);
    turb.rotation.x = Math.PI / 2;
    turb.position.set(0, 1.74, 0);
    root.add(turb);
  }

  // Woven Nepali Doko bamboo basket on back
  if (palette.hasBasket) {
    const dokoMat = track(new THREE.MeshStandardMaterial({ color: 0x9c7a47, roughness: 0.94 }));
    const doko = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.11, 0.52, 10)), dokoMat);
    doko.position.set(0, 1.24, -0.25);
    const leafTop = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.19, 8, 6)),
      track(new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.9 }))
    );
    leafTop.position.set(0, 1.52, -0.25);
    leafTop.scale.set(1, 0.5, 1);
    root.add(doko, leafTop);
  }

  root.scale.setScalar(1.02 + (idx % 3) * 0.045);

  return {
    root,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    basePos: new THREE.Vector3(),
    walkDir: new THREE.Vector3(0, 0, 1),
    walkRange: 4 + (idx % 4) * 2.5,
    speed: 0.55 + (idx % 3) * 0.18,
    phase: (idx * 1.37) % (Math.PI * 2),
    behavior,
  };
}

export function animateNepalPeople(people: AnimatedVillager[], timeSec: number) {
  for (const p of people) {
    const t = timeSec + p.phase;
    if (p.behavior === 'walk') {
      const cycle = Math.sin(t * p.speed);
      const offset = cycle * p.walkRange;
      const movingForward = Math.cos(t * p.speed) >= 0;
      p.root.position.set(
        p.basePos.x + p.walkDir.x * offset,
        p.basePos.y + Math.abs(Math.sin(t * 4.2)) * 0.035,
        p.basePos.z + p.walkDir.z * offset
      );
      p.root.rotation.y = Math.atan2(
        movingForward ? p.walkDir.x : -p.walkDir.x,
        movingForward ? p.walkDir.z : -p.walkDir.z
      );
      const swing = Math.sin(t * 4.2) * 0.44;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.65;
      p.rightArm.rotation.x = swing * 0.65;
    } else {
      // Friendly roadside spectators waving warmly
      p.leftArm.rotation.x = -2.35 + Math.sin(t * 4.6) * 0.3;
      p.rightArm.rotation.x = -0.3 + Math.cos(t * 3.8) * 0.15;
      p.leftLeg.rotation.x = 0;
      p.rightLeg.rotation.x = 0;
      p.root.position.y = p.basePos.y + Math.abs(Math.sin(t * 3.4)) * 0.06;
    }
  }
}
