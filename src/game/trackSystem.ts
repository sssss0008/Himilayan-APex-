import * as THREE from 'three';
import type { RaceStage, TerrainBiome } from '../data/nepalCities';
import {
  createBoostPadTexture,
  createFinishBannerTexture,
  createPrayerFlagTexture,
  createRoadTextures,
  createTerrainTexture,
} from './textures';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  s: number; // arc length in meters
}

export interface TrackObstacle {
  id: number;
  s: number;
  lane: number; // -1 to 1 across drivable road
  kind: 'rock' | 'barrel' | 'boost';
  radius: number;
  mesh: THREE.Object3D;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  roadWidth: number;
  halfWidth: number;
  samples: TrackSample[];
  sampleAt: (s: number, outPos: THREE.Vector3, outTan: THREE.Vector3, outRight: THREE.Vector3) => number;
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

function createHimalayaStupa(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85, metalness: 0.02 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5b700, roughness: 0.25, metalness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.65 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 5.6), baseMat);
  plinth.position.y = 0.7;
  g.add(plinth);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    baseMat
  );
  dome.position.y = 1.25;
  g.add(dome);

  const harmika = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.75, 1.15), goldMat);
  harmika.position.y = 3.65;
  g.add(harmika);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.2, 12), goldMat);
  spire.position.y = 5.1;
  g.add(spire);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.09, 6, 20), trimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.45;
  g.add(ring);

  g.scale.setScalar(scale);
  return g;
}

