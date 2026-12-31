import * as THREE from 'three';
import { BIKE_FLEET } from '../data/nepalCities';
import { buildPlayableVehicle } from './vehicleBuilder';

export interface AirportRig {
  group: THREE.Group;
  center: THREE.Vector3;
  runwaySpawn: THREE.Vector3;
  helipadSpawn: THREE.Vector3;
  runwayYaw: number;
  radarDish: THREE.Object3D;
  beaconMat: THREE.MeshStandardMaterial;
  windSock: THREE.Object3D;
  parkedRotors: THREE.Object3D[];
}

function createRunwayTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 512, 1024);

  // Subtle weathered asphalt grain
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 1024;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 4);
  }

  // Side threshold lines
  ctx.fillStyle = '#e8edf2';
  ctx.fillRect(22, 0, 12, 1024);
  ctx.fillRect(478, 0, 12, 1024);

  // Piano-key threshold bars (both ends)
  for (const endY of [28, 916]) {
    for (let k = 0; k < 6; k++) {
      ctx.fillRect(58 + k * 28, endY, 16, 78);
      ctx.fillRect(298 + k * 28, endY, 16, 78);
    }
  }

  // Runway numbers "02" and "20"
  ctx.fillStyle = '#f2f5f8';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('02', 256, 190);
  ctx.save();
  ctx.translate(256, 834);
  ctx.rotate(Math.PI);
  ctx.fillText('20', 0, 0);
  ctx.restore();

  // Centerline dashes
  for (let y = 230; y < 780; y += 76) {
    ctx.fillRect(248, y, 16, 44);
  }

  // Tire skid marks near touchdown zones
  ctx.fillStyle = 'rgba(12,14,18,0.42)';
  ctx.fillRect(195, 210, 42, 120);
  ctx.fillRect(275, 210, 42, 120);
  ctx.fillRect(195, 694, 42, 120);
  ctx.fillRect(275, 694, 42, 120);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelipadTex(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#333a44';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f5c242';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#eef2f6';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(86, 76);
  ctx.lineTo(86, 180);
  ctx.moveTo(170, 76);
  ctx.lineTo(170, 180);
  ctx.moveTo(86, 128);
  ctx.lineTo(170, 128);
  ctx.stroke();
  ctx.fillStyle = '#f5c242';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 224);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAirportSignTex(cityName: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e2847';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.strokeStyle = '#f0b43b';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 140);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(`${cityName.toUpperCase()} INTERNATIONAL AIRPORT`, 512, 78);
  ctx.fillStyle = '#f5c242';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('NEPAL CIVIL AVIATION · RUNWAY 02/20 · HELIPADS H1–H3', 512, 126);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Realistic Nepal Airport Hub with 190m paved runway, 3 helipads, ATC tower, hangar & parked planes/helicopters/fighter jet! */
export function buildNepalAirport(
  centerX: number,
  centerZ: number,
  baseY: number,
  cityName: string,
  shadowTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>
): AirportRig {
  const group = new THREE.Group();
  group.position.set(centerX, baseY, centerZ);
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  // Large graded tarmac foundation pad (offset cleanly above ground mesh to eliminate Z-fighting)
  const padMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const apron = new THREE.Mesh(track(new THREE.BoxGeometry(102, 1.2, 232)), padMat);
  apron.position.set(0, -0.1, 0);
  apron.receiveShadow = true;
  group.add(apron);

  // Taxiway connector linking helipad/hangar apron to Runway 02/20
  const taxiMat = track(new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.88 }));
  const taxiLineMat = track(new THREE.MeshBasicMaterial({ color: 0xf5c242 }));
  for (const tz of [-64, 6]) {
    const tw = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.08, 11)), taxiMat);
    tw.position.set(-2, 0.52, tz);
    tw.receiveShadow = true;
    const tl = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.04, 0.45)), taxiLineMat);
    tl.position.set(-2, 0.58, tz);
    group.add(tw, tl);
  }

  // 198m paved asphalt runway with painted markings sitting flush above apron
  const rwyTex = track(createRunwayTex());
  const rwyMat = track(
    new THREE.MeshStandardMaterial({
      map: rwyTex,
      roughness: 0.84,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const runway = new THREE.Mesh(track(new THREE.PlaneGeometry(26, 206)), rwyMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-24, 0.56, 0);
  runway.receiveShadow = true;
  group.add(runway);

  // Glowing white/amber runway edge lights + approach lead-in lights
  const edgeWhite = track(
    new THREE.MeshStandardMaterial({ color: 0xfff8e2, emissive: 0xfff2cc, emissiveIntensity: 2.2 })
  );
  const edgeAmber = track(
    new THREE.MeshStandardMaterial({ color: 0xffb830, emissive: 0xff9f1a, emissiveIntensity: 2.2 })
  );
  const edgeGreen = track(
    new THREE.MeshStandardMaterial({ color: 0x26ff7a, emissive: 0x16db60, emissiveIntensity: 2.4 })
  );
  const bulbGeo = track(new THREE.SphereGeometry(0.32, 8, 6));
  for (let lz = -96; lz <= 96; lz += 16) {
    const mat = Math.abs(lz) >= 80 ? edgeAmber : edgeWhite;
    for (const lx of [-38.2, -9.8]) {
      const b = new THREE.Mesh(bulbGeo, mat);
      b.position.set(lx, 0.78, lz);
      group.add(b);
    }
  }
  // Runway 02 green threshold bar & PAPI descent approach lamps
  for (let px = -32; px <= -16; px += 4) {
    const gBulb = new THREE.Mesh(bulbGeo, edgeGreen);
    gBulb.position.set(px, 0.74, 102);
    group.add(gBulb);
  }
  for (let ai = 1; ai <= 4; ai++) {
    const appLamp = new THREE.Mesh(bulbGeo, edgeAmber);
    appLamp.position.set(-24, 0.76, 102 + ai * 9);
    group.add(appLamp);
  }

  // 3 Painted Concrete Helipads (H1, H2, H3) along the apron
  const padGeo = track(new THREE.PlaneGeometry(16, 16));
  padGeo.rotateX(-Math.PI / 2);
  const helipadPositions = [
    new THREE.Vector3(14, 0.56, -52),
    new THREE.Vector3(14, 0.56, -16),
    new THREE.Vector3(14, 0.56, 20),
  ];
  helipadPositions.forEach((hp, idx) => {
    const hTex = track(createHelipadTex(`H${idx + 1}`));
    const hMesh = new THREE.Mesh(
      padGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: hTex,
          roughness: 0.88,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      )
    );
    hMesh.position.copy(hp);
    hMesh.receiveShadow = true;
    group.add(hMesh);
    for (const cx of [-8.2, 8.2]) {
      for (const cz of [-8.2, 8.2]) {
        const l = new THREE.Mesh(bulbGeo, edgeAmber);
        l.position.set(hp.x + cx, 0.72, hp.z + cz);
        l.scale.setScalar(0.75);
        group.add(l);
      }
    }
  });

  // Main Terminal & Steel Aviation Hangar
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.72 }));
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x20354f, roughness: 0.48, metalness: 0.45 }));
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x1c3552, roughness: 0.08, metalness: 0.65, clearcoat: 1 })
  );
  const hangar = new THREE.Mesh(track(new THREE.BoxGeometry(22, 10.5, 42)), wallMat);
  hangar.position.set(34, 5.25, -4);
  hangar.castShadow = true;
  hangar.receiveShadow = true;
  const hangarRoof = new THREE.Mesh(track(new THREE.BoxGeometry(25, 1.4, 44)), roofMat);
  hangarRoof.position.set(34, 11.1, -4);
  const hangarDoor = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.4, 7.6, 26)),
    track(new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.6, metalness: 0.5 }))
  );
  hangarDoor.position.set(22.9, 3.8, -4);
  const terminalGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 4.4, 34)), glassMat);
  terminalGlass.position.set(22.9, 8.2, 34);
  const termBody = new THREE.Mesh(track(new THREE.BoxGeometry(18, 9.2, 36)), wallMat);
  termBody.position.set(32, 4.6, 36);
  termBody.castShadow = true;
  const termRoof = new THREE.Mesh(track(new THREE.BoxGeometry(21, 1.0, 39)), roofMat);
  termRoof.position.set(32, 9.6, 36);

  const signTex = track(createAirportSignTex(cityName));
  const sign = new THREE.Mesh(
    track(new THREE.BoxGeometry(28, 3.8, 0.4)),
    track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }))
  );
  // Rotate -90 deg so the readable sign faces directly West toward Runway 02/20 & approaching aircraft
  sign.position.set(22.6, 12.6, -4);
  sign.rotation.y = -Math.PI / 2;
  group.add(hangar, hangarRoof, hangarDoor, termBody, termRoof, terminalGlass, sign);

  // Iconic Air Traffic Control (ATC) Tower + Rotating Radar Dish + Blinking Red Obstruction Light
  const towerShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(2.3, 3.4, 24, 10)), wallMat);
  towerShaft.position.set(32, 12, -52);
  towerShaft.castShadow = true;
  const cab = new THREE.Mesh(track(new THREE.CylinderGeometry(4.8, 3.6, 4.2, 10)), glassMat);
  cab.position.set(32, 25.5, -52);
  const cabRoof = new THREE.Mesh(track(new THREE.CylinderGeometry(5.3, 5.1, 0.9, 10)), roofMat);
  cabRoof.position.set(32, 28.0, -52);
  const radarDish = new THREE.Group();
  radarDish.position.set(32, 29.8, -52);
  const dishBar = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.9, 0.35)), wallMat);
  const dishMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.32, 2.2, 8)), roofMat);
  dishMast.position.y = -0.8;
  radarDish.add(dishBar, dishMast);
  const beaconMat = track(
    new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff1f14, emissiveIntensity: 3.5 })
  );
  const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 10, 8)), beaconMat);
  beacon.position.set(32, 31.2, -52);
  group.add(towerShaft, cab, cabRoof, radarDish, beacon);

  // Orange-white striped Airport Windsock
  const windPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.12, 0.16, 7.2, 8)),
    track(new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.5 }))
  );
  windPole.position.set(-40, 3.6, -24);
  const windSock = new THREE.Group();
  windSock.position.set(-40, 7.0, -24);
  const sock = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.55, 2.8, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0xf05a28, roughness: 0.7 }))
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.x = 1.4;
  windSock.add(sock);
  group.add(windPole, windSock);

  // Subtle vertical sky beacon above ATC tower so players spot the airport from anywhere in Nepal
  const skyBeam = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.35, 1.8, 110, 12, 1, true)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x5cc4ff,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    )
  );
  skyBeam.position.set(32, 86, -52);
  group.add(skyBeam);

  // Aviation Fuel Tanker / Bowser parked near hangar
  const tankerBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.05, 1.05, 4.8, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.42, metalness: 0.35 }))
  );
  tankerBody.rotation.x = Math.PI / 2;
  tankerBody.position.set(26, 2.0, -34);
  const tankerCab = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.1, 1.8, 2.0)),
    track(new THREE.MeshStandardMaterial({ color: 0xc9261e, roughness: 0.4 }))
  );
  tankerCab.position.set(26, 1.5, -37.2);
  group.add(tankerBody, tankerCab);

  // Showcase parked fleet right on the airport tarmac: Rescue Heli, Mi-17 Heavy, Twin Otter STOL, Phewa Hydroplane & F-16 Viper!
  const parkedRotors: THREE.Object3D[] = [];
  const spawnParked = (specId: string, x: number, z: number, yaw: number, idleSpin = false) => {
    const spec = BIKE_FLEET.find((b) => b.id === specId);
    if (!spec) return;
    const rig = buildPlayableVehicle(spec, shadowTex);
    rig.root.position.set(x, 0.56, z);
    rig.root.rotation.y = yaw;
    group.add(rig.root);
    if (idleSpin && rig.mainRotors) parkedRotors.push(...rig.mainRotors);
  };
  spawnParked('everest-rescue-heli', 14, -52, Math.PI * 0.5, true);
  spawnParked('annapurna-mi17-heli', 14, -16, Math.PI * 0.5, false);
  spawnParked('himalaya-viper-jet', 12, 58, Math.PI * 0.35, false);
  spawnParked('yeti-twin-otter', 10, -86, Math.PI * 0.35, false);
  spawnParked('phewa-seaplane', 12, 90, Math.PI * 0.4, false);

  return {
    group,
    center: new THREE.Vector3(centerX, baseY, centerZ),
    runwaySpawn: new THREE.Vector3(centerX - 24, baseY + 0.62, centerZ + 82),
    helipadSpawn: new THREE.Vector3(centerX + 14, baseY + 0.62, centerZ + 20),
    runwayYaw: 0,
    radarDish,
    beaconMat,
    windSock,
    parkedRotors,
  };
}
