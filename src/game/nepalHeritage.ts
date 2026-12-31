import * as THREE from 'three';
import type { TerrainBiome } from '../data/nepalCities';

export type NepalEcoZone =
  | 'valley-heritage'
  | 'terai-jungle'
  | 'lumbini-sacred'
  | 'tea-hills'
  | 'mid-hills'
  | 'mustang-arid'
  | 'everest-alpine';

export interface NepalRegionProfile {
  zone: NepalEcoZone;
  regionTitle: string;
  heritageLabel: string;
  floraLabel: string;
  faunaLabel: string;
  primaryLandmarks: Array<
    'boudha' | 'pagoda' | 'mayadevi' | 'machan' | 'monastery' | 'teagarden' | 'maniwall'
  >;
  wildlifeSpecies: Array<
    'rhino' | 'elephant' | 'tiger' | 'deer' | 'redpanda' | 'monal' | 'yak' | 'snowleopard' | 'bluesheep'
  >;
}

export interface AnimatedAnimal {
  root: THREE.Group;
  species: NepalRegionProfile['wildlifeSpecies'][number];
  head?: THREE.Object3D;
  tail?: THREE.Object3D;
  trunk?: THREE.Object3D;
  ears?: THREE.Object3D[];
  wings?: THREE.Object3D[];
  legs?: THREE.Object3D[];
  basePos: THREE.Vector3;
  phase: number;
  orbitRadius?: number;
  isFlying?: boolean;
}

export function resolveNepalRegion(
  originId: string,
  destId: string,
  biome: TerrainBiome
): NepalRegionProfile {
  const ids = [originId, destId];
  const has = (...list: string[]) => list.some((c) => ids.includes(c));

  if (has('lumbini', 'janakpur')) {
    return {
      zone: 'lumbini-sacred',
      regionTitle: 'Lumbini & Mithila Plains',
      heritageLabel: has('lumbini') ? 'Maya Devi & Ashoka Pillar' : 'Janaki Heritage Pavilion',
      floraLabel: 'Sal Forest · Palms · Lotus Ponds',
      faunaLabel: 'Spotted Deer · Sarus & Elephant',
      primaryLandmarks: ['mayadevi', 'boudha', 'machan'],
      wildlifeSpecies: ['deer', 'elephant', 'rhino'],
    };
  }
  if (has('chitwan', 'butwal', 'biratnagar', 'birgunj', 'dhangadhi')) {
    return {
      zone: 'terai-jungle',
      regionTitle: 'Terai Subtropical Jungle',
      heritageLabel: 'Tharu Machan & Jungle Lodge',
      floraLabel: 'Sal Trees · Palms · Elephant Grass',
      faunaLabel: 'One-Horned Rhino · Elephant · Tiger',
      primaryLandmarks: ['machan', 'boudha', 'mayadevi'],
      wildlifeSpecies: ['rhino', 'elephant', 'tiger', 'deer'],
    };
  }
  if (has('ilam', 'dhankuta')) {
    return {
      zone: 'tea-hills',
      regionTitle: 'Eastern Tea Gardens',
      heritageLabel: 'Ilam Terraced Tea Estate',
      floraLabel: 'Tea Hedges · Rhododendron · Bamboo',
      faunaLabel: 'Red Panda · Monal · Deer',
      primaryLandmarks: ['teagarden', 'pagoda', 'boudha'],
      wildlifeSpecies: ['redpanda', 'monal', 'deer'],
    };
  }
  if (has('jomsom', 'manang')) {
    return {
      zone: 'mustang-arid',
      regionTitle: 'Trans-Himalayan Mustang Gorge',
      heritageLabel: 'Lo Manthang Monastery & Mani Walls',
      floraLabel: 'Silver Birch · Alpine Juniper · Scree',
      faunaLabel: 'Snow Leopard · Blue Sheep · Yak',
      primaryLandmarks: ['monastery', 'maniwall', 'boudha'],
      wildlifeSpecies: ['snowleopard', 'bluesheep', 'yak', 'monal'],
    };
  }
  if (has('lukla', 'namche', 'jumla', 'salleri') || biome === 'himalaya') {
    return {
      zone: 'everest-alpine',
      regionTitle: 'Khumbu High Himalaya',
      heritageLabel: 'Khumbu Stupa & Mani Prayer Wall',
      floraLabel: 'Snow Deodar · Birch · Alpine Shrub',
      faunaLabel: 'Shaggy Yak · Snow Leopard · Danphe',
      primaryLandmarks: ['maniwall', 'boudha', 'monastery'],
      wildlifeSpecies: ['yak', 'monal', 'snowleopard', 'bluesheep'],
    };
  }
  if (has('kathmandu', 'lalitpur', 'bhaktapur', 'dhulikhel', 'nagarkot')) {
    return {
      zone: 'valley-heritage',
      regionTitle: 'Kathmandu Heritage Valley',
      heritageLabel: 'Boudha Stupa & Nyatapola Pagoda',
      floraLabel: 'Rhododendron · Deodar · Bamboo',
      faunaLabel: 'Spotted Deer · Monal · Red Panda',
      primaryLandmarks: ['boudha', 'pagoda', 'teagarden'],
      wildlifeSpecies: ['deer', 'monal', 'redpanda'],
    };
  }
  return {
    zone: 'mid-hills',
    regionTitle: 'Annapurna & Mid-Hills',
    heritageLabel: 'Tal Barahi Pagoda & Stupa',
    floraLabel: 'Rhododendron · Oaks · Bamboo',
    faunaLabel: 'Red Panda · Monal · Spotted Deer',
    primaryLandmarks: ['pagoda', 'boudha', 'teagarden'],
    wildlifeSpecies: ['redpanda', 'monal', 'deer'],
  };
}

