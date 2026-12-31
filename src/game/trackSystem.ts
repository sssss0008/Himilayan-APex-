import * as THREE from 'three';
import { CITY_BY_ID, type RaceStage, type RouteMetrics, type TerrainBiome } from '../data/nepalCities';
import {
  createBoostPadTexture,
  createFinishBannerTexture,
  createPrayerFlagTexture,
  createRoadTextures,
  createTerrainTexture,
  createWaterTexture,
} from './textures';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  s: number;
}

export interface TrackObstacle {
  id: number;
  s: number;
  lane: number;
  kind: 'rock' | 'barrel' | 'boost' | 'ramp';
  radius: number;
  mesh: THREE.Object3D;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  roadWidth: number;
  halfWidth: number;
  isClosed: boolean;
  samples: TrackSample[];
  sampleAt: (
    s: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
    outRight: THREE.Vector3
  ) => number;
  obstacles: TrackObstacle[];
  minimapPath: string;
  projectToMinimap: (worldX: number, worldZ: number) => { x: number; y: number };
  dispose: () => void;
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Realistic Himalayan whitewashed stupa / chorten with brass spire and base plinth. */
function createHimalayaStupa(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xe6e2d8,
    roughness: 0.92,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x76726a,
    roughness: 0.96,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29838,
    roughness: 0.3,
    metalness: 0.82,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x8f2e24,
    roughness: 0.8,
  });

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 6.8), stoneMat);
  foundation.position.y = 0.5;
  g.add(foundation);

  const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.1, 5.6), plasterMat);
  step1.position.y = 1.55;
  g.add(step1);

  const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.7, 4.4), plasterMat);
  step2.position.y = 2.45;
  g.add(step2);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.05, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    plasterMat
  );
  dome.position.y = 2.55;
  dome.castShadow = true;
  g.add(dome);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.1, 8, 22), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.75;
  g.add(collar);

  const harmika = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.18), brassMat);
  harmika.position.y = 4.95;
  g.add(harmika);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.35, 14), brassMat);
  spire.position.y = 6.45;
  g.add(spire);

  g.scale.setScalar(scale);
  return g;
}

/** Traditional Nepali hill house with red-ochre brick plaster, dark timber trim, and pitched slate roof. */
function createNepaliHillHouse(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb06647, roughness: 0.94 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.82, metalness: 0.18 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a261a, roughness: 0.88 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 4.2), wallMat);
  lower.position.y = 1.2;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.2, 4.0), baseMat);
  upper.position.y = 3.5;
  g.add(upper);

  // Dark carved window bands
  for (const x of [-1.5, 0, 1.5]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 4.18), woodMat);
    win.position.set(x, 3.5, 0);
    g.add(win);
  }

  // Pitched corrugated slate roof
  const roofGeo = new THREE.ConeGeometry(4.4, 2.0, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(1.15, 0.72, 0.88);
  roof.position.y = 5.3;
  g.add(roof);

  g.scale.setScalar(scale);
  return g;
}

/** Roadside Nepali chiyaghar (tea shop) with stone plinth, corrugated tin awning, wooden bench, lantern & painted sign. */
function createTeaShop(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc2b299, roughness: 0.94 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.72 });
  const tinMat = new THREE.MeshStandardMaterial({ color: 0x6f7782, roughness: 0.45, metalness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4d3422, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x69665f, roughness: 0.96 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff9b28,
    emissiveIntensity: 1.4,
    roughness: 0.4,
  });

  // Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.5, 4.8), stoneMat);
  plinth.position.y = 0.25;
  g.add(plinth);

  // Main plaster shack
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.7, 3.4), wallMat);
  body.position.set(0, 1.85, -0.45);
  body.castShadow = true;
  g.add(body);

  // Lower blue painted wainscot band
  const band = new THREE.Mesh(new THREE.BoxGeometry(6.26, 0.95, 3.46), trimMat);
  band.position.set(0, 0.95, -0.45);
  g.add(band);

  // Dark doorway & shuttered service window
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.14), woodMat);
  door.position.set(-1.35, 1.5, 1.24);
  g.add(door);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.58), woodMat);
  counter.position.set(1.05, 1.38, 1.38);
  g.add(counter);

  const windowRecess = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.95, 0.12), woodMat);
  windowRecess.position.set(1.05, 1.9, 1.24);
  g.add(windowRecess);

  // Sloped corrugated tin roof + front awning
  const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 5.4), tinMat);
  roof.position.set(0, 3.4, 0.35);
  roof.rotation.x = 0.16;
  roof.castShadow = true;
  g.add(roof);

  // Awning timber posts
  for (const x of [-2.8, 0.1, 2.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), woodMat);
    post.position.set(x, 1.78, 2.3);
    g.add(post);
  }

  // Painted tea shop signboard
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1f4f6e';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#e5be6b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#f8e6b4';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHIYA · TEA SHOP', 128, 36);
    ctx.fillStyle = '#cfdce6';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('DAL BHAT · MOMO', 128, 53);
  }
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.12), signMat);
  sign.position.set(0, 3.52, 2.75);
  g.add(sign);

  // Wooden roadside bench
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.48), woodMat);
  seat.position.set(1.2, 0.92, 2.02);
  g.add(seat);
  for (const x of [0.25, 2.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.4), woodMat);
    leg.position.set(x, 0.68, 2.02);
    g.add(leg);
  }

  // Warm hanging bulb
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), lanternMat);
  bulb.position.set(0.2, 2.86, 2.1);
  g.add(bulb);

  g.scale.setScalar(scale);
  return g;
}

