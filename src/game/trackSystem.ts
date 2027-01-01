import * as THREE from 'three';
import { CITY_BY_ID, type RaceStage, type RouteMetrics, type TerrainBiome } from '../data/nepalCities';
import {
  createBoostPadTexture,
  createBrakeBoardTexture,
  createChevronSignTexture,
  createFinishBannerTexture,
  createHighwayGantryTexture,
  createPrayerFlagTexture,
  createRallyBoardTexture,
  createRoadTextures,
  createStoneWallTexture,
  createTerrainTexture,
  createWaterTexture,
} from './textures';
import {
  createHeritageLandmark,
  createNepalAnimal,
  createRegionalPalm,
  createRhododendronTree,
  resolveNepalRegion,
  type AnimatedAnimal,
  type NepalRegionProfile,
} from './nepalHeritage';
import { createNepalVillager, type AnimatedVillager } from './nepalPeople';
import { buildTrafficSignal, type TrafficSignalRig } from './nepalTrafficAndPolice';
import { buildNepalAirport, type AirportRig } from './nepalAirport';
import { buildHimalayanBirds, type FlyingBird } from './himalayanBirds';
import {
  buildDetailedNepalHouse,
  buildNepalPetrolPump,
  buildNepalShop,
  REAL_NEPAL_SHOPS,
} from './nepalVillageAndShops';
import {
  attachLiveMapTerrain,
  type GroundMapMode,
  type LiveMapTerrainHandle,
} from './liveMapTerrain';

export interface OpenWorldLandmark {
  id: string;
  name: string;
  position: THREE.Vector3;
  radius: number;
  discovered: boolean;
  beaconMesh: THREE.Mesh;
}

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

export interface TrackCoin {
  id: number;
  s: number;
  lane: number;
  yOffset: number;
  mesh: THREE.Mesh;
  collected: boolean;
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
  coins: TrackCoin[];
  regionProfile: NepalRegionProfile;
  wildlife: AnimatedAnimal[];
  people: AnimatedVillager[];
  landmarks: OpenWorldLandmark[];
  trafficSignals: TrafficSignalRig[];
  airport: AirportRig;
  shops: Array<{ id: string; name: string; subtitle: string; position: THREE.Vector3; kind: 'shop' | 'fuel' }>;
  birds: FlyingBird[];
  groundHeightAt: (x: number, z: number) => number;
  setGroundMapMode: (mode: GroundMapMode) => void;
  getGroundMapMode: () => GroundMapMode;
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

/** Lush, photoreal-inspired Himalayan massif ring with dense evergreen skirts, alpine meadows, sunlit granite ridges & crisp snow caps. */
function createHimalayanMassifRing(
  biome: TerrainBiome,
  rand: () => number
): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  const segsR = 180;
  const segsH = 28;
  const innerR = 1160;
  const outerR = 2520;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const deepForest = new THREE.Color(biome === 'terai' ? 0x264b21 : 0x1b3a28);
  const lushPine = new THREE.Color(biome === 'terai' ? 0x35642a : 0x274f32);
  const alpineMeadow = new THREE.Color(biome === 'himalaya' ? 0x456338 : 0x4f7337);
  const sunlitGranite = new THREE.Color(biome === 'himalaya' ? 0x7c828c : 0x6f7368);
  const midCliff = new THREE.Color(biome === 'himalaya' ? 0x525a66 : 0x4f584c);
  const ridgeShadow = new THREE.Color(biome === 'himalaya' ? 0x253140 : 0x26352d);
  const snowCol = new THREE.Color(0xf1f6fb);
  const glacierCol = new THREE.Color(0xc5d8ea);
  const cTmp = new THREE.Color();

  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;
  const phaseC = rand() * Math.PI * 2;