// ---------- Procedural Heritage & Fur Canvas Textures ----------

function createBuddhaEyesTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7b53c';
  ctx.fillRect(0, 0, 256, 160);
  // Subtle gilded panel frame
  ctx.strokeStyle = '#9a6812';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 152);
  // Two iconic Swayambhu/Boudha wisdom eyes
  for (const cx of [74, 182]) {
    ctx.fillStyle = '#f8f6f0';
    ctx.beginPath();
    ctx.moveTo(cx - 42, 68);
    ctx.quadraticCurveTo(cx, 30, cx + 42, 68);
    ctx.quadraticCurveTo(cx, 96, cx - 42, 68);
    ctx.fill();
    ctx.strokeStyle = '#182436';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Iris
    ctx.fillStyle = '#1e3557';
    ctx.beginPath();
    ctx.arc(cx, 66, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e131b';
    ctx.beginPath();
    ctx.arc(cx, 66, 7, 0, Math.PI * 2);
    ctx.fill();
    // Eyelash arch
    ctx.strokeStyle = '#182436';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 46, 52);
    ctx.quadraticCurveTo(cx, 18, cx + 46, 52);
    ctx.stroke();
  }
  // Third eye (urna)
  ctx.fillStyle = '#c4271e';
  ctx.beginPath();
  ctx.arc(128, 36, 9, 0, Math.PI * 2);
  ctx.fill();
  // Devanagari 'Ek' (Unity) nose symbol
  ctx.strokeStyle = '#182436';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 92, 11, 0, Math.PI * 1.45);
  ctx.quadraticCurveTo(138, 128, 122, 138);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSaffronDomeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle lime plaster mottling
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 12, 8);
  }
  // Iconic saffron marigold scalloped drapes pouring from top
  ctx.fillStyle = '#e09b22';
  for (let x = 0; x < 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 48, 0);
    ctx.quadraticCurveTo(x + 24, 98, x, 0);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createNewariBrickTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b3220';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 272; x += 32) {
      const shade = Math.floor((Math.random() - 0.5) * 28);
      ctx.fillStyle = `rgb(${142 + shade}, ${54 + shade * 0.4}, ${36 + shade * 0.3})`;
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTigerCoatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#c87224');
  grad.addColorStop(0.65, '#da8e38');
  grad.addColorStop(1, '#ede3d0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#1b1410';
  for (let x = 8; x < 248; x += 18) {
    const w = 5 + Math.random() * 5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w, 0);
    ctx.lineTo(x + w * 0.3 + (Math.random() - 0.5) * 8, 86 + Math.random() * 24);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowLeopardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfd1d4';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 60; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 116;
    const r = 6 + Math.random() * 8;
    ctx.strokeStyle = 'rgba(42,40,38,0.82)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 1.75);
    ctx.stroke();
    ctx.fillStyle = 'rgba(130,126,120,0.45)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeerSpotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#9e6234');
  grad.addColorStop(0.75, '#b67844');
  grad.addColorStop(1, '#e8dfd0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f2ece1';
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    ctx.arc(12 + Math.random() * 232, 16 + Math.random() * 68, 3.2 + Math.random() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRhinoSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#606366';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130,132,135,0.22)' : 'rgba(42,42,44,0.25)';
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distinct armored plate fold creases
  ctx.strokeStyle = 'rgba(28,30,32,0.55)';
  ctx.lineWidth = 4;
  for (const x of [76, 178]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + 12, 64, x - 6, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createYakFurCanvas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#231b16';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 520; i++) {
    const shade = 26 + Math.floor(Math.random() * 40);
    ctx.strokeStyle = `rgb(${shade + 8},${shade + 2},${shade - 3})`;
    ctx.lineWidth = 1.6;
    const x = Math.random() * 256;
    const y = Math.random() * 110;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y + 14 + Math.random() * 12);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Authentic Nepal Heritage Monuments ----------

export function createHeritageLandmark(
  kind: NepalRegionProfile['primaryLandmarks'][number],
  disposables: Array<{ dispose: () => void }>,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  if (kind === 'boudha') {
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x7b766c, roughness: 0.96 }));
    const plasterMat = track(new THREE.MeshStandardMaterial({ color: 0xefece4, roughness: 0.9 }));
    const domeTex = track(createSaffronDomeTexture());
    const domeMat = track(new THREE.MeshStandardMaterial({ map: domeTex, roughness: 0.88 }));
    const eyeTex = track(createBuddhaEyesTexture());
    const eyeMat = track(new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.36, metalness: 0.45 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.24, metalness: 0.9 }));
    const redMat = track(new THREE.MeshStandardMaterial({ color: 0x9b271e, roughness: 0.78 }));

    // 3 stepped mandala terraces
    const t1 = new THREE.Mesh(track(new THREE.BoxGeometry(11.5, 1.1, 11.5)), stoneMat);
    t1.position.y = 0.55;
    const t2 = new THREE.Mesh(track(new THREE.BoxGeometry(9.4, 1.0, 9.4)), plasterMat);
    t2.position.y = 1.6;
    const t3 = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 0.8, 7.6)), plasterMat);
    t3.position.y = 2.5;
    t1.receiveShadow = t2.receiveShadow = t3.receiveShadow = true;
    g.add(t1, t2, t3);

    // Massive Boudha dome with saffron marigold drapes
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(3.55, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      domeMat
    );
    dome.position.y = 2.75;
    dome.castShadow = true;
    g.add(dome);

    // Golden Harmika cube painted with iconic Buddha Eyes on all 4 sides
    const harmika = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 1.15, 1.9)), [
      eyeMat, eyeMat, goldMat, goldMat, eyeMat, eyeMat,
    ]);
    harmika.position.y = 6.55;
    harmika.castShadow = true;
    g.add(harmika);

    // 13-tier gilded enlightenment spire + parasol
    const spire = new THREE.Mesh(track(new THREE.ConeGeometry(0.75, 4.1, 16)), goldMat);
    spire.position.y = 9.1;
    const parasol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 0.25, 0.35, 16)), goldMat);
    parasol.position.y = 11.2;
    g.add(spire, parasol);

    // Diagonal strings of colorful Tibetan prayer flags radiating from spire to terrace corners
    const flagColors = [0x2f6cb0, 0xf2f2ec, 0xc42d24, 0x2d7f46, 0xe8b532];
    for (let c = 0; c < 4; c++) {
      const ang = (c * Math.PI) / 2 + Math.PI / 4;
      const sx = Math.cos(ang) * 5.2;
      const sz = Math.sin(ang) * 5.2;
      const rope = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 10.6, 0),
        new THREE.Vector3(sx * 0.55, 5.2, sz * 0.55),
        new THREE.Vector3(sx, 1.4, sz),
      ]);
      const rMesh = new THREE.Mesh(
        track(new THREE.TubeGeometry(rope, 10, 0.035, 4, false)),
        track(new THREE.MeshBasicMaterial({ color: 0x2d2925 }))
      );
      g.add(rMesh);
      for (let f = 1; f <= 5; f++) {
        const pt = rope.getPointAt(f / 6);
        const fMat = track(
          new THREE.MeshStandardMaterial({
            color: flagColors[f % flagColors.length],
            side: THREE.DoubleSide,
            roughness: 0.85,
          })
        );
        const flag = new THREE.Mesh(track(new THREE.PlaneGeometry(0.55, 0.42)), fMat);
        flag.position.set(pt.x, pt.y - 0.18, pt.z);
        flag.rotation.y = ang + Math.PI / 2;
        g.add(flag);
      }
    }

    // Perimeter red prayer wheel band accent
    const band = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 0.35, 9.6)), redMat);
    band.position.y = 1.95;
    g.add(band);
  } else if (kind === 'pagoda') {
    const brickTex = track(createNewariBrickTexture());
    const brickMat = track(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.92 }));
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x6f6c64, roughness: 0.95 }));
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 }));
    const tileMat = track(new THREE.MeshStandardMaterial({ color: 0x5c2f22, roughness: 0.78 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a438, roughness: 0.25, metalness: 0.9 }));

    // Stepped Nyatapola stone base plinths
    for (let i = 0; i < 3; i++) {
      const sz = 9.4 - i * 1.4;
      const p = new THREE.Mesh(track(new THREE.BoxGeometry(sz, 0.85, sz)), stoneMat);
      p.position.y = 0.42 + i * 0.85;
      p.receiveShadow = true;
      g.add(p);
    }

    // 3 classic tiered Newari pagoda roofs with dark carved struts
    let curY = 2.55;
    for (let t = 0; t < 3; t++) {
      const wallSz = 5.4 - t * 1.25;
      const wallH = 2.35 - t * 0.3;
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(wallSz, wallH, wallSz)), brickMat);
      wall.position.y = curY + wallH / 2;
      wall.castShadow = true;
      g.add(wall);

      // Carved timber window frame bands
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(wallSz + 0.14, 0.42, wallSz + 0.14)), woodMat);
      trim.position.y = curY + wallH * 0.55;
      g.add(trim);

      // Sloped overhanging terracotta pagoda roof
      const roofGeo = track(new THREE.ConeGeometry(wallSz * 0.96, 1.55 - t * 0.18, 4));
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, t === 2 ? goldMat : tileMat);
      roof.position.y = curY + wallH + 0.58;
      roof.castShadow = true;
      g.add(roof);

      curY += wallH + 0.72;
    }

    // Golden Gajur pinnacle finial
    const finial = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.36, 1.85, 10)), goldMat);
    finial.position.y = curY + 1.05;
    g.add(finial);
  } else if (kind === 'mayadevi') {
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.85 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.24, metalness: 0.88 }));
    const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xc29d76, roughness: 0.92 }));
    const poolMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x2f747c,
        roughness: 0.12,
        metalness: 0.45,
        clearcoat: 0.9,
      })
    );

    // Serene Maya Devi white sanctuary pavilion
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 3.8, 7.6)), whiteMat);
    hall.position.set(0, 1.9, 0);
    hall.castShadow = true;
    const crown = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.4, 3.2)), whiteMat);
    crown.position.set(0, 4.4, 0);
    const dome = new THREE.Mesh(track(new THREE.ConeGeometry(1.15, 2.2, 12)), goldMat);
    dome.position.set(0, 6.0, 0);
    g.add(hall, crown, dome);

    // Iconic sandstone Ashoka Pillar
    const pBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 1.05, 0.65, 12)), sandMat);
    pBase.position.set(-7.6, 0.32, 1.2);
    const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.56, 8.2, 16)), sandMat);
    pillar.position.set(-7.6, 4.4, 1.2);
    pillar.castShadow = true;
    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.42, 0.55, 16)), goldMat);
    cap.position.set(-7.6, 8.65, 1.2);
    g.add(pBase, pillar, cap);

    // Sacred Puskarini reflection pond beside sanctuary
    const curb = new THREE.Mesh(track(new THREE.BoxGeometry(8.5, 0.32, 5.2)), sandMat);
    curb.position.set(0, 0.16, 7.0);
    const water = new THREE.Mesh(track(new THREE.PlaneGeometry(7.7, 4.4)), poolMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.34, 7.0);
    g.add(curb, water);
  } else if (kind === 'machan') {
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.94 }));
    const thatchMat = track(new THREE.MeshStandardMaterial({ color: 0xb09658, roughness: 0.98 }));
    const mudMat = track(new THREE.MeshStandardMaterial({ color: 0xc2ab88, roughness: 0.96 }));
    const lanternMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff9f28, emissiveIntensity: 1.5 })
    );

    // Chitwan safari watchtower (Machan) on 4 tall timber stilts
    for (const sx of [-1.4, 1.4]) {
      for (const sz of [-1.4, 1.4]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 8)), woodMat);
        leg.position.set(sx, 3.1, sz);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.25, 3.8)), woodMat);
    deck.position.y = 5.4;
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.85, 0.14)), woodMat);
    rail.position.set(0, 5.95, 1.82);
    const roofGeo = track(new THREE.ConeGeometry(3.45, 2.2, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, thatchMat);
    roof.position.y = 8.4;
    roof.castShadow = true;
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 8, 8)), lanternMat);
    bulb.position.set(0, 7.1, 0);
    g.add(deck, rail, roof, bulb);

    // Adjacent Tharu mud-plaster cottage
    const hut = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 2.5, 4.2)), mudMat);
    hut.position.set(5.4, 1.25, 0);
    const hRoof = new THREE.Mesh(track(new THREE.ConeGeometry(4.2, 1.9, 4)), thatchMat);
    hRoof.rotation.y = Math.PI / 4;
    hRoof.scale.set(1.2, 1, 0.9);
    hRoof.position.set(5.4, 3.3, 0);
    g.add(hut, hRoof);
  } else if (kind === 'monastery') {
    const ochreMat = track(new THREE.MeshStandardMaterial({ color: 0x8f3326, roughness: 0.95 }));
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.92 }));
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.9 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xc99630, roughness: 0.3, metalness: 0.85 }));

    // Towering Mustang / Lo Manthang rammed-earth fortress gompa
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(10.2, 6.8, 7.4)), ochreMat);
    wall.position.y = 3.4;
    wall.castShadow = true;
    const coping = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.65, 7.7)), whiteMat);
    coping.position.y = 6.9;
    const band = new THREE.Mesh(track(new THREE.BoxGeometry(10.45, 0.45, 7.65)), woodMat);
    band.position.y = 6.35;
    g.add(wall, coping, band);

    for (const wx of [-3.2, -1.1, 1.1, 3.2]) {
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 1.15, 7.56)), woodMat);
      win.position.set(wx, 4.7, 0);
      g.add(win);
    }
    const finial = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.42, 1.6, 10)), goldMat);
    finial.position.set(0, 7.8, 0);
    g.add(finial);
  } else if (kind === 'teagarden') {
    const bushMat = track(new THREE.MeshStandardMaterial({ color: 0x2c6132, roughness: 0.88 }));
    const bambooMat = track(new THREE.MeshStandardMaterial({ color: 0x9fa15b, roughness: 0.78 }));
    const thatchMat = track(new THREE.MeshStandardMaterial({ color: 0x8e7c4c, roughness: 0.96 }));

    // Lush contoured Ilam tea-bush rows
    for (let r = 0; r < 5; r++) {
      const hedge = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.75, 10.5, 6, 10)),
        bushMat
      );
      hedge.rotation.z = Math.PI / 2;
      hedge.position.set(0, 0.55 + r * 0.42, -4.5 + r * 2.25);
      hedge.castShadow = true;
      g.add(hedge);
    }
    // Bamboo tea pavilion overlooking rows
    for (const sx of [-1.4, 1.4]) {
      for (const sz of [-1.4, 1.4]) {
        const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6)), bambooMat);
        post.position.set(sx + 6.5, 1.6, sz);
        g.add(post);
      }
    }
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(2.8, 1.4, 4)), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(6.5, 3.6, 0);
    g.add(roof);
  } else {
    // Khumbu / Manang Mani Prayer Wall with spinning brass prayer wheels
    const slateMat = track(new THREE.MeshStandardMaterial({ color: 0x6c6d70, roughness: 0.96, flatShading: true }));
    const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xc99630, roughness: 0.28, metalness: 0.88 }));
    const capMat = track(new THREE.MeshStandardMaterial({ color: 0xb8a27a, roughness: 0.9 }));

    const base = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 1.45, 1.6)), slateMat);
    base.position.y = 0.72;
    base.castShadow = true;
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(9.2, 0.24, 1.9)), capMat);
    cap.position.y = 1.54;
    g.add(base, cap);
    for (let i = -3; i <= 3; i++) {
      const wheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 12)), brassMat);
      wheel.position.set(i * 1.05, 1.05, 0.88);
      g.add(wheel);
    }
  }

  g.scale.setScalar(scale);
  return g;
}

