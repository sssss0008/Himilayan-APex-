import * as THREE from 'three';

export interface ShopSpec {
  name: string;
  subtitle: string;
  bg: string;
  accent: string;
  wallColor: number;
  roofColor: number;
}

export const REAL_NEPAL_SHOPS: ShopSpec[] = [
  {
    name: 'HIMALAYAN JAVA',
    subtitle: 'SPECIALTY COFFEE · ESPRESSO',
    bg: '#1c1612',
    accent: '#d99b3d',
    wallColor: 0xc27b56,
    roofColor: 0x3b261c,
  },
  {
    name: 'BHAT-BHATENI',
    subtitle: 'SUPERMARKET & DEPT STORE',
    bg: '#112a52',
    accent: '#ffd24c',
    wallColor: 0xdce2e8,
    roofColor: 0x203b66,
  },
  {
    name: 'THAMEL TREKKING GEAR',
    subtitle: 'BOOTS · DOWN JACKETS · MAPS',
    bg: '#2b1b12',
    accent: '#f08a24',
    wallColor: 0xb3643e,
    roofColor: 0x333c44,
  },
  {
    name: 'EVEREST MOMO & CHIYA',
    subtitle: 'FRESH BUFF / VEG MOMO · TEA',
    bg: '#661816',
    accent: '#ffe066',
    wallColor: 0xd8c3a2,
    roofColor: 0x802a1f,
  },
  {
    name: 'LAKESIDE BAKERY',
    subtitle: 'POKHARA · CAKES & PASTRIES',
    bg: '#1a3830',
    accent: '#f7d070',
    wallColor: 0xe3dac9,
    roofColor: 0x264f43,
  },
  {
    name: 'SHERPA PHARMACY',
    subtitle: '24H CLINIC & ALTITUDE CARE',
    bg: '#0c3b2e',
    accent: '#7ef2c2',
    wallColor: 0xe6eef0,
    roofColor: 0x1e5c4a,
  },
  {
    name: 'DARBAR SWEETS & LASSI',
    subtitle: 'JALEBI · SEKUWA · FRESH LASSI',
    bg: '#591638',
    accent: '#ffd966',
    wallColor: 0xdfcbb3,
    roofColor: 0x6b2238,
  },
  {
    name: 'POKHARA BOAT RENTALS',
    subtitle: 'PHEWA LAKE · KAYAK & PADDLE',
    bg: '#0f3654',
    accent: '#75e6ff',
    wallColor: 0xd0e2eb,
    roofColor: 0x1e4d6e,
  },
  {
    name: 'MUSTANG APPLE BAKERY',
    subtitle: 'FRESH PIE · MARPHA CIDER',
    bg: '#402210',
    accent: '#ffb84d',
    wallColor: 0xd8c3a5,
    roofColor: 0x5c341d,
  },
  {
    name: 'NEPAL TELECOM & SIM',
    subtitle: '4G DATA · NAMASTE RECHARGE',
    bg: '#0e2c6b',
    accent: '#ffcf33',
    wallColor: 0xe0e8f2,
    roofColor: 0x1a3e87,
  },
];

function createShopSignTex(name: string, subtitle: string, bg: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(name, 256, 62);
  ctx.fillStyle = accent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Authentic multi-story Nepali commercial shop / bazaar building with carved windows, awning, water tank & signboard. */
export function buildNepalShop(
  spec: ShopSpec,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const w = 8.4;
  const h = 6.8;
  const d = 6.8;

  const wallMat = track(new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.88 }));
  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.82 }));
  const winGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: 0xffb347,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    })
  );
  const roofMat = track(new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.72, metalness: 0.2 }));

  const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), wallMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Sloped corrugated roof + rooftop black Sintex water tank (iconic across Nepal!)
  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(w + 1.0, 0.45, d + 1.0)), roofMat);
  roof.position.y = h + 0.2;
  roof.castShadow = true;
  const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.2, 0.55, d + 0.2)), timberMat);
  parapet.position.y = h + 0.5;
  const waterTank = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.68, 0.68, 1.35, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.55 }))
  );
  waterTank.position.set(w * 0.28, h + 1.25, -d * 0.22);
  g.add(roof, parapet, waterTank);

  // Awning over ground-floor storefront with steel support poles
  const awning = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.6, 0.22, 2.0)), roofMat);
  awning.position.set(0, 3.05, d * 0.5 + 0.78);
  awning.rotation.x = 0.2;
  g.add(awning);
  const poleGeo = track(new THREE.CylinderGeometry(0.06, 0.06, 2.95, 6));
  for (const px of [-w * 0.44, w * 0.44]) {
    const pole = new THREE.Mesh(poleGeo, timberMat);
    pole.position.set(px, 1.48, d * 0.5 + 1.62);
    g.add(pole);
  }

  // Real local shop signboard mounted boldly above awning + projecting roadside blade sign
  const signTex = track(createShopSignTex(spec.name, spec.subtitle, spec.bg, spec.accent));
  const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 }));
  const sign = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 1.65, 0.22)), signMat);
  sign.position.set(0, 4.1, d * 0.5 + 0.14);
  const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.5, 2.8)), signMat);
  blade.position.set(w * 0.5 + 0.1, 4.6, d * 0.5 + 0.75);
  g.add(sign, blade);

  // Upper floor carved wooden windows & lit storefront glazing
  const storeGlass = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 2.3, 0.16)), winGlowMat);
  storeGlass.position.set(0, 1.35, d * 0.5 + 0.05);
  g.add(storeGlass);
  const winGeo = track(new THREE.BoxGeometry(1.15, 1.2, 0.18));
  for (const wx of [-2.4, 0, 2.4]) {
    const win = new THREE.Mesh(winGeo, winGlowMat);
    win.position.set(wx, 5.45, d * 0.5 + 0.06);
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 1.44, 0.14)), timberMat);
    frame.position.set(wx, 5.45, d * 0.5 + 0.02);
    g.add(frame, win);
  }

  return g;
}

