import * as THREE from 'three';
import type { BikeLivery, TerrainBiome } from '../data/nepalCities';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createRoadTextures(
  maxAnisotropy: number,
  wetness: number,
  biome: TerrainBiome
): RoadTextureSet {
  const width = 512;
  const height = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const baseTone = Math.round(56 - wetness * 18);
  ctx.fillStyle = `rgb(${baseTone}, ${baseTone + 1}, ${baseTone + 4})`;
  ctx.fillRect(0, 0, width, height);

  // Subtle multi-scale asphalt mineral aggregate grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const delta = (Math.random() - 0.5) * 32;
    const v = Math.max(18, Math.min(130, baseTone + delta));
    const s = Math.random() > 0.85 ? 3 : 1.5;
    ctx.fillStyle = `rgba(${v}, ${v + 1}, ${v + 3}, 0.62)`;
    ctx.fillRect(x, y, s, s);
  }

  // Dusty gravel blend along both road edges (authentic Himalayan highway wear)
  const dustColor =
    biome === 'himalaya'
      ? 'rgba(130, 128, 120, '
      : biome === 'terai'
      ? 'rgba(138, 114, 78, '
      : 'rgba(116, 102, 82, ';
  const leftGrad = ctx.createLinearGradient(0, 0, 74, 0);
  leftGrad.addColorStop(0, `${dustColor}0.85)`);
  leftGrad.addColorStop(0.55, `${dustColor}0.32)`);
  leftGrad.addColorStop(1, `${dustColor}0)`);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 74, height);

  const rightGrad = ctx.createLinearGradient(width - 74, 0, width, 0);
  rightGrad.addColorStop(0, `${dustColor}0)`);
  rightGrad.addColorStop(0.45, `${dustColor}0.32)`);
  rightGrad.addColorStop(1, `${dustColor}0.85)`);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(width - 74, 0, 74, height);

  // Dark rubber tire-track wear grooves
  ctx.fillStyle = `rgba(18, 20, 24, ${0.24 + wetness * 0.2})`;
  ctx.fillRect(112, 0, 82, height);
  ctx.fillRect(318, 0, 82, height);

  // Subtle asphalt crack repair tar seams
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.55)';
  ctx.lineWidth = 2;
  for (let c = 0; c < 6; c++) {
    ctx.beginPath();
    let cx = 60 + Math.random() * (width - 120);
    let cy = Math.random() * height;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += 18 + Math.random() * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Slightly weathered white shoulder lines
  ctx.fillStyle = 'rgba(226, 228, 232, 0.78)';
  ctx.fillRect(32, 0, 9, height);
  ctx.fillRect(width - 41, 0, 9, height);

  // Subtle asphalt wear speckles over lines
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(${baseTone}, ${baseTone + 1}, ${baseTone + 3}, 0.55)`;
    ctx.fillRect(Math.random() > 0.5 ? 30 + Math.random() * 13 : width - 43 + Math.random() * 13, Math.random() * height, 3, 5);
  }

  // Center dashed amber highway line
  ctx.fillStyle = 'rgba(218, 165, 42, 0.85)';
  for (let y = 0; y < height; y += 168) {
    ctx.fillRect(width / 2 - 5, y + 26, 10, 94);
  }

  // Thin weathered edge curb blocks (dark granite & pale chalk, not bright toy red)
  for (let y = 0; y < height; y += 85) {
    ctx.fillStyle = Math.floor(y / 85) % 2 === 0 ? '#8c3329' : '#c8c4b8';
    ctx.fillRect(0, y, 14, 85);
    ctx.fillRect(width - 14, y, 14, 85);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // Roughness map (lower roughness in tire grooves & wet rain puddles)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  const baseRough = Math.round(220 - wetness * 145);
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, 256, 512);

  // Polished tire tracks
  rCtx.fillStyle = `rgb(${Math.max(45, baseRough - 55)},${Math.max(45, baseRough - 55)},${Math.max(45, baseRough - 55)})`;
  rCtx.fillRect(54, 0, 42, 512);
  rCtx.fillRect(160, 0, 42, 512);

  for (let i = 0; i < 4200; i++) {
    const d = baseRough + (Math.random() - 0.5) * 40;
    rCtx.fillStyle = `rgb(${d},${d},${d})`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 512, 2.5, 2.5);
  }

  if (wetness > 0.15) {
    rCtx.fillStyle = 'rgb(22,22,22)';
    for (let i = 0; i < 12; i++) {
      rCtx.beginPath();
      rCtx.ellipse(
        35 + Math.random() * 186,
        Math.random() * 512,
        16 + Math.random() * 32,
        24 + Math.random() * 56,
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

  // Bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 6000; i++) {
    const v = 76 + Math.floor(Math.random() * 110);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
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
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palette =
    biome === 'himalaya'
      ? ['#5c6166', '#6e7070', '#85837c', '#4b5057', '#9aa0a6']
      : biome === 'terai'
      ? ['#5b6640', '#6d7042', '#7e6c49', '#4a5535', '#877d56']
      : ['#43573d', '#516341', '#676948', '#384934', '#70654e'];

  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 512, 512);

  // Organic layered patches simulating terraced slopes / scree fields
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.16 + Math.random() * 0.28;
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillRect(x, y, 6 + Math.random() * 24, 3 + Math.random() * 10);
  }

  // Subtle horizontal contour striping for hillside agricultural terraces
  if (biome === 'hills') {
    ctx.strokeStyle = 'rgba(42, 52, 34, 0.28)';
    ctx.lineWidth = 2;
    for (let y = 16; y < 512; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 64) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + y) * 6);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(40, 40);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e3a4a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120,170,190,0.14)' : 'rgba(18,40,54,0.22)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 18 + Math.random() * 34, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPrayerFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = '#33302c';
  ctx.fillRect(0, 6, 512, 5);

  // Sun-faded natural lungta colors (realistic woven cotton look)
  const colors = ['#355c8c', '#e6e1d5', '#a63429', '#387049', '#c99b2a'];
  const count = 11;
  const w = 512 / count;
  for (let i = 0; i < count; i++) {
    const x = i * w + 4;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, 12, w - 7, 74 + (i % 3) * 7);
    ctx.fillStyle = i % 5 === 1 ? 'rgba(40,36,30,0.24)' : 'rgba(245,240,225,0.2)';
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

  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, 1024, 192);

  const sq = 28;
  for (let x = 0; x < 1024; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#dcdcdc' : '#181c22';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#181c22' : '#dcdcdc';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  ctx.fillStyle = '#b93126';
  ctx.fillRect(0, 28, 1024, 8);
  ctx.fillRect(0, 156, 1024, 8);

  ctx.fillStyle = '#f0efe9';
  ctx.font = 'bold 54px sans-serif';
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
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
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

  // Clean weathered painted road chevron markers
  ctx.lineWidth = 20;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  for (let i = 0; i < 3; i++) {
    const y = 115 + i * 140;
    ctx.strokeStyle = i === 0 ? 'rgba(212, 148, 40, 0.92)' : 'rgba(232, 224, 200, 0.78)';
    ctx.beginPath();
    ctx.moveTo(46, y + 58);
    ctx.lineTo(128, y - 22);
    ctx.lineTo(210, y + 58);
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
    // Classic twin Himalayan motorsport rally bands
    ctx.fillRect(0, 190, 512, 42);
    ctx.fillRect(0, 252, 512, 16);
    ctx.fillStyle = 'rgba(245,245,240,0.85)';
    ctx.fillRect(0, 236, 512, 8);
  } else if (livery.decalStyle === 'dakar') {
    // Diagonal Dakar rally block slash
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.lineTo(310, 0);
    ctx.lineTo(440, 512);
    ctx.lineTo(240, 512);
    ctx.closePath();
    ctx.fill();
  } else if (livery.decalStyle === 'chevron') {
    // Sharp racing V chevrons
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
    // Clean factory minimal pinstripe
    ctx.fillRect(0, 244, 512, 10);
  }

  // Subtle brushed surface noise
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 22, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