  for (let ir = 0; ir <= segsH; ir++) {
    const t = ir / segsH;
    const radius = THREE.MathUtils.lerp(innerR, outerR, t);
    for (let ia = 0; ia <= segsR; ia++) {
      const a = (ia / segsR) * Math.PI * 2;
      // Layered ridged multifractal peaks with natural valleys & lush foothill skirts
      const r1 = 1 - Math.abs(Math.sin(a * 5.5 + phaseA + t * 0.9));
      const r2 = 1 - Math.abs(Math.cos(a * 11 + phaseB - t * 1.4));
      const r3 = 1 - Math.abs(Math.sin(a * 23 + phaseC + t * 3.1));
      const valley = Math.sin(a * 3.0 - phaseA) * 0.14;
      const ridged = Math.pow(r1, 1.55) * 0.58 + Math.pow(r2, 1.7) * 0.34 + r3 * 0.14;
      const crag = Math.sin(a * 39 + t * 13) * 0.08 + Math.cos(a * 31 - t * 9) * 0.06;
      const maxH = biome === 'himalaya' ? 540 : biome === 'hills' ? 350 : 145;
      const profile = Math.pow(Math.sin(t * Math.PI * 0.92), 0.88);
      const y =
        -30 +
        profile * maxH * (0.36 + ridged * 0.9 + crag + valley) *
          (t > 0.06 ? 1 : t / 0.06);

      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      positions.push(x, y, z);

      // Rich vegetation stratification: deep forest -> lush pine -> alpine meadow -> granite cliffs -> glacier/snow
      const forestNoise = Math.sin(a * 19 + t * 11) * 16 + Math.cos(a * 27 - t * 7) * 10;
      const treeLine = (biome === 'himalaya' ? 105 : biome === 'hills' ? 128 : 96) + forestNoise;
      const snowLine = (biome === 'himalaya' ? 142 : biome === 'hills' ? 168 : 115) + r2 * 26 - r3 * 16;

      if (y < treeLine * 0.52) {
        cTmp.copy(deepForest).lerp(lushPine, THREE.MathUtils.clamp((y + 12) / (treeLine * 0.52), 0, 1));
      } else if (y < treeLine) {
        const mMix = THREE.MathUtils.clamp((y - treeLine * 0.52) / (treeLine * 0.48), 0, 1);
        cTmp.copy(lushPine).lerp(alpineMeadow, mMix);
        // Subtle exposed rock ribs on steeper ridges
        if (r1 > 0.78) cTmp.lerp(midCliff, (r1 - 0.78) * 1.9);
      } else {
        const rockMix = THREE.MathUtils.clamp((y - treeLine) / 65, 0, 1);
        const shadeCol = r3 < 0.36 ? ridgeShadow : midCliff;
        cTmp.copy(alpineMeadow).lerp(shadeCol, Math.min(1, rockMix * 1.15));
        if (r2 > 0.55) cTmp.lerp(sunlitGranite, (r2 - 0.55) * 1.6);
      }

      if (biome !== 'terai' || y > 88) {
        const snowBlend = THREE.MathUtils.clamp((y - snowLine) / 46, 0, 1);
        const snowTarget = r3 < 0.28 ? glacierCol : snowCol;
        cTmp.lerp(snowTarget, snowBlend * (biome === 'himalaya' ? 0.96 : 0.86));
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
    roughness: 0.9,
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
  routeMetrics?: RouteMetrics | null,
  shadowTex?: THREE.CanvasTexture,
  customAnchor?: { lat: number; lng: number } | null
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = seededRandom(hashString(`${stage.originId}-${stage.destinationId}`));
  const biome: TerrainBiome = stage.biome;
  const regionProfile = resolveNepalRegion(stage.originId, stage.destinationId, biome);
  const wildlife: AnimatedAnimal[] = [];
  const people: AnimatedVillager[] = [];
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
  disposables.push(roadTex.map, roadTex.roughnessMap, roadTex.bumpMap, roadTex.normalMap);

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

    const outDist = 11.8;
    const skirtDepth = 2.65;
    const sBase = i * 4;
    shoulderVerts.push(
      lx, ly - 0.03, lz,
      lx - smp.right.x * outDist, ly - skirtDepth, lz - smp.right.z * outDist,
      rx, ry - 0.03, rz,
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

  const roadMat = new THREE.MeshPhysicalMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    normalMap: roadTex.normalMap,
    normalScale: new THREE.Vector2(wetness > 0.25 ? 0.55 : 0.95, wetness > 0.25 ? 0.55 : 0.95),
    roughness: wetness > 0.2 ? 0.24 : 0.84,
    metalness: wetness > 0.2 ? 0.36 : 0.06,
    clearcoat: wetness > 0.2 ? 0.78 : 0.1,
    clearcoatRoughness: wetness > 0.2 ? 0.14 : 0.62,
    envMapIntensity: wetness > 0.2 ? 1.6 : 1.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, roadMat);

  const terrainTex = createTerrainTexture(biome, maxAnisotropy);
  disposables.push(terrainTex);

  // Build natural rock/earth bump texture (never reuse road asphalt lines on mountain slopes!)
  const tBumpCanvas = document.createElement('canvas');
  tBumpCanvas.width = 256;
  tBumpCanvas.height = 256;
  const tbCtx = tBumpCanvas.getContext('2d');
  if (tbCtx) {
    tbCtx.fillStyle = '#808080';
    tbCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      const v = 90 + Math.floor(Math.random() * 80);
      tbCtx.fillStyle = `rgb(${v},${v},${v})`;
      const sz = 1 + Math.random() * 3.5;
      tbCtx.fillRect(Math.random() * 256, Math.random() * 256, sz, sz);
    }
    for (let i = 0; i < 180; i++) {
      const v = 60 + Math.floor(Math.random() * 140);
      tbCtx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      tbCtx.beginPath();
      tbCtx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 14, 0, Math.PI * 2);
      tbCtx.fill();
    }
  }
  const terrainBumpTex = new THREE.CanvasTexture(tBumpCanvas);
  terrainBumpTex.wrapS = THREE.RepeatWrapping;
  terrainBumpTex.wrapT = THREE.RepeatWrapping;
  terrainBumpTex.repeat.set(22, 22);
  disposables.push(terrainBumpTex);

  // Add UV coordinates to the roadside embankment skirts so textured earth/stone blends cleanly
  const shoulderUvs: number[] = [];
  for (let i = 0; i < ringCount; i++) {
    const v = i / 8;
    shoulderUvs.push(0, v, 1, v, 0, v, 1, v);
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shoulderUvs, 2));
  skirtGeo.setIndex(shoulderIdx);
  skirtGeo.computeVertexNormals();
  const skirtMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    color: biome === 'himalaya' ? 0x8b8e94 : biome === 'terai' ? 0x898c6f : 0x7b856a,
    bumpMap: terrainBumpTex,
    bumpScale: 0.25,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);
  disposables.push(skirtGeo, skirtMat);

  // Broad continuous natural valley floor draped with REAL Nepal satellite imagery mosaic!
  // Depress terrain cleanly under the entire highway curve so roads NEVER clip underground!
  const groundStride = Math.max(1, Math.floor(sampleCount / 85));
  const roadPts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < sampleCount; i += groundStride) {
    const p = samples[i].position;
    roadPts.push({ x: p.x, y: p.y, z: p.z });
  }
  // Choose a clear flat site beside the highway for the Nepal International Airport & Helipad Hub
  let airportX = 185;
  let airportZ = -95;
  let airportBaseY = 0;
  let bestAirportScore = -1;
  for (let ai = 0; ai < 18; ai++) {
    const ang = (ai / 18) * Math.PI * 2;
    const rad = 195;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    let minD2 = Infinity;
    let nearY = 0;
    for (let j = 0; j < roadPts.length; j++) {
      const rp = roadPts[j];
      const d2 = (cx - rp.x) ** 2 + (cz - rp.z) ** 2;
      if (d2 < minD2) {
        minD2 = d2;
        nearY = rp.y;
      }
    }
    const minD = Math.sqrt(minD2);
    if (minD > bestAirportScore && minD < 210) {
      bestAirportScore = minD;
      airportX = cx;
      airportZ = cz;
      airportBaseY = nearY;
    }
  }
  const isInsideAirportPad = (x: number, z: number, padMargin = 18) =>
    Math.abs(x - airportX) < 62 + padMargin && Math.abs(z - airportZ) < 126 + padMargin;

  const groundHeightAt = (x: number, z: number): number => {
    const dxA = Math.abs(x - airportX);
    const dzA = Math.abs(z - airportZ);
    if (dxA < 66 && dzA < 134) {
      return airportBaseY - 0.55;
    }
    let minD2 = Infinity;
    let nearestY = 0;
    for (let j = 0; j < roadPts.length; j++) {
      const rp = roadPts[j];
      const dx = x - rp.x;
      const dz = z - rp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        nearestY = rp.y;
      }
    }
    const minD = Math.sqrt(minD2);
    const flatClear = halfWidth + 18;
    const baseRoadFloor = nearestY - 1.15;
    if (minD <= flatClear) {
      return baseRoadFloor;
    }
    const t = Math.min(1, (minD - flatClear) / 140);
    const smooth = t * t * (3 - 2 * t);
    const farDist = Math.max(0, minD - 180);
    const mountainRise =
      Math.pow(farDist / 260, 1.32) *
      (biome === 'himalaya' ? 62 : biome === 'hills' ? 34 : 11);
    const ripple =
      Math.sin(x * 0.011) * Math.cos(z * 0.013) * (biome === 'terai' ? 2.2 : 9.5) +
      Math.sin(x * 0.026 + z * 0.02) * (biome === 'terai' ? 0.7 : 3.8);
    const rawH = baseRoadFloor + smooth * (mountainRise + ripple - (biome === 'terai' ? 0.8 : 2.5));
    // Smooth blend into the lowered airport tarmac skirt so zero cliffs poke through
    const airEdge = Math.max(dxA - 66, dzA - 134);
    if (airEdge < 42) {
      const bt = Math.max(0, airEdge / 42);
      const bs = bt * bt * (3 - 2 * bt);
      return THREE.MathUtils.lerp(airportBaseY - 0.55, rawH, bs);
    }
    return rawH;
  };

  const originCity = CITY_BY_ID[stage.originId];
  // Anchor directly on the custom Google Maps pin OR real origin city center
  // so actual city streets, real OSM buildings, and real Zoom-16 satellite imagery surround the player!
  const centerLat = customAnchor ? customAnchor.lat : originCity ? originCity.lat : 27.7172;
  const centerLng = customAnchor ? customAnchor.lng : originCity ? originCity.lng : 85.324;

  // Exact Web-Mercator meter span matching 6x6 Zoom-16 real satellite tiles (1:1 GPS alignment!)
  const mapZoom = 16;
  const mapGrid = 6;
  const metersPerTile =
    (256 * 156543.03392 * Math.cos((centerLat * Math.PI) / 180)) / 2 ** mapZoom;
  const exactWorldSize = metersPerTile * mapGrid; // ~3,247m in Kathmandu — exact real scale!

  const groundGeo = new THREE.PlaneGeometry(exactWorldSize, exactWorldSize, 136, 136);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute;
  const gColors = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    gp.setY(i, groundHeightAt(x, z));
    gColors[i * 3] = 1;
    gColors[i * 3 + 1] = 1;
    gColors[i * 3 + 2] = 1;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  // Attach LIVE 1:1 GPS-aligned ArcGIS satellite + real road/place labels + OpenStreetMap map
  // + REAL OpenStreetMap 3D buildings, shops & forest polygons + organic multi-lobe 3D flora!
  const liveMapTerrain: LiveMapTerrainHandle = attachLiveMapTerrain({
    group,
    groundGeo,
    groundMat,
    centerLat,
    centerLng,
    biome,
    maxAnisotropy,
    worldSize: exactWorldSize,
    zoomOverride: mapZoom,
    gridOverride: mapGrid,
    baseGroundHeightAt: groundHeightAt,
    roadClearCheck: (x: number, z: number) => {
      if (isInsideAirportPad(x, z, 22)) return true;
      const clearDistSq = (halfWidth + 18) ** 2;
      for (let j = 0; j < roadPts.length; j++) {
        const rp = roadPts[j];
        const dx = x - rp.x;
        const dz = z - rp.z;
        if (dx * dx + dz * dz < clearDistSq) return true;
      }
      return false;
    },
  });
  disposables.push(liveMapTerrain);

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

  // Continuous galvanized steel W-beam highway guardrails + corner reflector studs + cat's-eye markers
  const dummy = new THREE.Object3D();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xaab2bc,
    roughness: 0.36,
    metalness: 0.78,
  });
  disposables.push(railMat);
  for (const side of [-1, 1]) {
    const rVerts: number[] = [];
    const rIdx: number[] = [];
    const offset = side * (halfWidth + 0.52);
    for (let i = 0; i < ringCount; i++) {
      const smp = samples[i % sampleCount];
      const bx = smp.position.x + smp.right.x * offset;
      const by = smp.position.y;
      const bz = smp.position.z + smp.right.z * offset;
      rVerts.push(bx, by + 0.42, bz, bx, by + 0.82, bz);
      if (i < ringCount - 1) {
        const a = i * 2;
        const b = a + 2;
        if (side > 0) {
          rIdx.push(a, a + 1, b, a + 1, b + 1, b);
        } else {
          rIdx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, railMat);
    rMesh.castShadow = false;
    rMesh.receiveShadow = true;
    group.add(rMesh);
    disposables.push(rGeo);
  }

  // Guardrail steel posts & glowing amber/red corner reflectors
  const postStep = 3;
  const postCount = Math.floor(sampleCount / postStep) * 2;
  const postGeo = new THREE.BoxGeometry(0.14, 0.92, 0.14);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.52, metalness: 0.68 });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);

  const reflGeo = new THREE.BoxGeometry(0.08, 0.16, 0.24);
  const reflMat = new THREE.MeshStandardMaterial({
    color: 0xffd066,
    emissive: 0xff8c1a,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const reflInst = new THREE.InstancedMesh(reflGeo, reflMat, postCount);
  const reflColor = new THREE.Color();

  let pi = 0;
  for (let i = 0; i < sampleCount; i += postStep) {
    const smp = samples[i];
    const sharp = Math.abs(smp.curvature) > 0.015;
    for (const side of [-1, 1]) {
      const offset = side * (halfWidth + 0.58);
      const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
      dummy.position.set(
        smp.position.x + smp.right.x * offset,
        smp.position.y + 0.44,
        smp.position.z + smp.right.z * offset
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pi, dummy.matrix);

      const rOff = side * (halfWidth + 0.45);
      dummy.position.set(
        smp.position.x + smp.right.x * rOff,
        smp.position.y + 0.63,
        smp.position.z + smp.right.z * rOff
      );
      dummy.updateMatrix();
      reflInst.setMatrixAt(pi, dummy.matrix);
      reflColor.setHex(sharp ? (side > 0 ? 0xff4028 : 0xffbe2e) : 0xe8edf2);
      reflInst.setColorAt(pi, reflColor);
      pi++;
    }
  }
  postInst.count = pi;
  reflInst.count = pi;
  postInst.computeBoundingSphere();
  reflInst.computeBoundingSphere();
  group.add(postInst, reflInst);
  disposables.push(postGeo, postMat, reflGeo, reflMat);

  // Center-line reflective cat's-eye road studs (sparkle in headlights and bloom!)
  const studStep = 4;
  const studCount = Math.floor(sampleCount / studStep);
  const studGeo = new THREE.BoxGeometry(0.18, 0.06, 0.24);
  const studMat = new THREE.MeshStandardMaterial({
    color: 0xffd76a,
    emissive: 0xffa624,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.6,
  });
  const studInst = new THREE.InstancedMesh(studGeo, studMat, studCount);
  let si = 0;
  for (let i = 0; i < sampleCount; i += studStep) {
    const smp = samples[i];
    dummy.position.set(smp.position.x, smp.position.y + 0.035, smp.position.z);
    dummy.rotation.set(0, Math.atan2(smp.tangent.x, smp.tangent.z), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    studInst.setMatrixAt(si++, dummy.matrix);
  }
  studInst.count = si;
  studInst.computeBoundingSphere();
  group.add(studInst);
  disposables.push(studGeo, studMat);

  // MotoGP Braking-Marker Distance Boards (150 / 100 / 50) before sharp bends
  const brakeTexList = [150, 100, 50].map((d) => createBrakeBoardTexture(d));
  brakeTexList.forEach((t) => disposables.push(t));
  const brakeBoardGeo = new THREE.BoxGeometry(0.95, 1.35, 0.1);
  const brakePostGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6);
  const brakePostMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.5, metalness: 0.7 });
  disposables.push(brakeBoardGeo, brakePostGeo, brakePostMat);
  let boardsPlaced = 0;
  for (let i = 26; i < sampleCount - 8 && boardsPlaced < 6; i += 28) {
    const smp = samples[i];
    if (Math.abs(smp.curvature) > 0.022) {
      const outer = smp.curvature > 0 ? 1 : -1;
      for (let bi = 0; bi < 3; bi++) {
        const sIdx = Math.max(4, i - (3 - bi) * 5);
        const bs = samples[sIdx];
        const bg = new THREE.Group();
        bg.position.set(
          bs.position.x + bs.right.x * outer * (halfWidth + 1.5),
          bs.position.y,
          bs.position.z + bs.right.z * outer * (halfWidth + 1.5)
        );
        bg.rotation.y = Math.atan2(-bs.tangent.x, -bs.tangent.z);
        const p = new THREE.Mesh(brakePostGeo, brakePostMat);
        p.position.y = 0.75;
        const bMat = new THREE.MeshStandardMaterial({ map: brakeTexList[bi], roughness: 0.55 });
        disposables.push(bMat);
        const board = new THREE.Mesh(brakeBoardGeo, bMat);
        board.position.y = 1.6;
        bg.add(p, board);
        group.add(bg);
      }
      boardsPlaced++;
    }
  }

  // Realistic hand-stacked Himalayan dry-stone retaining walls along highway outer curves
  if (biome !== 'terai') {
    const wallStep = 3;
    const stoneWallTex = createStoneWallTexture(maxAnisotropy);
    disposables.push(stoneWallTex);
    const wallMat = new THREE.MeshStandardMaterial({
      map: stoneWallTex,
      bumpMap: terrainBumpTex,
      bumpScale: 0.22,
      roughness: 0.94,
      metalness: 0.04,
    });
    const wallGeo = new THREE.BoxGeometry(1.05, 2.9, 6.2);
    const wallPositions: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    for (let i = 4; i < sampleCount - 4; i += wallStep) {
      const smp = samples[i];
      if (Math.abs(smp.curvature) > 0.008) {
        const outerSide = smp.curvature > 0 ? 1 : -1;
        const wx = smp.position.x + smp.right.x * outerSide * (halfWidth + 2.45);
        const wz = smp.position.z + smp.right.z * outerSide * (halfWidth + 2.45);
        wallPositions.push({
          pos: new THREE.Vector3(wx, smp.position.y + 0.95, wz),
          yaw: Math.atan2(smp.tangent.x, smp.tangent.z),
        });
      }
    }
    if (wallPositions.length > 0) {
      const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length);
      wallInst.receiveShadow = true;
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

  // AAA Motorsport Hairpin Chevron Warning Boards + Stacked Rubber Tire Barriers + Rally Safety Boards
  {
    const chevronTex = createChevronSignTexture();
    const chevronMat = new THREE.MeshStandardMaterial({
      map: chevronTex,
      emissive: 0x3b2b05,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.18,
    });
    const chevronGeo = new THREE.BoxGeometry(0.14, 1.15, 2.8);
    const chevronPostGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.1, 6);
    const postMetalMat = new THREE.MeshStandardMaterial({ color: 0x8b949e, roughness: 0.45, metalness: 0.72 });

    const tireGeo = new THREE.TorusGeometry(0.38, 0.17, 7, 14);
    tireGeo.rotateX(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.92, metalness: 0.05 });

    const boardTex1 = createRallyBoardTexture('HIMALAYA APEX', 'NEPAL MOTORSPORT SERIES', '#141923', '#e6392e');
    const boardTex2 = createRallyBoardTexture('VISIT NEPAL', 'PRITHVI · ANNAPURNA · EVEREST', '#0c3b28', '#f0b43b');
    const boardMat1 = new THREE.MeshStandardMaterial({ map: boardTex1, roughness: 0.5, metalness: 0.12 });
    const boardMat2 = new THREE.MeshStandardMaterial({ map: boardTex2, roughness: 0.5, metalness: 0.12 });
    const rallyBoardGeo = new THREE.BoxGeometry(0.18, 1.25, 5.4);

    const chevSpots: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    const tireSpots: Array<{ pos: THREE.Vector3 }> = [];
    const boardSpots1: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    const boardSpots2: Array<{ pos: THREE.Vector3; yaw: number }> = [];

    for (let i = 6; i < sampleCount - 6; i += 3) {
      const smp = samples[i];
      const absCurv = Math.abs(smp.curvature);
      const outerSide = smp.curvature > 0 ? 1 : -1;
      const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);

      if (absCurv > 0.022 && i % 6 === 0) {
        const cx = smp.position.x + smp.right.x * outerSide * (halfWidth + 2.05);
        const cz = smp.position.z + smp.right.z * outerSide * (halfWidth + 2.05);
        chevSpots.push({ pos: new THREE.Vector3(cx, smp.position.y + 1.55, cz), yaw });
        // Double-stacked rubber tire cushion in front of apex barrier
        for (let tier = 0; tier < 2; tier++) {
          const tx = smp.position.x + smp.right.x * outerSide * (halfWidth + 1.32);
          const tz = smp.position.z + smp.right.z * outerSide * (halfWidth + 1.32);
          tireSpots.push({ pos: new THREE.Vector3(tx, smp.position.y + 0.24 + tier * 0.36, tz) });
        }
      } else if (absCurv > 0.011 && i % 9 === 0) {
        const bx = smp.position.x + smp.right.x * outerSide * (halfWidth + 1.78);
        const bz = smp.position.z + smp.right.z * outerSide * (halfWidth + 1.78);
        const target = (i / 9) % 2 === 0 ? boardSpots1 : boardSpots2;
        target.push({ pos: new THREE.Vector3(bx, smp.position.y + 0.72, bz), yaw });
      }
    }

    if (chevSpots.length > 0) {
      const chevInst = new THREE.InstancedMesh(chevronGeo, chevronMat, chevSpots.length);
      const postInst = new THREE.InstancedMesh(chevronPostGeo, postMetalMat, chevSpots.length);
      chevSpots.forEach((sp, idx) => {
        dummy.position.copy(sp.pos);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chevInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(sp.pos.x, sp.pos.y - 0.85, sp.pos.z);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx, dummy.matrix);
      });
      chevInst.computeBoundingSphere();
      postInst.computeBoundingSphere();
      group.add(chevInst, postInst);
    }

    if (tireSpots.length > 0) {
      const tireInst = new THREE.InstancedMesh(tireGeo, tireMat, tireSpots.length);
      tireSpots.forEach((sp, idx) => {
        dummy.position.copy(sp.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tireInst.setMatrixAt(idx, dummy.matrix);
      });
      tireInst.computeBoundingSphere();
      group.add(tireInst);
    }

    const addRallyInst = (spots: Array<{ pos: THREE.Vector3; yaw: number }>, mat: THREE.Material) => {
      if (spots.length === 0) return;
      const inst = new THREE.InstancedMesh(rallyBoardGeo, mat, spots.length);
      spots.forEach((sp, idx) => {
        dummy.position.copy(sp.pos);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.computeBoundingSphere();
      group.add(inst);
    };
    addRallyInst(boardSpots1, boardMat1);
    addRallyInst(boardSpots2, boardMat2);

    disposables.push(
      chevronTex,
      chevronMat,
      chevronGeo,
      chevronPostGeo,
      postMetalMat,
      tireGeo,
      tireMat,
      boardTex1,
      boardTex2,
      boardMat1,
      boardMat2,
      rallyBoardGeo
    );
  }

  // Sleek Curved Highway LED Streetlamps lining the racing boulevard (InstancedMesh for 60fps!)
  {
    const lampStep = 14;
    const lampPositions: Array<{ pos: THREE.Vector3; yaw: number; side: number }> = [];
    for (let i = 4; i < sampleCount - 4; i += lampStep) {
      const smp = samples[i];
      const side = (i / lampStep) % 2 === 0 ? -1 : 1;
      const lx = smp.position.x + smp.right.x * side * (halfWidth + 2.15);
      const lz = smp.position.z + smp.right.z * side * (halfWidth + 2.15);
      if (isInsideAirportPad(lx, lz, 4)) continue;
      lampPositions.push({
        pos: new THREE.Vector3(lx, smp.position.y, lz),
        yaw: Math.atan2(smp.tangent.x, smp.tangent.z),
        side,
      });
    }
    if (lampPositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 8.4, 7);
      const armGeo = new THREE.BoxGeometry(2.4, 0.12, 0.14);
      const headGeo = new THREE.BoxGeometry(0.95, 0.14, 0.36);
      const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.42, metalness: 0.78 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xfff1d6,
        emissive: 0xffc872,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });

      const poleInst = new THREE.InstancedMesh(poleGeo, metalMat, lampPositions.length);
      const armInst = new THREE.InstancedMesh(armGeo, metalMat, lampPositions.length);
      const headInst = new THREE.InstancedMesh(headGeo, glowMat, lampPositions.length);

      lampPositions.forEach((lp, idx) => {
        const rightX = Math.cos(lp.yaw);
        const rightZ = -Math.sin(lp.yaw);
        dummy.position.set(lp.pos.x, lp.pos.y + 4.2, lp.pos.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(idx, dummy.matrix);

        // Cantilever arm extending inward over the road edge
        const inward = -lp.side;
        dummy.position.set(lp.pos.x + rightX * inward * 1.15, lp.pos.y + 8.32, lp.pos.z + rightZ * inward * 1.15);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.updateMatrix();
        armInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(lp.pos.x + rightX * inward * 2.15, lp.pos.y + 8.22, lp.pos.z + rightZ * inward * 2.15);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.updateMatrix();
        headInst.setMatrixAt(idx, dummy.matrix);
      });

      poleInst.computeBoundingSphere();
      armInst.computeBoundingSphere();
      headInst.computeBoundingSphere();
      group.add(poleInst, armInst, headInst);
      disposables.push(poleGeo, armGeo, headGeo, metalMat, glowMat);
    }
  }

  // Authentic Nepali Yellow-Top Concrete Kilometer Mileposts along the shoulder
  {
    const msBaseGeo = new THREE.BoxGeometry(0.42, 0.72, 0.24);
    const msTopGeo = new THREE.BoxGeometry(0.44, 0.24, 0.26);
    const msBaseMat = new THREE.MeshStandardMaterial({ color: 0xebeae4, roughness: 0.85 });
    const msTopMat = new THREE.MeshStandardMaterial({ color: 0xf0b429, roughness: 0.65 });
    const msPositions: Array<{ pos: THREE.Vector3; yaw: number }> = [];
    for (let i = 10; i < sampleCount - 8; i += 24) {
      const smp = samples[i];
      const mx = smp.position.x + smp.right.x * (halfWidth + 1.95);
      const mz = smp.position.z + smp.right.z * (halfWidth + 1.95);
      msPositions.push({
        pos: new THREE.Vector3(mx, smp.position.y, mz),
        yaw: Math.atan2(smp.tangent.x, smp.tangent.z),
      });
    }
    if (msPositions.length > 0) {
      const baseInst = new THREE.InstancedMesh(msBaseGeo, msBaseMat, msPositions.length);
      const topInst = new THREE.InstancedMesh(msTopGeo, msTopMat, msPositions.length);
      msPositions.forEach((mp, idx) => {
        dummy.position.set(mp.pos.x, mp.pos.y + 0.36, mp.pos.z);
        dummy.rotation.set(0, mp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        baseInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(mp.pos.x, mp.pos.y + 0.82, mp.pos.z);
        dummy.updateMatrix();
        topInst.setMatrixAt(idx, dummy.matrix);
      });
      baseInst.computeBoundingSphere();
      topInst.computeBoundingSphere();
      group.add(baseInst, topInst);
    }
    disposables.push(msBaseGeo, msTopGeo, msBaseMat, msTopMat);
  }

  // Authentic Department of Roads Nepal Overhead Highway Sign Gantries
  {
    const destCity = CITY_BY_ID[stage.destinationId];
    const origCity = CITY_BY_ID[stage.originId];
    const gantrySpecs = [
      {
        frac: 0.19,
        code: biome === 'terai' ? 'H01' : 'H04',
        en: `${origCity?.name ?? 'KATHMANDU'} EXPRESSWAY`,
        ne: 'राष्ट्रिय राजमार्ग · नेपाल',
        km: '2.4 km',
      },
      {
        frac: 0.48,
        code: biome === 'himalaya' ? 'H10' : 'NH02',
        en: `${destCity?.name ?? stage.name} SECTOR`,
        ne: 'पोखरा · काठमाडौं · चितवन',
        km: '1.2 km',
      },
      {
        frac: 0.76,
        code: 'APEX',
        en: `${stage.name.slice(0, 18)}`,
        ne: 'हिमालय एपेक्स राजमार्ग',
        km: '500 m',
      },
    ];
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x5c6672, roughness: 0.38, metalness: 0.82 });
    const gPillarGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.2, 8);
    const gBeamGeo = new THREE.BoxGeometry(roadWidth + 4.4, 0.42, 0.42);
    const gSignGeo = new THREE.BoxGeometry(roadWidth * 0.78, 2.35, 0.16);
    disposables.push(trussMat, gPillarGeo, gBeamGeo, gSignGeo);

    for (const gs of gantrySpecs) {
      const smp = samples[Math.min(sampleCount - 4, Math.floor(sampleCount * gs.frac))];
      const hwGantry = new THREE.Group();
      hwGantry.position.copy(smp.position);
      hwGantry.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);

      for (const side of [-1, 1]) {
        const pil = new THREE.Mesh(gPillarGeo, trussMat);
        pil.position.set(side * (halfWidth + 2.0), 4.1, 0);
        hwGantry.add(pil);
      }
      const beam = new THREE.Mesh(gBeamGeo, trussMat);
      beam.position.set(0, 7.85, 0);
      hwGantry.add(beam);

      const signTex = createHighwayGantryTexture(gs.code, gs.en, gs.ne, gs.km);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.38,
        metalness: 0.22,
      });
      disposables.push(signTex, signMat);
      const sign = new THREE.Mesh(gSignGeo, signMat);
      sign.position.set(0, 7.55, 0.24);
      hwGantry.add(sign);

      // Reverse sign face so it looks realistic from rear-view / free-roam reverse driving
      const signBack = new THREE.Mesh(gSignGeo, signMat);
      signBack.position.set(0, 7.55, -0.24);
      signBack.rotation.y = Math.PI;
      hwGantry.add(signBack);

      group.add(hwGantry);
    }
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

  // Natural roadside & hillside organic foliage trees (complementing the 1,000+ real satellite-matched forest trees!)
  const treeCount = biome === 'himalaya' ? 280 : 340;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x443122, roughness: 0.95 });
  const leafC = document.createElement('canvas');
  leafC.width = 128;
  leafC.height = 128;
  const leafCtx = leafC.getContext('2d');
  if (leafCtx) {
    leafCtx.fillStyle = '#aeb9a4';
    leafCtx.fillRect(0, 0, 128, 128);
    for (let li = 0; li < 420; li++) {
      const sh = 125 + Math.floor(rand() * 125);
      leafCtx.fillStyle = `rgba(${sh - 18},${sh},${sh - 22},0.65)`;
      leafCtx.beginPath();
      leafCtx.ellipse(
        rand() * 128,
        rand() * 128,
        4 + rand() * 8,
        2 + rand() * 5,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      leafCtx.fill();
    }
  }
  const roadLeafTex = new THREE.CanvasTexture(leafC);
  roadLeafTex.colorSpace = THREE.SRGBColorSpace;
  roadLeafTex.wrapS = THREE.RepeatWrapping;
  roadLeafTex.wrapT = THREE.RepeatWrapping;
  disposables.push(roadLeafTex);

  const canopyGeo = new THREE.SphereGeometry(2.65, 9, 7);
  const upperCanopyGeo = new THREE.SphereGeometry(1.9, 8, 6);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadLeafTex,
    bumpMap: roadLeafTex,
    bumpScale: 0.24,
    roughness: 0.86,
    metalness: 0.02,
    flatShading: false,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const upperInst = new THREE.InstancedMesh(upperCanopyGeo, canopyMat, treeCount);
  const tint = new THREE.Color();
  const topTint = new THREE.Color();
  let placedTrees = 0;

  for (let i = 0; i < treeCount * 3 && placedTrees < treeCount; i++) {
    let tx = 0;
    let tz = 0;
    let isFoothill = false;
    if (placedTrees < Math.floor(treeCount * 0.65)) {
      const smp = samples[Math.floor(rand() * sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const lat = side * (halfWidth + 9.5 + rand() * 44);
      tx = smp.position.x + smp.right.x * lat;
      tz = smp.position.z + smp.right.z * lat;
    } else {
      const smp = samples[Math.floor(rand() * sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      isFoothill = true;
      const lat = side * (halfWidth + 58 + rand() * 120);
      tx = smp.position.x + smp.right.x * lat;
      tz = smp.position.z + smp.right.z * lat;
    }
    if (isInsideAirportPad(tx, tz, 14)) continue;
    const ty = groundHeightAt(tx, tz);
    const s = (isFoothill ? 1.1 : 0.85) + rand() * 0.65;
    const yaw = rand() * Math.PI * 2;

    dummy.position.set(tx, ty + 1.9 * s, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, yaw, (rand() - 0.5) * 0.08);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(tx, ty + 4.4 * s, tz);
    dummy.scale.set(s * 1.05, s * (biome === 'himalaya' ? 1.32 : 0.86), s * 1.0);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(tx + Math.cos(yaw) * 1.2 * s, ty + 5.7 * s, tz + Math.sin(yaw) * 1.2 * s);
    dummy.scale.set(s * 0.88, s * (biome === 'himalaya' ? 1.18 : 0.78), s * 0.85);
    dummy.updateMatrix();
    upperInst.setMatrixAt(placedTrees, dummy.matrix);

    if (biome === 'himalaya') {
      tint.setHex(rand() > 0.25 ? 0x1e4432 : 0x2a5640);
      topTint.setHex(rand() > 0.55 ? 0xd8e4ee : 0x2e6148);
    } else if (biome === 'terai') {
      tint.setHex(rand() > 0.28 ? 0x225224 : 0x33682d);
      topTint.setHex(rand() > 0.48 ? 0x3f7a35 : 0x528a3d);
    } else {
      const isRhodo = rand() > 0.88;
      tint.setHex(isRhodo ? 0x22502a : rand() > 0.42 ? 0x204f2b : 0x2e6334);
      topTint.setHex(isRhodo ? 0xc22b44 : 0x417a45);
    }
    canopyInst.setColorAt(placedTrees, tint);
    upperInst.setColorAt(placedTrees, topTint);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  upperInst.count = placedTrees;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  upperInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst, upperInst);
  disposables.push(trunkGeo, trunkMat, canopyGeo, upperCanopyGeo, canopyMat);

  // Dense evergreen forest undergrowth, roadside shrubs & grass clumps hugging the track verge
  const bushCount = 460;
  const bushGeo = new THREE.DodecahedronGeometry(1.08, 0);
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
  });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  const bushTint = new THREE.Color();
  let bPlaced = 0;
  for (let bi = 0; bi < bushCount * 2 && bPlaced < bushCount; bi++) {
    const smp = samples[Math.floor(rand() * sampleCount)];
    const side = rand() > 0.5 ? 1 : -1;
    // Concentrate 55% of undergrowth close to the road shoulder for crisp racing parallax!
    const nearVerge = bi % 5 !== 0;
    const lat = side * (halfWidth + (nearVerge ? 2.6 + rand() * 14 : 16 + rand() * 44));
    const bx = smp.position.x + smp.right.x * lat;
    const bz = smp.position.z + smp.right.z * lat;
    if (isInsideAirportPad(bx, bz, 8)) continue;
    const by = groundHeightAt(bx, bz);
    dummy.position.set(bx, by + 0.52, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(0.8 + rand() * 1.15, 0.48 + rand() * 0.65, 0.8 + rand() * 1.15);
    dummy.updateMatrix();
    bushInst.setMatrixAt(bPlaced, dummy.matrix);
    if (biome === 'himalaya') {
      bushTint.setHex(rand() > 0.5 ? 0x2a523e : 0x3b634b);
    } else if (biome === 'terai') {
      bushTint.setHex(rand() > 0.45 ? 0x2d6428 : 0x457d32);
    } else {
      bushTint.setHex(rand() > 0.5 ? 0x275a2d : 0x3c7238);
    }
    bushInst.setColorAt(bPlaced, bushTint);
    bPlaced++;
  }
  bushInst.count = bPlaced;
  bushInst.computeBoundingSphere();
  group.add(bushInst);
  disposables.push(bushGeo, bushMat);

  // Instanced mossy Himalayan boulders along embankments & ridges
  const boulderCount = 80;
  const boulderGeo = new THREE.DodecahedronGeometry(1.5, 1);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: biome === 'himalaya' ? 0x5c646e : 0x525c4d,
    roughness: 0.92,
    metalness: 0.05,
  });
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  let rPlaced = 0;
  for (let ri = 0; ri < boulderCount * 2 && rPlaced < boulderCount; ri++) {
    const smp = samples[Math.floor(rand() * sampleCount)];
    const side = rand() > 0.5 ? 1 : -1;
    const lat = side * (halfWidth + 6.0 + rand() * 52);
    const rx = smp.position.x + smp.right.x * lat;
    const rz = smp.position.z + smp.right.z * lat;
    if (isInsideAirportPad(rx, rz, 10)) continue;
    const ry = groundHeightAt(rx, rz);
    dummy.position.set(rx, ry + 0.45, rz);
    dummy.rotation.set(rand() * 1.2, rand() * Math.PI * 2, rand() * 1.2);
    dummy.scale.set(0.8 + rand() * 1.4, 0.55 + rand() * 0.9, 0.8 + rand() * 1.3);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;
  }
  boulderInst.count = rPlaced;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);
  disposables.push(boulderGeo, boulderMat);

  // Build Nepal International Airport & Helipad Hub (Runway 02/20, 3 Helipads, ATC Tower, Hangar & Parked Aircraft)
  let airportShadowTex = shadowTex;
  if (!airportShadowTex) {
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sx = sc.getContext('2d')!;
    const rg = sx.createRadialGradient(32, 32, 4, 32, 32, 30);
    rg.addColorStop(0, 'rgba(0,0,0,0.55)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    sx.fillStyle = rg;
    sx.fillRect(0, 0, 64, 64);
    airportShadowTex = new THREE.CanvasTexture(sc);
    disposables.push(airportShadowTex);
  }
  const airportCityName = CITY_BY_ID[stage.originId]?.name ?? stage.name;
  const airport = buildNepalAirport(
    airportX,
    airportZ,
    airportBaseY,
    airportCityName,
    airportShadowTex,
    disposables
  );
  group.add(airport.group);

  // Real-Named Nepali Shops, Nepal Oil Petrol Pump & Detailed Newari Houses forming living roadside towns
  const shops: Array<{ id: string; name: string; subtitle: string; position: THREE.Vector3; kind: 'shop' | 'fuel' }> = [];
  REAL_NEPAL_SHOPS.forEach((shopSpec, si) => {
    const frac = 0.08 + (si / REAL_NEPAL_SHOPS.length) * 0.78;
    const smp = samples[Math.min(sampleCount - 1, Math.floor(sampleCount * frac))];
    const side = si % 2 === 0 ? 1 : -1;
    const lat = side * (halfWidth + 13.5);
    const sx = smp.position.x + smp.right.x * lat;
    const sz = smp.position.z + smp.right.z * lat;
    if (isInsideAirportPad(sx, sz, 6)) return;
    const shop = buildNepalShop(shopSpec, disposables);
    const sy = groundHeightAt(sx, sz) - 0.1;
    shop.position.set(sx, sy, sz);
    // Face directly onto the highway!
    shop.rotation.y = Math.atan2(-smp.right.x * side, -smp.right.z * side);
    group.add(shop);
    shops.push({
      id: `shop-${si}`,
      name: shopSpec.name,
      subtitle: shopSpec.subtitle,
      position: new THREE.Vector3(sx, sy, sz),
      kind: 'shop',
    });

    // Place 2 lively animated villagers outside every shop!
    for (let vi = 0; vi < 2; vi++) {
      const villager = createNepalVillager(regionProfile.zone, si * 5 + vi + 30, disposables, vi === 0 ? 'cheer' : 'walk');
      const vlat = side * (halfWidth + 6.8 + vi * 1.4);
      const vx = smp.position.x + smp.right.x * vlat + smp.tangent.x * (vi * 3 - 1.5);
      const vz = smp.position.z + smp.right.z * vlat + smp.tangent.z * (vi * 3 - 1.5);
      villager.basePos.set(vx, groundHeightAt(vx, vz), vz);
      villager.walkDir.copy(smp.tangent).normalize();
      villager.root.position.copy(villager.basePos);
      villager.root.rotation.y = Math.atan2(-smp.right.x * side, -smp.right.z * side);
      group.add(villager.root);
      people.push(villager);
    }
  });

  // Nepal Oil Corporation Highway Petrol Pump
  {
    const smp = samples[Math.floor(sampleCount * 0.36)];
    const px = smp.position.x + smp.right.x * (halfWidth + 15.5);
    const pz = smp.position.z + smp.right.z * (halfWidth + 15.5);
    if (!isInsideAirportPad(px, pz, 6)) {
      const pump = buildNepalPetrolPump(disposables);
      const py = groundHeightAt(px, pz) - 0.08;
      pump.position.set(px, py, pz);
      pump.rotation.y = Math.atan2(-smp.right.x, -smp.right.z);
      group.add(pump);
      shops.push({
        id: 'nepal-oil-fuel',
        name: 'NEPAL OIL CORPORATION',
        subtitle: 'PETROL · DIESEL · NITRO REFILL',
        position: new THREE.Vector3(px, py, pz),
        kind: 'fuel',
      });
    }
  }

  // Soaring Himalayan Bird Flocks (Golden Eagles, Danphe pheasants, Mountain Swifts)
  const birds = buildHimalayanBirds(26, 260, airportBaseY, disposables);
  for (const bird of birds) {
    group.add(bird.root);
  }

  // 14 Detailed Multi-Story Traditional Newari & Hill Residences clustered around the bazaar zones
  for (let hi = 0; hi < 14; hi++) {
    const frac = 0.05 + (hi / 14) * 0.88;
    const smp = samples[Math.min(sampleCount - 1, Math.floor(sampleCount * frac))];
    const side = hi % 2 === 0 ? -1 : 1;
    const lat = side * (halfWidth + 19.5 + (hi % 3) * 6.5);
    const hx = smp.position.x + smp.right.x * lat;
    const hz = smp.position.z + smp.right.z * lat;
    if (isInsideAirportPad(hx, hz, 8)) continue;
    const house = buildDetailedNepalHouse(hi, disposables, regionProfile.zone);
    house.position.set(hx, groundHeightAt(hx, hz) - 0.1, hz);
    house.rotation.y = Math.atan2(-smp.right.x * side, -smp.right.z * side) + (rand() - 0.5) * 0.25;
    group.add(house);
  }

  // Cascading mountain waterfall ribbons on surrounding cliff faces
  if (biome !== 'terai') {
    const fallGeo = new THREE.PlaneGeometry(18, 175, 1, 8);
    const fallMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      emissive: 0x7cbde8,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.72,
      roughness: 0.22,
      side: THREE.DoubleSide,
    });
    const mistGeo = new THREE.SphereGeometry(18, 10, 8);
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0xe6f4ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    for (let wi = 0; wi < 4; wi++) {
      const ang = wi * (Math.PI * 0.5) + 0.4 + rand() * 0.35;
      const wr = 535 + rand() * 55;
      const fall = new THREE.Mesh(fallGeo, fallMat);
      fall.position.set(Math.cos(ang) * wr, 84, Math.sin(ang) * wr);
      fall.lookAt(0, 56, 0);
      const mist = new THREE.Mesh(mistGeo, mistMat);
      mist.position.set(Math.cos(ang) * (wr - 12), 4, Math.sin(ang) * (wr - 12));
      mist.scale.set(1.8, 0.55, 1.4);
      group.add(fall, mist);
    }
    disposables.push(fallGeo, fallMat, mistGeo, mistMat);
  }

  // Working Nepal Traffic Police Signal Junctions with Zebra Crossings & Officers
  const trafficSignals: TrafficSignalRig[] = [];
  for (let i = 0; i < 3; i++) {
    const frac = i === 0 ? 0.24 : i === 1 ? 0.52 : 0.78;
    const idx = Math.min(sampleCount - 1, Math.max(8, Math.floor(sampleCount * frac)));
    const smp = samples[idx];
    const sig = buildTrafficSignal(smp.position, smp.tangent, halfWidth, idx, i * 7.3, disposables);
    group.add(sig.group);
    trafficSignals.push(sig);
  }

  // MotoGP Steel Truss Start / Finish Gantry with Glowing LED Light Bars
  const buildGantry = (smp: TrackSample, text: string) => {
    const gantry = new THREE.Group();
    gantry.position.copy(smp.position);
    gantry.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1d222a, roughness: 0.38, metalness: 0.78 });
    const pillarGeo = new THREE.BoxGeometry(0.65, 8.6, 0.65);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, gantryMat);
      p.position.set(side * (halfWidth + 0.95), 4.3, 0);
      gantry.add(p);
    }
    const bannerTex = createFinishBannerTexture(text);
    disposables.push(bannerTex);
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.52, metalness: 0.12 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.6, 2.2, 0.45), bannerMat);
    banner.position.set(0, 7.6, 0);
    gantry.add(banner);

    // Overhead starting light pods (glow nicely under bloom!)
    const lightPodGeo = new THREE.BoxGeometry(0.55, 0.32, 0.55);
    const lightPodMat = new THREE.MeshStandardMaterial({
      color: 0xffd26a,
      emissive: 0xff9e2c,
      emissiveIntensity: 0.95,
      roughness: 0.22,
    });
    for (let li = -2; li <= 2; li++) {
      const pod = new THREE.Mesh(lightPodGeo, lightPodMat);
      pod.position.set(li * 2.2, 6.25, 0.25);
      gantry.add(pod);
    }

    disposables.push(pillarGeo, gantryMat, bannerMat, lightPodGeo, lightPodMat);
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

  // Authentic Red & White MotoGP / Asphalt corner apex curb rumble strips
  const curbGeo = new THREE.BoxGeometry(0.65, 0.08, 3.0);
  const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xc22a22, roughness: 0.78 });
  const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeaecef, roughness: 0.78 });
  disposables.push(curbGeo, curbRedMat, curbWhiteMat);
  const curbPoints: Array<{ pos: THREE.Vector3; yaw: number; red: boolean }> = [];
  for (let i = 2; i < sampleCount - 2; i++) {
    const smp = samples[i];
    if (Math.abs(smp.curvature) > 0.017) {
      const innerSide = smp.curvature > 0 ? -1 : 1;
      curbPoints.push({
        pos: new THREE.Vector3(
          smp.position.x + smp.right.x * innerSide * (halfWidth - 0.15),
          smp.position.y + 0.03,
          smp.position.z + smp.right.z * innerSide * (halfWidth - 0.15)
        ),
        yaw: Math.atan2(smp.tangent.x, smp.tangent.z),
        red: i % 2 === 0,
      });
    }
  }
  const redCurbs = curbPoints.filter((c) => c.red);
  const whiteCurbs = curbPoints.filter((c) => !c.red);
  if (redCurbs.length > 0) {
    const inst = new THREE.InstancedMesh(curbGeo, curbRedMat, redCurbs.length);
    redCurbs.forEach((c, idx) => {
      dummy.position.copy(c.pos);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.computeBoundingSphere();
    group.add(inst);
  }
  if (whiteCurbs.length > 0) {
    const inst = new THREE.InstancedMesh(curbGeo, curbWhiteMat, whiteCurbs.length);
    whiteCurbs.forEach((c, idx) => {
      dummy.position.copy(c.pos);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // Regional Native Vegetation Accents: Tropical Palms & Golden Elephant Grass (Terai) OR Blooming Rhododendrons (Hills/Tea)
  if (regionProfile.zone === 'terai-jungle' || regionProfile.zone === 'lumbini-sacred') {
    for (let p = 0; p < 22; p++) {
      const smp = samples[Math.floor(rand() * sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const lat = side * (halfWidth + 7.5 + rand() * 28);
      const palm = createRegionalPalm(disposables, 0.85 + rand() * 0.45);
      palm.position.set(
        smp.position.x + smp.right.x * lat,
        smp.position.y - 0.5,
        smp.position.z + smp.right.z * lat
      );
      palm.rotation.y = rand() * Math.PI * 2;
      group.add(palm);
    }
    // Tall golden Terai Elephant Grass (`Kans`) clusters lining Chitwan/Lumbini shoulders
    const grassGeo = new THREE.ConeGeometry(0.45, 2.2, 5);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xb99e54, roughness: 0.94 });
    const gCount = 110;
    const gInst = new THREE.InstancedMesh(grassGeo, grassMat, gCount);
    for (let gi = 0; gi < gCount; gi++) {
      const smp = samples[Math.floor(rand() * sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const lat = side * (halfWidth + 3.2 + rand() * 9.5);
      dummy.position.set(
        smp.position.x + smp.right.x * lat,
        smp.position.y + 0.35,
        smp.position.z + smp.right.z * lat
      );
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
      dummy.scale.set(0.8 + rand() * 0.9, 0.65 + rand() * 0.95, 0.8 + rand() * 0.9);
      dummy.updateMatrix();
      gInst.setMatrixAt(gi, dummy.matrix);
    }
    gInst.computeBoundingSphere();
    group.add(gInst);
    disposables.push(grassGeo, grassMat);
  } else if (
    regionProfile.zone === 'tea-hills' ||
    regionProfile.zone === 'mid-hills' ||
    regionProfile.zone === 'valley-heritage'
  ) {
    // Iconic blooming Nepali Rhododendron (Lali Gurans) trees framing hill highways
    const rCount = regionProfile.zone === 'tea-hills' ? 18 : 14;
    for (let ri = 0; ri < rCount; ri++) {
      const smp = samples[Math.floor(rand() * sampleCount)];
      const side = rand() > 0.5 ? 1 : -1;
      const lat = side * (halfWidth + 8.5 + rand() * 24);
      const rhodo = createRhododendronTree(disposables, 0.82 + rand() * 0.48);
      rhodo.position.set(
        smp.position.x + smp.right.x * lat,
        smp.position.y - 0.9,
        smp.position.z + smp.right.z * lat
      );
      rhodo.rotation.y = rand() * Math.PI * 2;
      group.add(rhodo);
    }
  }

  // Regional Natural & Cultural Heritage Landmarks + Open-World Discovery Beacons
  const landmarks: OpenWorldLandmark[] = [];
  const beaconGeo = new THREE.CylinderGeometry(1.15, 2.2, 68, 12, 1, true);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xf4c661,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(beaconGeo, beaconMat);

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
    const faceRoadYaw = Math.atan2(-smp.right.x * side, -smp.right.z * side);
    if (i <= 3 || i === 5) {
      const lmKind = regionProfile.primaryLandmarks[(i - 1) % regionProfile.primaryLandmarks.length];
      const landmark = createHeritageLandmark(lmKind, disposables, lmKind === 'boudha' ? 1.0 : 1.12);
      const lx = smp.position.x + smp.right.x * side * (halfWidth + 16.5);
      const lz = smp.position.z + smp.right.z * side * (halfWidth + 16.5);
      const ly = groundHeightAt(lx, lz);
      landmark.position.set(lx, ly + 0.1, lz);
      landmark.rotation.y = faceRoadYaw;
      group.add(landmark);

      // Add Open-World Discovery Beacon pillar on each heritage site
      const beacon = new THREE.Mesh(beaconGeo, beaconMat.clone());
      disposables.push(beacon.material as THREE.Material);
      beacon.position.set(lx, ly + 34, lz);
      beacon.visible = false;
      group.add(beacon);
      const lmLabelMap: Record<string, string> = {
        boudha: 'Boudha Peace Stupa',
        pagoda: 'Newari Heritage Pagoda',
        mayadevi: 'Maya Devi Sacred Temple',
        machan: 'Chitwan Wildlife Machan',
        monastery: 'Mustang Monastery',
        teagarden: 'Ilam Tea Estate',
        maniwall: 'Khumbu Mani Prayer Wall',
      };
      landmarks.push({
        id: `lm-${i}-${lmKind}`,
        name: lmLabelMap[lmKind] ?? regionProfile.heritageLabel,
        position: new THREE.Vector3(lx, ly, lz),
        radius: 34,
        discovered: false,
        beaconMesh: beacon,
      });
    } else if (i % 4 === 0 && biome !== 'himalaya') {
      const teaShop = createTeaShop(1.05);
      const tx = smp.position.x + smp.right.x * side * (halfWidth + 11.5);
      const tz = smp.position.z + smp.right.z * side * (halfWidth + 11.5);
      teaShop.position.set(tx, groundHeightAt(tx, tz) + 0.15, tz);
      teaShop.rotation.y = faceRoadYaw;
      group.add(teaShop);
    } else {
      const house = createNepaliHillHouse(1.0 + rand() * 0.25);
      const hx = smp.position.x + smp.right.x * side * (halfWidth + 14.5);
      const hz = smp.position.z + smp.right.z * side * (halfWidth + 14.5);
      house.position.set(hx, groundHeightAt(hx, hz) - 0.1, hz);
      house.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z) + (rand() - 0.5) * 0.6;
      group.add(house);
    }
  }

  // Animated Nepali Villagers & Spectators wearing authentic regional traditional attire!
  const spectatorCount = 8;
  for (let si = 0; si < spectatorCount; si++) {
    const atFinish = si >= 4;
    const smp = atFinish ? samples[Math.max(0, sampleCount - 2)] : samples[Math.min(sampleCount - 1, 2)];
    const side = si % 2 === 0 ? 1 : -1;
    const lat = side * (halfWidth + 2.8 + (si % 4) * 1.15);
    const px = smp.position.x + smp.right.x * lat + smp.tangent.x * ((si % 4) * 2.1 - 3);
    const pz = smp.position.z + smp.right.z * lat + smp.tangent.z * ((si % 4) * 2.1 - 3);
    const py = Math.max(smp.position.y - 0.1, groundHeightAt(px, pz));
    const villager = createNepalVillager(regionProfile.zone, si, disposables, 'cheer');
    villager.basePos.set(px, py, pz);
    villager.root.position.copy(villager.basePos);
    villager.root.rotation.y = Math.atan2(-smp.right.x * side, -smp.right.z * side);
    group.add(villager.root);
    people.push(villager);
  }
  const walkerCount = 14;
  for (let wi = 0; wi < walkerCount; wi++) {
    const smp = samples[Math.floor(((wi + 0.3) / walkerCount) * (sampleCount - 1))];
    const side = wi % 2 === 0 ? -1 : 1;
    const lat = side * (halfWidth + 3.8 + (wi % 3) * 1.2);
    const px = smp.position.x + smp.right.x * lat;
    const pz = smp.position.z + smp.right.z * lat;
    const py = Math.max(smp.position.y - 0.15, groundHeightAt(px, pz));
    const villager = createNepalVillager(regionProfile.zone, wi + 8, disposables, 'walk');
    villager.basePos.set(px, py, pz);
    villager.walkDir.copy(smp.tangent).normalize();
    villager.root.position.copy(villager.basePos);
    group.add(villager.root);
    people.push(villager);
  }

  // Authentic Articulated Native Nepal Wildlife roaming visibly along roadsides & soaring overhead!
  const animalCount = 22;
  for (let ai = 0; ai < animalCount; ai++) {
    const species = regionProfile.wildlifeSpecies[ai % regionProfile.wildlifeSpecies.length];
    const smp = samples[Math.floor(((ai + 0.25) / animalCount) * (sampleCount - 1))];
    const side = ai % 2 === 0 ? 1 : -1;
    const isBird = species === 'monal';
    const lat = side * (halfWidth + (isBird ? 5 + rand() * 14 : 4.8 + rand() * 9.5));
    const animal = createNepalAnimal(species, disposables);
    animal.root.scale.multiplyScalar(isBird ? 1.45 : 1.32);
    const ax = smp.position.x + smp.right.x * lat;
    const az = smp.position.z + smp.right.z * lat;
    const baseY = isBird
      ? smp.position.y + 10 + rand() * 10
      : Math.max(smp.position.y - 0.15, groundHeightAt(ax, az));
    animal.basePos.set(ax, baseY, az);
    animal.root.position.copy(animal.basePos);
    animal.root.rotation.y = Math.atan2(-smp.right.x * side, -smp.right.z * side) + (rand() - 0.5) * 0.9;
    group.add(animal.root);
    wildlife.push(animal);
  }

  // Dramatic suspension cable bridge scenic landmark in hills/himalaya
  if (biome !== 'terai') {
    const midSmp = samples[Math.floor(sampleCount * 0.35)];
    const bridge = createSuspensionBridge();
    const bx = midSmp.position.x + midSmp.right.x * 46;
    const bz = midSmp.position.z + midSmp.right.z * 46;
    const by = groundHeightAt(bx, bz) + 2;
    bridge.position.set(bx, by, bz);
    bridge.rotation.y = Math.atan2(midSmp.tangent.x, midSmp.tangent.z);
    group.add(bridge);
    const bBeacon = new THREE.Mesh(beaconGeo, beaconMat.clone());
    disposables.push(bBeacon.material as THREE.Material);
    bBeacon.position.set(bx, by + 34, bz);
    bBeacon.visible = false;
    group.add(bBeacon);
    landmarks.push({
      id: 'lm-bridge',
      name: 'Himalayan Suspension Bridge',
      position: new THREE.Vector3(bx, by, bz),
      radius: 42,
      discovered: false,
      beaconMesh: bBeacon,
    });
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

  // Subway Surfers-style spinning embossed gold coin ribbons, apex lines & ramp-jump arcs
  const coins: TrackCoin[] = [];
  const coinCanvas = document.createElement('canvas');
  coinCanvas.width = 128;
  coinCanvas.height = 128;
  const cCtx = coinCanvas.getContext('2d');
  if (cCtx) {
    const grad = cCtx.createRadialGradient(54, 48, 8, 64, 64, 64);
    grad.addColorStop(0, '#fff2a6');
    grad.addColorStop(0.55, '#f2b729');
    grad.addColorStop(1, '#a86b08');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(64, 64, 64, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.strokeStyle = '#ffdf78';
    cCtx.lineWidth = 7;
    cCtx.beginPath();
    cCtx.arc(64, 64, 52, 0, Math.PI * 2);
    cCtx.stroke();
    cCtx.strokeStyle = '#9c6006';
    cCtx.lineWidth = 3;
    cCtx.beginPath();
    cCtx.arc(64, 64, 46, 0, Math.PI * 2);
    cCtx.stroke();
    // Stylized Himalayan peak / crown emblem in center
    cCtx.fillStyle = '#fff5bf';
    cCtx.beginPath();
    cCtx.moveTo(64, 30);
    cCtx.lineTo(84, 78);
    cCtx.lineTo(72, 78);
    cCtx.lineTo(64, 58);
    cCtx.lineTo(56, 78);
    cCtx.lineTo(44, 78);
    cCtx.closePath();
    cCtx.fill();
  }
  const coinFaceTex = new THREE.CanvasTexture(coinCanvas);
  coinFaceTex.colorSpace = THREE.SRGBColorSpace;

  const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 20);
  coinGeo.rotateX(Math.PI / 2);
  const coinSideMat = new THREE.MeshStandardMaterial({
    color: 0xffc83d,
    emissive: 0xffa812,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.92,
  });
  const coinFaceMat = new THREE.MeshStandardMaterial({
    map: coinFaceTex,
    emissive: 0xffb824,
    emissiveIntensity: 0.78,
    roughness: 0.16,
    metalness: 0.88,
  });
  const coinMats = [coinSideMat, coinFaceMat, coinFaceMat];
  disposables.push(coinFaceTex, coinGeo, coinSideMat, coinFaceMat);

  let cid = 0;
  const addCoin = (s: number, lane: number, yOffset: number) => {
    const clampedS = isClosed
      ? ((s % totalLength) + totalLength) % totalLength
      : THREE.MathUtils.clamp(s, 18, totalLength - 18);
    const clampedLane = THREE.MathUtils.clamp(lane, -0.78, 0.78);
    sampleAt(clampedS, tmpPos, tmpTan, tmpRight);
    const mesh = new THREE.Mesh(coinGeo, coinMats);
    mesh.position.set(
      tmpPos.x + tmpRight.x * clampedLane * (halfWidth - 1.8),
      tmpPos.y + yOffset,
      tmpPos.z + tmpRight.z * clampedLane * (halfWidth - 1.8)
    );
    mesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z) + cid * 0.35;
    group.add(mesh);
    coins.push({
      id: cid++,
      s: clampedS,
      lane: clampedLane,
      yOffset,
      mesh,
      collected: false,
    });
  };

  // Place coin arcs over every jump ramp
  for (const obs of obstacles) {
    if (obs.kind === 'ramp') {
      for (let k = -1; k <= 3; k++) {
        const arcS = obs.s + k * 4.5;
        const arcY = k < 0 ? 1.1 : 1.3 + Math.sin(((k + 0.5) / 4) * Math.PI) * 2.15;
        addCoin(arcS, obs.lane, arcY);
      }
    }
  }

  // Place Subway Surfers-style straight & sweeping racing-line coin ribbons
  const ribbonCount = 9;
  for (let r = 0; r < ribbonCount; r++) {
    const baseS = ((r + 0.55) / (ribbonCount + 0.35)) * totalLength;
    if (baseS < 42 || baseS > totalLength - 58) continue;
    const count = r % 2 === 0 ? 6 : 5;
    const startLane = (rand() * 2 - 1) * 0.62;
    const sweep = r % 3 === 0 ? -startLane * 1.15 : 0;
    for (let k = 0; k < count; k++) {
      const frac = count > 1 ? k / (count - 1) : 0;
      addCoin(baseS + k * 6.2, startLane + sweep * frac, 1.05);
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
    coins,
    regionProfile,
    wildlife,
    people,
    landmarks,
    trafficSignals,
    airport,
    shops,
    birds,
    groundHeightAt: (x: number, z: number) => liveMapTerrain.sampleHeightAt(x, z),
    setGroundMapMode: (m: GroundMapMode) => liveMapTerrain.setMode(m),
    getGroundMapMode: () => liveMapTerrain.getMode(),
    minimapPath,
    projectToMinimap,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
