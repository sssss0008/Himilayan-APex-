import * as THREE from 'three';
import type { TerrainBiome } from '../data/nepalCities';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createRoadTextures(
  maxAnisotropy: number,
  wetness: number
): RoadTextureSet {
  const width = 512;
  const height = 512;

  // Color map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const baseTone = Math.round(52 - wetness * 18);
  ctx.fillStyle = `rgb(${baseTone}, ${baseTone + 3}, ${baseTone + 8})`;
  ctx.fillRect(0, 0, width, height);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const v = baseTone + (Math.random() - 0.5) * 28;
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tire-track darkening
  ctx.fillStyle = `rgba(18, 22, 28, ${0.22 + wetness * 0.16})`;
  ctx.fillRect(105, 0, 90, height);
  ctx.fillRect(317, 0, 90, height);

  // Side white shoulder lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.fillRect(26, 0, 12, height);
  ctx.fillRect(width - 38, 0, 12, height);

  // Red/white mountain edge rumble strips
  for (let y = 0; y < height; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(0, y, 16, 64);
    ctx.fillRect(width - 16, y, 16, 64);
  }

  // Center dashed saffron/amber highway stripe
  ctx.fillStyle = '#f5b700';
  for (let y = 0; y < height; y += 128) {
    ctx.fillRect(width / 2 - 6, y + 18, 12, 72);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // Roughness & bump maps
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  const baseRough = Math.round(215 - wetness * 145);
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const d = baseRough + (Math.random() - 0.5) * 35;
    rCtx.fillStyle = `rgb(${d},${d},${d})`;
    rCtx.fillRect(x, y, 3, 3);
  }

  // Wet puddles when raining
  if (wetness > 0.2) {
    rCtx.fillStyle = 'rgb(28,28,28)';
    for (let i = 0; i < 7; i++) {
      rCtx.beginPath();
      rCtx.ellipse(
        40 + Math.random() * 176,
        Math.random() * 256,
        18 + Math.random() * 28,
        24 + Math.random() * 44,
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

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 90 + Math.floor(Math.random() * 90);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

export function createTerrainTexture(
  biome: TerrainBiome,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const palette =
    biome === 'himalaya'
      ? ['#64748b', '#7c8b9c', '#cbd5e1', '#475569']
      : biome === 'terai'
      ? ['#4d6b3c', '#627c44', '#857849', '#3f5a30']
      : ['#3b6240', '#4f7644', '#6b7548', '#33523a'];

  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.25 + Math.random() * 0.3;
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillRect(x, y, 4 + Math.random() * 14, 3 + Math.random() * 10);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(32, 32);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createPrayerFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);
  // Rope line
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 6, 512, 6);

  // Authentic Lungta 5-color order: Blue, White, Red, Green, Yellow
  const colors = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#eab308'];
  const count = 10;
  const w = 512 / count;
  for (let i = 0; i < count; i++) {
    const x = i * w + 4;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, 12, w - 8, 86 + (i % 2) * 8);
    // Subtle decorative print bars
    ctx.fillStyle = i % 5 === 1 ? 'rgba(30,41,59,0.22)' : 'rgba(255,255,255,0.22)';
    for (let r = 0; r < 4; r++) {
      ctx.fillRect(x + 8, 28 + r * 14, w - 24, 3);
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

  // Background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 192);

  // Checkered borders
  const sq = 32;
  for (let x = 0; x < 1024; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#f8fafc' : '#1e293b';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#1e293b' : '#f8fafc';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  // Crimson accent bars
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 32, 1024, 10);
  ctx.fillRect(0, 150, 1024, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 512, 98);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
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

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 3; i++) {
    const y = 110 + i * 145;
    ctx.strokeStyle = i === 0 ? '#38bdf8' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(42, y + 60);
    ctx.lineTo(128, y - 24);
    ctx.lineTo(214, y + 60);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