/** Realistic Nepal Oil Corporation highway petrol pump with overhead canopy, fuel islands & signage. */
export function buildNepalPetrolPump(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const g = new THREE.Group();
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const pad = new THREE.Mesh(
    track(new THREE.BoxGeometry(18, 0.28, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0x454c57, roughness: 0.9 }))
  );
  pad.position.y = 0.12;
  pad.receiveShadow = true;
  g.add(pad);

  const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.5 }));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x0b528c, roughness: 0.45 }));
  for (const px of [-6.2, 6.2]) {
    for (const pz of [-3.6, 3.6]) {
      const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.32, 5.2, 10)), pillarMat);
      p.position.set(px, 2.6, pz);
      p.castShadow = true;
      g.add(p);
    }
  }
  const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(16.5, 0.95, 10.2)), canopyMat);
  canopy.position.y = 5.5;
  canopy.castShadow = true;
  const signTex = track(createShopSignTex('NEPAL OIL CORPORATION', 'PETROL · DIESEL · 24 HRS', '#0b528c', '#ffdd44'));
  const sign = new THREE.Mesh(
    track(new THREE.BoxGeometry(12.2, 1.35, 0.2)),
    track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }))
  );
  sign.position.set(0, 5.55, 5.22);
  g.add(canopy, sign);

  // Twin red/white fuel dispensers
  const dispMat = track(new THREE.MeshStandardMaterial({ color: 0xc9261e, roughness: 0.42 }));
  for (const dx of [-2.4, 2.4]) {
    const island = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.28, 2.6)), pillarMat);
    island.position.set(dx, 0.38, 0);
    const pump = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 1.75, 0.65)), dispMat);
    pump.position.set(dx, 1.35, 0);
    g.add(island, pump);
  }
  return g;
}

