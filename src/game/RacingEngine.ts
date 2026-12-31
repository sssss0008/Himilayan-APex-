import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BikeLivery,
  BikeSpec,
  BikeUpgrades,
  GhostSample,
  LiveCityWeather,
  RaceStage,
  RouteMetrics,
  WeatherOverride,
} from '../data/nepalCities';
import { BIKE_FLEET, CITY_BY_ID, DEFAULT_LIVERIES } from '../data/nepalCities';
import { RallyAudio } from './audio';
import { buildMotorcycle, type BikeRig } from './bikeBuilder';
import { createContactShadowTexture } from './textures';
import { buildTrack, type BuiltTrack } from './trackSystem';
import { buildNepaliTraffic, type TrafficVehicleRig } from './trafficBuilder';

export type GamePhase = 'title' | 'countdown' | 'racing' | 'paused' | 'finished' | 'replay';
export type CameraMode = 'chase' | 'close' | 'low' | 'cockpit';
export type ReplayCameraMode = 'broadcast' | 'heli' | 'chase' | 'axle';
export type AiDifficulty = 'novice' | 'pro' | 'sherpa';

export interface PhotoParams {
  yaw: number;   // radians offset around bike
  pitch: number; // height offset in meters
  dist: number;  // distance from bike in meters
  fov: number;   // field of view degrees
}

export interface MinimapDot {
  x: number;
  y: number;
  isPlayer: boolean;
  color: string;
}

export interface ReplayHighlight {
  id: number;
  label: string;
  timeSec: number;
  frameIndex: number;
  passedRival: string;
}

interface ReplayFrame {
  timeSec: number;
  playerS: number;
  playerLane: number;
  playerLean: number;
  playerAirY: number;
  playerWheelie: number;
  playerSpeed: number;
  playerBoosting: boolean;
  playerPosition: number;
  rivals: Array<{ s: number; lane: number; lean: number }>;
  traffic: Array<{ s: number; lane: number }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  countdownVal: number;
  speedKmh: number;
  gear: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  progressPct: number;
  raceTimeSec: number;
  nitroPct: number;
  boosting: boolean;
  drafting: boolean;
  drifting: boolean;
  airborne: boolean;
  crosswindPush: number;
  wetness: number;
  topSpeedReached: number;
  overtakes: number;
  cameraMode: CameraMode;
  minimapPath: string;
  minimapDots: MinimapDot[];
  hitFlash: number;
  finishResults: Array<{
    name: string;
    color: string;
    timeSec: number;
    isPlayer: boolean;
  }>;
  // Replay fields
  replayTimeSec: number;
  replayDurationSec: number;
  replayPlaying: boolean;
  replaySpeed: number;
  replayCam: ReplayCameraMode;
  replayHighlights: ReplayHighlight[];
  creditsEarned: number;
  // Telemetry & new features
  gradePct: number;
  gForceLat: number;
  gForceLong: number;
  currentElevationM: number;
  sectorName: string;
  splitDeltaSec: number | null;
  hasGhost: boolean;
  recordedGhost: GhostSample[];
  weatherOverride: WeatherOverride;
  horning: boolean;
  yakAhead: boolean;
  photoMode: boolean;
  aiDifficulty: AiDifficulty;
  lightningFlash: number;
  turboPct: number;
  turboActive: boolean;
  slowMo: boolean;
  challengeName: string | null;
}

interface RivalState {
  id: string;
  name: string;
  color: string;
  rig: BikeRig;
  s: number;
  lane: number;
  targetLane: number;
  laneTimer: number;
  speed: number;
  baseSpeed: number;
  lean: number;
  lap: number;
  finished: boolean;
  finishTimeSec: number;
}

interface TrafficState {
  rig: TrafficVehicleRig;
  s: number;
  lane: number;
  baseLane: number;
  phaseOffset: number;
  speed: number;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class RacingEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private audio = new RallyAudio();

  private track: BuiltTrack | null = null;
  private shadowTexture: THREE.CanvasTexture;
  private playerRig: BikeRig | null = null;
  private ghostRig: BikeRig | null = null;
  private rivals: RivalState[] = [];
  private traffic: TrafficState[] = [];
  private weatherPoints: THREE.Points | null = null;
  private sparkPoints: THREE.Points;
  private sparks: SparkParticle[] = [];
  private sparkPositions: Float32Array;
  private sprayPoints: THREE.Points;
  private sprays: SparkParticle[] = [];
  private sprayPositions: Float32Array;
  private skidInst: THREE.InstancedMesh;
  private skidWriteIdx = 0;
  private skidAccum = 0;
  private readonly maxSkids = 160;
  private skyDome: THREE.Mesh;

  // Config state
  private stage: RaceStage;
  private bike: BikeSpec;
  private livery: BikeLivery;
  private upgrades: BikeUpgrades = { engine: 0, handling: 0, nitro: 0 };
  private weather: LiveCityWeather | null;
  private weatherOverride: WeatherOverride = 'live';
  private routeMetrics: RouteMetrics | null = null;
  private showroomMode = false;
  private aiDifficulty: AiDifficulty = 'pro';
  private ghostSamples: GhostSample[] = [];
  private recordedGhost: GhostSample[] = [];
  private ghostRecordAccum = 0;

  // Simulation state
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private countdownTimer = 0;
  private lastCountdownBeep = 4;
  private raceTimeSec = 0;
  private lap = 1;
  private playerS = 0;
  private playerLane = 0;
  private playerLatVel = 0;
  private playerSpeed = 0;
  private playerLean = 0;
  private playerSteer = 0;
  private playerAirY = 0;
  private playerAirVel = 0;
  private playerWheelie = 0;
  private playerNitro = 100;
  private playerTurbo = 100;
  private turboActive = false;
  private wasTurboActive = false;
  private slowMo = false;
  private challengeRival: { name: string; targetTimeSec: number; color: string } | null = null;
  private topSpeedReached = 0;
  private overtakes = 0;
  private lastRank = 4;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitFlash = 0;
  private boostPadCooldown = 0;
  private rampCooldown = 0;
  private boosting = false;
  private drafting = false;
  private drifting = false;
  private wetness = 0;
  private windPush = 0;
  private isDay = true;
  private titlePanTime = 0;
  private finishedPlayerTime = 0;
  private creditsEarned = 0;
  private hudEmitAccum = 0;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private disposed = false;
  private prevSpeedMs = 0;
  private gForceLat = 0;
  private gForceLong = 0;
  private gradePct = 0;
  private lastSectorIdx = 0;
  private thunderTimer = 7;
  private lightningFlash = 0;
  private baseSunIntensity = 1.9;
  private baseHorizonHex = 0xcfdbe6;
  private hornCooldown = 0;
  private hornActiveTimer = 0;
  private yakAhead = false;
  private sprayAccum = 0;
  private photoMode = false;
  private photoParams: PhotoParams = { yaw: 0.72, pitch: 1.9, dist: 5.4, fov: 46 };

  // Replay recording & playback state
  private replayFrames: ReplayFrame[] = [];
  private replayHighlights: ReplayHighlight[] = [];
  private replayRecordAccum = 0;
  private replayCursor = 0;
  private replayPlaying = true;
  private replaySpeed = 1;
  private replayCam: ReplayCameraMode = 'broadcast';
  private broadcastCamPos = new THREE.Vector3();
  private broadcastAnchorIndex = -1;

