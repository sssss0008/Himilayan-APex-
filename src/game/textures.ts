import * as THREE from 'three';
import type { BikeLivery, TerrainBiome } from '../data/nepalCities';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

/** Generate a tangent-space normal map from a grayscale heightfield canvas via Sobel filter. */
function buildNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const normTex = new THREE.CanvasTexture(outCanvas);
  normTex.wrapS = THREE.ClampToEdgeWrapping;
  normTex.wrapT = THREE.RepeatWrapping;
  normTex.anisotropy = maxAnisotropy;
  return normTex;
}

export function createRoadTextures(
  maxAnisotropy: number,
  wetness: number,
  biome: TerrainBiome
): RoadTextureSet {
  const width = 1024;
  const height = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const baseTone = Math.round(48 - wetness * 18);
  ctx.fillStyle = `rgb(${baseTone}, ${baseTone + 2}, ${baseTone + 5})`;
  ctx.fillRect(0, 0, width, height);

  // Subtle longitudinal tarmac paver bands for realistic highway depth
  for (let band = 0; band < 4; band++) {
    const shade = band % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillStyle = shade;
    ctx.fillRect(band * (width / 4), 0, width / 4, height);
  }

  // High-density multi-scale mineral aggregate speckles (crisp close to camera!)
  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const delta = (Math.random() - 0.48) * 38;
    const v = Math.max(14, Math.min(138, baseTone + delta));
    const s = Math.random() > 0.88 ? 3.2 : Math.random() > 0.5 ? 2 : 1.2;
    ctx.fillStyle = `rgba(${v}, ${v + 1}, ${v + 3}, 0.58)`;
    ctx.fillRect(x, y, s, s);
  }

  // Longitudinal rubberized racing lines with soft edges
  for (const cx of [315, 709]) {
    const g = ctx.createLinearGradient(cx - 110, 0, cx + 110, 0);
    g.addColorStop(0, 'rgba(12,14,18,0)');
    g.addColorStop(0.5, `rgba(10,12,16,${0.34 + wetness * 0.22})`);
    g.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 110, 0, 220, height);
  }

  // Authentic Himalayan shoulder gravel / dust fade
  const dustColor =
    biome === 'himalaya'
      ? 'rgba(126, 128, 124, '
      : biome === 'terai'
      ? 'rgba(134, 108, 72, '
      : 'rgba(108, 96, 78, ';
  const leftGrad = ctx.createLinearGradient(0, 0, 124, 0);
  leftGrad.addColorStop(0, `${dustColor}0.82)`);
  leftGrad.addColorStop(0.45, `${dustColor}0.28)`);
  leftGrad.addColorStop(1, `${dustColor}0)`);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 124, height);

  const rightGrad = ctx.createLinearGradient(width - 124, 0, width, 0);
  rightGrad.addColorStop(0, `${dustColor}0)`);
  rightGrad.addColorStop(0.55, `${dustColor}0.28)`);
  rightGrad.addColorStop(1, `${dustColor}0.82)`);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(width - 124, 0, 124, height);

  // Subtle asphalt crack repair tar seams
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.7)';
  ctx.lineWidth = 3;
  for (let c = 0; c < 8; c++) {
    ctx.beginPath();
    let cx = 120 + Math.random() * (width - 240);
    let cy = Math.random() * height;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 60;
      cy += 22 + Math.random() * 34;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Faint wet puddle dark patches
  if (wetness > 0.12) {
    for (let i = 0; i < 10; i++) {
      const px = 110 + Math.random() * (width - 220);
      const py = Math.random() * height;
      const rx = 38 + Math.random() * 76;
      const ry = 55 + Math.random() * 110;
      const pg = ctx.createRadialGradient(px, py, 8, px, py, Math.max(rx, ry));
      pg.addColorStop(0, 'rgba(8, 12, 18, 0.42)');
      pg.addColorStop(1, 'rgba(8, 12, 18, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp double-coated white motorsport shoulder lines
  ctx.fillStyle = 'rgba(236, 239, 244, 0.88)';
  ctx.fillRect(58, 0, 18, height);
  ctx.fillRect(width - 76, 0, 18, height);

  // Subtle asphalt wear speckles across white lines
  for (let i = 0; i < 720; i++) {
    ctx.fillStyle = `rgba(${baseTone}, ${baseTone + 2}, ${baseTone + 5}, 0.52)`;
    ctx.fillRect(
      Math.random() > 0.5 ? 54 + Math.random() * 24 : width - 78 + Math.random() * 24,
      Math.random() * height,
      4,
      7
    );
  }

  // Center dashed amber highway line with crisp shadow halo
  for (let y = 0; y < height; y += 170) {
    ctx.fillStyle = 'rgba(20, 20, 22, 0.45)';
    ctx.fillRect(width / 2 - 11, y + 24, 22, 96);
    ctx.fillStyle = 'rgba(235, 178, 42, 0.94)';
    ctx.fillRect(width / 2 - 8, y + 26, 16, 92);
  }

  // High-contrast MotoGP/mountain alternating red-white rumble curb blocks along outer edges
  const curbH = 64;
  for (let y = 0; y < height; y += curbH) {
    const isRed = Math.floor(y / curbH) % 2 === 0;
    ctx.fillStyle = isRed ? '#b6241f' : '#e6e3dc';
    ctx.fillRect(0, y, 42, curbH);
    ctx.fillRect(width - 42, y, 42, curbH);
    // Beveled inner shadow seam
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(38, y, 4, curbH);
    ctx.fillRect(width - 42, y, 4, curbH);
    // Scuff tire marks on curbs
    if (Math.random() > 0.45) {
      ctx.fillStyle = 'rgba(18, 20, 24, 0.25)';
      ctx.fillRect(20, y + 8, 18, curbH - 16);
      ctx.fillRect(width - 38, y + 8, 18, curbH - 16);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // High-contrast Roughness map (glossy wet tire tracks & puddles vs matte aggregate)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  const baseRough = Math.round(216 - wetness * 150);
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, 512, 512);

  // Polished rubberized racing lines reflect sky & brake lights
  const trackR = Math.max(30, baseRough - 68);
  rCtx.fillStyle = `rgb(${trackR},${trackR},${trackR})`;
  rCtx.fillRect(102, 0, 108, 512);
  rCtx.fillRect(302, 0, 108, 512);

  for (let i = 0; i < 8000; i++) {
    const d = Math.max(12, Math.min(248, baseRough + (Math.random() - 0.5) * 48));
    rCtx.fillStyle = `rgb(${d},${d},${d})`;
    rCtx.fillRect(Math.random() * 512, Math.random() * 512, 2.5, 2.5);
  }

  if (wetness > 0.12) {
    rCtx.fillStyle = 'rgb(14,14,14)';
    for (let i = 0; i < 16; i++) {
      rCtx.beginPath();
      rCtx.ellipse(
        60 + Math.random() * 392,
        Math.random() * 512,
        24 + Math.random() * 52,
        36 + Math.random() * 82,
        0,
        0,
        Math.PI * 2
      );
      rCtx.fill();
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  // Height / Bump canvas with rumble-strip sawtooth ribs & mineral grit
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16000; i++) {
    const v = 54 + Math.floor(Math.random() * 148);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Rumble-curb raised stripes
  for (let y = 0; y < 512; y += 32) {
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(0, y, 21, 16);
    bCtx.fillRect(491, y, 21, 16);
    bCtx.fillStyle = '#585858';
    bCtx.fillRect(0, y + 16, 21, 16);
    bCtx.fillRect(491, y + 16, 21, 16);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = buildNormalMapFromHeight(bumpCanvas, wetness > 0.3 ? 1.45 : 2.35, maxAnisotropy);

  return { map, roughnessMap, bumpMap, normalMap };
}

export function createTerrainTexture(
  biome: TerrainBiome,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const base =
    biome === 'himalaya'
      ? '#4e555e'
      : biome === 'terai'
      ? '#3d5130'
      : '#2d4528';
  const palette =
    biome === 'himalaya'
      ? ['#575d63', '#6b7075', '#828588', '#3f4b3b', '#bac4cf', '#d7dfe8']
      : biome === 'terai'
      ? ['#4a5e32', '#5f7339', '#8a7a4f', '#2f4526', '#728246', '#9d8c5b']
      : ['#2b4726', '#385831', '#4f683c', '#20361e', '#6f6948', '#455939'];

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Broad satellite-like organic land cover patches (forest canopies, meadows, rock faces)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rx = 14 + Math.random() * 44;
    const ry = 10 + Math.random() * 34;
    const rot = Math.random() * Math.PI;
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.2 + Math.random() * 0.24;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine canopy / scree speckle texture for crisp closeness near the road & runway
  for (let i = 0; i < 9500; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.16 + Math.random() * 0.28;
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 2 + Math.random() * (biome === 'himalaya' ? 14 : 9);
    const h = 2 + Math.random() * (biome === 'himalaya' ? 7 : 6);
    ctx.fillRect(x, y, w, h);
  }

  if (biome === 'hills') {
    // Nepali terraced rice paddies & hillside contour bands
    for (let y = 12; y < 512; y += 22) {
      ctx.strokeStyle = y % 44 === 0 ? 'rgba(130, 146, 86, 0.34)' : 'rgba(26, 38, 22, 0.42)';
      ctx.lineWidth = y % 44 === 0 ? 3.2 : 1.9;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 24) {
        const wy = y + Math.sin(x * 0.018 + y * 0.12) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Subtle village farm plot grid
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 36; i++) {
      const gx = Math.floor(Math.random() * 14) * 34;
      const gy = Math.floor(Math.random() * 14) * 34;
      ctx.fillStyle = i % 2 === 0 ? '#748449' : '#9c8b5e';
      ctx.fillRect(gx, gy, 18 + Math.random() * 18, 12 + Math.random() * 16);
    }
  } else if (biome === 'terai') {
    // Patchwork farmland parcels like aerial Google Maps over Chitwan / Lumbini
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < 95; i++) {
      const gx = Math.random() * 480;
      const gy = Math.random() * 480;
      ctx.fillStyle = i % 3 === 0 ? '#768c44' : i % 3 === 1 ? '#9d8a55' : '#35522c';
      ctx.fillRect(gx, gy, 16 + Math.random() * 34, 12 + Math.random() * 28);
      ctx.strokeStyle = 'rgba(32, 46, 24, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, gy, 16 + Math.random() * 24, 12 + Math.random() * 18);
    }
  } else {
    // Himalayan glacial snow streaks & exposed granite ridges
    for (let i = 0; i < 85; i++) {
      const sx = Math.random() * 512;
      const sy = Math.random() * 512;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(226, 236, 245, 0.34)' : 'rgba(38, 44, 52, 0.4)';
      ctx.lineWidth = 2 + Math.random() * 5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 44, sy + 18 + Math.random() * 36);
      ctx.stroke();
    }
  }

  // Subtle winding glacial river / stream ribbon across tile
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = biome === 'himalaya' ? '#7ea2b8' : '#3d6d7a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 24) {
    const ry = 256 + Math.sin((x / 512) * Math.PI * 2) * 86;
    if (x === 0) ctx.moveTo(x, ry);
    else ctx.lineTo(x, ry);
  }
  ctx.stroke();

  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(38, 38);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#143140';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130,188,215,0.16)' : 'rgba(12,32,46,0.28)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 22 + Math.random() * 48, 2.2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPrayerFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = '#2d2a26';
  ctx.fillRect(0, 6, 512, 5);

  const colors = ['#2f5a91', '#ebe5d8', '#b02e23', '#317347', '#d4a024'];
  const count = 11;
  const w = 512 / count;
  for (let i = 0; i < count; i++) {
    const x = i * w + 4;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, 12, w - 7, 74 + (i % 3) * 7);
    ctx.fillStyle = i % 5 === 1 ? 'rgba(40,36,30,0.24)' : 'rgba(245,240,225,0.22)';
    for (let r = 0; r < 5; r++) {
      ctx.fillRect(x + 6, 22 + r * 12, w - 19, 2.5);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createFinishBannerTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e1117';
  ctx.fillRect(0, 0, 1024, 192);

  // Diagonal motorsport carbon stripes
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 8;
  for (let x = -120; x < 1140; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 80, 192);
    ctx.stroke();
  }

  const sq = 26;
  for (let x = 0; x < 1024; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#f0efe9' : '#15181e';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#15181e' : '#f0efe9';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  ctx.fillStyle = '#d92b24';
  ctx.fillRect(0, 26, 1024, 8);
  ctx.fillRect(0, 158, 1024, 8);

  ctx.fillStyle = '#f8f9fa';
  ctx.font = 'italic 900 58px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 512, 98);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBrakeBoardTexture(distanceM: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f4f1';
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = '#c82620';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 182);
  ctx.fillStyle = '#14171d';
  ctx.font = 'italic 900 62px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(distanceM), 64, 96);
  ctx.fillStyle = '#c82620';
  ctx.fillRect(16, 152, 96, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createBoostPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Subtle side rails
  ctx.fillStyle = 'rgba(245, 178, 36, 0.45)';
  ctx.fillRect(12, 16, 8, 480);
  ctx.fillRect(236, 16, 8, 480);

  // Bold Asphalt/MotoGP glowing chevron markers
  ctx.lineWidth = 24;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  for (let i = 0; i < 3; i++) {
    const y = 112 + i * 140;
    ctx.strokeStyle = i === 0 ? 'rgba(255, 198, 52, 0.96)' : 'rgba(255, 240, 190, 0.88)';
    ctx.shadowColor = 'rgba(255, 168, 24, 0.85)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(44, y + 60);
    ctx.lineTo(128, y - 28);
    ctx.lineTo(212, y + 60);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLiveryTexture(livery: BikeLivery): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = livery.primaryColor;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = livery.accentColor;
  if (livery.decalStyle === 'heritage') {
    ctx.fillRect(0, 190, 512, 42);
    ctx.fillRect(0, 252, 512, 16);
    ctx.fillStyle = 'rgba(245,245,240,0.9)';
    ctx.fillRect(0, 236, 512, 8);
  } else if (livery.decalStyle === 'dakar') {
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.lineTo(310, 0);
    ctx.lineTo(440, 512);
    ctx.lineTo(240, 512);
    ctx.closePath();
    ctx.fill();
  } else if (livery.decalStyle === 'chevron') {
    for (let y = 80; y < 440; y += 105) {
      ctx.beginPath();
      ctx.moveTo(0, y + 70);
      ctx.lineTo(256, y);
      ctx.lineTo(512, y + 70);
      ctx.lineTo(512, y + 108);
      ctx.lineTo(256, y + 38);
      ctx.lineTo(0, y + 108);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillRect(0, 244, 512, 10);
  }

  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 24, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Authentic Department of Roads Nepal reflective green overhead highway sign gantry */
export function createHighwayGantryTexture(
  routeCode: string,
  destEnglish: string,
  destNepali: string,
  kmLabel: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Reflective highway green base
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a613a');
  grad.addColorStop(0.5, '#0d7244');
  grad.addColorStop(1, '#084e2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Crisp white reflective outer border
  ctx.strokeStyle = '#eef4f0';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Highway route shield on left (e.g. H04 / NH02)
  ctx.fillStyle = '#f2b824';
  ctx.fillRect(36, 36, 138, 184);
  ctx.strokeStyle = '#14171a';
  ctx.lineWidth = 5;
  ctx.strokeRect(42, 42, 126, 172);
  ctx.fillStyle = '#111418';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeCode, 105, 102);
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('NEPAL', 105, 152);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('HIGHWAY', 105, 180);

  // Destination text (English + Devanagari)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(destEnglish.toUpperCase(), 202, 92);

  ctx.fillStyle = '#d7f3e3';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(destNepali, 204, 152);

  // Distance badge & upward lane arrows on right
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(kmLabel, 976, 90);

  // Painted white downward lane arrows at bottom
  for (const ax of [320, 620, 880]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(ax, 224);
    ctx.lineTo(ax - 22, 192);
    ctx.lineTo(ax - 9, 192);
    ctx.lineTo(ax - 9, 172);
    ctx.lineTo(ax + 9, 172);
    ctx.lineTo(ax + 9, 192);
    ctx.lineTo(ax + 22, 192);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle brushed aluminum sheen streaks
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(0, i * 6.5, 1024, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** High-visibility yellow/black motorsport hairpin chevron sign */
export function createChevronSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2b824';
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = '#14171c';
  for (let x = -40; x < 540; x += 130) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 64, 0);
    ctx.lineTo(x + 114, 96);
    ctx.lineTo(x + 64, 192);
    ctx.lineTo(x, 192);
    ctx.lineTo(x + 50, 96);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Himalayan dry-stacked slate retaining wall texture with moss & mortar shadows */
export function createStoneWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2c2f33';
  ctx.fillRect(0, 0, 512, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -32;
    while (x < 512) {
      const w = 44 + Math.random() * 58;
      const shade = 82 + Math.floor(Math.random() * 44);
      const warm = Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.6)}, ${shade - 4})`;
      ctx.fillRect(x + 2, r * rowH + 2, w - 4, rowH - 4);
      // Stone bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 2, r * rowH + 2, w - 4, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 2, (r + 1) * rowH - 4, w - 4, 3);
      x += w;
    }
  }

  // Subtle Himalayan damp moss streaks near base
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = 'rgba(46, 86, 44, 0.24)';
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * 512,
      165 + Math.random() * 90,
      8 + Math.random() * 22,
      4 + Math.random() * 10,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Motorsport / Nepal Rally trackside safety barrier board texture */
export function createRallyBoardTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  // Diagonal racing stripe accent
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(54, 0);
  ctx.lineTo(28, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(458, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 128);
  ctx.lineTo(484, 128);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 52);

  ctx.fillStyle = accentHex;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 98);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

