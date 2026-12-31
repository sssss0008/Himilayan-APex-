import * as THREE from 'three';

export interface FlyingBird {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  altOffset: number;
}

/**
 * Builds a lively flock of soaring Himalayan birds (Eagles, Danphe pheasants, mountain swifts)
 * circling overhead across valleys, lakes, forests & airport skies.
 */
export function buildHimalayanBirds(
  count: number,
  worldSpread: number,
  baseY: number,
  disposables: Array<{ dispose: () => void }>
): FlyingBird[] {
  const birds: FlyingBird[] = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const bodyGeo = track(new THREE.ConeGeometry(0.22, 1.05, 5));
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = track(new THREE.BoxGeometry(1.15, 0.06, 0.36));
  wingGeo.translate(0.58, 0, 0);
  const rightWingGeo = track(new THREE.BoxGeometry(1.15, 0.06, 0.36));
  rightWingGeo.translate(-0.58, 0, 0);

  const palettes = [
    { body: 0x262422, wing: 0x3b352f }, // Himalayan golden eagle
    { body: 0x1e4d6b, wing: 0x2d7b9e }, // Danphe pheasant glint
    { body: 0xd9dde2, wing: 0x9aa4b2 }, // Mountain dove / swift
    { body: 0x45352a, wing: 0x5c4738 }, // Lammergeier vulture
  ];

  const mats = palettes.map((pal) => ({
    body: track(new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.72 })),
    wing: track(new THREE.MeshStandardMaterial({ color: pal.wing, roughness: 0.78 })),
  }));

  for (let i = 0; i < count; i++) {
    const pal = mats[i % mats.length];
    const root = new THREE.Group();
    const scale = 0.9 + (i % 4) * 0.28;
    const body = new THREE.Mesh(bodyGeo, pal.body);
    const leftWing = new THREE.Mesh(wingGeo, pal.wing);
    const rightWing = new THREE.Mesh(rightWingGeo, pal.wing);
    root.add(body, leftWing, rightWing);
    root.scale.setScalar(scale);

    const ang = (i / count) * Math.PI * 2;
    const dist = 35 + (i % 5) * (worldSpread * 0.16);
    const center = new THREE.Vector3(Math.cos(ang) * dist, baseY + 24 + (i % 6) * 8, Math.sin(ang) * dist);
    const radius = 28 + (i % 4) * 18;
    const speed = 0.28 + (i % 5) * 0.08;
    const phase = ang * 1.7 + i * 0.9;
    const flapSpeed = 5.2 + (i % 4) * 1.4;
    const altOffset = (i % 3) * 3.5;

    root.position.copy(center);
    birds.push({ root, leftWing, rightWing, center, radius, speed, phase, flapSpeed, altOffset });
  }

  return birds;
}

export function animateHimalayanBirds(birds: FlyingBird[], timeSec: number) {
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    const a = timeSec * b.speed + b.phase;
    const x = b.center.x + Math.cos(a) * b.radius;
    const z = b.center.z + Math.sin(a) * b.radius;
    const y = b.center.y + Math.sin(timeSec * 0.8 + b.phase) * 3.2 + b.altOffset;
    b.root.position.set(x, y, z);
    // Face flight tangent
    const tx = -Math.sin(a);
    const tz = Math.cos(a);
    b.root.rotation.set(0, Math.atan2(tx, tz), Math.sin(a) * 0.16);
    const flap = Math.sin(timeSec * b.flapSpeed + b.phase) * 0.48;
    b.leftWing.rotation.z = flap;
    b.rightWing.rotation.z = -flap;
  }
}
