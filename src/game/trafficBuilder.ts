import * as THREE from 'three';

export interface TrafficVehicleRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  kind: 'truck' | 'jeep' | 'bus' | 'yak';
  brakeMat?: THREE.MeshStandardMaterial;
  leftBlinkMat?: THREE.MeshStandardMaterial;
  rightBlinkMat?: THREE.MeshStandardMaterial;
}

function createTruckSignTexture(title: string, sub: string, bg: string, border: string, textCol: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    // Decorative Nepali corner diamonds
    ctx.fillStyle = border;
    for (const [cx, cy] of [
      [26, 26],
      [c.width - 26, 26],
      [26, c.height - 26],
      [c.width - 26, c.height - 26],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx + 10, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 10, cy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = textCol;
    ctx.textAlign = 'center';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(title, c.width / 2, 62);
    ctx.fillStyle = border;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(sub, c.width / 2, 98);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBusWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Dark painted window pillar band
    ctx.fillStyle = '#1b2129';
    ctx.fillRect(0, 0, c.width, c.height);
    const cols = 7;
    const pad = 16;
    const winW = (c.width - pad * (cols + 1)) / cols;
    for (let i = 0; i < cols; i++) {
      const x = pad + i * (winW + pad);
      const grad = ctx.createLinearGradient(0, 18, 0, c.height - 20);
      grad.addColorStop(0, '#364b5c');
      grad.addColorStop(0.45, '#192630');
      grad.addColorStop(1, '#10181f');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 18, winW, c.height - 36);
      // Subtle diagonal sky reflection sheen
      ctx.fillStyle = 'rgba(180,215,240,0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 10, 18);
      ctx.lineTo(x + winW * 0.55, 18);
      ctx.lineTo(x + winW * 0.25, c.height - 18);
      ctx.lineTo(x, c.height - 18);
      ctx.closePath();
      ctx.fill();
      // Subtle seat headrest silhouette inside bus
      ctx.fillStyle = 'rgba(12,16,22,0.55)';
      ctx.fillRect(x + 18, c.height - 86, 26, 48);
      ctx.fillRect(x + winW - 44, c.height - 86, 26, 48);
      // Curtain fold accent
      ctx.fillStyle = 'rgba(169,45,34,0.38)';
      ctx.fillRect(x, 18, 12, c.height - 36);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createYakFurTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#211b17';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const len = 10 + Math.random() * 18;
      const shade = 24 + Math.floor(Math.random() * 34);
      ctx.strokeStyle = `rgb(${shade + 6}, ${shade}, ${shade - 4})`;
      ctx.lineWidth = 1.6 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 4, y + len);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Builds realistic Nepali highway traffic: decorated Tata cargo truck, hill 4x4 jeep, Pokhara tourist coach, and shaggy Himalayan yak. */
export function buildNepaliTraffic(
  kind: 'truck' | 'jeep' | 'bus' | 'yak',
  shadowTexture: THREE.CanvasTexture
): TrafficVehicleRig {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: kind === 'yak' ? 0.45 : 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(
      kind === 'bus' ? 3.3 : kind === 'truck' ? 3.2 : kind === 'jeep' ? 2.5 : 1.6,
      kind === 'bus' ? 10.8 : kind === 'truck' ? 7.9 : kind === 'jeep' ? 5.0 : 2.5
    ),
    shadowMat
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.036;
  root.add(shadow);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.94, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xa4acb8, roughness: 0.3, metalness: 0.84 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.65, metalness: 0.62 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.16, metalness: 0.95 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16222c,
    roughness: 0.08,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x6e1511,
    emissive: 0xef4444,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfffce8,
    emissive: 0xffeeb5,
    emissiveIntensity: 1.85,
    roughness: 0.18,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.0,
  });
  const leftBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });
  const rightBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4506,
    emissive: 0xffa812,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });

  const makeWheel = (r: number, w: number, twin = false) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), tireMat);
    g.rotation.z = Math.PI / 2;
    g.castShadow = true;
    const sidewall = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.015, 16),
      darkMetalMat
    );
    g.add(sidewall);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.44, r * 0.44, w + 0.032, 12),
      rimMat
    );
    g.add(hub);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.18, r * 0.18, w + 0.052, 8),
      chromeMat
    );
    g.add(cap);
    if (twin) {
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * 0.85, 16), tireMat);
      inner.position.y = w * 0.95;
      g.add(inner);
    }
    wheels.push(g);
    return g;
  };

  if (kind === 'yak') {
    const furTex = createYakFurTexture();
    const furMat = new THREE.MeshStandardMaterial({ map: furTex, color: 0xffffff, roughness: 0.98 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x181513, roughness: 0.72 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xc8bfb0, roughness: 0.56 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xc99630, metalness: 0.88, roughness: 0.25 });
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xa62a20, roughness: 0.86 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.96, 8, 16), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.96, 0);
    body.castShadow = true;
    root.add(body);

    // Shaggy lower coat skirt hanging realistically around belly
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 1.38), furMat);
    skirt.position.set(0, 0.68, 0.02);
    root.add(skirt);

    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), furMat);
    hump.scale.set(0.9, 0.95, 1.12);
    hump.position.set(0, 1.29, -0.32);
    root.add(hump);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.26, 6, 12), furMat);
    neck.rotation.x = 1.05;
    neck.position.set(0, 1.15, -0.62);
    root.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.35, 0.52), furMat);
    head.position.set(0, 1.07, -0.88);
    head.rotation.x = 0.28;
    root.add(head);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.16), new THREE.MeshStandardMaterial({ color: 0x3b312c, roughness: 0.9 }));
    muzzle.position.set(0, 0.98, -1.14);
    root.add(muzzle);

    // Curved tapered Himalayan horns
    for (const side of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, 1.22, -0.8),
        new THREE.Vector3(side * 0.34, 1.28, -0.82),
        new THREE.Vector3(side * 0.4, 1.44, -0.9),
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 10, 0.036, 8, false), hornMat);
      root.add(horn);

      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), furMat);
      ear.position.set(side * 0.23, 1.14, -0.78);
      root.add(ear);

      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.52, 6, 10), furMat);
        leg.position.set(side * 0.25, 0.4, lz);
        root.add(leg);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.09, 8), hoofMat);
        hoof.position.set(side * 0.25, 0.05, lz);
        root.add(hoof);
      }
    }

    // Tail tassel
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.46, 6, 8), furMat);
    tail.position.set(0, 0.68, 0.8);
    tail.rotation.x = -0.25;
    root.add(tail);

    // Red braided collar + brass mountain bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 8, 18), cordMat);
    collar.position.set(0, 1.08, -0.66);
    collar.rotation.x = 0.55;
    root.add(collar);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 10), bellMat);
    bell.position.set(0, 0.78, -0.74);
    root.add(bell);
    return { root, wheels, kind };
  }

  if (kind === 'bus') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xe9ebee,
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xa92d22, roughness: 0.38 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd49428, roughness: 0.42 });
    const winBandMat = new THREE.MeshPhysicalMaterial({
      map: createBusWindowTexture(),
      roughness: 0.12,
      metalness: 0.62,
      clearcoat: 0.9,
    });
    const destTex = createTruckSignTexture('POKHARA EXPRESS', 'KATHMANDU ⇄ LAKESIDE', '#11161d', '#f5c24b', '#f8fafc');
    const rearTex = createTruckSignTexture('TOURIST COACH', 'KEEP DISTANCE · HORN OK', '#8f261c', '#e5be6b', '#ffffff');
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x364a5e, roughness: 0.92 });
    const bag2Mat = new THREE.MeshStandardMaterial({ color: 0x6b472d, roughness: 0.9 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.72, 9.85), bodyMat);
    hull.position.set(0, 1.9, 0);
    hull.castShadow = true;
    root.add(hull);

    // Lower painted livery skirting
    const lowerStripe = new THREE.Mesh(new THREE.BoxGeometry(2.59, 0.56, 9.87), redMat);
    lowerStripe.position.set(0, 1.08, 0);
    root.add(lowerStripe);
    const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 9.89), goldMat);
    goldStripe.position.set(0, 1.44, 0);
    root.add(goldStripe);

    // Detailed individual passenger windows with mullions
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.96, 8.95), winBandMat);
    sideGlass.position.set(0, 2.38, 0.15);
    root.add(sideGlass);

    // Front panoramic split windshield & destination board
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.18, 0.08), glassMat);
    ws.position.set(0, 2.26, -4.93);
    root.add(ws);
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.1), darkMetalMat);
    divider.position.set(0, 2.26, -4.94);
    root.add(divider);

    const destBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.34),
      new THREE.MeshBasicMaterial({ map: destTex })
    );
    destBoard.position.set(0, 3.04, -4.94);
    destBoard.rotation.y = Math.PI;
    root.add(destBoard);

    const rearBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.48),
      new THREE.MeshStandardMaterial({ map: rearTex, roughness: 0.5 })
    );
    rearBoard.position.set(0, 1.56, 4.94);
    root.add(rearBoard);

    // Rear engine louver grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.08), darkMetalMat);
    grille.position.set(0, 0.95, 4.92);
    root.add(grille);

    // Front chrome grille & bumper
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 0.24), darkMetalMat);
    fBumper.position.set(0, 0.65, -4.98);
    root.add(fBumper);
    const fGrille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 0.08), chromeMat);
    fGrille.position.set(0, 1.0, -4.93);
    root.add(fGrille);

    // Side wing mirrors
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), darkMetalMat);
      arm.position.set(side * 1.4, 2.55, -4.78);
      root.add(arm);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.16), darkMetalMat);
      mirror.position.set(side * 1.54, 2.42, -4.76);
      root.add(mirror);
    }

    // Roof luggage rack with strapped travel bags & AC unit
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.18, 6.2), darkMetalMat);
    rack.position.set(0, 3.35, 0.8);
    root.add(rack);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 1.8), bodyMat);
    ac.position.set(0, 3.4, -2.5);
    root.add(ac);
    const bag1 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 2.4), bagMat);
    bag1.position.set(0, 3.64, 0.2);
    root.add(bag1);
    const bag2 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 1.7), bag2Mat);
    bag2.position.set(0, 3.6, 2.5);
    root.add(bag2);

    for (const side of [-1, 1]) {
      const wf = makeWheel(0.52, 0.34);
      wf.position.set(side * 1.18, 0.52, -3.15);
      root.add(wf);
      const wr1 = makeWheel(0.52, 0.42, true);
      wr1.position.set(side * 1.12, 0.52, 2.35);
      root.add(wr1);
      const wr2 = makeWheel(0.52, 0.42, true);
      wr2.position.set(side * 1.12, 0.52, 3.55);
      root.add(wr2);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.08), tailMat);
      tl.position.set(side * 0.96, 1.05, 4.94);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.08), headMat);
      hl.position.set(side * 0.9, 0.98, -4.94);
      root.add(hl);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), amberMat);
      marker.position.set(side * 1.08, 3.16, -4.94);
      root.add(marker);
      const bMat = side < 0 ? leftBlinkMat : rightBlinkMat;
      const fb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.09), bMat);
      fb.position.set(side * 1.2, 0.98, -4.93);
      const rb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.09), bMat);
      rb.position.set(side * 1.2, 1.05, 4.93);
      const sm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.2), bMat);
      sm.position.set(side * 1.3, 1.28, -2.5);
      root.add(fb, rb, sm);
    }
    return { root, wheels, kind, brakeMat: tailMat, leftBlinkMat, rightBlinkMat };
  }

  if (kind === 'truck') {
    // Classic Nepali Tata cargo truck with painted art & strapped tarpaulin
    const cabMat = new THREE.MeshPhysicalMaterial({
      color: 0xd18a26,
      roughness: 0.32,
      metalness: 0.24,
      clearcoat: 0.65,
    });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x7c261f, roughness: 0.72, metalness: 0.12 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe3b13d, roughness: 0.45 });
    const tarpMat = new THREE.MeshStandardMaterial({ color: 0x2e4c5e, roughness: 0.92 });
    const tailArt = createTruckSignTexture('HORN PLEASE', 'USE DIPPER AT NIGHT', '#1f3b54', '#f2bd3d', '#fffae6');
    const sideArt = createTruckSignTexture('NEPAL CARGO', 'KATHMANDU · BIRGUNJ', '#6e211a', '#eab940', '#fff7dc');

    // Cab & sculpted nose
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.02, 1.92), cabMat);
    cab.position.set(0, 1.72, -2.08);
    cab.castShadow = true;
    root.add(cab);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.92, 1.06), cabMat);
    hood.position.set(0, 1.18, -3.22);
    hood.castShadow = true;
    root.add(hood);

    const fGrille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.08), darkMetalMat);
    fGrille.position.set(0, 1.15, -3.76);
    root.add(fGrille);

    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.32, 0.24), darkMetalMat);
    fBumper.position.set(0, 0.68, -3.72);
    root.add(fBumper);

    // Split windshield + wipers + roof art crown
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.76, 0.08), glassMat);
    ws.position.set(0, 2.1, -3.05);
    root.add(ws);
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.1), darkMetalMat);
    centerBar.position.set(0, 2.1, -3.06);
    root.add(centerBar);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.32, 0.2), trimMat);
    crown.position.set(0, 2.86, -2.96);
    root.add(crown);

    // Heavy wooden/steel cargo bed + Nepali side sign boards
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.66, 4.55), bedMat);
    bed.position.set(0, 1.62, 1.08);
    bed.castShadow = true;
    root.add(bed);

    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 0.76),
        new THREE.MeshStandardMaterial({ map: sideArt, roughness: 0.6 })
      );
      sign.position.set(side * 1.255, 1.68, 1.08);
      sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(sign);

      // Front fender wheel arches
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 1.18), cabMat);
      fender.position.set(side * 1.14, 1.1, -2.35);
      root.add(fender);

      // Side mirror
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), darkMetalMat);
      arm.position.set(side * 1.28, 2.18, -2.8);
      root.add(arm);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.14), darkMetalMat);
      mir.position.set(side * 1.4, 2.08, -2.8);
      root.add(mir);
    }

    const rearSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.26, 0.62),
      new THREE.MeshStandardMaterial({ map: tailArt, roughness: 0.52 })
    );
    rearSign.position.set(0, 1.48, 3.37);
    root.add(rearSign);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.16, 4.58), trimMat);
    stripe.position.set(0, 0.92, 1.08);
    root.add(stripe);

    // Ribbed strapped cargo tarpaulin
    const tarp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 1.16, 4.32, 16, 1, false, 0, Math.PI),
      tarpMat
    );
    tarp.rotation.z = Math.PI / 2;
    tarp.rotation.y = Math.PI / 2;
    tarp.position.set(0, 2.42, 1.08);
    tarp.castShadow = true;
    root.add(tarp);

    for (const rz of [-0.6, 0.5, 1.6, 2.7]) {
      const rope = new THREE.Mesh(new THREE.TorusGeometry(1.175, 0.024, 6, 16, Math.PI), trimMat);
      rope.position.set(0, 2.42, rz);
      root.add(rope);
    }

    for (const side of [-1, 1]) {
      const wFront = makeWheel(0.52, 0.32);
      wFront.position.set(side * 1.14, 0.52, -2.35);
      root.add(wFront);
      const wRear = makeWheel(0.52, 0.42, true);
      wRear.position.set(side * 1.08, 0.52, 1.65);
      root.add(wRear);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), tailMat);
      tl.position.set(side * 0.92, 0.85, 3.37);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.08), headMat);
      hl.position.set(side * 0.86, 1.06, -3.76);
      root.add(hl);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), amberMat);
      marker.position.set(side * 0.92, 2.86, -3.08);
      root.add(marker);
      const bMat = side < 0 ? leftBlinkMat : rightBlinkMat;
      const fb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.09), bMat);
      fb.position.set(side * 1.08, 1.06, -3.76);
      const rb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.09), bMat);
      rb.position.set(side * 1.16, 0.85, 3.37);
      root.add(fb, rb);
    }
    return { root, wheels, kind, brakeMat: tailMat, leftBlinkMat, rightBlinkMat };
  }

  // Rugged Nepali Hill 4x4 Jeep (Scorpio / Bolero highway shuttle)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0e2de,
    roughness: 0.26,
    metalness: 0.26,
    clearcoat: 0.78,
    clearcoatRoughness: 0.1,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.88, 4.22), bodyMat);
  chassis.position.set(0, 0.9, 0);
  chassis.castShadow = true;
  root.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.84, 2.68), bodyMat);
  cabin.position.set(0, 1.7, 0.34);
  cabin.castShadow = true;
  root.add(cabin);

  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.58, 2.42), glassMat);
  glassBand.position.set(0, 1.74, 0.34);
  root.add(glassBand);

  // Flared fender trim & side running boards
  for (const side of [-1, 1]) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 1.85), darkMetalMat);
    step.position.set(side * 1.02, 0.5, 0.1);
    root.add(step);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.12), darkMetalMat);
    mirror.position.set(side * 1.02, 1.48, -0.78);
    root.add(mirror);
  }

  // Front off-road bullbar + twin fog lamps + grille
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.34, 0.14), darkMetalMat);
  bullbar.position.set(0, 0.86, -2.18);
  root.add(bullbar);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.08), chromeMat);
  grille.position.set(0, 1.02, -2.12);
  root.add(grille);

  // Raised air snorkel on right A-pillar
  const snorkel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 8), darkMetalMat);
  snorkel.position.set(0.95, 1.56, -0.92);
  root.add(snorkel);

  // Roof carrier rack with strapped gear
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.95), darkMetalMat);
  rack.position.set(0, 2.2, 0.42);
  root.add(rack);
  const duffel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 1.1), new THREE.MeshStandardMaterial({ color: 0x3b4d3f, roughness: 0.9 }));
  duffel.position.set(0, 2.38, 0.5);
  root.add(duffel);

  // Rear door spare tire with chrome hub cover
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18), tireMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.06, 2.18);
  root.add(spare);
  const spareCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 12), rimMat);
  spareCap.rotation.x = Math.PI / 2;
  spareCap.position.set(0, 1.06, 2.19);
  root.add(spareCap);

  for (const side of [-1, 1]) {
    const wf = makeWheel(0.41, 0.26);
    wf.position.set(side * 0.94, 0.41, -1.28);
    root.add(wf);
    const wr = makeWheel(0.41, 0.26);
    wr.position.set(side * 0.94, 0.41, 1.28);
    root.add(wr);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.08), tailMat);
    tl.position.set(side * 0.78, 1.04, 2.12);
    root.add(tl);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), headMat);
    hl.position.set(side * 0.7, 1.02, -2.12);
    root.add(hl);
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), headMat);
    fog.rotation.x = Math.PI / 2;
    fog.position.set(side * 0.4, 0.88, -2.26);
    root.add(fog);
    const bMat = side < 0 ? leftBlinkMat : rightBlinkMat;
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.09), bMat);
    fb.position.set(side * 0.9, 1.02, -2.12);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.09), bMat);
    rb.position.set(side * 0.94, 1.04, 2.12);
    root.add(fb, rb);
  }

  return { root, wheels, kind, brakeMat: tailMat, leftBlinkMat, rightBlinkMat };
}