export function buildTrack(
  stage: RaceStage,
  maxAnisotropy: number,
  wetness: number
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = seededRandom(hashString(`${stage.originId}-${stage.destinationId}`));
  const biome: TerrainBiome = stage.biome;
  const roadWidth = 13.6;
  const halfWidth = roadWidth / 2;

  // Build organic closed loop control points driven by stage seed & biome
  const numCtrl = biome === 'terai' ? 14 : 18;
  const baseRadius = biome === 'terai' ? 255 : biome === 'hills' ? 235 : 225;
  const wobbleAmp = biome === 'terai' ? 32 : biome === 'hills' ? 68 : 78;
  const elevAmp = biome === 'terai' ? 4.5 : biome === 'hills' ? 18 : 29;

  const ctrlPoints: THREE.Vector3[] = [];
  for (let i = 0; i < numCtrl; i++) {
    const angle = (i / numCtrl) * Math.PI * 2;
    // Keep start/finish straight clean around angle = 0
    const straightFactor = Math.min(1, Math.min(i, numCtrl - i) / 2.2);
    const wave =
      Math.sin(angle * 3 + rand() * 0.6) * wobbleAmp * 0.55 +
      Math.cos(angle * 5 - 0.5) * wobbleAmp * 0.35;
    const r = baseRadius + wave * straightFactor;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y =
      straightFactor *
      (Math.sin(angle * 2 + 0.4) * elevAmp * 0.6 +
        Math.cos(angle * 4) * elevAmp * 0.35 +
        elevAmp * 0.35);
    ctrlPoints.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(ctrlPoints, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const sampleCount = 420;
  const samples: TrackSample[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    const prevTan = curve.getTangentAt((u - 1 / sampleCount + 1) % 1).normalize();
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
      .join(' ') + ' Z';

  // Fast arc-length sampler with zero GC allocations
  const sampleAt = (
    s: number,
    outPos: THREE.Vector3,
    outTan: THREE.Vector3,
    outRight: THREE.Vector3
  ): number => {
    const wrapped = ((s % totalLength) + totalLength) % totalLength;
    const f = (wrapped / totalLength) * sampleCount;
    const i0 = Math.floor(f) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const t = f - Math.floor(f);
    const a = samples[i0];
    const b = samples[i1];
    outPos.lerpVectors(a.position, b.position, t);
    outTan.lerpVectors(a.tangent, b.tangent, t).normalize();
    outRight.crossVectors(outTan, worldUp).normalize();
    return THREE.MathUtils.lerp(a.curvature, b.curvature, t);
  };

  // Build Road Ribbon + Side Retaining Shoulders
  const roadTex = createRoadTextures(maxAnisotropy, wetness);
  disposables.push(roadTex.map, roadTex.roughnessMap, roadTex.bumpMap);

  const vertCount = (sampleCount + 1) * 2;
  const roadPos = new Float32Array(vertCount * 3);
  const roadUv = new Float32Array(vertCount * 2);
  const roadIdx: number[] = [];

  const shoulderVerts: number[] = [];
  const shoulderIdx: number[] = [];

  const skirtDepth = 22;
  for (let i = 0; i <= sampleCount; i++) {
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

    const vCoord = (i / sampleCount) * (totalLength / 18);
    roadUv[vi * 2] = 0;
    roadUv[vi * 2 + 1] = vCoord;
    roadUv[(vi + 1) * 2] = 1;
    roadUv[(vi + 1) * 2 + 1] = vCoord;

    // Retaining cliff/embankment skirts sloping outward
    const outDist = 14;
    const sBase = i * 4;
    shoulderVerts.push(
      lx, ly - 0.05, lz,
      lx - smp.right.x * outDist, ly - skirtDepth, lz - smp.right.z * outDist,
      rx, ry - 0.05, rz,
      rx + smp.right.x * outDist, ry - skirtDepth, rz + smp.right.z * outDist
    );

    if (i < sampleCount) {
      roadIdx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      const nBase = (i + 1) * 4;
      // Left embankment
      shoulderIdx.push(sBase, sBase + 1, nBase, sBase + 1, nBase + 1, nBase);
      // Right embankment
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
    bumpScale: 0.04,
    roughness: wetness > 0.2 ? 0.42 : 0.88,
    metalness: wetness > 0.2 ? 0.22 : 0.04,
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
    color: biome === 'himalaya' ? 0x64748b : biome === 'terai' ? 0x5c6f3e : 0x456241,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);
  disposables.push(skirtGeo, skirtMat);

  // Broad continuous natural valley floor below road so no void is ever visible
  const groundGeo = new THREE.PlaneGeometry(2400, 2400, 36, 36);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    const distFromCenter = Math.hypot(x, z);
    const hillLift =
      distFromCenter > 330
        ? Math.pow((distFromCenter - 330) / 180, 1.45) *
          (biome === 'himalaya' ? 68 : biome === 'hills' ? 38 : 16)
        : -9;
    const ripple =
      Math.sin(x * 0.012) * Math.cos(z * 0.011) * (biome === 'terai' ? 3 : 10);
    gp.setY(i, hillLift + ripple - 12);
  }
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.95,
    metalness: 0.01,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  // Distant Himalayan snow-capped peak ring (natural outdoor horizon)
  const peakCount = 26;
  const peakGeo = new THREE.ConeGeometry(130, 320, 7);
  const peakMat = new THREE.MeshStandardMaterial({
    color: biome === 'himalaya' ? 0xcbd5e1 : 0x94a3b8,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const snowCapGeo = new THREE.ConeGeometry(78, 175, 7);
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.72,
    metalness: 0.06,
    flatShading: true,
  });
  const peakInst = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
  const snowInst = new THREE.InstancedMesh(snowCapGeo, snowCapMat, peakCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < peakCount; i++) {
    const a = (i / peakCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const dist = 620 + rand() * 340;
    const scaleH =
      biome === 'himalaya' ? 0.9 + rand() * 0.95 : biome === 'hills' ? 0.55 + rand() * 0.65 : 0.28 + rand() * 0.28;
    const scaleW = 0.85 + rand() * 0.9;
    const px = Math.cos(a) * dist;
    const pz = Math.sin(a) * dist;
    dummy.position.set(px, scaleH * 115 - 24, pz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scaleW, scaleH, scaleW);
    dummy.updateMatrix();
    peakInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, scaleH * 200 - 22, pz);
    dummy.scale.set(scaleW * 0.96, scaleH * 0.82, scaleW * 0.96);
    dummy.updateMatrix();
    snowInst.setMatrixAt(i, dummy.matrix);
  }
  peakInst.computeBoundingSphere();
  snowInst.computeBoundingSphere();
  group.add(peakInst, snowInst);
  disposables.push(peakGeo, peakMat, snowCapGeo, snowCapMat);

  // Guardrail posts along both edges (InstancedMesh)
  const postStep = 4;
  const postCount = Math.floor(sampleCount / postStep) * 2;
  const postGeo = new THREE.BoxGeometry(0.18, 0.92, 0.18);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.25 });
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const postColor = new THREE.Color();
  let pi = 0;
  for (let i = 0; i < sampleCount; i += postStep) {
    const smp = samples[i];
    for (const side of [-1, 1]) {
      const offset = side * (halfWidth + 0.38);
      dummy.position.set(
        smp.position.x + smp.right.x * offset,
        smp.position.y + 0.46,
        smp.position.z + smp.right.z * offset
      );
      dummy.rotation.set(0, Math.atan2(smp.tangent.x, smp.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pi, dummy.matrix);
      postColor.setHex((i / postStep) % 3 === 0 ? 0xf59e0b : 0xf1f5f9);
      postInst.setColorAt(pi, postColor);
      pi++;
    }
  }
  postInst.computeBoundingSphere();
  group.add(postInst);
  disposables.push(postGeo, postMat);

  // Instanced Biome Trees (trunk + foliage canopy with ±15% scale & tint variation)
  const treeCount = biome === 'himalaya' ? 95 : 185;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const canopyGeo =
    biome === 'terai'
      ? new THREE.DodecahedronGeometry(2.6, 0)
      : new THREE.ConeGeometry(2.2, 6.2, 7);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    flatShading: true,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const tint = new THREE.Color();
  let placedTrees = 0;

  for (let i = 0; i < treeCount * 2 && placedTrees < treeCount; i++) {
    const smp = samples[Math.floor(rand() * sampleCount)];
    const side = rand() > 0.5 ? 1 : -1;
    const lateral = side * (halfWidth + 8 + rand() * 38);
    const tx = smp.position.x + smp.right.x * lateral;
    const tz = smp.position.z + smp.right.z * lateral;
    const ty = smp.position.y - Math.max(0, (Math.abs(lateral) - halfWidth) * 0.14);
    const s = 0.82 + rand() * 0.42;

    dummy.position.set(tx, ty + 1.4 * s, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(tx, ty + (biome === 'terai' ? 3.9 : 4.5) * s, tz);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);

    if (biome === 'himalaya') {
      tint.setHex(rand() > 0.25 ? 0x2f544d : 0xdbeafe);
    } else if (biome === 'terai') {
      tint.setHex(rand() > 0.3 ? 0x3b7a3d : 0x5c8f3e);
    } else {
      // Mid-hills: emerald pine + occasional Nepal rhododendron (laligurans) crimson bloom!
      tint.setHex(rand() > 0.14 ? (rand() > 0.5 ? 0x2e6b43 : 0x3d7d47) : 0xc81e3b);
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

  // Checkered Start / Finish Gantry
  const startSmp = samples[0];
  const gantry = new THREE.Group();
  gantry.position.copy(startSmp.position);
  gantry.rotation.y = Math.atan2(startSmp.tangent.x, startSmp.tangent.z);

  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });
  const pillarGeo = new THREE.BoxGeometry(0.65, 8.2, 0.65);
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(pillarGeo, gantryMat);
    p.position.set(side * (halfWidth + 0.9), 4.1, 0);
    gantry.add(p);
  }
  const bannerTex = createFinishBannerTexture(stage.name);
  disposables.push(bannerTex);
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.4, 2.2, 0.45), bannerMat);
  banner.position.set(0, 7.6, 0);
  gantry.add(banner);
  group.add(gantry);
  disposables.push(pillarGeo, gantryMat, bannerMat);

  // Authentic Nepali Prayer Flag Arches & Stupa Landmarks along the route
  const flagTex = createPrayerFlagTexture();
  disposables.push(flagTex);
  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.88 });
  const flagGeo = new THREE.PlaneGeometry(roadWidth + 1.6, 1.45);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 7.4, 8);
  disposables.push(flagMat, poleMat, flagGeo, poleGeo);

  const archCount = 8;
  for (let i = 1; i < archCount; i++) {
    const smp = samples[Math.floor((i / archCount) * sampleCount)];
    const arch = new THREE.Group();
    arch.position.copy(smp.position);
    arch.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side * (halfWidth + 0.85), 3.7, 0);
      arch.add(pole);
    }
    const bannerPlane = new THREE.Mesh(flagGeo, flagMat);
    bannerPlane.position.set(0, 6.75, 0);
    arch.add(bannerPlane);
    group.add(arch);

    // Place a scenic white/gold stupa nearby every other gate
    if (i % 2 === 1) {
      const stupa = createHimalayaStupa(1.15);
      const side = i % 4 === 1 ? 1 : -1;
      stupa.position.set(
        smp.position.x + smp.right.x * side * (halfWidth + 11.5),
        smp.position.y - 0.6,
        smp.position.z + smp.right.z * side * (halfWidth + 11.5)
      );
      group.add(stupa);
    }
  }

  // Gameplay Obstacles & Nitro Boost Pads along track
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
  const boostGeo = new THREE.PlaneGeometry(3.2, 7.6);
  const rockMat = new THREE.MeshStandardMaterial({
    color: biome === 'himalaya' ? 0x64748b : 0x78716c,
    roughness: 0.92,
    flatShading: true,
  });
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.52,
    metalness: 0.25,
  });
  const barrelGeo = new THREE.CylinderGeometry(0.56, 0.58, 1.35, 10);
  disposables.push(boostMat, boostGeo, rockMat, rockGeo, barrelMat, barrelGeo);

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const obstacleSlots = 16 + stage.difficulty * 3;
  let oid = 0;

  for (let i = 1; i <= obstacleSlots; i++) {
    const s = (i / (obstacleSlots + 1)) * totalLength;
    if (s < 55 || s > totalLength - 55) continue;
    sampleAt(s, tmpPos, tmpTan, tmpRight);
    const lane = (rand() * 2 - 1) * 0.68;

    if (i % 3 === 0) {
      // Glowing Nitro Boost Pad
      const padMesh = new THREE.Mesh(boostGeo, boostMat);
      padMesh.position.set(
        tmpPos.x + tmpRight.x * lane * (halfWidth - 2.1),
        tmpPos.y + 0.09,
        tmpPos.z + tmpRight.z * lane * (halfWidth - 2.1)
      );
      padMesh.rotation.order = 'YXZ';
      padMesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      padMesh.rotation.x = -Math.PI / 2;
      group.add(padMesh);

      obstacles.push({
        id: oid++,
        s,
        lane,
        kind: 'boost',
        radius: 1.9,
        mesh: padMesh,
      });
    } else {
      const isRock = biome !== 'terai' && rand() > 0.45;
      const obsMesh = new THREE.Mesh(
        isRock ? rockGeo : barrelGeo,
        isRock ? rockMat : barrelMat
      );
      obsMesh.position.set(
        tmpPos.x + tmpRight.x * lane * (halfWidth - 2.2),
        tmpPos.y + (isRock ? 0.72 : 0.68),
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
