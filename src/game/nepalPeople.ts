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
  skinColor: number;
  hatKind: 'dhaka' | 'sherpa' | 'shawl' | 'pagdi';
  hasBasket?: boolean;
  isDress?: boolean;
}

function createDhakaTopiTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 64, 32);
  const colors = ['#c9261e', '#f0b43b', '#1c7c54', '#f8fafc'];
  for (let x = 0; x < 64; x += 8) {
    ctx.fillStyle = colors[(x / 8) % colors.length];
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 4, 4);
    ctx.lineTo(x + 8, 16);
    ctx.lineTo(x + 4, 28);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function pickRegionalAttire(zone: NepalEcoZone, idx: number): AttirePalette {
  const skinOptions = [0xc68a5c, 0xb87b4e, 0xd49b6f, 0x9e6740];
  const skinColor = skinOptions[idx % skinOptions.length];

  if (zone === 'everest-alpine' || zone === 'mustang-arid') {
    // Sherpa / Mustang Chuba wrap robe + striped Pangden apron
    return idx % 2 === 0
      ? {
          topColor: 0x5c2222,
          bottomColor: 0x2b2524,
          accentColor: 0xd9a038,
          hatColor: 0x3b2820,
          skinColor,
          hatKind: 'sherpa',
          isDress: true,
        }
      : {
          topColor: 0x28435e,
          bottomColor: 0x1e252e,
          accentColor: 0xc9261e,
          hatColor: 0x702520,
          skinColor,
          hatKind: 'sherpa',
          hasBasket: idx % 4 === 1,
        };
  }

  if (zone === 'terai-jungle' || zone === 'lumbini-sacred') {
    // Tharu vibrant white/crimson lehenga & Mithila saffron sari / Dhoti Kurta
    return idx % 2 === 0
      ? {
          topColor: 0xe6e4dc,
          bottomColor: 0xf0ece3,
          accentColor: 0xc9261e,
          hatColor: 0xd97706,
          skinColor,
          hatKind: 'shawl',
          isDress: true,
        }
      : {
          topColor: 0xf2a922,
          bottomColor: 0xf0ede6,
          accentColor: 0x167855,
          hatColor: 0xf4f4f0,
          skinColor,
          hatKind: 'pagdi',
        };
  }

  if (zone === 'valley-heritage') {
    // Newari Haku Patasi (black sari with crimson border) & Daura Suruwal + Dhaka Topi
    return idx % 2 === 0
      ? {
          topColor: 0x1a1c22,
          bottomColor: 0x17181d,
          accentColor: 0xc9261e,
          hatColor: 0xb9221c,
          skinColor,
          hatKind: 'shawl',
          isDress: true,
        }
      : {
          topColor: 0xe8e4da,
          bottomColor: 0xd8d3c8,
          accentColor: 0x2a313d,
          hatColor: 0xc9261e,
          skinColor,
          hatKind: 'dhaka',
        };
  }

  // Mid-Hills / Pokhara / Ilam Tea Gardens: Gurung/Magar Gunyo Cholo, Patuka sash & Tea Doko basket
  return idx % 2 === 0
    ? {
        topColor: 0x9e1f2d,
        bottomColor: 0x21362a,
        accentColor: 0xf0b43b,
        hatColor: 0xc9261e,
        skinColor,
        hatKind: 'shawl',
        isDress: true,
        hasBasket: zone === 'tea-hills',
      }
    : {
        topColor: 0xded9cf,
        bottomColor: 0x3b4048,
        accentColor: 0xa62620,
        hatColor: 0xc9261e,
        skinColor,
        hatKind: 'dhaka',
        hasBasket: zone === 'tea-hills' || idx % 5 === 1,
      };
}

let sharedDhakaTex: THREE.CanvasTexture | null = null;