// ---------- Authentic Regional Vegetation Builders ----------

export function createRegionalPalm(disposables: Array<{ dispose: () => void }>, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2e642c,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  disposables.push(trunkMat, leafMat);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 3.2, 0.15),
    new THREE.Vector3(0.8, 6.4, 0.05),
    new THREE.Vector3(0.6, 8.8, -0.2),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 12, 0.22, 8, false);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  disposables.push(trunkGeo);
  g.add(trunk);

  const top = curve.getPoint(1);
  const frondGeo = new THREE.PlaneGeometry(0.95, 3.8, 1, 5);
  const fp = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const fy = fp.getY(i) + 1.9; // 0..3.8
    fp.setZ(i, -Math.pow(fy / 3.8, 2) * 1.15);
    fp.setY(i, fy);
  }
  frondGeo.computeVertexNormals();
  disposables.push(frondGeo);

  for (let i = 0; i < 8; i++) {
    const f = new THREE.Mesh(frondGeo, leafMat);
    f.position.copy(top);
    f.rotation.y = (i / 8) * Math.PI * 2;
    f.rotation.x = 1.05 + (i % 2) * 0.28;
    g.add(f);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createRhododendronTree(disposables: Array<{ dispose: () => void }>, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3f2d21, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x264b2e, roughness: 0.88 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xc22234, roughness: 0.82 });
  disposables.push(barkMat, leafMat, bloomMat);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.6, 7);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.position.y = 1.8;
  trunk.castShadow = true;
  disposables.push(trunkGeo);
  g.add(trunk);

  const puffGeo = new THREE.IcosahedronGeometry(1.55, 1);
  const flowerGeo = new THREE.SphereGeometry(0.55, 8, 8);
  disposables.push(puffGeo, flowerGeo);

  const offsets = [
    [0, 4.1, 0],
    [-1.2, 3.6, 0.6],
    [1.15, 3.8, -0.5],
    [0.2, 4.8, 0.85],
  ];
  offsets.forEach(([ox, oy, oz], idx) => {
    const leaf = new THREE.Mesh(puffGeo, leafMat);
    leaf.position.set(ox, oy, oz);
    leaf.scale.setScalar(0.85 + idx * 0.08);
    g.add(leaf);
    // Vivid Nepali Lali Gurans crimson blossom clusters crowning the tree
    for (let b = 0; b < 3; b++) {
      const fl = new THREE.Mesh(flowerGeo, bloomMat);
      fl.position.set(
        ox + (Math.random() - 0.5) * 1.6,
        oy + 0.65 + Math.random() * 0.6,
        oz + (Math.random() - 0.5) * 1.6
      );
      g.add(fl);
    }
  });
  g.scale.setScalar(scale);
  return g;
}