/** Iconic Himalayan suspension cable bridge spanning beside a valley road. */
function createSuspensionBridge(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x525862, roughness: 0.45, metalness: 0.72 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5, metalness: 0.65 });

  // Twin steel pylons
  for (const x of [-24, 24]) {
    for (const z of [-2.4, 2.4]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 16, 0.75), steelMat);
      pylon.position.set(x, 8, z);
      g.add(pylon);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 5.5), steelMat);
    cross.position.set(x, 14.5, 0);
    g.add(cross);
  }

  // Wooden plank deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(48, 0.5, 3.6), deckMat);
  deck.position.y = 3.2;
  g.add(deck);

  // Draped main suspension cables
  for (const z of [-2.4, 2.4]) {
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-34, 2, z),
      new THREE.Vector3(-24, 14.8, z),
      new THREE.Vector3(0, 6.2, z),
      new THREE.Vector3(24, 14.8, z),
      new THREE.Vector3(34, 2, z),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 28, 0.14, 6, false), cableMat);
    g.add(cable);
  }
  return g;
}

/** Realistic displaced Himalayan rocky mountain massif ring with height+slope vertex colors (no smooth toy cones!). */
function createHimalayanMassifRing(
  biome: TerrainBiome,
  rand: () => number
): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  const segsR = 96;
  const segsH = 14;
  const innerR = 460;
  const outerR = 1120;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const baseRock = new THREE.Color(biome === 'himalaya' ? 0x4b525c : biome === 'terai' ? 0x626a5a : 0x49544b);
  const midCliff = new THREE.Color(biome === 'himalaya' ? 0x6f757d : 0x696d68);
  const snowCol = new THREE.Color(0xdce3ec);
  const mossCol = new THREE.Color(biome === 'terai' ? 0x4d5f3e : 0x3a4d3a);
  const cTmp = new THREE.Color();

  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;

  for (let ir = 0; ir <= segsH; ir++) {
    const t = ir / segsH; // 0 inner valley edge -> 1 outer high crest
    const radius = THREE.MathUtils.lerp(innerR, outerR, t);
    for (let ia = 0; ia <= segsR; ia++) {
      const a = (ia / segsR) * Math.PI * 2;
      const ridge1 = Math.sin(a * 6 + phaseA) * 0.5 + 0.5;
      const ridge2 = Math.cos(a * 13 + phaseB) * 0.5 + 0.5;
      const crag = Math.sin(a * 27 + t * 8) * 0.25 + Math.cos(a * 19 - t * 5) * 0.2;
      const maxH = biome === 'himalaya' ? 320 : biome === 'hills' ? 210 : 88;
      const profile = Math.sin(t * Math.PI * 0.88);
      const y =
        -22 +
        profile * maxH * (0.45 + ridge1 * 0.52 + ridge2 * 0.34 + crag * 0.18) *
          (t > 0.08 ? 1 : t / 0.08);

      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      positions.push(x, y, z);

      // Realistic altitude-based snowline shading
      const snowLine = biome === 'himalaya' ? 115 : biome === 'hills' ? 132 : 95;
      const snowBlend = THREE.MathUtils.clamp((y - snowLine + ridge2 * 22) / 55, 0, 1);
      if (y < 28) {
        cTmp.copy(mossCol).lerp(baseRock, Math.max(0, y / 28));
      } else {
        cTmp.copy(baseRock).lerp(midCliff, THREE.MathUtils.clamp((y - 28) / 80, 0, 1));
      }
      if (biome !== 'terai' || y > 68) {
        cTmp.lerp(snowCol, snowBlend * (biome === 'himalaya' ? 0.94 : 0.82));
      }
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }

  for (let ir = 0; ir < segsH; ir++) {
    for (let ia = 0; ia < segsR; ia++) {
      const a = ir * (segsR + 1) + ia;
      const b = a + segsR + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, geo, mat };
}

export function buildTrack(
  stage: RaceStage,
  maxAnisotropy: number,
  wetness: number,
  routeMetrics?: RouteMetrics | null
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = seededRandom(hashString(`${stage.originId}-${stage.destinationId}`));
  const biome: TerrainBiome = stage.biome;
  const roadWidth = 14.0;
  const halfWidth = roadWidth / 2;
  const isSprint = stage.mode === 'sprint';

  // Derive 3D spline either from REAL Google Maps route path or seeded biome geometry
  const ctrlPoints: THREE.Vector3[] = [];
  const realPath = routeMetrics?.path;
  const realElev = routeMetrics?.elevationProfile;

  if (realPath && realPath.length >= 6) {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    realPath.forEach((p) => {
      minLat = Math.min(minLat, p.lat);
      maxLat = Math.max(maxLat, p.lat);
      minLng = Math.min(minLng, p.lng);
      maxLng = Math.max(maxLng, p.lng);
    });
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const span = Math.max(0.01, maxLat - minLat, maxLng - minLng);
    const scaleToWorld = 560 / span;

    const minE = realElev?.length
      ? Math.min(...realElev.map((e) => e.elevationM))
      : 0;
    const maxE = realElev?.length
      ? Math.max(...realElev.map((e) => e.elevationM))
      : 100;
    const elevSpan = Math.max(40, maxE - minE);

    const sampleCount = Math.min(24, realPath.length);
    for (let i = 0; i < sampleCount; i++) {
      const idx = Math.round((i / (sampleCount - 1)) * (realPath.length - 1));
      const p = realPath[idx];
      const u = i / (sampleCount - 1);
      const x = (p.lng - centerLng) * scaleToWorld;
      const z = -(p.lat - centerLat) * scaleToWorld;

      let y = 0;
      if (realElev && realElev.length >= 2) {
        const ei = Math.min(
          realElev.length - 1,
          Math.round(u * (realElev.length - 1))
        );
        const targetLift = biome === 'himalaya' ? 42 : biome === 'hills' ? 28 : 8;
        y = ((realElev[ei].elevationM - minE) / elevSpan) * targetLift;
      } else {
        y = Math.sin(u * Math.PI * 3) * (biome === 'himalaya' ? 22 : 12);
      }
      ctrlPoints.push(new THREE.Vector3(x, y, z));
    }

    // If circuit mode on real route, loop gently back to start
    if (!isSprint) {
      const first = ctrlPoints[0];
      const last = ctrlPoints[ctrlPoints.length - 1];
      const mid = first.clone().lerp(last, 0.5);
      const perp = new THREE.Vector3(-(last.z - first.z), 0, last.x - first.x).normalize();
      mid.addScaledVector(perp, 125);
      mid.y = (first.y + last.y) * 0.5 + 8;
      ctrlPoints.push(mid);
    }
  } else {
    const numCtrl = isSprint ? 15 : biome === 'terai' ? 14 : 18;
    const baseRadius = biome === 'terai' ? 275 : biome === 'hills' ? 250 : 240;
    const wobbleAmp = biome === 'terai' ? 30 : biome === 'hills' ? 76 : 86;
    const elevAmp = biome === 'terai' ? 4.5 : biome === 'hills' ? 22 : 34;

    if (isSprint) {
      for (let i = 0; i < numCtrl; i++) {
        const u = i / (numCtrl - 1);
        const z = (0.5 - u) * 760;
        const x =
          Math.sin(u * Math.PI * 3 + rand() * 0.5) * wobbleAmp * 1.15 +
          Math.cos(u * Math.PI * 5) * wobbleAmp * 0.35;
        const y =
          Math.sin(u * Math.PI) * elevAmp * 0.8 +
          Math.sin(u * Math.PI * 4) * elevAmp * 0.25;
        ctrlPoints.push(new THREE.Vector3(x, y, z));
      }
    } else {
      for (let i = 0; i < numCtrl; i++) {
        const angle = (i / numCtrl) * Math.PI * 2;
        const straightFactor = Math.min(1, Math.min(i, numCtrl - i) / 2.2);
        const wave =
          Math.sin(angle * 3 + rand() * 0.55) * wobbleAmp * 0.55 +
          Math.cos(angle * 5 - 0.5) * wobbleAmp * 0.32;
        const r = baseRadius + wave * straightFactor;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y =
          straightFactor *
          (Math.sin(angle * 2 + 0.4) * elevAmp * 0.62 +
            Math.cos(angle * 4) * elevAmp * 0.35 +
            elevAmp * 0.32);
        ctrlPoints.push(new THREE.Vector3(x, y, z));
      }
    }
  }

  const isClosed = !isSprint;
  const curve = new THREE.CatmullRomCurve3(ctrlPoints, isClosed, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const sampleCount = 460;
  const samples: TrackSample[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const u = isClosed ? i / sampleCount : i / (sampleCount - 1);
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    const prevU = isClosed
      ? (u - 1 / sampleCount + 1) % 1
      : Math.max(0, u - 1 / sampleCount);
    const prevTan = curve.getTangentAt(prevU).normalize();
    const curvature = tan.clone().sub(prevTan).length();

    minX = Math.min(minX, pos.x);
    maxX = Math.max(maxX, pos.x);
    minZ = Math.min(minZ, pos.z);
    maxZ = Math.max(maxZ, pos.z);

    samples.push({
      position: pos,
      tangent: tan,
      right,
      up,
      curvature,
      s: u * totalLength,
    });
  }

  // Minimap projection helpers
  const pad = 16;
  const size = 128;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = (size - pad * 2) / Math.max(spanX, spanZ);
  const offsetX = (size - spanX * scale) / 2;
  const offsetY = (size - spanZ * scale) / 2;
  const projectToMinimap = (wx: number, wz: number) => ({
    x: (wx - minX) * scale + offsetX,
    y: (wz - minZ) * scale + offsetY,
  });

  const minimapPath =
    samples
      .filter((_, idx) => idx % 4 === 0)
      .map((smp, idx) => {
        const p = projectToMinimap(smp.position.x, smp.position.z);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ') + (isClosed ? ' Z' : '');

  const sampleAt = (
    s: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
    outRight: THREE.Vector3
  ): number => {
    const clamped = isClosed
      ? ((s % totalLength) + totalLength) % totalLength
      : THREE.MathUtils.clamp(s, 0, totalLength);
    const f = (clamped / totalLength) * (sampleCount - (isClosed ? 0 : 1));
    const i0 = Math.floor(f) % sampleCount;
    const i1 = isClosed ? (i0 + 1) % sampleCount : Math.min(sampleCount - 1, i0 + 1);
    const t = f - Math.floor(f);
    const a = samples[i0];
    const b = samples[i1];
    outPos.lerpVectors(a.position, b.position, t);
    outTan.lerpVectors(a.tangent, b.tangent, t).normalize();
    outRight.crossVectors(outTan, worldUp).normalize();
    return THREE.MathUtils.lerp(a.curvature, b.curvature, t);
  };

  // Build weathered asphalt road ribbon + cliff/earth embankment skirts
  const roadTex = createRoadTextures(maxAnisotropy, wetness, biome);
  disposables.push(roadTex.map, roadTex.roughnessMap, roadTex.bumpMap);

  const ringCount = isClosed ? sampleCount + 1 : sampleCount;
  const roadPos = new Float32Array(ringCount * 2 * 3);
  const roadUv = new Float32Array(ringCount * 2 * 2);
  const roadIdx: number[] = [];
  const shoulderVerts: number[] = [];
  const shoulderIdx: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const smp = samples[i % sampleCount];
    const lx = smp.position.x - smp.right.x * halfWidth;
    const ly = smp.position.y - smp.right.y * halfWidth;
    const lz = smp.position.z - smp.right.z * halfWidth;

    const rx = smp.position.x + smp.right.x * halfWidth;
    const ry = smp.position.y + smp.right.y * halfWidth;
    const rz = smp.position.z + smp.right.z * halfWidth;

    const vi = i * 2;
    roadPos[vi * 3] = lx;
    roadPos[vi * 3 + 1] = ly;
    roadPos[vi * 3 + 2] = lz;
    roadPos[(vi + 1) * 3] = rx;
    roadPos[(vi + 1) * 3 + 1] = ry;
    roadPos[(vi + 1) * 3 + 2] = rz;

    const vCoord = (i / (ringCount - 1)) * (totalLength / 24);
    roadUv[vi * 2] = 0;
    roadUv[vi * 2 + 1] = vCoord;
    roadUv[(vi + 1) * 2] = 1;
    roadUv[(vi + 1) * 2 + 1] = vCoord;

    const outDist = 20;
    const skirtDepth = 30;
    const sBase = i * 4;
    shoulderVerts.push(
      lx, ly - 0.06, lz,
      lx - smp.right.x * outDist, ly - skirtDepth, lz - smp.right.z * outDist,
      rx, ry - 0.06, rz,
      rx + smp.right.x * outDist, ry - skirtDepth, rz + smp.right.z * outDist
    );

    if (i < ringCount - 1) {
      roadIdx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      const nBase = (i + 1) * 4;
      shoulderIdx.push(sBase, sBase + 1, nBase, sBase + 1, nBase + 1, nBase);
      shoulderIdx.push(sBase + 2, nBase + 2, sBase + 3, sBase + 3, nBase + 2, nBase + 3);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    bumpMap: roadTex.bumpMap,
    bumpScale: 0.055,
    roughness: wetness > 0.2 ? 0.36 : 0.9,
    metalness: wetness > 0.2 ? 0.24 : 0.03,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  const terrainTex = createTerrainTexture(biome, maxAnisotropy);
  disposables.push(terrainTex);

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
  skirtGeo.setIndex(shoulderIdx);
  skirtGeo.computeVertexNormals();
  const skirtMat = new THREE.MeshStandardMaterial({
    color: biome === 'himalaya' ? 0x62666b : biome === 'terai' ? 0x5c6244 : 0x4b5741,
    bumpMap: roadTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.96,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);
  disposables.push(skirtGeo, skirtMat);

  // Broad continuous natural valley floor draped with REAL Nepal satellite imagery mosaic!
  const groundGeo = new THREE.PlaneGeometry(2600, 2600, 64, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    const distFromCenter = Math.hypot(x, z);
    const rise =
      distFromCenter > 390
        ? Math.pow((distFromCenter - 390) / 200, 1.38) *
          (biome === 'himalaya' ? 58 : biome === 'hills' ? 32 : 12)
        : -11;
    const ripple =
      Math.sin(x * 0.009) * Math.cos(z * 0.011) * (biome === 'terai' ? 2.5 : 10) +
      Math.sin(x * 0.023 + z * 0.017) * (biome === 'terai' ? 0.8 : 4.2);
    gp.setY(i, rise + ripple - 12);
  }
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  // Async stitch 4x4 real satellite tiles centered on the Nepal stage's actual GPS coordinates
  const originCity = CITY_BY_ID[stage.originId];
  const destCity = CITY_BY_ID[stage.destinationId];
  if (originCity && destCity) {
    const centerLat = (originCity.lat + destCity.lat) / 2;
    const centerLng = (originCity.lng + destCity.lng) / 2;
    const zoom = biome === 'himalaya' ? 11 : 12;
    const n = 2 ** zoom;
    const cxTile = Math.floor(((centerLng + 180) / 360) * n);
    const latRad = (centerLat * Math.PI) / 180;
    const cyTile = Math.floor(
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
    );
    const satCanvas = document.createElement('canvas');
    satCanvas.width = 1024;
    satCanvas.height = 1024;
    const sCtx = satCanvas.getContext('2d');
    if (sCtx) {
      let loadedCount = 0;
      let disposedFlag = false;
      disposables.push({
        dispose: () => {
          disposedFlag = true;
        },
      });
      const satTex = new THREE.CanvasTexture(satCanvas);
      satTex.colorSpace = THREE.SRGBColorSpace;
      satTex.anisotropy = maxAnisotropy;
      satTex.wrapS = THREE.ClampToEdgeWrapping;
      satTex.wrapT = THREE.ClampToEdgeWrapping;
      disposables.push(satTex);

      for (let dy = -2; dy < 2; dy++) {
        for (let dx = -2; dx < 2; dx++) {
          const tx = cxTile + dx;
          const ty = cyTile + dy;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (disposedFlag) return;
            sCtx.drawImage(img, (dx + 2) * 256, (dy + 2) * 256, 256, 256);
            loadedCount++;
            satTex.needsUpdate = true;
            if (loadedCount === 1) {
              groundMat.map = satTex;
              groundMat.needsUpdate = true;
            }
          };
          img.src = `/api/sat-tile/${zoom}/${tx}/${ty}`;
        }
      }
    }
  }

  // Reflective Himalayan Lake / River plane (Phewa Lake, Kali Gandaki, Trishuli!)
  if (
    ['pokhara', 'jomsom', 'manang', 'chitwan', 'lumbini', 'bandipur'].includes(stage.originId) ||
    ['pokhara', 'jomsom', 'manang', 'chitwan'].includes(stage.destinationId)
  ) {
    const waterTex = createWaterTexture();
    disposables.push(waterTex);
    const waterGeo = new THREE.PlaneGeometry(1800, 1800);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      map: waterTex,
      color: biome === 'himalaya' ? 0x3b6070 : 0x264b5c,
      roughness: 0.16,
      metalness: 0.55,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -13.5;
    group.add(water);
    disposables.push(waterGeo, waterMat);
  }

  // Realistic displaced Himalayan mountain massif ring
  const massif = createHimalayanMassifRing(biome, rand);
  group.add(massif.mesh);
  disposables.push(massif.geo, massif.mat);

  // Highway Guardrail / Nepal DoR Yellow-White km Marker Posts (InstancedMesh)
  const postStep = 4;
  const postCount = Math.floor(sampleCount / postStep) * 2;
  const postGeo = new THREE.BoxGeometry(0.24, 0.95, 0.18);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.05 });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const dummy = new THREE.Object3D();
  const postColor = new THREE.Color();
  let pi = 0;
  for (let i = 0; i < sampleCount; i += postStep) {
    const smp = samples[i];
    for (const side of [-1, 1]) {
      const offset = side * (halfWidth + 0.48);
      dummy.position.set(
        smp.position.x + smp.right.x * offset,
        smp.position.y + 0.46,
        smp.position.z + smp.right.z * offset
      );
      dummy.rotation.set(0, Math.atan2(smp.tangent.x, smp.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pi, dummy.matrix);
      postColor.setHex((i / postStep) % 5 === 0 ? 0xc79628 : 0xcfcac0);
      postInst.setColorAt(pi, postColor);
      pi++;
    }
  }
  postInst.computeBoundingSphere();
  group.add(postInst);
  disposables.push(postGeo, postMat);

  // Realistic dry-stone hillside retaining walls along highway outer curves
  if (biome !== 'terai') {
    const wallStep = 3;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x625f58, roughness: 0.96, metalness: 0.04 });
    const wallGeo = new THREE.BoxGeometry(0.95, 2.9, 6.2);
    const wallPositions: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    for (let i = 4; i < sampleCount - 4; i += wallStep) {
      const smp = samples[i];
      if (Math.abs(smp.curvature) > 0.008) {
        const outerSide = smp.curvature > 0 ? 1 : -1;
        const wx = smp.position.x + smp.right.x * outerSide * (halfWidth + 2.35);
        const wz = smp.position.z + smp.right.z * outerSide * (halfWidth + 2.35);
        wallPositions.push({
          pos: new THREE.Vector3(wx, smp.position.y + 1.0, wz),
          yaw: Math.atan2(smp.tangent.x, smp.tangent.z),
        });
      }
    }
    if (wallPositions.length > 0) {
      const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length);
      wallPositions.forEach((wp, idx) => {
        dummy.position.copy(wp.pos);
        dummy.rotation.set(0, wp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wallInst.setMatrixAt(idx, dummy.matrix);
      });
      wallInst.computeBoundingSphere();
      group.add(wallInst);
    }
    disposables.push(wallGeo, wallMat);
  }

  // Roadside wooden/concrete utility poles with sagging power lines
  const utilStep = 18;
  const utilPoleGeo = new THREE.CylinderGeometry(0.11, 0.14, 7.6, 6);
  const utilBarGeo = new THREE.BoxGeometry(1.7, 0.14, 0.14);
  const utilMat = new THREE.MeshStandardMaterial({ color: 0x56524b, roughness: 0.92 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x26292e, transparent: true, opacity: 0.55 });
  const prevPoleTop = new THREE.Vector3();
  let hasPrevPole = false;
  for (let i = 6; i < sampleCount - 6; i += utilStep) {
    const smp = samples[i];
    const side = 1;
    const px = smp.position.x + smp.right.x * side * (halfWidth + 4.4);
    const pz = smp.position.z + smp.right.z * side * (halfWidth + 4.4);
    const py = smp.position.y;
    const poleGroup = new THREE.Group();
    poleGroup.position.set(px, py, pz);
    poleGroup.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
    const pole = new THREE.Mesh(utilPoleGeo, utilMat);
    pole.position.y = 3.6;
    const cross = new THREE.Mesh(utilBarGeo, utilMat);
    cross.position.y = 6.9;
    poleGroup.add(pole, cross);
    group.add(poleGroup);

    const topPt = new THREE.Vector3(px, py + 6.9, pz);
    if (hasPrevPole && topPt.distanceTo(prevPoleTop) < 120) {
      const mid = prevPoleTop.clone().lerp(topPt, 0.5);
      mid.y -= 1.35;
      const wireCurve = new THREE.QuadraticBezierCurve3(prevPoleTop.clone(), mid, topPt.clone());
      const wireGeo = new THREE.BufferGeometry().setFromPoints(wireCurve.getPoints(8));
      const wire = new THREE.Line(wireGeo, wireMat);
      group.add(wire);
      disposables.push(wireGeo);
    }
    prevPoleTop.copy(topPt);
    hasPrevPole = true;
  }
  disposables.push(utilPoleGeo, utilBarGeo, utilMat, wireMat);

  // Realistic natural biome trees (muted earthy olive/cedar/evergreen + subtle laligurans rhododendron)
  const treeCount = biome === 'himalaya' ? 95 : 195;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 });
  const canopyGeo =
    biome === 'terai'
      ? new THREE.IcosahedronGeometry(2.7, 1)
      : new THREE.ConeGeometry(2.1, 6.8, 8);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    flatShading: false,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const tint = new THREE.Color();
  let placedTrees = 0;

  for (let i = 0; i < treeCount * 2 && placedTrees < treeCount; i++) {
    const smp = samples[Math.floor(rand() * sampleCount)];
    const side = rand() > 0.5 ? 1 : -1;
    const lateral = side * (halfWidth + 9 + rand() * 44);
    const tx = smp.position.x + smp.right.x * lateral;
    const tz = smp.position.z + smp.right.z * lateral;
    const ty = smp.position.y - Math.max(0, (Math.abs(lateral) - halfWidth) * 0.16);
    const s = 0.8 + rand() * 0.48;

    dummy.position.set(tx, ty + 1.6 * s, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(tx, ty + (biome === 'terai' ? 4.1 : 4.8) * s, tz);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);

    if (biome === 'himalaya') {
      tint.setHex(rand() > 0.22 ? 0x2f453e : 0xaeb6bf);
    } else if (biome === 'terai') {
      tint.setHex(rand() > 0.35 ? 0x3b5932 : 0x526b39);
    } else {
      tint.setHex(rand() > 0.1 ? (rand() > 0.5 ? 0x2f4d36 : 0x3c5c3b) : 0x8d2332);
    }
    canopyInst.setColorAt(placedTrees, tint);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  // Start / Finish Gantry
  const buildGantry = (smp: TrackSample, text: string) => {
    const gantry = new THREE.Group();
    gantry.position.copy(smp.position);
    gantry.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.7 });
    const pillarGeo = new THREE.BoxGeometry(0.6, 8.2, 0.6);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, gantryMat);
      p.position.set(side * (halfWidth + 0.9), 4.1, 0);
      gantry.add(p);
    }
    const bannerTex = createFinishBannerTexture(text);
    disposables.push(bannerTex);
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.62 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.4, 2.1, 0.4), bannerMat);
    banner.position.set(0, 7.6, 0);
    gantry.add(banner);
    disposables.push(pillarGeo, gantryMat, bannerMat);
    return gantry;
  };
  group.add(buildGantry(samples[0], isSprint ? `${stage.originId.toUpperCase()} START` : stage.name));
  if (isSprint) {
    group.add(buildGantry(samples[samples.length - 1], `${stage.destinationId.toUpperCase()} FINISH`));
  }

  // Prayer flag arches, Stupas, Traditional Hill Houses & Suspension Bridge landmark
  const flagTex = createPrayerFlagTexture();
  disposables.push(flagTex);
  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c3622, roughness: 0.92 });
  const flagGeo = new THREE.PlaneGeometry(roadWidth + 1.8, 1.38);
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.13, 7.5, 8);
  disposables.push(flagMat, poleMat, flagGeo, poleGeo);

  const archCount = 7;
  for (let i = 1; i < archCount; i++) {
    const smp = samples[Math.floor((i / archCount) * (sampleCount - 1))];
    const arch = new THREE.Group();
    arch.position.copy(smp.position);
    arch.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side * (halfWidth + 0.9), 3.75, 0);
      arch.add(pole);
    }
    const bannerPlane = new THREE.Mesh(flagGeo, flagMat);
    bannerPlane.position.set(0, 6.75, 0);
    arch.add(bannerPlane);
    group.add(arch);

    const side = i % 2 === 0 ? 1 : -1;
    if (i % 2 === 1) {
      const stupa = createHimalayaStupa(1.1);
      stupa.position.set(
        smp.position.x + smp.right.x * side * (halfWidth + 13),
        smp.position.y - 1.2,
        smp.position.z + smp.right.z * side * (halfWidth + 13)
      );
      group.add(stupa);
    } else if (biome !== 'himalaya') {
      if (i % 4 === 2) {
        const teaShop = createTeaShop(1.05);
        teaShop.position.set(
          smp.position.x + smp.right.x * side * (halfWidth + 11.5),
          smp.position.y - 0.55,
          smp.position.z + smp.right.z * side * (halfWidth + 11.5)
        );
        const faceRoadYaw = Math.atan2(-smp.right.x * side, -smp.right.z * side);
        teaShop.rotation.y = faceRoadYaw;
        group.add(teaShop);
      } else {
        const house = createNepaliHillHouse(1.0 + rand() * 0.25);
        house.position.set(
          smp.position.x + smp.right.x * side * (halfWidth + 14.5),
          smp.position.y - 1.4,
          smp.position.z + smp.right.z * side * (halfWidth + 14.5)
        );
        house.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z) + (rand() - 0.5) * 0.6;
        group.add(house);
      }
    }
  }

  // Dramatic suspension cable bridge scenic landmark in hills/himalaya
  if (biome !== 'terai') {
    const midSmp = samples[Math.floor(sampleCount * 0.35)];
    const bridge = createSuspensionBridge();
    bridge.position.set(
      midSmp.position.x + midSmp.right.x * 46,
      midSmp.position.y - 8,
      midSmp.position.z + midSmp.right.z * 46
    );
    bridge.rotation.y = Math.atan2(midSmp.tangent.x, midSmp.tangent.z);
    group.add(bridge);
  }

  // On-track Obstacles, Crest Jump Ramps, and Boost Pads
  const obstacles: TrackObstacle[] = [];
  const boostTex = createBoostPadTexture();
  disposables.push(boostTex);
  const boostMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });
  const boostGeo = new THREE.PlaneGeometry(3.2, 7.2);
  const rockMat = new THREE.MeshStandardMaterial({
    color: biome === 'himalaya' ? 0x5c6066 : 0x6b655c,
    roughness: 0.96,
    flatShading: true,
  });
  const rockGeo = new THREE.DodecahedronGeometry(1.08, 1);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0xb34c24,
    roughness: 0.65,
    metalness: 0.25,
  });
  const barrelGeo = new THREE.CylinderGeometry(0.54, 0.56, 1.32, 12);
  const rampGeo = new THREE.BoxGeometry(3.8, 0.9, 5.4);
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0x525760,
    roughness: 0.85,
  });
  disposables.push(boostMat, boostGeo, rockMat, rockGeo, barrelMat, barrelGeo, rampGeo, rampMat);

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const obstacleSlots = 17 + stage.difficulty * 3;
  let oid = 0;

  for (let i = 1; i <= obstacleSlots; i++) {
    const s = (i / (obstacleSlots + 1)) * totalLength;
    if (s < 65 || s > totalLength - 65) continue;
    sampleAt(s, tmpPos, tmpTan, tmpRight);
    const lane = (rand() * 2 - 1) * 0.66;

    if (i % 5 === 0) {
      // Highway Crest Jump Ramp
      const rampMesh = new THREE.Mesh(rampGeo, rampMat);
      rampMesh.position.set(
        tmpPos.x + tmpRight.x * lane * (halfWidth - 2.4),
        tmpPos.y + 0.12,
        tmpPos.z + tmpRight.z * lane * (halfWidth - 2.4)
      );
      rampMesh.rotation.order = 'YXZ';
      rampMesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      rampMesh.rotation.x = -0.18;
      group.add(rampMesh);
      obstacles.push({ id: oid++, s, lane, kind: 'ramp', radius: 2.2, mesh: rampMesh });
    } else if (i % 3 === 0) {
      const padMesh = new THREE.Mesh(boostGeo, boostMat);
      padMesh.position.set(
        tmpPos.x + tmpRight.x * lane * (halfWidth - 2.2),
        tmpPos.y + 0.09,
        tmpPos.z + tmpRight.z * lane * (halfWidth - 2.2)
      );
      padMesh.rotation.order = 'YXZ';
      padMesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      padMesh.rotation.x = -Math.PI / 2;
      group.add(padMesh);
      obstacles.push({ id: oid++, s, lane, kind: 'boost', radius: 1.9, mesh: padMesh });
    } else {
      const isRock = biome !== 'terai' && rand() > 0.42;
      const obsMesh = new THREE.Mesh(
        isRock ? rockGeo : barrelGeo,
        isRock ? rockMat : barrelMat
      );
      obsMesh.position.set(
        tmpPos.x + tmpRight.x * lane * (halfWidth - 2.2),
        tmpPos.y + (isRock ? 0.68 : 0.66),
        tmpPos.z + tmpRight.z * lane * (halfWidth - 2.2)
      );
      obsMesh.rotation.y = rand() * Math.PI * 2;
      obsMesh.castShadow = true;
      group.add(obsMesh);
      obstacles.push({
        id: oid++,
        s,
        lane,
        kind: isRock ? 'rock' : 'barrel',
        radius: 1.05,
        mesh: obsMesh,
      });
    }
  }

  return {
    group,
    curve,
    totalLength,
    roadWidth,
    halfWidth,
    isClosed,
    samples,
    sampleAt,
    obstacles,
    minimapPath,
    projectToMinimap,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
