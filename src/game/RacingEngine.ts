import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type {
  BikeLivery,
  BikeSpec,
  BikeUpgrades,
  GhostSample,
  LiveCityWeather,
  RaceStage,
  RouteMetrics,
  VehicleClass,
  WeatherOverride,
} from '../data/nepalCities';
import { BIKE_FLEET, CITY_BY_ID, DEFAULT_LIVERIES } from '../data/nepalCities';
import { RallyAudio } from './audio';
import { type BikeRig } from './bikeBuilder';
import { buildPlayableVehicle } from './vehicleBuilder';
import { createContactShadowTexture } from './textures';
import { buildTrack, type BuiltTrack } from './trackSystem';
import { animateNepalWildlife } from './nepalHeritage';
import { animateNepalPeople } from './nepalPeople';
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
  raceCoins: number;
  coinCombo: number;
  vehicleClass: VehicleClass;
  regionTitle: string;
  heritageLabel: string;
  floraLabel: string;
  faunaLabel: string;
  freeRoam: boolean;
  altitudeAglM: number;
  voiceEnabled: boolean;
  discoveredCount: number;
  totalLandmarks: number;
  lastDiscoveryName: string | null;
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

const SpeedGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSpeed: { value: 0 },
    uBoost: { value: 0 },
    uVignette: { value: 0.28 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uSpeed;
    uniform float uBoost;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      float ca = (uSpeed * 0.0014 + uBoost * 0.0032) * dist * dist;
      float r = texture2D(tDiffuse, vUv - dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Filmic crisp contrast & subtle saturation lift
      col = mix(col, smoothstep(0.0, 1.0, col), 0.14);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.12 + uBoost * 0.12);

      // Subtle cool-edge high-speed vignette
      float vig = smoothstep(0.92, 0.34, dist * (1.0 + uBoost * 0.14));
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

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
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private speedGradePass: ShaderPass | null = null;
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
  private skyTime = 0;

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
  private wasNitroActive = false;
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
  private raceCoins = 0;
  private coinCombo = 0;
  private coinComboTimer = 0;
  private coinBaseY: number[] = [];
  private freeRoam = false;
  private freePos = new THREE.Vector3();
  private freeYaw = 0;
  private freeAltAgl = 0;
  private lastDiscoveryName: string | null = null;
  private lastDiscoveryTimer = 0;
  private wasAirbornePlane = false;
  private yakWarnCooldown = 0;
  private voiceEnabled = true;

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
    descend: false,
  };
  private touchHeld = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
    turbo: false,
    wheelie: false,
    descend: false,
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
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 3200);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xa5c8e8, 0x4b4840, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffeed0, 2.05);
    this.sunLight.position.set(60, 110, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 1024 : 2048, this.isSoftwareGl ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8bb6e3, 0.62);
    this.rimLight.position.set(-40, 35, -50);
    this.scene.add(this.rimLight);

    // Volumetric FBM cloud + Rayleigh/Mie atmospheric scattering + night starfield sky dome
    const skyGeo = new THREE.SphereGeometry(2600, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1b467a) },
        horizonColor: { value: new THREE.Color(0xcfdbe6) },
        sunDir: { value: new THREE.Vector3(60, 110, 45).normalize() },
        sunColor: { value: new THREE.Color(0xfff1cc) },
        uTime: { value: 0 },
        uNight: { value: 0 },
        uCloudCover: { value: 0.48 },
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
        uniform float uTime;
        uniform float uNight;
        uniform float uCloudCover;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float sum = 0.0;
          float amp = 0.5;
          mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
          for (int i = 0; i < 4; i++) {
            sum += amp * vnoise(p);
            p = m * p;
            amp *= 0.5;
          }
          return sum;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(horizonColor, topColor, pow(h, 0.52));

          // Sun Mie atmospheric glow & sharp solar disk
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          sky += sunColor * pow(sunDot, 10.0) * mix(0.42, 0.08, uNight);
          sky += sunColor * pow(sunDot, 64.0) * mix(0.65, 0.25, uNight);
          sky += sunColor * smoothstep(0.997, 0.999, sunDot) * mix(2.2, 1.4, uNight);

          // Layered drifting Himalayan cumulus/cirrus clouds
          if (dir.y > 0.03) {
            vec2 cuv = dir.xz / (dir.y + 0.16) * 1.45 + vec2(uTime * 0.009, uTime * 0.004);
            float n = fbm(cuv);
            float density = smoothstep(1.0 - uCloudCover - 0.14, 1.0 - uCloudCover + 0.36, n);
            float edge = smoothstep(0.03, 0.22, dir.y);
            vec3 cloudShade = mix(horizonColor * 0.82, vec3(1.0, 0.98, 0.95), 0.55 + 0.45 * pow(sunDot, 2.0));
            cloudShade = mix(cloudShade, vec3(0.14, 0.18, 0.26), uNight * 0.85);
            sky = mix(sky, cloudShade, density * edge * 0.72);
          }

          // Crisp twinkling Himalayan night stars
          if (uNight > 0.05 && dir.y > 0.06) {
            vec2 starUv = floor(dir.xz / (dir.y + 0.2) * 185.0);
            float st = hash21(starUv);
            if (st > 0.9935) {
              float tw = 0.65 + 0.35 * sin(uTime * 3.0 + st * 90.0);
              sky += vec3(0.88, 0.94, 1.0) * uNight * tw * smoothstep(0.06, 0.28, dir.y);
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // GPU Post-Processing pipeline: selective-threshold UnrealBloom + cinematic speed-grade
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(width, height);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
        0.28,
        0.48,
        0.88
      );
      this.composer.addPass(this.bloomPass);
      this.speedGradePass = new ShaderPass(SpeedGradeShader);
      this.composer.addPass(this.speedGradePass);
    }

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
    skyUniforms.uNight.value = this.isDay ? 0.0 : 1.0;
    skyUniforms.uCloudCover.value =
      group === 'rain' || group === 'storm' ? 0.88 : group === 'fog' ? 0.78 : ov === 'golden' ? 0.44 : 0.52;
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
    this.coinBaseY = this.track.coins.map((c) => c.mesh.position.y);

    this.playerRig = buildPlayableVehicle(this.bike, this.shadowTexture, {
      isPlayer: true,
      livery: this.livery,
    });
    this.scene.add(this.playerRig.root);

    this.ghostRig = buildPlayableVehicle(this.bike, this.shadowTexture, { isGhost: true });
    this.ghostRig.root.visible = false;
    this.scene.add(this.ghostRig.root);

    // 3 AI Rivals strictly matching player's chosen vehicle class (Bike vs Car vs SUV vs Truck vs Bus vs Plane!)
    const playerClass: VehicleClass = this.bike.vehicleClass ?? 'bike';
    const byId = (id: BikeSpec['id']) =>
      BIKE_FLEET.find((b) => b.id === id) ?? BIKE_FLEET[0];
    const rivalConfigs: Array<{
      id: string;
      name: string;
      spec: BikeSpec;
      color: string;
      accent: string;
      num: string;
      lane: number;
      pace: number;
    }> =
      playerClass === 'plane'
        ? [
            { id: 'r1', name: 'Capt. Sherpa', spec: byId('yeti-twin-otter'), color: '#d83a2e', accent: '#f6f8fa', num: '9N-AKA', lane: -0.65, pace: 0.94 },
            { id: 'r2', name: 'Capt. Gurung', spec: byId('yeti-twin-otter'), color: '#1b6cb3', accent: '#f0c441', num: '9N-ALM', lane: 0.65, pace: 0.89 },
            { id: 'r3', name: 'Capt. Rai', spec: byId('yeti-twin-otter'), color: '#228258', accent: '#ffffff', num: '9N-AET', lane: 0.0, pace: 0.84 },
          ]
        : playerClass === 'bus'
        ? [
            { id: 'r1', name: 'S. Tamang', spec: byId('pokhara-coach-bus'), color: '#0f5c99', accent: '#f5b82e', num: 'BA-12', lane: -0.5, pace: 0.92 },
            { id: 'r2', name: 'P. Gurung', spec: byId('pokhara-coach-bus'), color: '#b83227', accent: '#f7f3e8', num: 'GA-04', lane: 0.5, pace: 0.87 },
            { id: 'r3', name: 'A. Sherpa', spec: byId('pokhara-coach-bus'), color: '#1f7a53', accent: '#f2c14e', num: 'NA-09', lane: -0.05, pace: 0.82 },
          ]
        : playerClass === 'truck'
        ? [
            { id: 'r1', name: 'S. Tamang', spec: byId('dakar-turbo-truck'), color: '#1e5aa8', accent: '#f5f5f0', num: '502', lane: -0.48, pace: 0.92 },
            { id: 'r2', name: 'P. Gurung', spec: byId('dakar-turbo-truck'), color: '#b02a22', accent: '#f0b43b', num: '508', lane: 0.48, pace: 0.87 },
            { id: 'r3', name: 'A. Sherpa', spec: byId('dakar-turbo-truck'), color: '#c98824', accent: '#1e242e', num: '514', lane: -0.04, pace: 0.83 },
          ]
        : playerClass === 'suv'
        ? [
            { id: 'r1', name: 'S. Tamang', spec: byId('mustang-4x4-suv'), color: '#b08b55', accent: '#232830', num: '71', lane: -0.46, pace: 0.92 },
            { id: 'r2', name: 'P. Gurung', spec: byId('mustang-4x4-suv'), color: '#2b6cb0', accent: '#e5e9f0', num: '74', lane: 0.46, pace: 0.87 },
            { id: 'r3', name: 'A. Sherpa', spec: byId('mustang-4x4-suv'), color: '#c85a1f', accent: '#1a1e24', num: '79', lane: -0.06, pace: 0.83 },
          ]
        : playerClass === 'car'
        ? [
            { id: 'r1', name: 'S. Tamang', spec: byId('apex-gt-car'), color: '#1f78c4', accent: '#ff7b29', num: '12', lane: -0.46, pace: 0.93 },
            { id: 'r2', name: 'P. Gurung', spec: byId('pokhara-rally-car'), color: '#c62828', accent: '#f2f2ee', num: '44', lane: 0.46, pace: 0.88 },
            { id: 'r3', name: 'A. Sherpa', spec: byId('apex-gt-car'), color: '#266b47', accent: '#e8c454', num: '08', lane: -0.06, pace: 0.84 },
          ]
        : [
            { id: 'r1', name: 'S. Tamang', spec: byId('everest-rr'), color: '#2b6cb0', accent: '#e2e5ea', num: '19', lane: -0.45, pace: 0.91 },
            { id: 'r2', name: 'P. Gurung', spec: byId('mustang-scrambler'), color: '#b57b2a', accent: '#1f2329', num: '33', lane: 0.42, pace: 0.87 },
            { id: 'r3', name: 'A. Sherpa', spec: byId('himalaya-adv'), color: '#3b7352', accent: '#d49428', num: '09', lane: -0.1, pace: 0.83 },
          ];
    const startGap =
      playerClass === 'plane'
        ? 14
        : playerClass === 'bus'
        ? 13.5
        : playerClass === 'truck'
        ? 9.5
        : playerClass === 'suv' || playerClass === 'car'
        ? 7.2
        : 5.5;
    rivalConfigs.forEach((cfg, idx) => {
      const baseLiv = DEFAULT_LIVERIES[cfg.spec.id] ?? DEFAULT_LIVERIES['himalaya-adv'];
      const rig = buildPlayableVehicle(
        { ...cfg.spec, primaryColor: cfg.color, accentColor: cfg.accent },
        this.shadowTexture,
        {
          riderColor: '#1b1d22',
          livery: {
            ...baseLiv,
            primaryColor: cfg.color,
            accentColor: cfg.accent,
            numberPlate: cfg.num,
          },
        }
      );
      this.scene.add(rig.root);
      const diffMult =
        this.aiDifficulty === 'novice' ? 0.86 : this.aiDifficulty === 'sherpa' ? 1.1 : 1.0;
      const baseSpeedKmh =
        playerClass === 'plane'
          ? 275
          : playerClass === 'car'
          ? 248
          : playerClass === 'bus'
          ? 168
          : playerClass === 'truck'
          ? 182
          : playerClass === 'suv'
          ? 198
          : 202;
      const baseMs = ((baseSpeedKmh + this.stage.difficulty * 8) / 3.6) * cfg.pace * diffMult;
      this.rivals.push({
        id: cfg.id,
        name: cfg.name,
        color: cfg.color,
        rig,
        s: 6 + idx * startGap,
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
    this.wasNitroActive = false;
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
    this.raceCoins = 0;
    this.coinCombo = 0;
    this.coinComboTimer = 0;
    this.freeAltAgl = 0;
    this.lastDiscoveryName = null;
    this.lastDiscoveryTimer = 0;
    this.wasAirbornePlane = false;
    this.yakWarnCooldown = 0;

    if (this.track) {
      for (const c of this.track.coins) {
        c.collected = false;
        c.mesh.visible = true;
      }
      for (const lm of this.track.landmarks) {
        lm.discovered = false;
        lm.beaconMesh.visible = this.freeRoam;
      }
    }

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

    const cls = this.bike.vehicleClass ?? 'bike';
    const rGap =
      cls === 'plane'
        ? 14
        : cls === 'bus'
        ? 13
        : cls === 'truck'
        ? 9.2
        : cls === 'car' || cls === 'suv'
        ? 7.0
        : 5.2;
    this.rivals.forEach((r, idx) => {
      r.s = 5 + idx * rGap;
      r.lane = idx % 2 === 0 ? -0.45 : 0.45;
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

  public playMissionComplete() {
    this.audio.unlock();
    this.audio.playMissionComplete();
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

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    this.audio.setVoiceEnabled(enabled);
    this.emitHud();
  }

  public setTouchFlight(dir: 'climb' | 'descend', down: boolean) {
    this.audio.unlock();
    if (dir === 'climb') this.touchHeld.wheelie = down;
    else this.touchHeld.descend = down;
  }

  public startRace() {
    this.audio.unlock();
    this.showroomMode = false;
    this.freeRoam = false;
    this.resetRaceState('countdown');
    const originName = CITY_BY_ID[this.stage.originId]?.name ?? this.stage.title;
    this.audio.speak(`Namaste! Welcome to ${originName}. Ready on the starting line.`, 1200);
    this.emitHud();
  }

  public startFreeRoam() {
    this.audio.unlock();
    this.showroomMode = false;
    this.freeRoam = true;
    this.resetRaceState('racing');
    if (this.track) {
      this.track.sampleAt(0, _pos, _tan, _right);
      this.freePos.copy(_pos);
      this.freeYaw = Math.atan2(-_tan.x, -_tan.z);
      this.freeAltAgl = 0;
      for (const lm of this.track.landmarks) {
        lm.discovered = false;
        lm.beaconMesh.visible = true;
      }
      this.rivals.forEach((r) => {
        r.rig.root.visible = false;
      });
    }
    const isPlane = (this.bike.vehicleClass ?? 'bike') === 'plane';
    const region = this.track?.regionProfile.regionTitle ?? 'Nepal';
    this.audio.playCrowdCheer();
    this.audio.speak(
      isPlane
        ? `Open world flight over ${region}. Hold Q to climb, F to descend, and fly through golden beacons!`
        : `Open world free roam in ${region}. Drive anywhere and discover glowing heritage beacons!`,
      800
    );
    this.emitHud();
  }

  public exitFreeRoam() {
    this.freeRoam = false;
    this.freeAltAgl = 0;
    this.rivals.forEach((r) => {
      r.rig.root.visible = true;
    });
    if (this.track) {
      for (const lm of this.track.landmarks) {
        lm.beaconMesh.visible = false;
      }
    }
    this.returnToTitle();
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
      this.phase = this.countdownTimer > 0 && !this.freeRoam ? 'countdown' : 'racing';
      this.emitHud();
    }
  }

  public returnToTitle() {
    this.photoMode = false;
    this.freeRoam = false;
    this.rivals.forEach((r) => {
      r.rig.root.visible = true;
    });
    if (this.track) {
      for (const lm of this.track.landmarks) {
        lm.beaconMesh.visible = false;
      }
    }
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
    const vClass: VehicleClass = this.bike.vehicleClass ?? 'bike';
    const leanFactor =
      vClass === 'bike'
        ? 1.0
        : vClass === 'plane'
        ? 0.92
        : vClass === 'car'
        ? 0.14
        : vClass === 'suv'
        ? 0.2
        : 0.17;

    if (this.freeRoam) {
      this.playerRig.root.position.set(
        this.freePos.x,
        this.freePos.y + this.freeAltAgl,
        this.freePos.z
      );
      this.playerRig.root.rotation.order = 'YXZ';
      this.playerRig.root.rotation.y = this.freeYaw;
      this.playerRig.root.rotation.x = vClass === 'plane' ? this.playerWheelie : 0;
      this.playerRig.bodyLean.rotation.z = -this.playerLean * leanFactor;
      this.playerRig.riderTorso.rotation.z = vClass === 'bike' ? -this.playerLean * 0.48 : 0;
      this.playerRig.steering.rotation.y = -this.playerSteer * (vClass === 'bike' ? 0.28 : 0.22);
      this.playerRig.shadowMesh.position.y = 0.04 - this.freeAltAgl;
      this.playerRig.shadowMesh.scale.setScalar(Math.max(0.32, 1 - this.freeAltAgl * 0.014));
      const beamMat = this.playerRig.headlightBeam.material as THREE.MeshBasicMaterial;
      beamMat.opacity = !this.isDay ? 0.26 : this.wetness > 0.35 ? 0.11 : 0;
      this.playerRig.riderTorso.visible =
        this.cameraMode !== 'cockpit' || this.phase !== 'racing' || vClass !== 'bike';
    } else {
      this.track.sampleAt(this.playerS, _pos, _tan, _right);
      this.playerRig.root.position.set(
        _pos.x + _right.x * this.playerLane * roadHalfUsable,
        _pos.y + this.playerAirY + (vClass === 'plane' ? this.freeAltAgl : 0),
        _pos.z + _right.z * this.playerLane * roadHalfUsable
      );
      const yaw = Math.atan2(-_tan.x, -_tan.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
      this.playerRig.root.rotation.order = 'YXZ';
      this.playerRig.root.rotation.y = yaw;
      this.playerRig.root.rotation.x = pitch + this.playerWheelie;

      this.playerRig.bodyLean.rotation.z = -this.playerLean * leanFactor;
      this.playerRig.riderTorso.rotation.z = vClass === 'bike' ? -this.playerLean * 0.48 : 0;
      this.playerRig.steering.rotation.y = -this.playerSteer * (vClass === 'bike' ? 0.28 : 0.22);
      const alt = this.playerAirY + (vClass === 'plane' ? this.freeAltAgl : 0);
      this.playerRig.shadowMesh.position.y = 0.035 - alt;
      this.playerRig.shadowMesh.scale.setScalar(Math.max(0.35, 1 - alt * 0.025));

      const beamMat = this.playerRig.headlightBeam.material as THREE.MeshBasicMaterial;
      beamMat.opacity = !this.isDay ? 0.26 : this.wetness > 0.35 ? 0.11 : 0;
      this.playerRig.riderTorso.visible =
        this.cameraMode !== 'cockpit' || this.phase !== 'racing' || vClass !== 'bike';
    }

    this.sunLight.position.set(
      this.playerRig.root.position.x + 55,
      this.playerRig.root.position.y + 98,
      this.playerRig.root.position.z + 35
    );
    this.sunLight.target.position.copy(this.playerRig.root.position);

    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (!r.rig.root.visible) continue;
      this.track.sampleAt(r.s, _pos, _tan, _right);
      const planeAlt = vClass === 'plane' ? 9 + i * 3.8 + Math.sin(this.skyTime * 0.8 + i) * 1.4 : 0;
      r.rig.root.position.set(
        _pos.x + _right.x * r.lane * roadHalfUsable,
        _pos.y + planeAlt,
        _pos.z + _right.z * r.lane * roadHalfUsable
      );
      r.rig.root.rotation.order = 'YXZ';
      r.rig.root.rotation.y = Math.atan2(-_tan.x, -_tan.z);
      r.rig.root.rotation.x = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
      r.rig.bodyLean.rotation.z = -r.lean * leanFactor;
      const rBeam = r.rig.headlightBeam.material as THREE.MeshBasicMaterial;
      rBeam.opacity = !this.isDay ? 0.16 : this.wetness > 0.4 ? 0.08 : 0;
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
      this.animateCoins(dt);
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
        this.audio.playCrowdCheer();
        this.audio.speak('Go! Push for the apex!', 500, 1.08);
      }
      this.animateCoins(dt);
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
      this.audio.speak('Twin turbo engaged!', 4200, 1.08);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);
    } else if (!this.turboActive && this.wasTurboActive) {
      this.audio.playBlowOff();
    }
    this.wasTurboActive = this.turboActive;

    const nitroActiveNow =
      this.phase === 'racing' && !this.turboActive && nitroPressed && this.playerNitro > 4;
    if (nitroActiveNow && !this.wasNitroActive) {
      this.playerSpeed += 8.5;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
    }
    this.wasNitroActive = nitroActiveNow;

    this.boosting =
      this.phase === 'racing' && (this.turboActive || nitroActiveNow || this.boostPadCooldown > 0);
    if (this.boostPadCooldown > 0) this.boostPadCooldown -= simDt;
    if (this.rampCooldown > 0) this.rampCooldown -= simDt;

    if (this.lastDiscoveryTimer > 0) {
      this.lastDiscoveryTimer = Math.max(0, this.lastDiscoveryTimer - dt);
      if (this.lastDiscoveryTimer <= 0) this.lastDiscoveryName = null;
    }
    if (this.yakWarnCooldown > 0) this.yakWarnCooldown -= dt;

    if (this.phase === 'racing' && this.freeRoam) {
      this.raceTimeSec += simDt;
      const vClassFree: VehicleClass = this.bike.vehicleClass ?? 'bike';
      const isPlaneFree = vClassFree === 'plane';
      const climbPressed = wheeliePressed;
      const descendPressed = this.held.descend || this.touchHeld.descend;
      if (this.turboActive) {
        this.playerTurbo = Math.max(0, this.playerTurbo - 28 * simDt);
      } else {
        this.playerTurbo = Math.min(100, this.playerTurbo + 7.5 * simDt);
      }
      if (nitroActiveNow) {
        this.playerNitro = Math.max(0, this.playerNitro - 20 * simDt);
      } else {
        this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 10 * simDt);
      }
      const maxMs =
        stats.topSpeedMs *
        (this.turboActive ? 1.56 : this.boosting ? 1.35 : 1) *
        (isPlaneFree ? 1.15 : 1);
      const accelRate =
        34 * stats.accelMult * (this.turboActive ? 2.2 : this.boosting ? 1.9 : 1);
      if (throttle || this.boosting) {
        this.playerSpeed += accelRate * simDt;
      } else if (brake) {
        this.playerSpeed -= (isPlaneFree ? 24 : 42) * simDt;
      } else if (isPlaneFree && this.freeAltAgl > 2) {
        this.playerSpeed *= Math.pow(0.92, simDt);
      } else {
        this.playerSpeed *= Math.pow(0.58, simDt);
      }
      this.playerSpeed = THREE.MathUtils.clamp(this.playerSpeed, 0, maxMs);
      this.topSpeedReached = Math.max(this.topSpeedReached, this.playerSpeed * 3.6);

      const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
      const turnRate =
        (isPlaneFree ? 1.25 : 1.72) *
        stats.handlingMult *
        (0.32 + Math.min(1, this.playerSpeed / 22) * 0.68);
      if (this.playerSpeed > 0.6 || Math.abs(steerInput) > 0) {
        this.freeYaw -= steerInput * turnRate * simDt;
      }
      const fwdX = -Math.sin(this.freeYaw);
      const fwdZ = -Math.cos(this.freeYaw);
      this.freePos.x = THREE.MathUtils.clamp(this.freePos.x + fwdX * this.playerSpeed * simDt, -1220, 1220);
      this.freePos.z = THREE.MathUtils.clamp(this.freePos.z + fwdZ * this.playerSpeed * simDt, -1220, 1220);
      const groundY = this.track.groundHeightAt(this.freePos.x, this.freePos.z);
      // Smoothly lift onto the highway surface if close to the road
      this.freePos.y = groundY;

      if (isPlaneFree) {
        let targetPitch = 0;
        if (climbPressed || (this.playerSpeed > 32 && this.freeAltAgl < 4 && !descendPressed)) {
          this.freeAltAgl = Math.min(95, this.freeAltAgl + (climbPressed ? 20 : 10) * simDt);
          targetPitch = 0.16;
          if (!this.wasAirbornePlane && this.freeAltAgl > 3) {
            this.wasAirbornePlane = true;
            this.audio.speak('Airborne! Climbing above the Himalayas.', 3500);
          }
        } else if (descendPressed) {
          this.freeAltAgl = Math.max(0, this.freeAltAgl - 22 * simDt);
          targetPitch = -0.14;
          if (this.freeAltAgl < 0.8) this.wasAirbornePlane = false;
        }
        this.playerWheelie = THREE.MathUtils.damp(this.playerWheelie, targetPitch, 5, simDt);
      } else {
        this.freeAltAgl = 0;
        this.playerWheelie = THREE.MathUtils.damp(
          this.playerWheelie,
          vClassFree === 'bike' && climbPressed ? 0.18 : 0,
          7,
          simDt
        );
      }

      this.playerSteer = THREE.MathUtils.damp(this.playerSteer, steerInput, 10, simDt);
      this.playerLean = THREE.MathUtils.damp(
        this.playerLean,
        steerInput * 0.52 * Math.min(1, this.playerSpeed / 22),
        8,
        simDt
      );

      // Rotate wheels / flames
      const wRot = (this.playerSpeed * simDt) / 0.36;
      this.playerRig.frontWheel.rotation.x -= wRot;
      this.playerRig.rearWheel.rotation.x -= wRot;
      const flameScale = this.boosting ? 0.85 + Math.random() * 0.35 : 0.01;
      this.playerRig.nitroFlame.scale.set(flameScale, flameScale, flameScale * 1.45);
      const tFlame = this.turboActive ? 1.05 + Math.random() * 0.45 : 0.01;
      this.playerRig.turboFlame.scale.set(tFlame, tFlame, tFlame * 1.9);

      // Open-world landmark discovery beacons (+150 CR bonus!)
      for (const lm of this.track.landmarks) {
        if (lm.beaconMesh.visible) {
          lm.beaconMesh.rotation.y += simDt * 1.2;
        }
        if (!lm.discovered) {
          const dx = this.freePos.x - lm.x;
          const dz = this.freePos.z - lm.z;
          const dist = Math.hypot(dx, dz);
          if (dist < (isPlaneFree ? 48 : 32)) {
            lm.discovered = true;
            lm.beaconMesh.visible = false;
            this.creditsEarned += 150;
            this.lastDiscoveryName = lm.name;
            this.lastDiscoveryTimer = 4.2;
            this.audio.playCrowdCheer();
            this.audio.playSectorChime(true);
            this.audio.speak(`Discovered ${lm.name}! Plus 150 credits.`, 800);
          }
        }
      }

      // Free-roam coins pickup
      for (const coin of this.track.coins) {
        if (coin.collected) continue;
        const dist = coin.mesh.position.distanceTo(this.playerRig.root.position);
        if (dist < (isPlaneFree ? 6.5 : 3.6)) {
          coin.collected = true;
          coin.mesh.visible = false;
          this.raceCoins += 1;
          this.coinCombo += 1;
          this.coinComboTimer = 2.4;
          this.audio.playCoinPickup(this.coinCombo);
        }
      }
      this.animateCoins(simDt);
      if (this.hornCooldown > 0) this.hornCooldown -= simDt;
      if (this.hornActiveTimer > 0) this.hornActiveTimer -= simDt;
    } else if (this.phase === 'racing') {
      this.raceTimeSec += simDt;

      if (this.turboActive) {
        this.playerTurbo = Math.max(0, this.playerTurbo - 32 * simDt);
      } else {
        const turboGain = 4.6 + (this.drafting ? 12 : 0) + (this.drifting ? 14 : 0);
        this.playerTurbo = Math.min(100, this.playerTurbo + turboGain * simDt);
      }

      if (nitroActiveNow && this.boostPadCooldown <= 0) {
        this.playerNitro = Math.max(0, this.playerNitro - 24 * simDt);
      } else {
        const bonusRecharge = (this.drafting ? 18 : 0) + (this.drifting ? 15 : 0);
        this.playerNitro = Math.min(
          stats.nitroMax,
          this.playerNitro + (8.0 + bonusRecharge) * simDt
        );
      }

      const maxMs =
        stats.topSpeedMs *
        (this.turboActive ? 1.56 : this.boosting ? 1.35 : 1) *
        (this.drafting ? 1.1 : 1);
      const accelRate =
        36 *
        stats.accelMult *
        (this.turboActive ? 2.45 : this.boosting ? 2.15 : 1) *
        (this.wetness > 0.35 ? 0.94 : 1);

      if (throttle || this.boosting) {
        this.playerSpeed += accelRate * simDt;
      } else if (brake) {
        this.playerSpeed -= 48 * simDt;
      } else {
        this.playerSpeed *= Math.pow(0.62, simDt);
      }

      if (Math.abs(this.playerLane) > 0.98 && (this.bike.vehicleClass ?? 'bike') !== 'plane') {
        this.playerSpeed = Math.max(12, this.playerSpeed - 24 * simDt);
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
        Math.abs(steerInput) > 0.5 &&
        this.playerSpeed > 32 &&
        Math.abs(this.playerLatVel) > 0.8 &&
        (this.bike.vehicleClass ?? 'bike') !== 'plane';
      if (this.drifting && Math.random() > 0.55) {
        this.emitSparks(this.playerRig.root.position, 1, 3.2);
      }
      if ((this.drifting || (brake && this.playerSpeed > 16)) && this.playerAirY < 0.1 && this.freeAltAgl < 0.3) {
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
      if (this.playerSpeed > 14 && this.playerAirY < 0.15 && this.freeAltAgl < 0.5) {
        const rate = this.wetness > 0.25 ? 0.024 : 0.055;
        this.sprayAccum += simDt;
        if (this.sprayAccum >= rate && this.track) {
          this.sprayAccum = 0;
          this.track.sampleAt(this.playerS, _pos, _tan, _right);
          this.emitSpray(this.playerRig.root.position, this.wetness > 0.25 ? 3 : 1, _tan);
        }
      }

      // Flight altitude control for plane OR wheelie pitch for motorcycles
      const vClassRace: VehicleClass = this.bike.vehicleClass ?? 'bike';
      const isBikeClass = vClassRace === 'bike';
      const isPlaneClass = vClassRace === 'plane';
      const descendPressed = this.held.descend || this.touchHeld.descend;
      if (isPlaneClass) {
        let pPitch = 0;
        if (wheeliePressed || (this.playerSpeed > 36 && this.freeAltAgl < 4.5 && !descendPressed)) {
          this.freeAltAgl = Math.min(38, this.freeAltAgl + (wheeliePressed ? 16 : 7.5) * simDt);
          pPitch = 0.14;
          if (!this.wasAirbornePlane && this.freeAltAgl > 3.5) {
            this.wasAirbornePlane = true;
            this.audio.speak('Airborne! Climbing above the Himalayas.', 3500);
          }
        } else if (descendPressed) {
          this.freeAltAgl = Math.max(0, this.freeAltAgl - 18 * simDt);
          pPitch = -0.12;
          if (this.freeAltAgl < 0.8) this.wasAirbornePlane = false;
        } else if (this.freeAltAgl > 0.5) {
          // Gentle cruise leveling so plane flies effortlessly over road hazards
          this.freeAltAgl = THREE.MathUtils.damp(this.freeAltAgl, Math.max(6, this.freeAltAgl), 0.35, simDt);
        }
        this.playerWheelie = THREE.MathUtils.damp(this.playerWheelie, pPitch, 5, simDt);
      } else {
        this.freeAltAgl = 0;
        const targetWheelie =
          this.playerAirY > 0.05
            ? isBikeClass
              ? 0.22
              : 0.1
            : isBikeClass && (wheeliePressed || (this.boosting && this.playerSpeed > 18))
            ? this.turboActive
              ? 0.24
              : 0.18
            : 0;
        this.playerWheelie = THREE.MathUtils.damp(this.playerWheelie, targetWheelie, 8, simDt);
      }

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
            if (this.lap === this.stage.laps) {
              this.audio.speak('Final lap! Push to the apex!', 2500);
            }
            // Respawn coins for the next lap for continuous Subway Surfers-style coin runs
            for (const c of this.track.coins) {
              c.collected = false;
              c.mesh.visible = true;
            }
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
        this.audio.speak('Clean overtake!', 4200, 1.08);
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

      // Obstacles, Boost Pads & Crest Jump Ramps (planes above 2.5m fly safely over obstacles!)
      const roadHalfUsable = this.track.halfWidth - 1.4;
      const totalAlt = this.playerAirY + this.freeAltAgl;
      for (const obs of this.track.obstacles) {
        const ds = Math.abs(obs.s - this.playerS);
        if (ds < 2.6) {
          const dLat = Math.abs(
            obs.lane * (this.track.halfWidth - 2.2) - this.playerLane * roadHalfUsable
          );
          if (dLat < obs.radius + (isPlaneClass ? 2.4 : 0.55)) {
            if (obs.kind === 'boost') {
              if (this.boostPadCooldown <= 0.15) {
                this.boostPadCooldown = 1.15;
                this.playerSpeed = Math.min(stats.topSpeedMs * 1.48, this.playerSpeed + 13);
                this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 28);
                this.playerTurbo = Math.min(100, this.playerTurbo + 32);
                this.audio.playBoostPad();
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
              }
            } else if (obs.kind === 'ramp') {
              if (this.rampCooldown <= 0 && this.playerSpeed > 18 && !isPlaneClass) {
                this.rampCooldown = 1.2;
                this.playerAirVel = Math.min(11.5, 6.2 + this.playerSpeed * 0.08);
                this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 10);
                this.playerTurbo = Math.min(100, this.playerTurbo + 15);
                this.audio.playBoostPad();
              }
            } else if (totalAlt < 1.8 && this.hitstopTimer <= 0 && this.hitFlash < 0.2) {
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

      // Subway Surfers-style gold coin magnet & pickup detection
      if (this.coinComboTimer > 0) {
        this.coinComboTimer -= simDt;
        if (this.coinComboTimer <= 0) this.coinCombo = 0;
      }
      const vClassNow: VehicleClass = this.bike.vehicleClass ?? 'bike';
      const pickupLat =
        vClassNow === 'plane'
          ? 4.5
          : vClassNow === 'bus'
          ? 2.85
          : vClassNow === 'truck'
          ? 2.65
          : vClassNow === 'suv'
          ? 2.3
          : vClassNow === 'car'
          ? 2.25
          : 1.75;
      const pickupS = vClassNow === 'bus' ? 5.2 : vClassNow === 'truck' ? 3.8 : 2.9;
      for (const coin of this.track.coins) {
        if (coin.collected) continue;
        const dsRaw = Math.abs(coin.s - this.playerS);
        const ds = this.track.isClosed ? Math.min(dsRaw, totalLen - dsRaw) : dsRaw;
        if (ds < pickupS) {
          const dLat = Math.abs(
            coin.lane * (this.track.halfWidth - 1.8) - this.playerLane * roadHalfUsable
          );
          const dY = isPlaneClass ? 0 : Math.abs(coin.yOffset - (this.playerAirY + 1.05));
          if (dLat < pickupLat && dY < 2.25) {
            coin.collected = true;
            coin.mesh.visible = false;
            this.raceCoins += 1;
            this.coinCombo += 1;
            this.coinComboTimer = 2.4;
            this.playerNitro = Math.min(stats.nitroMax, this.playerNitro + 2.2);
            this.playerTurbo = Math.min(100, this.playerTurbo + 2.0);
            this.audio.playCoinPickup(this.coinCombo);
            this.emitSparks(coin.mesh.position, 6, 4.5);
          }
        }
      }
      this.animateCoins(simDt);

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
        const vCls: VehicleClass = this.bike.vehicleClass ?? 'bike';
        const rWheelR = vCls === 'bus' ? 0.56 : vCls === 'truck' ? 0.62 : vCls === 'suv' ? 0.48 : 0.37;
        const wr = (r.speed * simDt) / rWheelR;
        r.rig.frontWheel.rotation.x -= wr;
        r.rig.rearWheel.rotation.x -= wr;

        if (this.phase === 'racing' && !this.freeRoam && vCls !== 'plane') {
          const ds = Math.abs(r.s - this.playerS);
          const roadHalfUsable = this.track.halfWidth - 1.4;
          const dLat = Math.abs((r.lane - this.playerLane) * roadHalfUsable);
          const rHitS = vCls === 'bus' ? 7.2 : vCls === 'truck' ? 5.6 : vCls === 'suv' || vCls === 'car' ? 3.9 : 1.9;
          const rHitLat = vCls === 'bus' ? 2.6 : vCls === 'truck' ? 2.5 : vCls === 'suv' || vCls === 'car' ? 2.1 : 1.15;
          if (ds < rHitS && dLat < rHitLat && this.playerAirY < 0.7) {
            const push = Math.sign(this.playerLane - r.lane) || 1;
            this.playerLatVel += push * 1.45;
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
        if (!this.freeRoam) {
          const dsAhead = this.track.isClosed
            ? (t.s - this.playerS + totalLen) % totalLen
            : t.s - this.playerS;
          if (dsAhead > 3 && dsAhead < 85 && this.freeAltAgl < 2.2) {
            this.yakAhead = true;
            if (this.yakWarnCooldown <= 0 && dsAhead < 55) {
              this.yakWarnCooldown = 11;
              this.audio.speak('Watch out! Yak crossing ahead.', 4500, 1.08);
            }
          }
        }
      } else {
        t.rig.wheels.forEach((w) => {
          w.rotation.x -= (t.speed * simDt) / 0.45;
        });
      }

      if (this.phase === 'racing' && !this.freeRoam && this.playerAirY + this.freeAltAgl < 1.8) {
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
    this.audio.playCrowdCheer();
    this.audio.speak(
      pos === 1
        ? `Victory! First place finish in ${this.stage.title}!`
        : `Finish! Position ${pos} in ${this.stage.title}.`,
      600
    );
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
      const vc: VehicleClass = this.bike.vehicleClass ?? 'bike';
      const ang = this.titlePanTime * (this.showroomMode ? 0.55 : 0.22) + 0.68;
      const classDistBoost =
        vc === 'plane'
          ? 7.8
          : vc === 'bus'
          ? 6.4
          : vc === 'truck'
          ? 3.8
          : vc === 'suv'
          ? 1.8
          : vc === 'car'
          ? 1.25
          : 0;
      const classHeightBoost =
        vc === 'plane'
          ? 2.2
          : vc === 'bus'
          ? 1.85
          : vc === 'truck'
          ? 1.4
          : vc === 'suv'
          ? 0.65
          : vc === 'car'
          ? -0.15
          : 0;
      const dist = (this.showroomMode ? 3.95 : 5.5) + classDistBoost;
      _camDesired.set(
        bikePos.x + Math.sin(ang) * dist,
        bikePos.y +
          (this.showroomMode ? 1.55 : 2.15 + Math.sin(this.titlePanTime * 0.4) * 0.25) +
          classHeightBoost,
        bikePos.z + Math.cos(ang) * dist
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-4.5 * dt));
      _camLook.set(
        bikePos.x,
        bikePos.y + (this.showroomMode ? 0.92 : 1.15) + classHeightBoost * 0.55,
        bikePos.z
      );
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

    // Use player's true forward heading during free roam
    const fwd = this.freeRoam
      ? _vA.set(-Math.sin(this.freeYaw), 0, -Math.cos(this.freeYaw))
      : _vA.copy(_tan);

    if (this.cameraMode === 'cockpit') {
      const vcCockpit: VehicleClass = this.bike.vehicleClass ?? 'bike';
      const eyeY =
        vcCockpit === 'plane' ? 2.25 : vcCockpit === 'bus' ? 2.45 : vcCockpit === 'truck' ? 2.55 : 1.46;
      const fwdOff = vcCockpit === 'plane' ? 1.25 : vcCockpit === 'bus' ? 3.6 : -0.08;
      _camDesired.copy(bikePos).addScaledVector(fwd, fwdOff);
      _camDesired.y += eyeY;
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-26 * dt));
      _camLook.copy(bikePos).addScaledVector(fwd, 18);
      _camLook.y += eyeY - 0.16 + this.playerWheelie * 3.5;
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

    const vc: VehicleClass = this.bike.vehicleClass ?? 'bike';
    const extraBack =
      vc === 'plane'
        ? 9.2
        : vc === 'bus'
        ? 6.6
        : vc === 'truck'
        ? 3.4
        : vc === 'suv'
        ? 1.5
        : vc === 'car'
        ? 1.0
        : 0;
    const extraH =
      vc === 'plane'
        ? 2.6
        : vc === 'bus'
        ? 2.35
        : vc === 'truck'
        ? 1.8
        : vc === 'suv'
        ? 0.72
        : vc === 'car'
        ? -0.18
        : 0;
    const backDist =
      (this.cameraMode === 'chase' ? 6.6 : this.cameraMode === 'close' ? 4.35 : 1.1) +
      (this.cameraMode === 'low' ? extraBack * 0.25 : extraBack);
    const height =
      (this.cameraMode === 'chase' ? 3.15 : this.cameraMode === 'close' ? 2.2 : 1.38) +
      (this.cameraMode === 'low' ? extraH * 0.35 : extraH);
    const lookAhead = this.cameraMode === 'low' ? 18 : 10;

    _camDesired.copy(bikePos).addScaledVector(fwd, -backDist);
    _camDesired.y += height;

    if (this.shakeIntensity > 0.01) {
      _camDesired.x += (Math.random() - 0.5) * this.shakeIntensity * 0.65;
      _camDesired.y += (Math.random() - 0.5) * this.shakeIntensity * 0.45;
    }

    const smooth = this.cameraMode === 'low' ? 18 : 8.5;
    this.camera.position.lerp(_camDesired, 1 - Math.exp(-smooth * dt));

    _camLook.copy(bikePos).addScaledVector(fwd, lookAhead);
    _camLook.y += (this.cameraMode === 'low' ? 1.1 : 1.45) + extraH * 0.4;
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_camLook);
    // Authentic MotoGP/Asphalt lean roll banking during high-speed hairpins & flight turns
    const bankScale = vc === 'bike' || vc === 'plane' ? 0.22 : 0.09;
    const bank = THREE.MathUtils.clamp(-this.playerLean * bankScale, -0.14, 0.14);
    this.camera.rotateZ(bank);

    const targetFov =
      58 +
      Math.min(18, (this.playerSpeed / 62) * 14) +
      (this.turboActive ? 17 : this.boosting ? 9 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();
  }

  private animateCoins(dt: number) {
    if (!this.track) return;
    for (let i = 0; i < this.track.coins.length; i++) {
      const c = this.track.coins[i];
      if (!c.collected) {
        c.mesh.rotation.y += dt * 3.1;
        const baseY = this.coinBaseY[i];
        if (typeof baseY === 'number') {
          c.mesh.position.y = baseY + Math.sin(this.skyTime * 3.4 + i * 0.55) * 0.14;
        }
      }
    }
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
      raceCoins: this.raceCoins,
      coinCombo: this.coinCombo,
      vehicleClass: this.bike.vehicleClass ?? 'bike',
      regionTitle: this.track.regionProfile.regionTitle,
      heritageLabel: this.track.regionProfile.heritageLabel,
      floraLabel: this.track.regionProfile.floraLabel,
      faunaLabel: this.track.regionProfile.faunaLabel,
      freeRoam: this.freeRoam,
      altitudeAglM: Math.round(this.freeAltAgl + this.playerAirY),
      voiceEnabled: this.voiceEnabled,
      discoveredCount: this.track.landmarks.filter((l) => l.discovered).length,
      totalLandmarks: this.track.landmarks.length,
      lastDiscoveryName: this.lastDiscoveryName,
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

    this.skyTime += dt;
    const skyUniforms = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    skyUniforms.uTime.value = this.skyTime;

    this.updateSimulation(dt);
    if (this.track?.wildlife.length) {
      animateNepalWildlife(this.track.wildlife, this.skyTime);
    }
    if (this.track?.people.length) {
      animateNepalPeople(this.track.people, this.skyTime);
    }
    // Spin aircraft propellers & strobe navigation lights
    const propSpin = dt * (18 + this.playerSpeed * 0.65);
    if (this.playerRig?.propellers?.length) {
      for (const p of this.playerRig.propellers) p.rotation.z += propSpin;
    }
    if (this.playerRig?.navLightMats?.length) {
      const pulse = Math.sin(this.skyTime * 8) > 0.65 ? 4.5 : 1.0;
      for (const m of this.playerRig.navLightMats) m.emissiveIntensity = pulse;
    }
    for (const r of this.rivals) {
      if (r.rig.propellers?.length) {
        const rs = dt * (18 + r.speed * 0.65);
        for (const p of r.rig.propellers) p.rotation.z += rs;
      }
      if (r.rig.navLightMats?.length) {
        const pulse = Math.sin(this.skyTime * 8 + r.s) > 0.65 ? 4.0 : 1.0;
        for (const m of r.rig.navLightMats) m.emissiveIntensity = pulse;
      }
    }
    this.updateCamera(dt);

    if (this.composer) {
      const speedNorm = THREE.MathUtils.clamp(this.playerSpeed / 70, 0, 1);
      const boostNorm = this.turboActive ? 1.0 : this.boosting ? 0.55 : 0.0;
      if (this.bloomPass) {
        this.bloomPass.strength = THREE.MathUtils.damp(
          this.bloomPass.strength,
          (!this.isDay ? 0.44 : 0.28) + boostNorm * 0.2,
          6,
          dt
        );
      }
      if (this.speedGradePass) {
        this.speedGradePass.uniforms.uSpeed.value = speedNorm;
        this.speedGradePass.uniforms.uBoost.value = THREE.MathUtils.damp(
          this.speedGradePass.uniforms.uBoost.value,
          boostNorm,
          7,
          dt
        );
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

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
    if (e.code === 'KeyF' || e.code === 'KeyZ') this.held.descend = true;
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
      if (this.freeRoam) this.startFreeRoam();
      else this.startRace();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') this.held.throttle = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') this.held.brake = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.held.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') this.held.right = false;
    if (e.code === 'KeyQ') this.held.wheelie = false;
    if (e.code === 'KeyF' || e.code === 'KeyZ') this.held.descend = false;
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
    this.held.descend = false;
  };

  private handleResize = () => {
    if (!this.container) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width / 2), Math.floor(height / 2));
    }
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
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
