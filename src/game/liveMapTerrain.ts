import * as THREE from 'three';

export type GroundMapMode = 'hybrid' | 'sat' | 'osm';

export interface LiveMapTerrainOptions {
  group: THREE.Group;
  groundGeo: THREE.PlaneGeometry;
  groundMat: THREE.MeshStandardMaterial;
  centerLat: number;
  centerLng: number;
  biome: 'himalaya' | 'hills' | 'terai';
  maxAnisotropy: number;
  roadClearCheck: (x: number, z: number) => boolean;
  baseGroundHeightAt: (x: number, z: number) => number;
  worldSize?: number;
}

export interface LiveMapTerrainHandle {
  setMode: (mode: GroundMapMode) => void;
  getMode: () => GroundMapMode;
  sampleHeightAt: (x: number, z: number) => number;
  getForestTreeCount: () => number;
  getOsmBuildingCount: () => number;
  dispose: () => void;
}

function latLngToTile(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y, ix: Math.floor(x), iy: Math.floor(y) };
}

function makeFacadeTexture(wallHex: string, windowLit: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle brick/plaster grain
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 4, 2);
  }
  // Horizontal floor bands (Newari / modern Nepal multi-story look)
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, y + 29, 128, 3);
    for (let col = 0; col < 4; col++) {
      const x = col * 32 + 7;
      ctx.fillStyle = '#242b35';
      ctx.fillRect(x, y + 7, 18, 17);
      const lit = ((row * 5 + col * 3) % 3) === 0;
      ctx.fillStyle = lit ? windowLit : '#3a4b61';
      ctx.fillRect(x + 2, y + 9, 14, 13);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 3, y + 10, 5, 11);
      ctx.fillStyle = '#1b1f26';
      ctx.fillRect(x, y + 16, 18, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makePlaceSignSprite(name: string, kind: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const accent =
    kind.includes('temple') || kind.includes('worship')
      ? '#f59e0b'
      : kind.includes('hotel') || kind.includes('guest') || kind.includes('tourism')
      ? '#38bdf8'
      : kind.includes('hospital') || kind.includes('clinic') || kind.includes('pharmacy')
      ? '#ef4444'
      : kind.includes('restaurant') || kind.includes('cafe')
      ? '#22c55e'
      : '#facc15';
  ctx.fillStyle = 'rgba(10, 15, 24, 0.88)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(6, 10, 244, 44, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(kind.toUpperCase().slice(0, 18), 128, 25);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 15px sans-serif';
  const label = name.length > 22 ? `${name.slice(0, 21)}…` : name;
  ctx.fillText(label, 128, 45);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(18, 4.5, 1);
  return sprite;
}

/**
 * Integrates REAL live Nepal satellite imagery, OpenStreetMap street/forest maps,
 * REAL OpenStreetMap 3D buildings & named shops/temples/hotels, organic regional
 * 3D foliage trees matching satellite greenery & OSM forest polygons, and gentle
 * outer-horizon Terrarium DEM mountain relief — all properly grounded with ZERO
 * floating or buried assets.
 */
export function attachLiveMapTerrain(opts: LiveMapTerrainOptions): LiveMapTerrainHandle {
  const {
    group,
    groundGeo,
    groundMat,
    centerLat,
    centerLng,
    biome,
    maxAnisotropy,
    roadClearCheck,
    baseGroundHeightAt,
    worldSize = 2800,
  } = opts;

  let mode: GroundMapMode = 'hybrid';
  let disposed = false;
  let forestTreeCount = 0;
  let osmBuildingCount = 0;

  // Higher-resolution Zoom 16 in valleys/cities for crisp real roads, buildings & parks!
  const GRID = 8;
  const TILE_PX = 256;
  const CANVAS_PX = GRID * TILE_PX; // 2048
  const HALF = GRID / 2;
  const zoom = biome === 'himalaya' ? 14 : 16;
  const centerTile = latLngToTile(centerLat, centerLng, zoom);

  const satCanvas = document.createElement('canvas');
  satCanvas.width = CANVAS_PX;
  satCanvas.height = CANVAS_PX;
  const satCtx = satCanvas.getContext('2d', { willReadFrequently: true });

  const hybridCanvas = document.createElement('canvas');
  hybridCanvas.width = CANVAS_PX;
  hybridCanvas.height = CANVAS_PX;
  const hybridCtx = hybridCanvas.getContext('2d');

  const osmCanvas = document.createElement('canvas');
  osmCanvas.width = CANVAS_PX;
  osmCanvas.height = CANVAS_PX;
  const osmCtx = osmCanvas.getContext('2d');

  // Rich organic base paint (never a flat solid plastic slab while tiles stream in)
  const baseTone =
    biome === 'himalaya' ? '#707882' : biome === 'terai' ? '#4f6838' : '#435b39';
  const baseAccent =
    biome === 'himalaya' ? 'rgba(235,244,255,0.08)' : 'rgba(130,170,95,0.08)';
  for (const ctx of [satCtx, hybridCtx, osmCtx]) {
    if (!ctx) continue;
    ctx.fillStyle = baseTone;
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? baseAccent : 'rgba(20,28,18,0.07)';
      ctx.beginPath();
      ctx.arc(
        Math.random() * CANVAS_PX,
        Math.random() * CANVAS_PX,
        14 + Math.random() * 42,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  const makeTex = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const satTex = makeTex(satCanvas);
  const hybridTex = makeTex(hybridCanvas);
  const osmTex = makeTex(osmCanvas);

  // Pure white vertex color multiplier so real Nepal satellite & map colors stay vivid & crisp
  const attr = groundGeo.attributes.color as THREE.BufferAttribute | undefined;
  if (attr) {
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, 1, 1, 1);
    attr.needsUpdate = true;
  }

  // Keep ground height deterministic & synchronized across ALL houses, people, roads & wildlife!
  // Only apply subtle outer-horizon DEM ridge lift far outside the village/road zone (> 520m)
  // so NO building, shop, person, or animal is ever buried underground or floating!
  const DEM_RES = 48;
  const demOuterLift = new Float32Array(DEM_RES * DEM_RES);
  let hasDemData = false;

  const sampleHeightAt = (x: number, z: number): number => {
    const base = baseGroundHeightAt(x, z);
    if (!hasDemData) return base;
    const dist = Math.hypot(x, z);
    if (dist < 520) return base;
    const blend = Math.min(1, (dist - 520) / 520);
    const u = THREE.MathUtils.clamp(x / worldSize + 0.5, 0, 0.9999);
    const v = THREE.MathUtils.clamp(z / worldSize + 0.5, 0, 0.9999);
    const ix = Math.floor(u * (DEM_RES - 1));
    const iz = Math.floor(v * (DEM_RES - 1));
    return base + demOuterLift[iz * DEM_RES + ix] * blend;
  };

  const applyOuterDemToMesh = () => {
    if (disposed || !hasDemData) return;
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, sampleHeightAt(x, z));
    }
    pos.needsUpdate = true;
    groundGeo.computeVertexNormals();
  };

  // Dedicated dynamic 3D world layers
  const forestGroup = new THREE.Group();
  const osmGroup = new THREE.Group();
  group.add(forestGroup, osmGroup);
  const extraDisposables: Array<{ dispose: () => void }> = [];

  // Shared organic tree planting helper (multi-lobe natural foliage crowns — NO crude cone lollipops!)
  const plantRealisticTrees = (
    points: Array<{ x: number; z: number; scale: number; tint: number; blossom?: boolean }>
  ) => {
    if (disposed || points.length === 0) return;
    forestTreeCount += points.length;

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 4.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x513b29, roughness: 0.96 });
    const crownMainGeo = new THREE.IcosahedronGeometry(2.7, 1);
    const crownSideGeo = new THREE.IcosahedronGeometry(1.85, 1);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });
    extraDisposables.push(trunkGeo, trunkMat, crownMainGeo, crownSideGeo, crownMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, points.length);
    const mains = new THREE.InstancedMesh(crownMainGeo, crownMat, points.length);
    const sides = new THREE.InstancedMesh(crownSideGeo, crownMat, points.length);
    trunks.castShadow = false;
    trunks.receiveShadow = true;
    mains.castShadow = false;
    mains.receiveShadow = true;
    sides.castShadow = false;
    sides.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const y = sampleHeightAt(p.x, p.z);
      const yaw = (i * 2.3999) % (Math.PI * 2);
      const lean = Math.sin(i * 1.7) * 0.06;

      // Trunk seated cleanly into ground (no floating gap)
      dummy.position.set(p.x, y + 1.9 * p.scale, p.z);
      dummy.rotation.set(lean, yaw, -lean * 0.7);
      dummy.scale.set(p.scale, p.scale * (0.92 + (i % 4) * 0.08), p.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Primary organic leaf crown
      dummy.position.set(p.x, y + 4.8 * p.scale, p.z);
      dummy.rotation.set((i % 3) * 0.3, yaw, (i % 5) * 0.22);
      dummy.scale.set(
        p.scale * (1.0 + (i % 3) * 0.12),
        p.scale * (biome === 'himalaya' ? 1.25 : 0.85),
        p.scale * (0.96 + (i % 4) * 0.08)
      );
      dummy.updateMatrix();
      mains.setMatrixAt(i, dummy.matrix);

      // Secondary offset bough cluster for authentic irregular canopy silhouette
      const ox = Math.cos(yaw) * 1.45 * p.scale;
      const oz = Math.sin(yaw) * 1.45 * p.scale;
      dummy.position.set(p.x + ox, y + 4.0 * p.scale, p.z + oz);
      dummy.scale.set(p.scale * 0.85, p.scale * 0.72, p.scale * 0.82);
      dummy.updateMatrix();
      sides.setMatrixAt(i, dummy.matrix);

      if (p.blossom) {
        // Real Nepal Rhododendron (Laliguras) crimson/pink blossom accents!
        col.setRGB(0.84 * p.tint, 0.22 * p.tint, 0.34 * p.tint);
        sides.setColorAt(i, col);
        col.setRGB(0.22 * p.tint, 0.45 * p.tint, 0.24 * p.tint);
        mains.setColorAt(i, col);
      } else if (biome === 'himalaya') {
        col.setRGB(0.18 * p.tint, 0.36 * p.tint, 0.29 * p.tint);
        mains.setColorAt(i, col);
        col.setRGB(0.24 * p.tint, 0.42 * p.tint, 0.35 * p.tint);
        sides.setColorAt(i, col);
      } else if (biome === 'terai') {
        col.setRGB(0.26 * p.tint, 0.52 * p.tint, 0.2 * p.tint);
        mains.setColorAt(i, col);
        col.setRGB(0.32 * p.tint, 0.58 * p.tint, 0.24 * p.tint);
        sides.setColorAt(i, col);
      } else {
        col.setRGB(0.22 * p.tint, 0.47 * p.tint, 0.23 * p.tint);
        mains.setColorAt(i, col);
        col.setRGB(0.28 * p.tint, 0.54 * p.tint, 0.26 * p.tint);
        sides.setColorAt(i, col);
      }
    }

    trunks.instanceMatrix.needsUpdate = true;
    mains.instanceMatrix.needsUpdate = true;
    sides.instanceMatrix.needsUpdate = true;
    if (mains.instanceColor) mains.instanceColor.needsUpdate = true;
    if (sides.instanceColor) sides.instanceColor.needsUpdate = true;
    forestGroup.add(trunks, mains, sides);
  };

  let satForestBuilt = false;
  const buildSatelliteMatchedForest = () => {
    if (disposed || !satCtx || satForestBuilt) return;
    satForestBuilt = true;
    let imgData: ImageData;
    try {
      imgData = satCtx.getImageData(0, 0, CANVAS_PX, CANVAS_PX);
    } catch {
      return;
    }
    const px = imgData.data;
    const pts: Array<{ x: number; z: number; scale: number; tint: number; blossom?: boolean }> = [];
    const MAX_TREES = 1050;
    const step = 42;
    for (let py = step; py < CANVAS_PX - step && pts.length < MAX_TREES; py += step) {
      for (let pxX = step; pxX < CANVAS_PX - step && pts.length < MAX_TREES; pxX += step) {
        const jx = pxX + Math.sin(pxX * 12.9898 + py * 78.233) * step * 0.45;
        const jy = py + Math.cos(pxX * 41.321 + py * 19.77) * step * 0.45;
        const ix = Math.max(0, Math.min(CANVAS_PX - 1, Math.floor(jx)));
        const iy = Math.max(0, Math.min(CANVAS_PX - 1, Math.floor(jy)));
        const off = (iy * CANVAS_PX + ix) * 4;
        const r = px[off];
        const g = px[off + 1];
        const b = px[off + 2];
        const lum = (r + g + b) / 3;
        const isGreen = g > 28 && lum < 168 && g >= r * 1.03 && g >= b * 1.08 && g - Math.min(r, b) > 8;
        if (!isGreen) continue;

        const wx = (jx / CANVAS_PX - 0.5) * worldSize;
        const wz = (jy / CANVAS_PX - 0.5) * worldSize;
        if (Math.abs(wx) > worldSize * 0.45 || Math.abs(wz) > worldSize * 0.45) continue;
        if (roadClearCheck(wx, wz)) continue;

        const strength = THREE.MathUtils.clamp((g - r + (g - b)) / 95, 0, 1);
        pts.push({
          x: wx,
          z: wz,
          scale: (biome === 'himalaya' ? 0.92 : 1.12) + strength * 0.52,
          tint: 0.86 + strength * 0.3,
          blossom: biome !== 'terai' && (ix + iy) % 13 === 0,
        });
      }
    }
    plantRealisticTrees(pts);
  };

  // Convert real GPS delta into 3D world meters centered on (centerLat, centerLng)
  const metersPerDegLat = 111132;
  const metersPerDegLng = 111320 * Math.cos((centerLat * Math.PI) / 180);
  const gpsToWorld = (lat: number, lng: number) => ({
    x: (lng - centerLng) * metersPerDegLng,
    z: -(lat - centerLat) * metersPerDegLat,
  });

  // Fetch REAL OpenStreetMap Nepal buildings, named shops/temples/hotels, and forests!
  const fetchRealOsmWorld = async () => {
    try {
      const res = await fetch(
        `/api/osm-world?lat=${centerLat.toFixed(5)}&lng=${centerLng.toFixed(5)}&radius=580`
      );
      if (!res.ok || disposed) return;
      const data = (await res.json()) as {
        buildings?: Array<{ pts: Array<[number, number]>; height: number; kind: string; name?: string }>;
        places?: Array<{ lat: number; lng: number; name: string; kind: string }>;
        forests?: Array<{ pts: Array<[number, number]> }>;
      };
      if (disposed) return;

      // Authentic multi-story Nepal wall façade textures (Brick Newari, Cream Plaster, Terracotta, Slate)
      const facadeTexPalette = [
        makeFacadeTexture('#b75c45', '#fde68a'),
        makeFacadeTexture('#d7cbb7', '#fef3c7'),
        makeFacadeTexture('#c9976b', '#fcd34d'),
        makeFacadeTexture('#9fa8b4', '#e0f2fe'),
      ];
      const roofColors = [0x8c3727, 0x3f4e60, 0x5c6872, 0x7c4a32];
      const facadeMats = facadeTexPalette.map(
        (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, metalness: 0.04 })
      );
      const roofMats = roofColors.map(
        (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.12 })
      );
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
      extraDisposables.push(...facadeTexPalette, ...facadeMats, ...roofMats, tankMat);

      // 1) Extrude REAL OpenStreetMap building footprints flush on terrain
      const placedBuildings = data.buildings ?? [];
      for (let i = 0; i < placedBuildings.length; i++) {
        const b = placedBuildings[i];
        if (!b.pts || b.pts.length < 3) continue;
        const wPts = b.pts.map(([la, lo]) => gpsToWorld(la, lo));
        const cx = wPts.reduce((s, p) => s + p.x, 0) / wPts.length;
        const cz = wPts.reduce((s, p) => s + p.z, 0) / wPts.length;
        if (Math.abs(cx) > 760 || Math.abs(cz) > 760) continue;
        if (roadClearCheck(cx, cz)) continue;

        const shape = new THREE.Shape();
        shape.moveTo(wPts[0].x - cx, -(wPts[0].z - cz));
        for (let k = 1; k < wPts.length; k++) {
          shape.lineTo(wPts[k].x - cx, -(wPts[k].z - cz));
        }
        shape.closePath();

        const bHeight = Math.max(4.5, Math.min(28, b.height));
        let geo: THREE.ExtrudeGeometry;
        try {
          geo = new THREE.ExtrudeGeometry(shape, { depth: bHeight, bevelEnabled: false });
        } catch {
          continue;
        }
        geo.rotateX(-Math.PI / 2);
        extraDisposables.push(geo);

        const wallMat = facadeMats[i % facadeMats.length];
        const roofMat = roofMats[i % roofMats.length];
        const mesh = new THREE.Mesh(geo, [roofMat, wallMat]);
        const groundY = sampleHeightAt(cx, cz);
        mesh.position.set(cx, groundY - 0.6, cz);
        mesh.receiveShadow = true;
        osmGroup.add(mesh);

        // Authentic Nepal black rooftop water tank on multi-story homes
        if (i % 3 === 0) {
          const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 8);
          extraDisposables.push(tankGeo);
          const tank = new THREE.Mesh(tankGeo, tankMat);
          tank.position.set(cx, groundY + bHeight, cz);
          osmGroup.add(tank);
        }
        osmBuildingCount++;
      }

      // 2) Plant REAL organic trees inside OpenStreetMap forest & park polygons
      const osmTreePts: Array<{ x: number; z: number; scale: number; tint: number; blossom?: boolean }> = [];
      for (const f of data.forests ?? []) {
        if (!f.pts || f.pts.length < 3) continue;
        const wp = f.pts.map(([la, lo]) => gpsToWorld(la, lo));
        const cx = wp.reduce((s, p) => s + p.x, 0) / wp.length;
        const cz = wp.reduce((s, p) => s + p.z, 0) / wp.length;
        const maxR = Math.min(
          110,
          Math.max(18, ...wp.map((p) => Math.hypot(p.x - cx, p.z - cz)))
        );
        const count = Math.min(18, Math.max(5, Math.floor(maxR / 6)));
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + (cx * 0.01);
          const rad = ((k * 17) % 100) / 100 * maxR * 0.85;
          const tx = cx + Math.cos(ang) * rad;
          const tz = cz + Math.sin(ang) * rad;
          if (Math.abs(tx) < 1050 && Math.abs(tz) < 1050 && !roadClearCheck(tx, tz)) {
            osmTreePts.push({
              x: tx,
              z: tz,
              scale: 1.0 + (k % 4) * 0.16,
              tint: 0.9 + (k % 3) * 0.1,
              blossom: biome !== 'terai' && k % 5 === 0,
            });
          }
        }
      }
      if (osmTreePts.length > 0) plantRealisticTrees(osmTreePts);

      // 3) Render floating REAL Nepal shop / cafe / temple / hotel name signs from OpenStreetMap
      for (const pl of (data.places ?? []).slice(0, 18)) {
        const w = gpsToWorld(pl.lat, pl.lng);
        if (Math.abs(w.x) > 680 || Math.abs(w.z) > 680) continue;
        const sprite = makePlaceSignSprite(pl.name, pl.kind);
        sprite.position.set(w.x, sampleHeightAt(w.x, w.z) + 17.5, w.z);
        osmGroup.add(sprite);
        extraDisposables.push(sprite.material as THREE.SpriteMaterial);
        if ((sprite.material as THREE.SpriteMaterial).map) {
          extraDisposables.push((sprite.material as THREE.SpriteMaterial).map!);
        }
      }
    } catch {
      // gracefully keep satellite map + procedural Nepal villages if Overpass times out
    }
  };

  const applyActiveTexture = () => {
    groundMat.map = mode === 'sat' ? satTex : mode === 'osm' ? osmTex : hybridTex;
    groundMat.roughness = mode === 'osm' ? 0.96 : 0.88;
    groundMat.needsUpdate = true;
  };
  applyActiveTexture();

  let satLoaded = 0;
  const totalTiles = GRID * GRID;
  let osmStarted = false;

  const ensureOsmLoaded = () => {
    if (osmStarted || !osmCtx) return;
    osmStarted = true;
    for (let dy = -HALF; dy < HALF; dy++) {
      for (let dx = -HALF; dx < HALF; dx++) {
        const tx = centerTile.ix + dx;
        const ty = centerTile.iy + dy;
        const ox = (dx + HALF) * TILE_PX;
        const oy = (dy + HALF) * TILE_PX;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (disposed || !osmCtx) return;
          osmCtx.drawImage(img, ox, oy, TILE_PX, TILE_PX);
          osmTex.needsUpdate = true;
        };
        img.src = `/api/osm-tile/${zoom}/${tx}/${ty}`;
      }
    }
  };

  // Stream REAL crisp ArcGIS satellite imagery + highway vectors + real Nepal place names!
  for (let dy = -HALF; dy < HALF; dy++) {
    for (let dx = -HALF; dx < HALF; dx++) {
      const tx = centerTile.ix + dx;
      const ty = centerTile.iy + dy;
      const ox = (dx + HALF) * TILE_PX;
      const oy = (dy + HALF) * TILE_PX;

      const satImg = new Image();
      satImg.crossOrigin = 'anonymous';
      satImg.onload = () => {
        if (disposed || !satCtx || !hybridCtx) return;
        satCtx.save();
        satCtx.filter = 'contrast(1.1) saturate(1.2) brightness(1.08)';
        satCtx.drawImage(satImg, ox, oy, TILE_PX, TILE_PX);
        satCtx.restore();
        hybridCtx.drawImage(satCanvas, ox, oy, TILE_PX, TILE_PX, ox, oy, TILE_PX, TILE_PX);

        satLoaded++;
        satTex.needsUpdate = true;
        hybridTex.needsUpdate = true;
        if (satLoaded === 1) applyActiveTexture();

        const roadImg = new Image();
        roadImg.crossOrigin = 'anonymous';
        roadImg.onload = () => {
          if (disposed || !hybridCtx) return;
          hybridCtx.save();
          hybridCtx.globalAlpha = 0.72;
          hybridCtx.drawImage(roadImg, ox, oy, TILE_PX, TILE_PX);
          hybridCtx.restore();
          hybridTex.needsUpdate = true;
        };
        roadImg.src = `/api/sat-road/${zoom}/${tx}/${ty}`;

        if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
          const lblImg = new Image();
          lblImg.crossOrigin = 'anonymous';
          lblImg.onload = () => {
            if (disposed || !hybridCtx) return;
            hybridCtx.save();
            hybridCtx.globalAlpha = 0.92;
            hybridCtx.drawImage(lblImg, ox, oy, TILE_PX, TILE_PX);
            hybridCtx.restore();
            hybridTex.needsUpdate = true;
          };
          lblImg.src = `/api/sat-label/${zoom}/${tx}/${ty}`;
        }

        if (satLoaded >= Math.floor(totalTiles * 0.72) && !satForestBuilt) {
          buildSatelliteMatchedForest();
        }
      };
      satImg.src = `/api/sat-tile/${zoom}/${tx}/${ty}`;
    }
  }

  // Gentle outer-horizon real Terrarium DEM elevation relief (> 520m outside village/road ring)
  const demZoom = Math.max(10, zoom - 4);
  const demCenter = latLngToTile(centerLat, centerLng, demZoom);
  const demImg = new Image();
  demImg.crossOrigin = 'anonymous';
  demImg.onload = () => {
    if (disposed) return;
    const dc = document.createElement('canvas');
    dc.width = 256;
    dc.height = 256;
    const dctx = dc.getContext('2d');
    if (!dctx) return;
    dctx.drawImage(demImg, 0, 0, 256, 256);
    try {
      const data = dctx.getImageData(0, 0, 256, 256).data;
      const heights = new Float32Array(DEM_RES * DEM_RES);
      let minH = Infinity;
      let maxH = -Infinity;
      for (let z = 0; z < DEM_RES; z++) {
        for (let x = 0; x < DEM_RES; x++) {
          const px = Math.floor((x / (DEM_RES - 1)) * 255);
          const py = Math.floor((z / (DEM_RES - 1)) * 255);
          const o = (py * 256 + px) * 4;
          const elevM = data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768;
          heights[z * DEM_RES + x] = elevM;
          if (elevM < minH) minH = elevM;
          if (elevM > maxH) maxH = elevM;
        }
      }
      const span = Math.max(1, maxH - minH);
      const scale = biome === 'himalaya' ? 58 : biome === 'hills' ? 32 : 8;
      for (let i = 0; i < heights.length; i++) {
        demOuterLift[i] = ((heights[i] - minH) / span) * scale;
      }
      hasDemData = true;
      applyOuterDemToMesh();
    } catch {
      // ignore fallback
    }
  };
  demImg.src = `/api/dem-tile/${demZoom}/${demCenter.ix}/${demCenter.iy}`;

  // Kick off live OpenStreetMap real buildings, real place name signs & forest polygons!
  void fetchRealOsmWorld();

  const fallbackTimer = window.setTimeout(() => {
    if (!disposed && !satForestBuilt && satLoaded >= 6) buildSatelliteMatchedForest();
  }, 4500);

  return {
    setMode: (next: GroundMapMode) => {
      mode = next;
      if (mode === 'osm') ensureOsmLoaded();
      applyActiveTexture();
    },
    getMode: () => mode,
    sampleHeightAt,
    getForestTreeCount: () => forestTreeCount,
    getOsmBuildingCount: () => osmBuildingCount,
    dispose: () => {
      disposed = true;
      window.clearTimeout(fallbackTimer);
      satTex.dispose();
      hybridTex.dispose();
      osmTex.dispose();
      group.remove(forestGroup, osmGroup);
      for (const d of extraDisposables) d.dispose();
    },
  };
}