// ---------- Articulated Realistic Native Nepal Wildlife ----------

export function createNepalAnimal(
  species: NepalRegionProfile['wildlifeSpecies'][number],
  disposables: Array<{ dispose: () => void }>
): AnimatedAnimal {
  const root = new THREE.Group();
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const legs: THREE.Object3D[] = [];
  let head: THREE.Object3D | undefined;
  let tail: THREE.Object3D | undefined;
  let trunk: THREE.Object3D | undefined;
  const ears: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];

  if (species === 'rhino') {
    const skinTex = track(createRhinoSkinTexture());
    const skinMat = track(new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.92 }));
    const hornMat = track(new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.55 }));
    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.86, 1.85, 8, 14)), skinMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 1.48, 0);
    body.castShadow = true;
    root.add(body);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 1.42, -1.35);
    const skull = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.72, 1.05)), skinMat);
    skull.position.set(0, -0.05, -0.45);
    skull.rotation.x = 0.28;
    const horn = new THREE.Mesh(track(new THREE.ConeGeometry(0.14, 0.56, 8)), hornMat);
    horn.position.set(0, 0.34, -0.82);
    horn.rotation.x = -0.35;
    hGrp.add(skull, horn);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.11, 0.28, 6)), skinMat);
      ear.position.set(s * 0.34, 0.38, -0.1);
      hGrp.add(ear);
    }
    head = hGrp;
    root.add(hGrp);

    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.88, 0.88]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 1.12, 10)), skinMat);
        leg.position.set(sx, 0.56, sz);
        leg.castShadow = true;
        legs.push(leg);
        root.add(leg);
      }
    }
    root.scale.setScalar(1.05);
  } else if (species === 'elephant') {
    const skinMat = track(new THREE.MeshStandardMaterial({ color: 0x5c5b59, roughness: 0.96 }));
    const ivoryMat = track(new THREE.MeshStandardMaterial({ color: 0xf2ecd9, roughness: 0.38 }));

    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(1.18, 2.1, 10, 16)), skinMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 2.38, 0);
    body.castShadow = true;
    root.add(body);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 2.55, -1.6);
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.88, 14, 12)), skinMat);
    dome.position.set(0, 0.2, -0.18);
    hGrp.add(dome);

    // Flapping Asian elephant ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.18, 0.82)), skinMat);
      ear.position.set(s * 0.88, 0.1, 0.05);
      ear.rotation.y = s * 0.25;
      ears.push(ear);
      hGrp.add(ear);

      const tuskCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.36, -0.22, -0.68),
        new THREE.Vector3(s * 0.44, -0.45, -1.25),
        new THREE.Vector3(s * 0.38, -0.2, -1.78),
      ]);
      const tusk = new THREE.Mesh(track(new THREE.TubeGeometry(tuskCurve, 8, 0.085, 8, false)), ivoryMat);
      hGrp.add(tusk);
    }

    // Swinging muscular trunk
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.1, -0.82),
      new THREE.Vector3(0, -1.0, -1.06),
      new THREE.Vector3(0, -1.85, -0.92),
    ]);
    const tMesh = new THREE.Mesh(track(new THREE.TubeGeometry(tCurve, 10, 0.19, 8, false)), skinMat);
    trunk = tMesh;
    hGrp.add(tMesh);

    head = hGrp;
    root.add(hGrp);

    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-1.05, 1.05]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.35, 1.9, 10)), skinMat);
        leg.position.set(sx, 0.95, sz);
        leg.castShadow = true;
        legs.push(leg);
        root.add(leg);
      }
    }
  } else if (species === 'tiger' || species === 'snowleopard') {
    const isTiger = species === 'tiger';
    const coatTex = track(isTiger ? createTigerCoatTexture() : createSnowLeopardTexture());
    const coatMat = track(new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.88 }));

    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.34, 1.18, 8, 12)), coatMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.78, 0);
    body.castShadow = true;
    root.add(body);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 0.86, -0.82);
    const skull = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.36, 0.48)), coatMat);
    skull.position.z = -0.18;
    hGrp.add(skull);
    head = hGrp;
    root.add(hGrp);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.78, 0.65),
      new THREE.Vector3(0, 0.62, 1.25),
      new THREE.Vector3(0, 0.88, isTiger ? 1.65 : 1.85),
    ]);
    const tMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(tailCurve, 8, isTiger ? 0.065 : 0.085, 6, false)),
      coatMat
    );
    tail = tMesh;
    root.add(tMesh);

    for (const sx of [-0.22, 0.22]) {
      for (const sz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.08, 0.48, 6, 8)), coatMat);
        leg.position.set(sx, 0.34, sz);
        legs.push(leg);
        root.add(leg);
      }
    }
    root.scale.setScalar(1.18);
  } else if (species === 'deer' || species === 'bluesheep') {
    const isDeer = species === 'deer';
    const coatMat = track(
      isDeer
        ? new THREE.MeshStandardMaterial({ map: track(createDeerSpotTexture()), roughness: 0.9 })
        : new THREE.MeshStandardMaterial({ color: 0x7a8086, roughness: 0.92 })
    );
    const antlerMat = track(new THREE.MeshStandardMaterial({ color: 0xd0c6b2, roughness: 0.6 }));

    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.32, 0.92, 8, 12)), coatMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.95, 0);
    body.castShadow = true;
    root.add(body);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 1.15, -0.58);
    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.16, 0.56, 8)), coatMat);
    neck.position.set(0, 0.22, -0.1);
    neck.rotation.x = -0.35;
    const skull = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.22, 0.42)), coatMat);
    skull.position.set(0, 0.5, -0.3);
    hGrp.add(neck, skull);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(
        track(
          isDeer
            ? new THREE.CylinderGeometry(0.02, 0.032, 0.58, 6)
            : new THREE.TorusGeometry(0.2, 0.045, 6, 10, Math.PI * 1.1)
        ),
        antlerMat
      );
      horn.position.set(s * (isDeer ? 0.14 : 0.18), 0.78, -0.2);
      horn.rotation.z = s * -0.45;
      hGrp.add(horn);
    }
    head = hGrp;
    root.add(hGrp);

    for (const sx of [-0.18, 0.18]) {
      for (const sz of [-0.38, 0.38]) {
        const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.038, 0.85, 8)), coatMat);
        leg.position.set(sx, 0.42, sz);
        legs.push(leg);
        root.add(leg);
      }
    }
  } else if (species === 'redpanda') {
    const russetMat = track(new THREE.MeshStandardMaterial({ color: 0xb64b21, roughness: 0.94 }));
    const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.95 }));
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf0e9dc, roughness: 0.9 }));

    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.24, 0.62, 6, 10)), russetMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.42, 0);
    const belly = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.18, 0.68)), darkMat);
    belly.position.set(0, 0.3, 0);
    root.add(body, belly);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 0.52, -0.42);
    const face = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 10, 8)), russetMat);
    const mask = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.16, 0.18)), whiteMat);
    mask.position.set(0, -0.02, -0.14);
    hGrp.add(face, mask);
    head = hGrp;
    root.add(hGrp);

    // Iconic fluffy ringed tail
    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, 0.42, 0.42);
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.14 - i * 0.01, 8, 8)),
        i % 2 === 0 ? russetMat : darkMat
      );
      seg.position.set(0, 0.02 * i, i * 0.17);
      tailGrp.add(seg);
    }
    tail = tailGrp;
    root.add(tailGrp);
    root.scale.setScalar(1.35);
  } else if (species === 'monal') {
    // Iridescent Himalayan Monal (Danphe) — soaring/gliding national bird of Nepal!
    const bodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f5c78,
        roughness: 0.24,
        metalness: 0.72,
        clearcoat: 1.0,
      })
    );
    const tailMat = track(new THREE.MeshStandardMaterial({ color: 0xd9681c, roughness: 0.35, metalness: 0.45 }));
    const wingMat = track(new THREE.MeshStandardMaterial({ color: 0x1a9c5a, roughness: 0.3, metalness: 0.65, side: THREE.DoubleSide }));

    const body = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.92, 8)), bodyMat);
    body.rotation.x = -Math.PI / 2;
    const fanTail = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.05, 0.56)), tailMat);
    fanTail.position.set(0, 0, 0.58);
    root.add(body, fanTail);

    for (const s of [-1, 1]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(s * 0.16, 0.06, -0.04);
      const wing = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.05, 0.44)), wingMat);
      wing.position.x = s * 0.56;
      wGrp.add(wing);
      wings.push(wGrp);
      root.add(wGrp);
    }
    return {
      root,
      species,
      wings,
      basePos: new THREE.Vector3(),
      phase: Math.random() * Math.PI * 2,
      orbitRadius: 22 + Math.random() * 14,
      isFlying: true,
    };
  } else {
    // Shaggy Himalayan Yak (scenic slope herd)
    const furTex = track(createYakFurCanvas());
    const furMat = track(new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.96 }));
    const hornMat = track(new THREE.MeshStandardMaterial({ color: 0xd0c6b2, roughness: 0.55 }));
    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.48, 1.05, 8, 12)), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.98, 0);
    body.castShadow = true;
    const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(0.98, 0.36, 1.38)), furMat);
    skirt.position.set(0, 0.68, 0);
    const hump = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 10, 8)), furMat);
    hump.position.set(0, 1.32, -0.3);
    root.add(body, skirt, hump);

    const hGrp = new THREE.Group();
    hGrp.position.set(0, 1.06, -0.84);
    const skull = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.35, 0.5)), furMat);
    hGrp.add(skull);
    for (const s of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.16, 0.16, 0),
        new THREE.Vector3(s * 0.36, 0.24, -0.04),
        new THREE.Vector3(s * 0.44, 0.44, -0.1),
      ]);
      hGrp.add(new THREE.Mesh(track(new THREE.TubeGeometry(hornCurve, 8, 0.036, 6, false)), hornMat));
    }
    head = hGrp;
    root.add(hGrp);

    for (const sx of [-0.26, 0.26]) {
      for (const sz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.085, 0.52, 6, 8)), furMat);
        leg.position.set(sx, 0.4, sz);
        legs.push(leg);
        root.add(leg);
      }
    }
  }

  return {
    root,
    species,
    head,
    tail,
    trunk,
    ears,
    legs,
    basePos: new THREE.Vector3(),
    phase: Math.random() * Math.PI * 2,
  };
}