  // Input state
  private held = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
    turbo: false,
    wheelie: false,
  };
  private touchHeld = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
    turbo: false,
    wheelie: false,
  };

  constructor(
    container: HTMLElement,
    initialStage: RaceStage,
    initialBike: BikeSpec,
    initialWeather: LiveCityWeather | null,
    onHudUpdate: (hud: HudSnapshot) => void
  ) {
    this.container = container;
    this.stage = initialStage;
    this.bike = initialBike;
    this.livery = DEFAULT_LIVERIES[initialBike.id] ?? DEFAULT_LIVERIES['himalaya-adv'];
    this.weather = initialWeather;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 1650);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xa5c8e8, 0x4b4840, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffeed0, 1.9);
    this.sunLight.position.set(60, 110, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 50;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ab3cf, 0.52);
    this.rimLight.position.set(-40, 35, -50);
    this.scene.add(this.rimLight);

    // Realistic atmospheric sky dome with Rayleigh horizon scattering, sun disk, and cloud haze bands
    const skyGeo = new THREE.SphereGeometry(1300, 28, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x285587) },
        horizonColor: { value: new THREE.Color(0xcfdbe6) },
        sunDir: { value: new THREE.Vector3(0.45, 0.36, -0.8).normalize() },
        sunColor: { value: new THREE.Color(0xfff1cc) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 sky = mix(horizonColor, topColor, pow(h, 0.58));
          // Subtle soft cloud band near upper horizon
          float cloudBand = exp(-pow((h - 0.16) * 7.0, 2.0)) * (0.5 + 0.5 * sin(vDir.x * 11.0 + vDir.z * 7.0));
          sky = mix(sky, mix(horizonColor, vec3(0.95), 0.35), cloudBand * 0.24);
          // Sun glow & crisp solar disk
          float sunDot = max(dot(vDir, sunDir), 0.0);
          sky += sunColor * pow(sunDot, 12.0) * 0.35;
          sky += sunColor * smoothstep(0.9965, 0.9988, sunDot) * 1.4;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    this.shadowTexture = createContactShadowTexture();

    const maxSparks = 72;
    this.sparkPositions = new Float32Array(maxSparks * 3);
    for (let i = 0; i < maxSparks; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.4,
      });
      this.sparkPositions[i * 3 + 1] = -100;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xe6ad3e,
      size: 0.38,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Dynamic rear-tire dust plumes / monsoon water spray particle pool
    const maxSprays = 96;
    this.sprayPositions = new Float32Array(maxSprays * 3);
    for (let i = 0; i < maxSprays; i++) {
      this.sprays.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
      });
      this.sprayPositions[i * 3 + 1] = -100;
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    const sprayMat = new THREE.PointsMaterial({
      color: 0xcbd5df,
      size: 0.68,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.sprayPoints = new THREE.Points(sprayGeo, sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.scene.add(this.sprayPoints);

    // Persistent tire skid marks ring buffer (visible on hard braking & drifting)
    const skidGeo = new THREE.PlaneGeometry(0.26, 0.95);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.skidInst = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    const hideM = new THREE.Matrix4().makeTranslation(0, -500, 0);
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidInst.setMatrixAt(i, hideM);
    }
    this.skidInst.frustumCulled = false;
    this.scene.add(this.skidInst);

    this.rebuildWorld();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private getEffectiveStats() {
    const elev = this.getCurrentElevationM();
    const altBonus = elev > 2000 ? 1 + Math.min(0.08, (elev - 2000) / 18000) : 1;
    const drive = this.livery.finalDrive ?? 1.0; // >1 higher top speed, <1 quicker accel
    const susp = this.livery.suspensionStiffness ?? 1.0;
    return {
      topSpeedMs:
        (((this.bike.topSpeedKmh + this.upgrades.engine * 8) / 3.6) * altBonus) *
        (0.88 + drive * 0.12),
      accelMult:
        (this.bike.acceleration + this.upgrades.engine * 0.08) *
        (1.16 - drive * 0.16),
      handlingMult:
        (this.bike.handling + this.upgrades.handling * 0.08) *
        (0.86 + susp * 0.14),
      nitroMax: this.bike.nitroCapacity + this.upgrades.nitro * 16,
    };
  }

  private getCurrentElevationM(): number {
    const orig = CITY_BY_ID[this.stage.originId];
    const dest = CITY_BY_ID[this.stage.destinationId];
    const pct = this.track
      ? THREE.MathUtils.clamp(this.playerS / Math.max(1, this.track.totalLength), 0, 1)
      : 0;
    const prof = this.routeMetrics?.elevationProfile;
    if (prof && prof.length >= 2) {
      const fIdx = pct * (prof.length - 1);
      const lo = Math.floor(fIdx);
      const hi = Math.min(prof.length - 1, lo + 1);
      const frac = fIdx - lo;
      return Math.round(prof[lo].elevationM + (prof[hi].elevationM - prof[lo].elevationM) * frac);
    }
    const base = this.weather?.elevationM ?? orig?.defaultElevationM ?? 1400;
    const end = dest?.defaultElevationM ?? base;
    return Math.round(base + (end - base) * pct);
  }

  private applyWeatherAtmosphere() {
    const w = this.weather;
    const biome = this.stage.biome;
    const ov = this.weatherOverride;

    let group: LiveCityWeather['conditionGroup'] = w?.conditionGroup ?? 'clear';
    this.isDay = w ? w.isDay : true;
    let windSpeed = w?.windSpeedKmh ?? 6;
    let precip = w?.precipitationMm ?? 0;

    if (ov === 'dawn') {
      this.isDay = true;
      group = 'clear';
      precip = 0;
    } else if (ov === 'golden') {
      this.isDay = true;
      group = 'clear';
      precip = 0;
    } else if (ov === 'monsoon') {
      this.isDay = true;
      group = 'storm';
      precip = 4.2;
      windSpeed = Math.max(windSpeed, 22);
    } else if (ov === 'night') {
      this.isDay = false;
      group = 'clear';
      precip = 0;
    } else if (ov === 'snow') {
      this.isDay = true;
      group = 'snow';
      precip = 1.5;
      windSpeed = Math.max(windSpeed, 20);
    }

    this.wetness =
      group === 'rain' || group === 'storm'
        ? Math.min(1, 0.68 + precip * 0.1)
        : group === 'fog'
        ? 0.25
        : group === 'snow'
        ? 0.38
        : 0;
    const windDirRad = ((w?.windDirectionDeg ?? 90) * Math.PI) / 180;
    this.windPush = (Math.sin(windDirRad) * Math.min(windSpeed, 45)) / 45;

    const top = new THREE.Color(0x285587);
    const horizon = new THREE.Color(0xcfdbe6);
    const sunCol = new THREE.Color(0xfff1cc);
    let fogDensity = biome === 'himalaya' ? 0.0018 : biome === 'hills' ? 0.0016 : 0.0014;

    if (ov === 'dawn') {
      top.setHex(0x2a4068);
      horizon.setHex(0xe8baa0);
      sunCol.setHex(0xffc99e);
      this.sunLight.color.setHex(0xffcfb0);
      this.sunLight.intensity = 1.6;
      this.hemiLight.color.setHex(0x8fa1bd);
      fogDensity = 0.0021;
    } else if (ov === 'golden') {
      top.setHex(0x2d4e78);
      horizon.setHex(0xe3b883);
      sunCol.setHex(0xffd28f);
      this.sunLight.color.setHex(0xffd699);
      this.sunLight.intensity = 2.05;
      this.hemiLight.color.setHex(0xc4b8a6);
      fogDensity = 0.0017;
    } else if (!this.isDay) {
      top.setHex(0x090f1c);
      horizon.setHex(0x1b2435);
      sunCol.setHex(0xcbd5e1);
      this.sunLight.color.setHex(0x9cb9db);
      this.sunLight.intensity = 0.7;
      this.hemiLight.color.setHex(0x364257);
      this.hemiLight.intensity = 0.42;
      fogDensity = 0.0024;
    } else if (group === 'rain' || group === 'storm') {
      top.setHex(0x2c3642);
      horizon.setHex(0x5b6773);
      sunCol.setHex(0xbcc6d1);
      this.sunLight.color.setHex(0xc8cfd6);
      this.sunLight.intensity = 0.88;
      this.hemiLight.color.setHex(0x5d6773);
      fogDensity = 0.0031;
    } else if (group === 'fog') {
      top.setHex(0x67727c);
      horizon.setHex(0x9aa3ab);
      sunCol.setHex(0xd6dce0);
      this.sunLight.color.setHex(0xe0e3e6);
      this.sunLight.intensity = 1.05;
      fogDensity = 0.004;
    } else if (group === 'snow') {
      top.setHex(0x4b5563);
      horizon.setHex(0xd8dfe6);
      sunCol.setHex(0xeef2f6);
      this.sunLight.color.setHex(0xecf0f4);
      this.sunLight.intensity = 1.35;
      fogDensity = 0.0028;
    } else if (biome === 'terai') {
      top.setHex(0x3a648a);
      horizon.setHex(0xe3d1ae);
      sunCol.setHex(0xffe1b5);
      this.sunLight.color.setHex(0xffebd0);
      this.sunLight.intensity = 2.0;
    } else if (biome === 'himalaya') {
      top.setHex(0x1f4970);
      horizon.setHex(0xd6e1ea);
      sunCol.setHex(0xfff5de);
      this.sunLight.color.setHex(0xfff4df);
      this.sunLight.intensity = 1.98;
    } else {
      top.setHex(0x285587);
      horizon.setHex(0xcfdbe6);
      sunCol.setHex(0xfff1cc);
      this.sunLight.color.setHex(0xffefd6);
      this.sunLight.intensity = 1.88;
    }

    const skyUniforms = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    skyUniforms.topColor.value.copy(top);
    skyUniforms.horizonColor.value.copy(horizon);
    skyUniforms.sunColor.value.copy(sunCol);
    this.baseSunIntensity = this.sunLight.intensity;
    this.baseHorizonHex = horizon.getHex();
    this.scene.background = horizon.clone();
    this.scene.fog = new THREE.FogExp2(horizon.getHex(), fogDensity);

    const sprayMat = this.sprayPoints.material as THREE.PointsMaterial;
    if (group === 'rain' || group === 'storm' || this.wetness > 0.3) {
      sprayMat.color.setHex(0xd4e2ec);
      sprayMat.opacity = 0.4;
      sprayMat.size = 0.72;
    } else if (biome === 'himalaya') {
      sprayMat.color.setHex(0xdfe5ec);
      sprayMat.opacity = 0.28;
      sprayMat.size = 0.64;
    } else {
      sprayMat.color.setHex(0xb8a382);
      sprayMat.opacity = 0.3;
      sprayMat.size = 0.68;
    }

    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
    }

    const isRain =
      this.weatherOverride === 'monsoon' ||
      (this.weatherOverride === 'live' && (group === 'rain' || group === 'storm'));
    const isSnow =
      this.weatherOverride === 'snow' ||
      (this.weatherOverride === 'live' &&
        (group === 'snow' || (biome === 'himalaya' && (w?.temperatureC ?? 10) <= 4)));
    const pCount = isRain ? 540 : isSnow ? 360 : 120;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 90;
      pArr[i * 3 + 1] = Math.random() * 42;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: isRain ? 0xc2d8e6 : isSnow ? 0xeef2f6 : biome === 'terai' ? 0xe5d3a8 : 0xdde5ec,
      size: isRain ? 0.3 : isSnow ? 0.38 : 0.2,
      transparent: true,
      opacity: isRain ? 0.58 : isSnow ? 0.72 : 0.25,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(pGeo, pMat);
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);
  }

  private rebuildWorld() {
    this.applyWeatherAtmosphere();

    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig = null;
    }
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      this.ghostRig = null;
    }
    this.rivals.forEach((r) => this.scene.remove(r.rig.root));
    this.rivals = [];
    this.traffic.forEach((t) => this.scene.remove(t.rig.root));
    this.traffic = [];

    this.track = buildTrack(this.stage, this.maxAnisotropy, this.wetness, this.routeMetrics);
    this.scene.add(this.track.group);

    this.playerRig = buildMotorcycle(this.bike, this.shadowTexture, {
      isPlayer: true,
      livery: this.livery,
    });
    this.scene.add(this.playerRig.root);

    this.ghostRig = buildMotorcycle(this.bike, this.shadowTexture, { isGhost: true });
    this.ghostRig.root.visible = false;
    this.scene.add(this.ghostRig.root);

    // 3 AI Rivals
    const rivalConfigs = [
      { id: 'r1', name: 'S. Tamang', spec: BIKE_FLEET[1], color: '#2b6cb0', lane: -0.45, pace: 0.91 },
      { id: 'r2', name: 'P. Gurung', spec: BIKE_FLEET[2], color: '#b57b2a', lane: 0.42, pace: 0.87 },
      { id: 'r3', name: 'A. Sherpa', spec: BIKE_FLEET[0], color: '#3b7352', lane: -0.1, pace: 0.83 },
    ];
    rivalConfigs.forEach((cfg, idx) => {
      const rig = buildMotorcycle(
        { ...cfg.spec, primaryColor: cfg.color },
        this.shadowTexture,
        {
          riderColor: '#1b1d22',
          livery: {
            ...DEFAULT_LIVERIES[cfg.spec.id],
            primaryColor: cfg.color,
          },
        }
      );
      this.scene.add(rig.root);
      const diffMult =
        this.aiDifficulty === 'novice' ? 0.86 : this.aiDifficulty === 'sherpa' ? 1.1 : 1.0;
      const baseMs = ((202 + this.stage.difficulty * 8) / 3.6) * cfg.pace * diffMult;
      this.rivals.push({
        id: cfg.id,
        name: cfg.name,
        color: cfg.color,
        rig,
        s: 6 + idx * 5.5,
        lane: cfg.lane,
        targetLane: cfg.lane,
        laneTimer: 1.5 + idx * 0.7,
        speed: 0,
        baseSpeed: baseMs,
        lean: 0,
        lap: 1,
        finished: false,
        finishTimeSec: 0,
      });
    });

    // Moving Nepali Highway Traffic (Cargo trucks, Tourist Coaches, Hill Jeeps & Crossing Yaks)
    const tCount = this.stage.biome === 'himalaya' ? 5 : 6;
    for (let i = 0; i < tCount; i++) {
      let kind: TrafficVehicleRig['kind'];
      if (this.stage.biome === 'himalaya' && (i === 1 || i === 4)) {
        kind = 'yak';
      } else if (this.stage.biome === 'hills' && i === 4) {
        kind = 'yak';
      } else if (i % 3 === 0) {
        kind = 'truck';
      } else if (i % 3 === 1) {
        kind = 'bus';
      } else {
        kind = 'jeep';
      }
      const rig = buildNepaliTraffic(kind, this.shadowTexture);
      this.scene.add(rig.root);
      const s = ((i + 1) / (tCount + 1)) * this.track.totalLength;
      const lane =
        kind === 'yak' ? (i % 2 === 0 ? -0.35 : 0.35) : i % 2 === 0 ? -0.58 : 0.56;
      this.traffic.push({
        rig,
        s,
        lane,
        baseLane: lane,
        phaseOffset: i * 1.7,
        speed: kind === 'yak' ? 1.8 : kind === 'bus' ? 16.5 : kind === 'truck' ? 13.5 : 21.5,
      });
    }

    this.resetRaceState(this.phase === 'title' ? 'title' : 'countdown');
    this.placeEntitiesOnTrack();
  }

  private resetRaceState(targetPhase: GamePhase) {
    this.phase = targetPhase;
    this.countdownTimer = targetPhase === 'countdown' ? 3.2 : 0;
    this.lastCountdownBeep = 4;
    this.raceTimeSec = 0;
    this.lap = 1;
    this.playerS = 0;
    this.playerLane = 0.08;
    this.playerLatVel = 0;
    this.playerSpeed = 0;
    this.playerLean = 0;
    this.playerSteer = 0;
    this.playerAirY = 0;
    this.playerAirVel = 0;
    this.playerWheelie = 0;
    this.playerNitro = this.getEffectiveStats().nitroMax;
    this.playerTurbo = 100;
    this.turboActive = false;
    this.wasTurboActive = false;
    this.topSpeedReached = 0;
    this.overtakes = 0;
    this.lastRank = 4;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hitFlash = 0;
    this.boostPadCooldown = 0;
    this.rampCooldown = 0;
    this.boosting = false;
    this.drafting = false;
    this.drifting = false;
    this.finishedPlayerTime = 0;
    this.creditsEarned = 0;
    this.prevSpeedMs = 0;
    this.gForceLat = 0;
    this.gForceLong = 0;
    this.gradePct = 0;
    this.lastSectorIdx = 0;

    if (targetPhase === 'countdown' || targetPhase === 'racing') {
      this.replayFrames = [];
      this.replayHighlights = [];
      this.replayRecordAccum = 0;
      this.replayCursor = 0;
      this.broadcastAnchorIndex = -1;
      this.recordedGhost = [];
      this.ghostRecordAccum = 0;
      const hideM = new THREE.Matrix4().makeTranslation(0, -500, 0);
      for (let i = 0; i < this.maxSkids; i++) {
        this.skidInst.setMatrixAt(i, hideM);
      }
      this.skidInst.instanceMatrix.needsUpdate = true;
      this.skidWriteIdx = 0;
    }

    this.rivals.forEach((r, idx) => {
      r.s = 5 + idx * 5.2;
      r.lane = idx % 2 === 0 ? -0.4 : 0.4;
      r.targetLane = r.lane;
      r.speed = 0;
      r.lean = 0;
      r.lap = 1;
      r.finished = false;
      r.finishTimeSec = 0;
    });
  }

  public setStageAndWeather(
    stage: RaceStage,
    weather: LiveCityWeather | null,
    startImmediately = false,
    routeMetrics?: RouteMetrics | null,
    ghostSamples?: GhostSample[]
  ) {
    this.stage = stage;
    this.weather = weather;
    this.routeMetrics = routeMetrics ?? null;
    this.ghostSamples = ghostSamples ?? [];
    this.rebuildWorld();
    if (startImmediately) {
      this.startRace();
    } else {
      this.emitHud();
    }
  }

  public setWeatherOverride(override: WeatherOverride) {
    this.weatherOverride = override;
    this.applyWeatherAtmosphere();
    this.emitHud();
  }

  public setGhostSamples(samples?: GhostSample[]) {
    this.ghostSamples = samples ?? [];
  }

  public setChallengeRival(
    target: { name: string; targetTimeSec: number; color: string } | null
  ) {
    this.challengeRival = target;
    if (this.ghostRig && target) {
      this.ghostRig.primaryMat.color.set(target.color);
    }
    this.emitHud();
  }

  public toggleSlowMo() {
    this.slowMo = !this.slowMo;
    this.emitHud();
  }

  public setSlowMo(enabled: boolean) {
    this.slowMo = enabled;
    this.emitHud();
  }

  public setTurboActive(active: boolean) {
    this.audio.unlock();
    this.touchHeld.turbo = active;
  }

  public triggerHorn() {
    if (this.hornCooldown > 0) return;
    this.hornCooldown = 0.6;
    this.hornActiveTimer = 0.32;
    this.audio.playHorn();
    // Realistic Nepali highway response: nearby trucks/jeeps edge slightly away when honked at!
    if (this.track && this.phase === 'racing') {
      for (const t of this.traffic) {
        const ds = t.s - this.playerS;
        if (ds > 2 && ds < 48 && Math.abs(t.lane - this.playerLane) < 0.45) {
          const away = t.lane >= this.playerLane ? 1 : -1;
          t.lane = THREE.MathUtils.clamp(t.lane + away * 0.28, -0.78, 0.78);
        }
      }
    }
  }

  public setBike(bike: BikeSpec, livery?: BikeLivery, upgrades?: BikeUpgrades) {
    this.bike = bike;
    if (livery) this.livery = livery;
    if (upgrades) this.upgrades = upgrades;
    this.rebuildWorld();
    this.emitHud();
  }

  public setLivery(livery: BikeLivery) {
    this.livery = livery;
    this.playerRig?.applyLivery(livery);
  }

  public setUpgrades(upgrades: BikeUpgrades) {
    this.upgrades = upgrades;
    this.playerNitro = this.getEffectiveStats().nitroMax;
  }

  public setShowroomMode(enabled: boolean) {
    this.showroomMode = enabled;
  }

  public setDifficulty(diff: AiDifficulty) {
    this.aiDifficulty = diff;
    const diffMult = diff === 'novice' ? 0.86 : diff === 'sherpa' ? 1.1 : 1.0;
    const paces = [0.91, 0.87, 0.83];
    this.rivals.forEach((r, idx) => {
      r.baseSpeed =
        ((202 + this.stage.difficulty * 8) / 3.6) * (paces[idx] ?? 0.86) * diffMult;
    });
    this.emitHud();
  }

  public enterPhotoMode() {
    if (this.phase === 'racing' || this.phase === 'countdown' || this.phase === 'paused' || this.phase === 'replay') {
      if (this.phase === 'racing' || this.phase === 'countdown') {
        this.phase = 'paused';
      }
      this.photoMode = true;
      this.audio.updateEngine(0, 1, false, false, 0, 0, this.wetness, 0, this.getCurrentElevationM());
      this.emitHud();
    }
  }

  public exitPhotoMode() {
    this.photoMode = false;
    this.emitHud();
  }

  public setPhotoParams(params: Partial<PhotoParams>) {
    this.photoParams = { ...this.photoParams, ...params };
  }

  public capturePhotoPng(): string {
    // Synchronous render guarantees a crisp non-blank frame without preserveDrawingBuffer overhead
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public updateWeatherLive(weather: LiveCityWeather | null) {
    this.weather = weather;
    this.applyWeatherAtmosphere();
    this.emitHud();
  }

  public startRace() {
    this.audio.unlock();
    this.showroomMode = false;
    this.resetRaceState('countdown');
    this.emitHud();
  }

  public togglePause() {
    if (this.photoMode) {
      this.photoMode = false;
    }
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.phase = 'paused';
      this.audio.updateEngine(0, 1, false, false, 0, 0, this.wetness, 0, this.getCurrentElevationM());
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.countdownTimer > 0 ? 'countdown' : 'racing';
      this.emitHud();
    }
  }

  public returnToTitle() {
    this.photoMode = false;
    this.resetRaceState('title');
    this.audio.updateEngine(0, 1, false, false, 0);
    this.emitHud();
  }

  public cycleCamera() {
    if (this.phase === 'replay') {
      this.cycleReplayCamera();
      return;
    }
    const order: CameraMode[] = ['chase', 'close', 'low', 'cockpit'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.emitHud();
  }

  // ===== REPLAY HIGHLIGHTS CONTROLS =====
  public startReplay(jumpFrameIndex?: number) {
    if (this.replayFrames.length < 2) return;
    this.phase = 'replay';
    this.replayPlaying = true;
    this.replaySpeed = 1;
    this.replayCursor =
      typeof jumpFrameIndex === 'number'
        ? THREE.MathUtils.clamp(jumpFrameIndex, 0, this.replayFrames.length - 1)
        : 0;
    this.broadcastAnchorIndex = -1;
    this.applyReplayFrame(Math.floor(this.replayCursor));
    this.emitHud();
  }

  public setReplayPlaying(playing: boolean) {
    this.replayPlaying = playing;
    this.emitHud();
  }

  public setReplaySpeed(speed: number) {
    this.replaySpeed = speed;
    this.emitHud();
  }

  public setReplayCam(cam: ReplayCameraMode) {
    this.replayCam = cam;
    this.broadcastAnchorIndex = -1;
    this.emitHud();
  }

  public cycleReplayCamera() {
    const order: ReplayCameraMode[] = ['broadcast', 'heli', 'chase', 'axle'];
    this.replayCam = order[(order.indexOf(this.replayCam) + 1) % order.length];
    this.broadcastAnchorIndex = -1;
    this.emitHud();
  }

  public seekReplayPct(pct: number) {
    if (this.replayFrames.length < 2) return;
    this.replayCursor = THREE.MathUtils.clamp(pct, 0, 1) * (this.replayFrames.length - 1);
    this.broadcastAnchorIndex = -1;
    this.applyReplayFrame(Math.floor(this.replayCursor));
    this.emitHud();
  }

  public jumpToHighlight(highlightId: number) {
    const h = this.replayHighlights.find((x) => x.id === highlightId);
    if (!h) return;
    // Start 1.5s before the overtake maneuver for full cinematic buildup
    this.replayCursor = Math.max(0, h.frameIndex - 18);
    this.replayPlaying = true;
    this.broadcastAnchorIndex = -1;
    this.applyReplayFrame(Math.floor(this.replayCursor));
    this.emitHud();
  }

  public exitReplay() {
    this.phase = 'finished';
    this.audio.updateEngine(0, 1, false, false, 0);
    this.emitHud();
  }

  public setMuted(muted: boolean) {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public setTouchInput(control: keyof typeof this.touchHeld, active: boolean) {
    this.audio.unlock();
    this.touchHeld[control] = active;
  }

  private emitSparks(worldPos: THREE.Vector3, count: number, speed = 8) {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const p = this.sparks[i];
      if (p.life <= 0) {
        p.pos.copy(worldPos);
        p.pos.y += 0.45;
        p.vel.set(
          (Math.random() - 0.5) * speed * 1.4,
          Math.random() * speed * 0.85 + 1.8,
          (Math.random() - 0.5) * speed * 1.4
        );
        p.maxLife = 0.25 + Math.random() * 0.28;
        p.life = p.maxLife;
        spawned++;
      }
    }
  }

  private emitSpray(worldPos: THREE.Vector3, count: number, tangent: THREE.Vector3) {
    let spawned = 0;
    for (let i = 0; i < this.sprays.length && spawned < count; i++) {
      const p = this.sprays[i];
      if (p.life <= 0) {
        p.pos.set(
          worldPos.x - tangent.x * 1.15 + (Math.random() - 0.5) * 0.45,
          worldPos.y + 0.16 + Math.random() * 0.2,
          worldPos.z - tangent.z * 1.15 + (Math.random() - 0.5) * 0.45
        );
        p.vel.set(
          -tangent.x * (3.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 1.8,
          1.2 + Math.random() * 2.1,
          -tangent.z * (3.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 1.8
        );
        p.maxLife = 0.42 + Math.random() * 0.34;
        p.life = p.maxLife;
        spawned++;
      }
    }
  }

  private placeEntitiesOnTrack() {
    if (!this.track || !this.playerRig) return;
    const roadHalfUsable = this.track.halfWidth - 1.4;

    this.track.sampleAt(this.playerS, _pos, _tan, _right);
    this.playerRig.root.position.set(
      _pos.x + _right.x * this.playerLane * roadHalfUsable,
      _pos.y + this.playerAirY,
      _pos.z + _right.z * this.playerLane * roadHalfUsable
    );
    const yaw = Math.atan2(-_tan.x, -_tan.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = yaw;
    this.playerRig.root.rotation.x = pitch + this.playerWheelie;

    this.playerRig.bodyLean.rotation.z = -this.playerLean;
    this.playerRig.riderTorso.rotation.z = -this.playerLean * 0.48;
    this.playerRig.steering.rotation.y = -this.playerSteer * 0.28;
    this.playerRig.shadowMesh.position.y = 0.035 - this.playerAirY;
    this.playerRig.shadowMesh.scale.setScalar(Math.max(0.55, 1 - this.playerAirY * 0.08));

    const beamMat = this.playerRig.headlightBeam.material as THREE.MeshBasicMaterial;
    beamMat.opacity = !this.isDay ? 0.24 : this.wetness > 0.45 ? 0.08 : 0;
    this.playerRig.riderTorso.visible = this.cameraMode !== 'cockpit' || this.phase !== 'racing';

    this.sunLight.position.set(
      this.playerRig.root.position.x + 55,
      this.playerRig.root.position.y + 98,
      this.playerRig.root.position.z + 35
    );
    this.sunLight.target.position.copy(this.playerRig.root.position);

    for (const r of this.rivals) {
      this.track.sampleAt(r.s, _pos, _tan, _right);
      r.rig.root.position.set(
        _pos.x + _right.x * r.lane * roadHalfUsable,
        _pos.y,
        _pos.z + _right.z * r.lane * roadHalfUsable
      );
      r.rig.root.rotation.order = 'YXZ';
      r.rig.root.rotation.y = Math.atan2(-_tan.x, -_tan.z);
      r.rig.root.rotation.x = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
      r.rig.bodyLean.rotation.z = -r.lean;
      const rBeam = r.rig.headlightBeam.material as THREE.MeshBasicMaterial;
      rBeam.opacity = !this.isDay ? 0.12 : 0;
    }

    for (const t of this.traffic) {
      this.track.sampleAt(t.s, _pos, _tan, _right);
      t.rig.root.position.set(
        _pos.x + _right.x * t.lane * roadHalfUsable,
        _pos.y,
        _pos.z + _right.z * t.lane * roadHalfUsable
      );
      t.rig.root.rotation.order = 'YXZ';
      t.rig.root.rotation.y = Math.atan2(-_tan.x, -_tan.z);
      t.rig.root.rotation.x = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.4, 0.4));
    }
  }

  private applyReplayFrame(index: number) {
    const f = this.replayFrames[index];
    if (!f) return;
    this.playerS = f.playerS;
    this.playerLane = f.playerLane;
    this.playerLean = f.playerLean;
    this.playerAirY = f.playerAirY;
    this.playerWheelie = f.playerWheelie;
    this.playerSpeed = f.playerSpeed;
    this.boosting = f.playerBoosting;
    f.rivals.forEach((rf, idx) => {
      if (this.rivals[idx]) {
        this.rivals[idx].s = rf.s;
        this.rivals[idx].lane = rf.lane;
        this.rivals[idx].lean = rf.lean;
      }
    });
    f.traffic.forEach((tf, idx) => {
      if (this.traffic[idx]) {
        this.traffic[idx].s = tf.s;
        this.traffic[idx].lane = tf.lane;
      }
    });
    if (this.playerRig) {
      const fl = this.boosting ? 0.85 + Math.random() * 0.35 : 0.01;
      this.playerRig.nitroFlame.scale.set(fl, fl, fl * 1.4);
      this.playerRig.turboFlame.scale.set(0.01, 0.01, 0.01);
    }
    this.placeEntitiesOnTrack();
  }

  private updateSimulation(dt: number) {
    if (!this.track || !this.playerRig) return;

    if (this.phase === 'title') {
      this.titlePanTime += dt;
      this.placeEntitiesOnTrack();
      this.updateWeatherParticles(dt, this.playerRig.root.position);
      this.audio.updateEngine(0, 1, false, false, 0);
      return;
    }

    if (this.phase === 'paused') return;

    if (this.phase === 'replay') {
      if (this.replayPlaying && this.replayFrames.length > 1) {
        // Recorded at ~12 fps
        this.replayCursor += dt * 12 * this.replaySpeed;
        if (this.replayCursor >= this.replayFrames.length - 1) {
          this.replayCursor = this.replayFrames.length - 1;
          this.replayPlaying = false;
        }
      }
      this.applyReplayFrame(Math.floor(this.replayCursor));
      this.updateWeatherParticles(dt, this.playerRig.root.position);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.ceil(this.countdownTimer);
      if (ceilVal < this.lastCountdownBeep && ceilVal >= 1 && ceilVal <= 3) {
        this.lastCountdownBeep = ceilVal;
        this.audio.playCountdown(false);
      }
      if (this.countdownTimer <= 0) {
        this.countdownTimer = 0;
        this.phase = 'racing';
        this.audio.playCountdown(true);
      }
      this.placeEntitiesOnTrack();
      this.updateWeatherParticles(dt, this.playerRig.root.position);
      return;
    }

    const totalLen = this.track.totalLength;
    const stats = this.getEffectiveStats();
    const timeScale = this.phase === 'racing' && this.slowMo ? 0.35 : 1;
    const simDt = dt * timeScale;
    const throttle = this.held.throttle || this.touchHeld.throttle;
    const brake = this.held.brake || this.touchHeld.brake;
    const left = this.held.left || this.touchHeld.left;
    const right = this.held.right || this.touchHeld.right;
    const nitroPressed = this.held.nitro || this.touchHeld.nitro;
    const turboPressed = this.held.turbo || this.touchHeld.turbo;
    const wheeliePressed = this.held.wheelie || this.touchHeld.wheelie;

    // Drafting slipstream detection
    this.drafting = false;
    if (this.phase === 'racing' && this.playerSpeed > 18) {
      for (const r of this.rivals) {
        const ds = this.track.isClosed
          ? (r.s - this.playerS + totalLen) % totalLen
          : r.s - this.playerS;
        if (ds > 4 && ds < 22 && Math.abs(r.lane - this.playerLane) < 0.25) {
          this.drafting = true;
          break;
        }
      }
    }

    // Twin-Stage Turbo Overboost (activate >= 25% charge, hold until empty)
    const canActivateTurbo = this.wasTurboActive ? this.playerTurbo > 1 : this.playerTurbo >= 25;
    this.turboActive = this.phase === 'racing' && turboPressed && canActivateTurbo;
    if (this.turboActive && !this.wasTurboActive) {
      this.audio.playTurboSpool();
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);
    } else if (!this.turboActive && this.wasTurboActive) {
      this.audio.playBlowOff();
    }
    this.wasTurboActive = this.turboActive;

    this.boosting =
      this.phase === 'racing' &&
      (this.turboActive || (nitroPressed && this.playerNitro > 4) || this.boostPadCooldown > 0);
    if (this.boostPadCooldown > 0) this.boostPadCooldown -= simDt;
    if (this.rampCooldown > 0) this.rampCooldown -= simDt;

    if (this.phase === 'racing') {
      this.raceTimeSec += simDt;

      if (this.turboActive) {
        this.playerTurbo = Math.max(0, this.playerTurbo - 34 * simDt);
      } else {
        const turboGain = 4.2 + (this.drafting ? 12 : 0) + (this.drifting ? 14 : 0);
        this.playerTurbo = Math.min(100, this.playerTurbo + turboGain * simDt);
      }

      if (this.boosting && !this.turboActive && nitroPressed && this.boostPadCooldown <= 0) {
        this.playerNitro = Math.max(0, this.playerNitro - 26 * simDt);
      } else {
        const bonusRecharge = (this.drafting ? 16 : 0) + (this.drifting ? 14 : 0);
        this.playerNitro = Math.min(
          stats.nitroMax,
          this.playerNitro + (6.5 + bonusRecharge) * simDt
        );
      }

      const maxMs =
        stats.topSpeedMs *
        (this.turboActive ? 1.52 : this.boosting ? 1.28 : 1) *
        (this.drafting ? 1.09 : 1);
      const accelRate =
        26 *
        stats.accelMult *
        (this.turboActive ? 2.35 : this.boosting ? 1.78 : 1) *
        (this.wetness > 0.35 ? 0.92 : 1);

      if (throttle || this.boosting) {
        this.playerSpeed += accelRate * simDt;
      } else if (brake) {
        this.playerSpeed -= 44 * simDt;
      } else {
        this.playerSpeed *= Math.pow(0.58, simDt);
      }

      if (Math.abs(this.playerLane) > 0.98) {
        this.playerSpeed = Math.max(12, this.playerSpeed - 26 * simDt);
      }
      this.playerSpeed = THREE.MathUtils.clamp(this.playerSpeed, 0, maxMs);
      this.topSpeedReached = Math.max(this.topSpeedReached, this.playerSpeed * 3.6);

      // Steering, Drift & Live Crosswind
      const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
      const grip = 1 - this.wetness * 0.3;
      const steerResp =
        1.92 * stats.handlingMult * (0.45 + Math.min(1, this.playerSpeed / 26) * 0.55);
      const targetLatVel =
        steerInput * steerResp + this.windPush * 0.19 * (this.playerSpeed / maxMs);
      this.playerLatVel = THREE.MathUtils.damp(this.playerLatVel, targetLatVel, 9.2 * grip, simDt);
      this.playerLane += this.playerLatVel * simDt;
      if (Math.abs(this.playerLane) > 1.06) {
        this.playerLane = Math.sign(this.playerLane) * 1.06;
        this.playerLatVel *= -0.25;
      }

      // Drift visual + spark bonus + persistent tire skid marks
      this.drifting =
        Math.abs(steerInput) > 0.5 && this.playerSpeed > 32 && Math.abs(this.playerLatVel) > 0.8;
      if (this.drifting && Math.random() > 0.55) {
        this.emitSparks(this.playerRig.root.position, 1, 3.2);
      }
      if ((this.drifting || (brake && this.playerSpeed > 16)) && this.playerAirY < 0.1) {
        this.skidAccum += simDt;
        if (this.skidAccum >= 0.03) {
          this.skidAccum = 0;
          const m = new THREE.Matrix4();
          const q = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, this.playerRig.root.rotation.y, 0)
          );
          const sp = this.playerRig.root.position.clone();
          sp.y += 0.04;
          m.compose(sp, q, new THREE.Vector3(1, 1, 1));
          this.skidInst.setMatrixAt(this.skidWriteIdx, m);
          this.skidWriteIdx = (this.skidWriteIdx + 1) % this.maxSkids;
          this.skidInst.instanceMatrix.needsUpdate = true;
        }
      }

      // Compute G-forces & climb grade % for dynamic pulsing HUD indicators
      const longAccel = (this.playerSpeed - this.prevSpeedMs) / Math.max(0.008, simDt);
      this.prevSpeedMs = this.playerSpeed;
      this.gForceLong = THREE.MathUtils.damp(this.gForceLong, longAccel / 9.81, 8, simDt);
      this.gForceLat = THREE.MathUtils.damp(
        this.gForceLat,
        (this.playerLatVel * Math.min(1, this.playerSpeed / 22)) / 2.2,
        8,
        simDt
      );
      if (this.track) {
        this.track.sampleAt(this.playerS, _pos, _tan, _right);
        this.gradePct = THREE.MathUtils.damp(
          this.gradePct,
          THREE.MathUtils.clamp(_tan.y * 100, -18, 22),
          5,
          simDt
        );
      }

      // Sector checkpoint audio & notification
      const progFrac =
        ((this.lap - 1) * totalLen + this.playerS) / (totalLen * this.stage.laps);
      const secIdx = progFrac >= 0.66 ? 2 : progFrac >= 0.33 ? 1 : 0;
      if (secIdx > this.lastSectorIdx) {
        this.lastSectorIdx = secIdx;
        const delta = this.computeGhostDeltaSec();
        this.audio.playSectorChime(delta === null || delta <= 0);
      }

      // Update live cockpit digital dashboard
      const speedKmh = Math.round(this.playerSpeed * 3.6);
      const gearNow =
        speedKmh < 3 ? 1 : Math.min(6, Math.floor((this.playerSpeed / Math.max(1, stats.topSpeedMs)) * 5.8) + 1);
      this.playerRig.updateDash(speedKmh, gearNow, (this.playerNitro / stats.nitroMax) * 100);

      // Update ghost rider & record player ghost sample (~3.3 Hz for compact storage)
      this.updateGhost(simDt);

      // Occasional storm thunder rumble + 3D sky lightning flash
      if (this.wetness >= 0.65) {
        this.thunderTimer -= simDt;
        if (this.thunderTimer <= 0) {
          this.thunderTimer = 9.5 + Math.random() * 12;
          this.lightningFlash = 1.0;
          this.audio.playThunder();
        }
      }
      if (this.hornCooldown > 0) this.hornCooldown -= simDt;
      if (this.hornActiveTimer > 0) this.hornActiveTimer -= simDt;

      // Dynamic rear-tire dust plume / rain rooster-tail spray
      if (this.playerSpeed > 14 && this.playerAirY < 0.15) {
        const rate = this.wetness > 0.25 ? 0.024 : 0.055;
        this.sprayAccum += simDt;
        if (this.sprayAccum >= rate && this.track) {
          this.sprayAccum = 0;
          this.track.sampleAt(this.playerS, _pos, _tan, _right);
          this.emitSpray(this.playerRig.root.position, this.wetness > 0.25 ? 3 : 1, _tan);
        }
      }

      // Wheelie pitch & Jump Ramp gravity arc
      const targetWheelie =
        this.playerAirY > 0.05
          ? 0.22
          : wheeliePressed || (this.boosting && this.playerSpeed > 18)
          ? this.turboActive
            ? 0.24
            : 0.18
          : 0;
      this.playerWheelie = THREE.MathUtils.damp(this.playerWheelie, targetWheelie, 8, simDt);

      if (this.playerAirY > 0 || this.playerAirVel > 0) {
        this.playerAirVel -= 26 * simDt;
        this.playerAirY += this.playerAirVel * simDt;
        if (this.playerAirY <= 0) {
          this.playerAirY = 0;
          this.playerAirVel = 0;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
          this.emitSparks(this.playerRig.root.position, 6, 5);
        }
      }

      this.playerSteer = THREE.MathUtils.damp(this.playerSteer, steerInput, 12, simDt);
      const speedLean = Math.min(1, this.playerSpeed / 24);
      this.playerLean = THREE.MathUtils.damp(
        this.playerLean,
        steerInput * (this.drifting ? 0.66 : 0.56) * speedLean,
        10,
        simDt
      );

      // Advance player & check lap / sprint finish
      const prevS = this.playerS;
      if (this.track.isClosed) {
        this.playerS = (this.playerS + this.playerSpeed * simDt) % totalLen;
        if (prevS > totalLen * 0.85 && this.playerS < totalLen * 0.15) {
          if (this.lap < this.stage.laps) {
            this.lap += 1;
            this.audio.playLapChime();
          } else {
            this.finishRace();
          }
        }
      } else {
        this.playerS = Math.min(totalLen, this.playerS + this.playerSpeed * simDt);
        if (this.playerS >= totalLen - 2) {
          this.finishRace();
        }
      }

      // Detect overtake highlights
      const currRank = this.computePosition();
      if (currRank < this.lastRank && this.raceTimeSec > 1.2) {
        const gained = this.lastRank - currRank;
        this.overtakes += gained;
        const passed = this.rivals[Math.min(this.rivals.length - 1, currRank - 1)];
        this.replayHighlights.push({
          id: this.replayHighlights.length + 1,
          label: `P${currRank} Overtake`,
          timeSec: this.raceTimeSec,
          frameIndex: Math.max(0, this.replayFrames.length - 1),
          passedRival: passed?.name ?? 'Rival',
        });
      }
      this.lastRank = currRank;

      // Wheel spin & lights
      const wheelRot = (this.playerSpeed * simDt) / 0.36;
      this.playerRig.frontWheel.rotation.x -= wheelRot;
      this.playerRig.rearWheel.rotation.x -= wheelRot;
      this.playerRig.tailLightMat.emissiveIntensity = brake ? 4.2 : 1.15;
      const flameScale = this.boosting ? 0.85 + Math.random() * 0.35 : 0.01;
      this.playerRig.nitroFlame.scale.set(flameScale, flameScale, flameScale * 1.45);
      const tFlame = this.turboActive ? 1.05 + Math.random() * 0.45 : 0.01;
      this.playerRig.turboFlame.scale.set(tFlame, tFlame, tFlame * 1.9);

      // Obstacles, Boost Pads & Crest Jump Ramps
      const roadHalfUsable = this.track.halfWidth - 1.4;
      for (const obs of this.track.obstacles) {
        const ds = Math.abs(obs.s - this.playerS);
        if (ds < 2.6) {
          const dLat = Math.abs(
            obs.lane * (this.track.halfWidth - 2.2) - this.playerLane * roadHalfUsable
          );
          if (dLat < obs.radius + 0.55) {
            if (obs.kind === 'boost') {
              if (this.boostPadCooldown <= 0.15) {
                this.boostPadCooldown = 1.05;
                this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 24);
                this.playerTurbo = Math.min(100, this.playerTurbo + 30);
                this.audio.playBoostPad();
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
              }
            } else if (obs.kind === 'ramp') {
              if (this.rampCooldown <= 0 && this.playerSpeed > 18) {
                this.rampCooldown = 1.2;
                this.playerAirVel = Math.min(11.5, 6.2 + this.playerSpeed * 0.08);
                this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 10);
                this.playerTurbo = Math.min(100, this.playerTurbo + 15);
                this.audio.playBoostPad();
              }
            } else if (this.playerAirY < 0.7 && this.hitstopTimer <= 0 && this.hitFlash < 0.2) {
              this.playerSpeed *= 0.52;
              this.hitstopTimer = 0.045;
              this.shakeIntensity = 0.82;
              this.hitFlash = 0.9;
              this.audio.playImpact(0.9);
              this.emitSparks(this.playerRig.root.position, 22, 11);
            }
          }
        }
      }

      // Record Replay Telemetry (~12 Hz)
      this.replayRecordAccum += simDt;
      if (this.replayRecordAccum >= 0.083) {
        this.replayRecordAccum = 0;
        this.replayFrames.push({
          timeSec: this.raceTimeSec,
          playerS: this.playerS,
          playerLane: this.playerLane,
          playerLean: this.playerLean,
          playerAirY: this.playerAirY,
          playerWheelie: this.playerWheelie,
          playerSpeed: this.playerSpeed,
          playerBoosting: this.boosting,
          playerPosition: currRank,
          rivals: this.rivals.map((r) => ({ s: r.s, lane: r.lane, lean: r.lean })),
          traffic: this.traffic.map((t) => ({ s: t.s, lane: t.lane })),
        });
      }
    } else if (this.phase === 'finished') {
      this.playerSpeed *= Math.pow(0.45, dt);
      this.playerS = this.track.isClosed
        ? (this.playerS + this.playerSpeed * dt) % totalLen
        : Math.min(totalLen, this.playerS + this.playerSpeed * dt);
      this.playerLean = THREE.MathUtils.damp(this.playerLean, 0, 6, dt);
      this.playerRig.nitroFlame.scale.set(0.01, 0.01, 0.01);
      this.playerRig.turboFlame.scale.set(0.01, 0.01, 0.01);
      this.turboActive = false;
      this.wasTurboActive = false;
    }

    // Update AI Rivals
    for (const r of this.rivals) {
      if (this.phase === 'racing' || this.phase === 'finished') {
        r.laneTimer -= simDt;
        if (r.laneTimer <= 0) {
          r.laneTimer = 1.6 + Math.random() * 2.4;
          r.targetLane = (Math.random() * 2 - 1) * 0.72;
        }
        const playerProgress = (this.lap - 1) * totalLen + this.playerS;
        const rivalProgress = (r.lap - 1) * totalLen + r.s;
        const gap = playerProgress - rivalProgress;
        const rubber = THREE.MathUtils.clamp(gap / 180, -0.09, 0.14);
        r.speed = THREE.MathUtils.damp(r.speed, r.baseSpeed * (1 + rubber), 2.2, simDt);

        const dLane = r.targetLane - r.lane;
        r.lane += THREE.MathUtils.clamp(dLane, -0.85 * simDt, 0.85 * simDt);
        r.lean = THREE.MathUtils.damp(r.lean, THREE.MathUtils.clamp(dLane * 0.7, -0.45, 0.45), 6, simDt);

        const prevRS = r.s;
        if (this.track.isClosed) {
          r.s = (r.s + r.speed * simDt) % totalLen;
          if (prevRS > totalLen * 0.85 && r.s < totalLen * 0.15) {
            if (r.lap < this.stage.laps) r.lap += 1;
            else if (!r.finished) {
              r.finished = true;
              r.finishTimeSec = this.raceTimeSec;
            }
          }
        } else {
          r.s = Math.min(totalLen, r.s + r.speed * simDt);
          if (r.s >= totalLen - 2 && !r.finished) {
            r.finished = true;
            r.finishTimeSec = this.raceTimeSec;
          }
        }
        const wr = (r.speed * simDt) / 0.36;
        r.rig.frontWheel.rotation.x -= wr;
        r.rig.rearWheel.rotation.x -= wr;

        if (this.phase === 'racing') {
          const ds = Math.abs(r.s - this.playerS);
          const roadHalfUsable = this.track.halfWidth - 1.4;
          const dLat = Math.abs((r.lane - this.playerLane) * roadHalfUsable);
          if (ds < 1.9 && dLat < 1.15 && this.playerAirY < 0.7) {
            const push = Math.sign(this.playerLane - r.lane) || 1;
            this.playerLatVel += push * 1.4;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
            this.emitSparks(this.playerRig.root.position, 8, 7);
          }
        }
      }
    }

    // Update Moving Nepali Highway Traffic (Trucks, Tourist Buses, Jeeps & Crossing Yaks)
    const roadHalfUsable = this.track.halfWidth - 1.4;
    this.yakAhead = false;
    for (const t of this.traffic) {
      t.s = this.track.isClosed
        ? (t.s + t.speed * simDt) % totalLen
        : (t.s + t.speed * simDt) % Math.max(100, totalLen - 20);

      if (t.rig.kind === 'yak') {
        // Yaks slowly wander / cross across the mountain pass highway
        t.lane = Math.sin(this.raceTimeSec * 0.45 + t.phaseOffset) * 0.72;
        const dsAhead = this.track.isClosed
          ? (t.s - this.playerS + totalLen) % totalLen
          : t.s - this.playerS;
        if (dsAhead > 3 && dsAhead < 85) {
          this.yakAhead = true;
        }
      } else {
        t.rig.wheels.forEach((w) => {
          w.rotation.x -= (t.speed * simDt) / 0.45;
        });
      }

      if (this.phase === 'racing' && this.playerAirY < 1.2) {
        const ds = Math.abs(t.s - this.playerS);
        const dLat = Math.abs((t.lane - this.playerLane) * roadHalfUsable);
        const hitDist =
          t.rig.kind === 'bus' ? 5.2 : t.rig.kind === 'truck' ? 3.5 : t.rig.kind === 'yak' ? 1.65 : 2.3;
        const latHit =
          t.rig.kind === 'bus' ? 1.7 : t.rig.kind === 'truck' ? 1.65 : t.rig.kind === 'yak' ? 1.0 : 1.3;
        if (ds < hitDist && dLat < latHit && this.hitstopTimer <= 0 && this.hitFlash < 0.2) {
          this.playerSpeed *= 0.48;
          this.playerLatVel += (Math.sign(this.playerLane - t.lane) || 1) * 2.2;
          this.hitstopTimer = 0.05;
          this.shakeIntensity = 0.9;
          this.hitFlash = 0.95;
          this.audio.playImpact(1.0);
          this.emitSparks(this.playerRig.root.position, 24, 12);
        }
      }
    }

    // Update sparks pool
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (p.life > 0) {
        p.life -= simDt;
        p.vel.y -= 22 * simDt;
        p.pos.addScaledVector(p.vel, simDt);
        this.sparkPositions[i * 3] = p.pos.x;
        this.sparkPositions[i * 3 + 1] = p.pos.y;
        this.sparkPositions[i * 3 + 2] = p.pos.z;
      } else {
        this.sparkPositions[i * 3 + 1] = -100;
      }
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;

    // Update tire dust / rain spray particle pool
    for (let i = 0; i < this.sprays.length; i++) {
      const p = this.sprays[i];
      if (p.life > 0) {
        p.life -= simDt;
        p.vel.y -= 4.5 * simDt;
        p.pos.addScaledVector(p.vel, simDt);
        this.sprayPositions[i * 3] = p.pos.x;
        this.sprayPositions[i * 3 + 1] = p.pos.y;
        this.sprayPositions[i * 3 + 2] = p.pos.z;
      } else {
        this.sprayPositions[i * 3 + 1] = -100;
      }
    }
    this.sprayPoints.geometry.attributes.position.needsUpdate = true;

    // Decay 3D lightning sky flash
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.9);
      const spike = Math.sin(this.lightningFlash * Math.PI * 3) > -0.1 ? this.lightningFlash : this.lightningFlash * 0.25;
      this.sunLight.intensity = this.baseSunIntensity + spike * 3.6;
      const skyUniforms = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
      const hCol = new THREE.Color(this.baseHorizonHex).lerp(new THREE.Color(0xdce8f8), spike * 0.72);
      skyUniforms.horizonColor.value.copy(hCol);
      this.scene.background = hCol;
    } else if (Math.abs(this.sunLight.intensity - this.baseSunIntensity) > 0.01) {
      this.sunLight.intensity = this.baseSunIntensity;
    }

    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);

    this.placeEntitiesOnTrack();
    this.updateWeatherParticles(simDt, this.playerRig.root.position);

    const speedRatio = Math.min(1, this.playerSpeed / Math.max(1, stats.topSpeedMs));
    const gear = Math.min(6, Math.max(1, Math.floor(speedRatio * 6) + 1));
    const screech = this.drifting
      ? 0.85
      : brake && this.playerSpeed > 14 && this.playerAirY < 0.1
      ? 0.65
      : 0;
    const splashLevel =
      this.wetness > 0.25 && this.playerAirY < 0.1 ? this.wetness * speedRatio : 0;
    this.audio.updateEngine(
      speedRatio,
      gear,
      this.phase === 'racing',
      this.boosting || this.turboActive,
      this.weather?.windSpeedKmh ?? 6,
      screech,
      this.wetness,
      splashLevel,
      this.getCurrentElevationM(),
      timeScale
    );
  }

  private updateGhost(dt: number) {
    if (!this.track || !this.ghostRig) return;
    this.ghostRecordAccum += dt;
    if (this.ghostRecordAccum >= 0.3) {
      this.ghostRecordAccum = 0;
      const totalDist = (this.lap - 1) * this.track.totalLength + this.playerS;
      this.recordedGhost.push({
        t: Number(this.raceTimeSec.toFixed(2)),
        s: Math.round(totalDist),
        lane: Number(this.playerLane.toFixed(2)),
        lean: Number(this.playerLean.toFixed(2)),
        airY: Number(this.playerAirY.toFixed(2)),
      });
    }

    if (this.challengeRival) {
      const totalRaceLen = this.track.totalLength * this.stage.laps;
      const targetTime = Math.max(1, this.challengeRival.targetTimeSec);
      const frac = this.raceTimeSec / targetTime;
      if (frac > 1.02) {
        this.ghostRig.root.visible = false;
        return;
      }
      const totalS = Math.min(totalRaceLen, frac * totalRaceLen);
      const trackS = this.track.isClosed
        ? totalS % this.track.totalLength
        : Math.min(this.track.totalLength, totalS);
      const lane = Math.sin(this.raceTimeSec * 0.55) * 0.42;
      const roadHalfUsable = this.track.halfWidth - 1.4;
      this.track.sampleAt(trackS, _pos, _tan, _right);
      this.ghostRig.root.visible = true;
      this.ghostRig.primaryMat.color.set(this.challengeRival.color);
      this.ghostRig.root.position.set(
        _pos.x + _right.x * lane * roadHalfUsable,
        _pos.y,
        _pos.z + _right.z * lane * roadHalfUsable
      );
      this.ghostRig.root.rotation.order = 'YXZ';
      this.ghostRig.root.rotation.y = Math.atan2(-_tan.x, -_tan.z);
      this.ghostRig.root.rotation.x = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
      this.ghostRig.bodyLean.rotation.z = -Math.cos(this.raceTimeSec * 0.55) * 0.25;
      return;
    }

    if (this.ghostSamples.length < 2) {
      this.ghostRig.root.visible = false;
      return;
    }

    const t = this.raceTimeSec;
    const gs = this.ghostSamples;
    if (t > gs[gs.length - 1].t) {
      this.ghostRig.root.visible = false;
      return;
    }
    let idx = 0;
    while (idx < gs.length - 2 && gs[idx + 1].t < t) idx++;
    const a = gs[idx];
    const b = gs[idx + 1];
    const frac = THREE.MathUtils.clamp((t - a.t) / Math.max(0.01, b.t - a.t), 0, 1);
    const totalS = a.s + (b.s - a.s) * frac;
    const trackS = this.track.isClosed
      ? totalS % this.track.totalLength
      : Math.min(this.track.totalLength, totalS);
    const lane = a.lane + (b.lane - a.lane) * frac;
    const lean = a.lean + (b.lean - a.lean) * frac;
    const airY = a.airY + (b.airY - a.airY) * frac;
    const roadHalfUsable = this.track.halfWidth - 1.4;

    this.track.sampleAt(trackS, _pos, _tan, _right);
    this.ghostRig.root.visible = true;
    this.ghostRig.root.position.set(
      _pos.x + _right.x * lane * roadHalfUsable,
      _pos.y + airY,
      _pos.z + _right.z * lane * roadHalfUsable
    );
    this.ghostRig.root.rotation.order = 'YXZ';
    this.ghostRig.root.rotation.y = Math.atan2(-_tan.x, -_tan.z);
    this.ghostRig.root.rotation.x = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
    this.ghostRig.bodyLean.rotation.z = -lean;
  }

  private computeGhostDeltaSec(): number | null {
    if (!this.track) return null;
    const totalDist = (this.lap - 1) * this.track.totalLength + this.playerS;
    if (this.challengeRival) {
      const totalRaceLen = Math.max(1, this.track.totalLength * this.stage.laps);
      const expectedT = (totalDist / totalRaceLen) * this.challengeRival.targetTimeSec;
      return Number((this.raceTimeSec - expectedT).toFixed(2));
    }
    if (this.ghostSamples.length < 2) return null;
    const gs = this.ghostSamples;
    for (let i = 0; i < gs.length - 1; i++) {
      if (gs[i + 1].s >= totalDist) {
        const frac = THREE.MathUtils.clamp(
          (totalDist - gs[i].s) / Math.max(1, gs[i + 1].s - gs[i].s),
          0,
          1
        );
        const ghostT = gs[i].t + (gs[i + 1].t - gs[i].t) * frac;
        return Number((this.raceTimeSec - ghostT).toFixed(2));
      }
    }
    return null;
  }

  private finishRace() {
    this.finishedPlayerTime = this.raceTimeSec;
    this.phase = 'finished';
    const pos = this.computePosition();
    const baseReward = pos === 1 ? 450 : pos === 2 ? 300 : pos === 3 ? 200 : 120;
    const weatherBonus = this.wetness > 0.3 ? 120 : 0;
    const overtakeBonus = this.overtakes * 45;
    this.creditsEarned = baseReward + weatherBonus + overtakeBonus + this.stage.difficulty * 35;
    this.audio.playFinishFanfare(pos === 1);
    this.emitHud();
  }

  private updateWeatherParticles(dt: number, anchor: THREE.Vector3) {
    if (!this.weatherPoints) return;
    const group = this.weather?.conditionGroup ?? 'clear';
    const isRain = group === 'rain' || group === 'storm';
    const isSnow =
      group === 'snow' || (this.stage.biome === 'himalaya' && (this.weather?.temperatureC ?? 10) <= 4);
    const fallSpeed = isRain ? 34 : isSnow ? 5.5 : 1.4;

    const attr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i) + this.windPush * 8 * dt;
      let y = attr.getY(i) - fallSpeed * dt;
      const z = attr.getZ(i);
      if (y < 0) y = 40;
      if (x > 45) x -= 90;
      if (x < -45) x += 90;
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
    this.weatherPoints.position.set(anchor.x, anchor.y - 2, anchor.z);
  }

  private updateCamera(dt: number) {
    if (!this.playerRig || !this.track) return;
    this.track.sampleAt(this.playerS, _pos, _tan, _right);
    const bikePos = this.playerRig.root.position;

    // Free-orbit Drone Photo Mode Camera (works while race is paused)
    if (this.photoMode) {
      this.playerRig.riderTorso.visible = true;
      const baseYaw = this.playerRig.root.rotation.y + this.photoParams.yaw;
      const d = this.photoParams.dist;
      _camDesired.set(
        bikePos.x + Math.sin(baseYaw) * d,
        bikePos.y + this.photoParams.pitch,
        bikePos.z + Math.cos(baseYaw) * d
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-12 * dt));
      _camLook.set(bikePos.x, bikePos.y + 1.05, bikePos.z);
      this.camera.lookAt(_camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.photoParams.fov, 10, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.phase === 'title') {
      const ang = this.titlePanTime * (this.showroomMode ? 0.55 : 0.22) + 0.65;
      const dist = this.showroomMode ? 3.85 : 5.4;
      _camDesired.set(
        bikePos.x + Math.sin(ang) * dist,
        bikePos.y + (this.showroomMode ? 1.55 : 2.15 + Math.sin(this.titlePanTime * 0.4) * 0.25),
        bikePos.z + Math.cos(ang) * dist
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4.5 * dt));
      _camLook.set(bikePos.x, bikePos.y + (this.showroomMode ? 0.92 : 1.15), bikePos.z);
      this.camera.lookAt(_camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.showroomMode ? 48 : 54, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Cinematic Instant Replay Camera Modes
    if (this.phase === 'replay') {
      if (this.replayCam === 'broadcast') {
        const chunk = Math.floor(this.replayCursor / 40);
        if (chunk !== this.broadcastAnchorIndex) {
          this.broadcastAnchorIndex = chunk;
          const side = chunk % 2 === 0 ? 1 : -1;
          this.broadcastCamPos.set(
            bikePos.x + _tan.x * 24 + _right.x * side * 12,
            bikePos.y + 4.2,
            bikePos.z + _tan.z * 24 + _right.z * side * 12
          );
        }
        this.camera.position.lerp(this.broadcastCamPos, 1 - Math.exp(-6 * dt));
        _camLook.set(bikePos.x, bikePos.y + 1.0, bikePos.z);
        this.camera.lookAt(_camLook);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 5, dt);
      } else if (this.replayCam === 'heli') {
        const ang = this.replayCursor * 0.08;
        _camDesired.set(
          bikePos.x + Math.sin(ang) * 18,
          bikePos.y + 12.5,
          bikePos.z + Math.cos(ang) * 18
        );
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
        _camLook.set(bikePos.x, bikePos.y + 1.0, bikePos.z);
        this.camera.lookAt(_camLook);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 56, 5, dt);
      } else if (this.replayCam === 'axle') {
        _camDesired.set(
          bikePos.x - _tan.x * 2.2 + _right.x * 1.15,
          bikePos.y + 0.72,
          bikePos.z - _tan.z * 2.2 + _right.z * 1.15
        );
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-12 * dt));
        _camLook.set(bikePos.x + _tan.x * 8, bikePos.y + 0.9, bikePos.z + _tan.z * 8);
        this.camera.lookAt(_camLook);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 72, 6, dt);
      } else {
        _camDesired.set(
          bikePos.x - _tan.x * 6.2,
          bikePos.y + 2.8,
          bikePos.z - _tan.z * 6.2
        );
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-9 * dt));
        _camLook.set(bikePos.x + _tan.x * 10, bikePos.y + 1.3, bikePos.z + _tan.z * 10);
        this.camera.lookAt(_camLook);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
      }
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'cockpit') {
      // First-person rider helmet perspective looking right over live digital dash & handlebars
      _vA.copy(_tan).multiplyScalar(-0.08);
      _camDesired.copy(bikePos).add(_vA);
      _camDesired.y += 1.46;
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-26 * dt));
      _vB.copy(_tan).multiplyScalar(14);
      _camLook.copy(bikePos).add(_vB);
      _camLook.y += 1.24 + this.playerWheelie * 0.85;
      this.camera.lookAt(_camLook);
      this.camera.fov = THREE.MathUtils.damp(
        this.camera.fov,
        68 + (this.boosting ? 8 : 0),
        7,
        dt
      );
      this.camera.updateProjectionMatrix();
      return;
    }

    const backDist = this.cameraMode === 'chase' ? 6.6 : this.cameraMode === 'close' ? 4.35 : 1.1;
    const height = this.cameraMode === 'chase' ? 3.15 : this.cameraMode === 'close' ? 2.2 : 1.38;
    const lookAhead = this.cameraMode === 'low' ? 18 : 10;

    _vA.copy(_tan).multiplyScalar(-backDist);
    _camDesired.copy(bikePos).add(_vA);
    _camDesired.y += height;

    if (this.shakeIntensity > 0.01) {
      _camDesired.x += (Math.random() - 0.5) * this.shakeIntensity * 0.65;
      _camDesired.y += (Math.random() - 0.5) * this.shakeIntensity * 0.45;
    }

    const smooth = this.cameraMode === 'low' ? 18 : 8.5;
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-smooth * dt));

    _vB.copy(_tan).multiplyScalar(lookAhead);
    _camLook.copy(bikePos).add(_vB);
    _camLook.y += this.cameraMode === 'low' ? 1.1 : 1.45;
    this.camera.lookAt(_camLook);

    const targetFov =
      58 +
      Math.min(18, (this.playerSpeed / 62) * 14) +
      (this.turboActive ? 17 : this.boosting ? 9 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();
  }

  private computePosition(): number {
    if (!this.track) return 1;
    const totalLen = this.track.totalLength;
    const playerDist = (this.lap - 1) * totalLen + this.playerS;
    let rank = 1;
    for (const r of this.rivals) {
      const rDist = (r.lap - 1) * totalLen + r.s;
      if (rDist > playerDist) rank++;
    }
    return rank;
  }

  private emitHud() {
    if (!this.track) return;
    const totalLen = this.track.totalLength;
    const stats = this.getEffectiveStats();
    const speedKmh = Math.round(this.playerSpeed * 3.6);
    const speedRatio = Math.min(1, this.playerSpeed / Math.max(1, stats.topSpeedMs));
    const gear = speedKmh < 3 ? 1 : Math.min(6, Math.floor(speedRatio * 5.8) + 1);
    const totalRaceLen = totalLen * this.stage.laps;
    const playerTotalDist =
      this.phase === 'finished'
        ? totalRaceLen
        : (this.lap - 1) * totalLen + this.playerS;

    const minimapDots: MinimapDot[] = [];
    for (const r of this.rivals) {
      const p = this.track.projectToMinimap(r.rig.root.position.x, r.rig.root.position.z);
      minimapDots.push({ x: p.x, y: p.y, isPlayer: false, color: r.color });
    }
    if (this.playerRig) {
      const pp = this.track.projectToMinimap(
        this.playerRig.root.position.x,
        this.playerRig.root.position.z
      );
      minimapDots.push({ x: pp.x, y: pp.y, isPlayer: true, color: this.livery.primaryColor });
    }

    const finishResults =
      this.phase === 'finished' || this.phase === 'replay'
        ? [
            {
              name: `YOU (${this.bike.name})`,
              color: this.livery.primaryColor,
              timeSec: this.finishedPlayerTime,
              isPlayer: true,
            },
            ...this.rivals.map((r) => {
              const rTotalDist = (r.lap - 1) * totalLen + r.s;
              const estRemaining = Math.max(0, totalRaceLen - rTotalDist) / Math.max(15, r.baseSpeed);
              return {
                name: r.name,
                color: r.color,
                timeSec: r.finished ? r.finishTimeSec : this.finishedPlayerTime + estRemaining,
                isPlayer: false,
              };
            }),
          ].sort((a, b) => a.timeSec - b.timeSec)
        : [];

    const currReplayFrame =
      this.replayFrames[Math.floor(THREE.MathUtils.clamp(this.replayCursor, 0, Math.max(0, this.replayFrames.length - 1)))];

    this.onHudUpdate({
      phase: this.phase,
      countdownVal: Math.ceil(this.countdownTimer),
      speedKmh,
      gear,
      position: this.phase === 'replay' && currReplayFrame ? currReplayFrame.playerPosition : this.computePosition(),
      totalRacers: this.rivals.length + 1,
      lap: Math.min(this.lap, this.stage.laps),
      totalLaps: this.stage.laps,
      progressPct: Math.min(100, (playerTotalDist / totalRaceLen) * 100),
      raceTimeSec: this.phase === 'finished' ? this.finishedPlayerTime : this.raceTimeSec,
      nitroPct: Math.round((this.playerNitro / stats.nitroMax) * 100),
      boosting: this.boosting,
      drafting: this.drafting,
      drifting: this.drifting,
      airborne: this.playerAirY > 0.15,
      crosswindPush: this.windPush,
      wetness: this.wetness,
      topSpeedReached: Math.round(this.topSpeedReached),
      overtakes: this.overtakes,
      cameraMode: this.cameraMode,
      minimapPath: this.track.minimapPath,
      minimapDots,
      hitFlash: this.hitFlash,
      finishResults,
      replayTimeSec: currReplayFrame?.timeSec ?? 0,
      replayDurationSec: this.replayFrames[this.replayFrames.length - 1]?.timeSec ?? this.finishedPlayerTime,
      replayPlaying: this.replayPlaying,
      replaySpeed: this.replaySpeed,
      replayCam: this.replayCam,
      replayHighlights: this.replayHighlights,
      creditsEarned: this.creditsEarned,
      gradePct: Math.round(this.gradePct * 10) / 10,
      gForceLat: Math.round(this.gForceLat * 100) / 100,
      gForceLong: Math.round(this.gForceLong * 100) / 100,
      currentElevationM: this.getCurrentElevationM(),
      sectorName:
        this.lastSectorIdx === 0
          ? 'Sector 1 · Launch'
          : this.lastSectorIdx === 1
          ? 'Sector 2 · Mid Pass'
          : 'Sector 3 · Final Push',
      splitDeltaSec: this.phase === 'racing' ? this.computeGhostDeltaSec() : null,
      hasGhost: this.ghostSamples.length >= 2 || this.challengeRival !== null,
      recordedGhost: this.phase === 'finished' ? this.recordedGhost : [],
      weatherOverride: this.weatherOverride,
      horning: this.hornActiveTimer > 0,
      yakAhead: this.yakAhead,
      photoMode: this.photoMode,
      aiDifficulty: this.aiDifficulty,
      lightningFlash: this.lightningFlash,
      turboPct: Math.round(this.playerTurbo),
      turboActive: this.turboActive,
      slowMo: this.slowMo,
      challengeName: this.challengeRival?.name ?? null,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateSimulation(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.055) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.held.throttle = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.held.brake = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.held.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.held.right = true;
    if (e.code === 'KeyQ') this.held.wheelie = true;
    if (e.code === 'KeyE' && !e.repeat) {
      this.triggerHorn();
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
      this.held.nitro = true;
    }
    if (e.code === 'KeyB') {
      this.held.turbo = true;
    }
    if (e.code === 'KeyT' && !e.repeat && this.phase === 'racing') {
      this.toggleSlowMo();
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCamera();
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.phase === 'racing' || this.phase === 'countdown' || this.phase === 'paused') {
        this.togglePause();
      } else if (this.phase === 'replay') {
        this.exitReplay();
      }
    }
    if (e.code === 'KeyR' && !e.repeat && (this.phase === 'racing' || this.phase === 'paused' || this.phase === 'finished')) {
      this.startRace();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.held.throttle = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.held.brake = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.held.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.held.right = false;
    if (e.code === 'KeyQ') this.held.wheelie = false;
    if (e.code === 'KeyB') this.held.turbo = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
      this.held.nitro = false;
    }
  };

  private handleBlur = () => {
    this.held.throttle = false;
    this.held.brake = false;
    this.held.left = false;
    this.held.right = false;
    this.held.nitro = false;
    this.held.turbo = false;
    this.held.wheelie = false;
  };

  private handleResize = () => {
    if (!this.container) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    this.audio.dispose();
    this.track?.dispose();
    this.shadowTexture.dispose();
    this.renderer.dispose();
  }
}