/** Realistic region-authentic Nepali residence tailored to Kathmandu Newari, Mustang Tibetan, Terai Tharu, or Mid-Hills Gurung/Magar styles. */
export function buildDetailedNepalHouse(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
  zone: string = 'mid-hills'
): THREE.Group {
  const g = new THREE.Group();
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };
  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x3a2518, roughness: 0.85 }));
  const winMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffa833, emissiveIntensity: 0.35 })
  );

  // 1) MUSTANG / JOMSOM / MANANG / EVEREST: Flat-roofed whitewashed Tibetan-Mustang mud-brick homes with maroon band, firewood & prayer flags!
  if (zone === 'mustang-arid' || zone === 'everest-alpine') {
    const wallMat = track(
      new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0xe5ddd0 : 0xd9cbb8, roughness: 0.94 })
    );
    const bandMat = track(new THREE.MeshStandardMaterial({ color: 0x6e2420, roughness: 0.85 }));
    const woodPileMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.96 }));
    const w = 6.2 + (variant % 2) * 0.9;
    const h = 5.4 + (variant % 2) * 1.4;
    const d = 5.8;

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const maroonBand = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.14, 0.55, d + 0.14)), bandMat);
    maroonBand.position.y = h - 0.15;
    g.add(maroonBand);

    // Stacked rooftop firewood insulation along flat parapet edge (iconic Mustang architecture!)
    const woodLeft = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.25, 0.5, 0.45)), woodPileMat);
    woodLeft.position.set(0, h + 0.35, d * 0.5 - 0.2);
    const woodBack = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.25, 0.5, 0.45)), woodPileMat);
    woodBack.position.set(0, h + 0.35, -d * 0.5 + 0.2);
    g.add(woodLeft, woodBack);

    // Corner prayer-flag pole with colorful Lungta flags
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6)), timberMat);
    pole.position.set(w * 0.44, h + 1.4, d * 0.42);
    g.add(pole);
    const flagColors = [0x1d4ed8, 0xf8fafc, 0xdc2626, 0x16a34a, 0xeab308];
    flagColors.forEach((fc, fi) => {
      const fl = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.42, 0.34, 0.04)),
        track(new THREE.MeshBasicMaterial({ color: fc, side: THREE.DoubleSide }))
      );
      fl.position.set(w * 0.44 - (fi + 1) * 0.52, h + 2.4 - fi * 0.08, d * 0.42);
      g.add(fl);
    });

    for (const wx of [-1.5, 1.5]) {
      const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 1.32, 0.14)), bandMat);
      frame.position.set(wx, h * 0.62, d * 0.5 + 0.04);
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.95, 0.16)), winMat);
      win.position.set(wx, h * 0.62, d * 0.5 + 0.06);
      g.add(frame, win);
    }
    return g;
  }

  // 2) TERAI (CHITWAN / LUMBINI / JANAKPUR): Tharu lime-plaster courtyard house with ochre geometric plinth & sweeping thatch roof!
  if (zone === 'terai-jungle' || zone === 'lumbini-sacred') {
    const plasterMat = track(
      new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0xefe6d5 : 0xe8d5b7, roughness: 0.94 })
    );
    const ochreMat = track(new THREE.MeshStandardMaterial({ color: 0xb85a2a, roughness: 0.9 }));
    const thatchMat = track(new THREE.MeshStandardMaterial({ color: 0x9c8248, roughness: 0.98 }));
    const w = 7.2;
    const h = 3.2;
    const d = 5.0;

    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(w + 1.4, 0.55, d + 1.8)), ochreMat);
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), plasterMat);
    body.position.y = 0.55 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(plinth, body);

    // Wide overhanging thatched pitched roof
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.86, 2.55, 4)), thatchMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 0.55 + h + 1.15;
    roof.castShadow = true;
    g.add(roof);

    // Veranda wooden posts
    for (const px of [-3.1, -1.0, 1.0, 3.1]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.12, h, 8)), timberMat);
      post.position.set(px, 0.55 + h * 0.5, d * 0.5 + 0.68);
      g.add(post);
    }
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 2.0, 0.12)), ochreMat);
    door.position.set(0, 1.55, d * 0.5 + 0.04);
    g.add(door);
    return g;
  }

  // 3) KATHMANDU / BHAKTAPUR / LALITPUR: Multi-tiered Newari red-brick pagoda home with carved Ankhijhyal lattice windows & brass pinnacle!
  if (zone === 'valley-heritage') {
    const brickMat = track(
      new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0x9b3b2a : 0x8a3424, roughness: 0.9 })
    );
    const tileMat = track(new THREE.MeshStandardMaterial({ color: 0x4f2018, roughness: 0.78 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.28, metalness: 0.82 }));
    const floors = 3;
    const h = floors * 2.65;
    const w = 6.0;
    const d = 5.4;

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), brickMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Tiered Pagoda Jhingati terracotta roofs + golden Gajur spire
    const lowerRoof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.88, 1.5, 4)), tileMat);
    lowerRoof.rotation.y = Math.PI * 0.25;
    lowerRoof.position.y = 5.55;
    const topRoof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 2.35, 4)), tileMat);
    topRoof.rotation.y = Math.PI * 0.25;
    topRoof.position.y = h + 1.05;
    const gajur = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 1.15, 8)), goldMat);
    gajur.position.y = h + 2.55;
    g.add(lowerRoof, topRoof, gajur);

    for (let f = 0; f < floors; f++) {
      for (const wx of [-1.6, 0, 1.6]) {
        const frame = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 1.28, 0.18)), timberMat);
        frame.position.set(wx, f * 2.65 + 1.35, d * 0.5 + 0.05);
        const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.92, 0.2)), winMat);
        win.position.set(wx, f * 2.65 + 1.35, d * 0.5 + 0.07);
        g.add(frame, win);
      }
    }
    return g;
  }

  // 4) MID-HILLS (POKHARA / BANDIPUR / PALPA / ILAM): White-and-red-ochre stone cottage with grey slate pitched roof & carved balcony
  const upperMat = track(new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0xeae6dc : 0xdccbb3, roughness: 0.9 }));
  const lowerOchre = track(new THREE.MeshStandardMaterial({ color: 0xa64b34, roughness: 0.92 }));
  const slateRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x353c45, roughness: 0.75 }));
  const floors = 2;
  const h = floors * 2.85;
  const w = 6.0 + (variant % 2) * 0.8;
  const d = 5.2;

  const lower = new THREE.Mesh(track(new THREE.BoxGeometry(w, h * 0.45, d)), lowerOchre);
  lower.position.y = h * 0.225;
  lower.castShadow = true;
  const upper = new THREE.Mesh(track(new THREE.BoxGeometry(w, h * 0.55, d)), upperMat);
  upper.position.y = h * 0.45 + h * 0.275;
  upper.castShadow = true;
  upper.receiveShadow = true;
  g.add(lower, upper);

  const roof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.82, 2.35, 4)), slateRoofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.position.y = h + 1.1;
  roof.castShadow = true;
  g.add(roof);

  const balcony = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.76, 0.22, 1.15)), timberMat);
  balcony.position.set(0, 2.9, d * 0.5 + 0.46);
  g.add(balcony);
  for (const wx of [-1.5, 0, 1.5]) {
    const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.12, 0.14)), winMat);
    win.position.set(wx, 4.15, d * 0.5 + 0.05);
    g.add(win);
  }
  return g;
}