export function animateNepalWildlife(animals: AnimatedAnimal[], timeSec: number) {
  for (const a of animals) {
    const t = timeSec + a.phase;
    if (a.isFlying && a.orbitRadius) {
      const ang = t * 0.32;
      a.root.position.set(
        a.basePos.x + Math.cos(ang) * a.orbitRadius,
        a.basePos.y + Math.sin(t * 1.1) * 2.2,
        a.basePos.z + Math.sin(ang) * a.orbitRadius
      );
      a.root.rotation.y = -ang;
      if (a.wings) {
        const flap = Math.sin(t * 9.5) * 0.42;
        a.wings[0].rotation.z = flap;
        a.wings[1].rotation.z = -flap;
      }
      continue;
    }

    if (a.head) {
      a.head.rotation.x = Math.sin(t * 1.15) * 0.09;
      a.head.rotation.y = Math.sin(t * 0.65) * 0.14;
    }
    if (a.tail) {
      a.tail.rotation.y = Math.sin(t * 2.4) * 0.24;
    }
    if (a.trunk) {
      a.trunk.rotation.x = Math.sin(t * 1.45) * 0.18;
    }
    if (a.ears) {
      a.ears.forEach((e, idx) => {
        e.rotation.y = (idx === 0 ? -1 : 1) * (0.25 + Math.sin(t * 2.8) * 0.18);
      });
    }
  }
}