/** Builds an articulated Nepali villager / spectator dressed in authentic regional traditional attire. */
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

  const skinMat = track(new THREE.MeshStandardMaterial({ color: palette.skinColor, roughness: 0.72 }));
  const topMat = track(new THREE.MeshStandardMaterial({ color: palette.topColor, roughness: 0.85 }));
  const bottomMat = track(new THREE.MeshStandardMaterial({ color: palette.bottomColor, roughness: 0.88 }));
  const accentMat = track(new THREE.MeshStandardMaterial({ color: palette.accentColor, roughness: 0.82 }));
  const hairMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9 }));
  const shoeMat = track(new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.82 }));

  // Lower body (legs articulated at hip joint y=0.82)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.82, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.82, 0);
  const legGeo = track(new THREE.CylinderGeometry(0.085, 0.068, 0.72, 8));
  const shoeGeo = track(new THREE.BoxGeometry(0.14, 0.1, 0.24));
  for (const lGrp of [leftLeg, rightLeg]) {
    const legMesh = new THREE.Mesh(legGeo, bottomMat);
    legMesh.position.y = -0.36;
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.76, -0.04);
    lGrp.add(legMesh, shoe);
    root.add(lGrp);
  }

  // Optional draped sari / lehenga / chuba lower skirt
  if (palette.isDress) {
    const skirt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.34, 0.74, 12)), bottomMat);
    skirt.position.set(0, 0.54, 0);
    skirt.castShadow = true;
    const border = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.35, 0.12, 12)), accentMat);
    border.position.set(0, 0.22, 0);
    root.add(skirt, border);
  }

  // Torso (Daura Suruwal / Cholo / Chuba) + colorful Patuka waist sash / Pangden apron
  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.56, 0.24)), topMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;
  const sash = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.12, 0.26)), accentMat);
  sash.position.set(0, 0.9, 0);
  root.add(torso, sash);

  // Diagonal shawl (Majetro) for traditional women's dress or Sherpa wrap
  if (palette.hatKind === 'shawl' || palette.isDress) {
    const shawl = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.14, 0.3)), accentMat);
    shawl.position.set(0, 1.32, 0);
    shawl.rotation.z = 0.28;
    root.add(shawl);
  }

  // Articulated arms at shoulder height y=1.34
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 1.34, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.34, 0);
  const armGeo = track(new THREE.CylinderGeometry(0.062, 0.055, 0.54, 8));
  const handGeo = track(new THREE.SphereGeometry(0.06, 8, 6));
  for (const aGrp of [leftArm, rightArm]) {
    const arm = new THREE.Mesh(armGeo, topMat);
    arm.position.y = -0.25;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.54;
    aGrp.add(arm, hand);
    root.add(aGrp);
  }

  // Head + facial detail + authentic regional hat
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), skinMat);
  head.position.set(0, 1.59, 0);
  const hair = new THREE.Mesh(track(new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)), hairMat);
  hair.position.set(0, 1.62, 0.02);
  root.add(head, hair);

  if (palette.hatKind === 'dhaka') {
    const topiMat = track(new THREE.MeshStandardMaterial({ map: sharedDhakaTex, roughness: 0.85 }));
    const topi = new THREE.Mesh(track(new THREE.CylinderGeometry(0.175, 0.19, 0.15, 12)), topiMat);
    topi.position.set(0, 1.74, 0.01);
    topi.rotation.x = -0.08;
    root.add(topi);
  } else if (palette.hatKind === 'sherpa') {
    const capMat = track(new THREE.MeshStandardMaterial({ color: palette.hatColor, roughness: 0.92 }));
    const brim = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.048, 8, 14)), accentMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.set(0, 1.71, 0);
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.17, 10, 8)), capMat);
    dome.position.set(0, 1.74, 0);
    root.add(brim, dome);
  } else if (palette.hatKind === 'pagdi') {
    const turbMat = track(new THREE.MeshStandardMaterial({ color: palette.hatColor, roughness: 0.88 }));
    const turb = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.065, 8, 14)), turbMat);
    turb.rotation.x = Math.PI / 2;
    turb.position.set(0, 1.73, 0);
    root.add(turb);
  }

  // Woven Nepali Doko bamboo basket (iconic in tea hills & mountains)
  if (palette.hasBasket) {
    const dokoMat = track(new THREE.MeshStandardMaterial({ color: 0x9c7a47, roughness: 0.94 }));
    const doko = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.12, 0.56, 8)), dokoMat);
    doko.position.set(0, 1.24, 0.28);
    const leafTop = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.21, 8, 6)),
      track(new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.9 }))
    );
    leafTop.position.set(0, 1.54, 0.28);
    leafTop.scale.set(1, 0.5, 1);
    root.add(doko, leafTop);
  }

  root.scale.setScalar(1.06 + (idx % 3) * 0.05);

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
        p.basePos.y,
        p.basePos.z + p.walkDir.z * offset
      );
      p.root.rotation.y = Math.atan2(
        movingForward ? p.walkDir.x : -p.walkDir.x,
        movingForward ? p.walkDir.z : -p.walkDir.z
      );
      const swing = Math.sin(t * 4.2) * 0.48;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.72;
      p.rightArm.rotation.x = swing * 0.72;
    } else {
      // Cheering roadside spectators waving brightly at passing racers
      p.leftArm.rotation.x = -2.45 + Math.sin(t * 5.2) * 0.35;
      p.rightArm.rotation.x = -2.3 + Math.cos(t * 4.8) * 0.35;
      p.leftLeg.rotation.x = 0;
      p.rightLeg.rotation.x = 0;
      p.root.position.y = p.basePos.y + Math.abs(Math.sin(t * 4.0)) * 0.14;
    }
  }
}
