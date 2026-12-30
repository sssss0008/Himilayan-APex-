import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BikeSpec, LiveCityWeather, RaceStage } from '../data/nepalCities';
import { BIKE_FLEET } from '../data/nepalCities';
import { RallyAudio } from './audio';
import { buildMotorcycle, type BikeRig } from './bikeBuilder';
import { createContactShadowTexture } from './textures';
import { buildTrack, type BuiltTrack } from './trackSystem';

export type GamePhase = 'title' | 'countdown' | 'racing' | 'paused' | 'finished';
export type CameraMode = 'chase' | 'close' | 'low';

export interface MinimapDot {
  x: number;
  y: number;
  isPlayer: boolean;
  color: string;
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
  crosswindPush: number;
  wetness: number;
  topSpeedReached: number;
  cameraMode: CameraMode;
  minimapPath: string;
  minimapDots: MinimapDot[];
  hitFlash: number;
  wrongWay: boolean;
  finishResults: Array<{
    name: string;
    color: string;
    timeSec: number;
    isPlayer: boolean;
  }>;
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

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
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
  private rivals: RivalState[] = [];
  private weatherPoints: THREE.Points | null = null;
  private sparkPoints: THREE.Points;
  private sparks: SparkParticle[] = [];
  private sparkPositions: Float32Array;
  private skyDome: THREE.Mesh;

  // Game state
  private stage: RaceStage;
  private bike: BikeSpec;
  private weather: LiveCityWeather | null;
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
  private playerNitro = 100;
  private topSpeedReached = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitFlash = 0;
  private boostPadCooldown = 0;
  private boosting = false;
  private drafting = false;
  private wetness = 0;
  private windPush = 0;
  private isDay = true;
  private titlePanTime = 0;
  private finishedPlayerTime = 0;
  private hudEmitAccum = 0;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private disposed = false;

  // Input state: separate held vs edge-triggered
  private held = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
  };
  private touchHeld = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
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
    this.weather = initialWeather;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 1600);

    // Mandatory RoomEnvironment reflections for metallic chrome/visors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x4b5563, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(60, 120, 40);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-40, 35, -50);
    this.scene.add(this.rimLight);

    // Sky Gradient Dome
    const skyGeo = new THREE.SphereGeometry(1250, 24, 14);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1d4ed8) },
        horizonColor: { value: new THREE.Color(0xdbeafe) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.65)), 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    this.shadowTexture = createContactShadowTexture();

    // Pooled spark/spray particle buffer
    const maxSparks = 64;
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
      color: 0xfbbf24,
      size: 0.42,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    this.rebuildWorld();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private applyWeatherAtmosphere() {
    const w = this.weather;
    const biome = this.stage.biome;
    this.isDay = w ? w.isDay : true;
    const group = w?.conditionGroup ?? 'clear';
    this.wetness =
      group === 'rain' || group === 'storm'
        ? Math.min(1, 0.65 + (w?.precipitationMm ?? 1) * 0.12)
        : group === 'fog'
        ? 0.25
        : 0;
    const windSpeed = w?.windSpeedKmh ?? 6;
    const windDirRad = ((w?.windDirectionDeg ?? 90) * Math.PI) / 180;
    this.windPush = (Math.sin(windDirRad) * Math.min(windSpeed, 45)) / 45;

    let top = new THREE.Color(0x1d4ed8);
    let horizon = new THREE.Color(0xdbeafe);
    let fogDensity = biome === 'himalaya' ? 0.0021 : biome === 'hills' ? 0.0017 : 0.0013;

    if (!this.isDay) {
      top.setHex(0x0b1224);
      horizon.setHex(0x1e293b);
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.72;
      this.hemiLight.color.setHex(0x334155);
      this.hemiLight.intensity = 0.48;
      fogDensity = 0.0024;
    } else if (group === 'rain' || group === 'storm') {
      top.setHex(0x334155);
      horizon.setHex(0x64748b);
      this.sunLight.color.setHex(0xcbd5e1);
      this.sunLight.intensity = 0.95;
      this.hemiLight.color.setHex(0x64748b);
      fogDensity = 0.0031;
    } else if (group === 'fog') {
      top.setHex(0x64748b);
      horizon.setHex(0x94a3b8);
      this.sunLight.color.setHex(0xe2e8f0);
      this.sunLight.intensity = 1.05;
      fogDensity = 0.0042;
    } else if (group === 'snow') {
      top.setHex(0x475569);
      horizon.setHex(0xe2e8f0);
      this.sunLight.color.setHex(0xf1f5f9);
      this.sunLight.intensity = 1.35;
      fogDensity = 0.003;
    } else if (biome === 'terai') {
      top.setHex(0x2563eb);
      horizon.setHex(0xfde68a);
      this.sunLight.color.setHex(0xffedd5);
      this.sunLight.intensity = 2.05;
    } else if (biome === 'himalaya') {
      top.setHex(0x0c4a6e);
      horizon.setHex(0xe0f2fe);
      this.sunLight.color.setHex(0xfffbeb);
      this.sunLight.intensity = 1.95;
    } else {
      top.setHex(0x1d4ed8);
      horizon.setHex(0xdbeafe);
      this.sunLight.color.setHex(0xfff3d4);
      this.sunLight.intensity = 1.85;
    }

    const skyUniforms = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    skyUniforms.topColor.value.copy(top);
    skyUniforms.horizonColor.value.copy(horizon);
    this.scene.background = horizon.clone();
    this.scene.fog = new THREE.FogExp2(horizon.getHex(), fogDensity);

    // Build / update weather particles
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
    }

    const isRain = group === 'rain' || group === 'storm';
    const isSnow = group === 'snow' || (biome === 'himalaya' && (w?.temperatureC ?? 10) <= 4);
    const pCount = isRain ? 420 : isSnow ? 300 : 140;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 90;
      pArr[i * 3 + 1] = Math.random() * 42;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: isRain ? 0xbae6fd : isSnow ? 0xffffff : biome === 'terai' ? 0xfde68a : 0xe0f2fe,
      size: isRain ? 0.34 : isSnow ? 0.42 : 0.22,
      transparent: true,
      opacity: isRain ? 0.65 : isSnow ? 0.78 : 0.32,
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
    this.rivals.forEach((r) => this.scene.remove(r.rig.root));
    this.rivals = [];

    this.track = buildTrack(this.stage, this.maxAnisotropy, this.wetness);
    this.scene.add(this.track.group);

    this.playerRig = buildMotorcycle(this.bike, this.shadowTexture, {
      isPlayer: true,
    });
    this.scene.add(this.playerRig.root);

    // Spawn 3 AI rivals with distinct Nepal rally liveries
    const rivalConfigs = [
      { id: 'r1', name: 'S. Tamang', spec: BIKE_FLEET[1], color: '#0ea5e9', lane: -0.45, pace: 0.9 },
      { id: 'r2', name: 'P. Gurung', spec: BIKE_FLEET[2], color: '#f59e0b', lane: 0.42, pace: 0.86 },
      { id: 'r3', name: 'A. Sherpa', spec: BIKE_FLEET[0], color: '#10b981', lane: -0.1, pace: 0.82 },
    ];

    rivalConfigs.forEach((cfg, idx) => {
      const rig = buildMotorcycle(
        { ...cfg.spec, primaryColor: cfg.color },
        this.shadowTexture,
        { riderColor: '#0f172a' }
      );
      this.scene.add(rig.root);
      const baseMs = ((200 + this.stage.difficulty * 8) / 3.6) * cfg.pace;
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

    this.resetRaceState(this.phase === 'title' ? 'title' : 'countdown');
    this.placeBikesOnTrack();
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
    this.playerNitro = this.bike.nitroCapacity;
    this.topSpeedReached = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hitFlash = 0;
    this.boosting = false;
    this.drafting = false;
    this.finishedPlayerTime = 0;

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

  public setStageAndWeather(stage: RaceStage, weather: LiveCityWeather | null, startImmediately = false) {
    this.stage = stage;
    this.weather = weather;
    this.rebuildWorld();
    if (startImmediately) {
      this.startRace();
    } else {
      this.emitHud();
    }
  }

  public setBike(bike: BikeSpec) {
    this.bike = bike;
    this.rebuildWorld();
    this.emitHud();
  }

  public updateWeatherLive(weather: LiveCityWeather | null) {
    this.weather = weather;
    this.applyWeatherAtmosphere();
    this.emitHud();
  }

  public startRace() {
    this.audio.unlock();
    this.resetRaceState('countdown');
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.phase = 'paused';
      this.audio.updateEngine(0, 1, false, false, 0);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.countdownTimer > 0 ? 'countdown' : 'racing';
      this.emitHud();
    }
  }

  public returnToTitle() {
    this.resetRaceState('title');
    this.audio.updateEngine(0, 1, false, false, 0);
    this.emitHud();
  }

  public cycleCamera() {
    const order: CameraMode[] = ['chase', 'close', 'low'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.emitHud();
  }

  public setMuted(muted: boolean) {
    this.audio.unlock();
    this.audio.setMuted(muted);
  }

  public isMuted() {
    return this.audio.isMuted();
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
        p.pos.y += 0.65;
        p.vel.set(
          (Math.random() - 0.5) * speed * 1.4,
          Math.random() * speed * 0.9 + 2,
          (Math.random() - 0.5) * speed * 1.4
        );
        p.maxLife = 0.28 + Math.random() * 0.28;
        p.life = p.maxLife;
        spawned++;
      }
    }
  }

  private placeBikesOnTrack() {
    if (!this.track || !this.playerRig) return;
    const roadHalfUsable = this.track.halfWidth - 1.4;

    this.track.sampleAt(this.playerS, _pos, _tan, _right);
    this.playerRig.root.position.set(
      _pos.x + _right.x * this.playerLane * roadHalfUsable,
      _pos.y,
      _pos.z + _right.z * this.playerLane * roadHalfUsable
    );
    const yaw = Math.atan2(-_tan.x, -_tan.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(_tan.y, -0.5, 0.5));
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = yaw;
    this.playerRig.root.rotation.x = pitch;

    this.playerRig.bodyLean.rotation.z = -this.playerLean;
    this.playerRig.riderTorso.rotation.z = -this.playerLean * 0.45;
    this.playerRig.steering.rotation.y = -this.playerSteer * 0.28;

    const beamMat = this.playerRig.headlightBeam.material as THREE.MeshBasicMaterial;
    beamMat.opacity = !this.isDay ? 0.16 : 0;

    // Update sun shadow camera centered near player
    this.sunLight.position.set(
      this.playerRig.root.position.x + 55,
      this.playerRig.root.position.y + 100,
      this.playerRig.root.position.z + 35
    );
    this.sunLight.target.position.copy(this.playerRig.root.position);

    // Rivals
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
  }

  private updateSimulation(dt: number) {
    if (!this.track || !this.playerRig) return;

    if (this.phase === 'title') {
      this.titlePanTime += dt;
      this.placeBikesOnTrack();
      this.updateWeatherParticles(dt, this.playerRig.root.position);
      this.audio.updateEngine(0, 1, false, false, 0);
      return;
    }

    if (this.phase === 'paused') {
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
      this.placeBikesOnTrack();
      this.updateWeatherParticles(dt, this.playerRig.root.position);
      return;
    }

    const totalLen = this.track.totalLength;
    const throttle = this.held.throttle || this.touchHeld.throttle;
    const brake = this.held.brake || this.touchHeld.brake;
    const left = this.held.left || this.touchHeld.left;
    const right = this.held.right || this.touchHeld.right;
    const nitroPressed = this.held.nitro || this.touchHeld.nitro;

    // Live altitude thin-air bonus: up to +9% top speed above 2200m
    const elev = this.weather?.elevationM ?? 1400;
    const altitudeBonus = elev > 2000 ? 1 + Math.min(0.09, (elev - 2000) / 18000) : 1;
    const baseMaxMs = (this.bike.topSpeedKmh / 3.6) * altitudeBonus;

    // Drafting slipstream detection
    this.drafting = false;
    if (this.phase === 'racing' && this.playerSpeed > 18) {
      for (const r of this.rivals) {
        const ds = ((r.s - this.playerS) + totalLen) % totalLen;
        if (ds > 4 && ds < 22 && Math.abs(r.lane - this.playerLane) < 0.24) {
          this.drafting = true;
          break;
        }
      }
    }

    this.boosting =
      this.phase === 'racing' &&
      ((nitroPressed && this.playerNitro > 4) || this.boostPadCooldown > 0);
    if (this.boostPadCooldown > 0) this.boostPadCooldown -= dt;

    if (this.phase === 'racing') {
      this.raceTimeSec += dt;

      if (this.boosting && nitroPressed && this.boostPadCooldown <= 0) {
        this.playerNitro = Math.max(0, this.playerNitro - 28 * dt);
      } else {
        this.playerNitro = Math.min(
          this.bike.nitroCapacity,
          this.playerNitro + (this.drafting ? 18 : 6.5) * dt
        );
      }

      const maxMs =
        baseMaxMs * (this.boosting ? 1.28 : 1) * (this.drafting ? 1.09 : 1);
      const accelRate =
        26 * this.bike.acceleration * (this.boosting ? 1.75 : 1) * (this.wetness > 0.35 ? 0.92 : 1);

      if (throttle || this.boosting) {
        this.playerSpeed += accelRate * dt;
      } else if (brake) {
        this.playerSpeed -= 44 * dt;
      } else {
        this.playerSpeed *= Math.pow(0.58, dt);
      }

      // Slight aerodynamic drag & shoulder slowdown
      if (Math.abs(this.playerLane) > 0.98) {
        this.playerSpeed = Math.max(12, this.playerSpeed - 28 * dt);
      }
      this.playerSpeed = THREE.MathUtils.clamp(this.playerSpeed, 0, maxMs);
      this.topSpeedReached = Math.max(this.topSpeedReached, this.playerSpeed * 3.6);

      // Steering with wetness grip & live crosswind push
      const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
      const grip = 1 - this.wetness * 0.32;
      const steerResponsiveness = 1.9 * this.bike.handling * (0.45 + Math.min(1, this.playerSpeed / 26) * 0.55);
      const targetLatVel = steerInput * steerResponsiveness + this.windPush * 0.19 * (this.playerSpeed / maxMs);
      this.playerLatVel = THREE.MathUtils.damp(this.playerLatVel, targetLatVel, 9.5 * grip, dt);
      this.playerLane += this.playerLatVel * dt;
      if (Math.abs(this.playerLane) > 1.06) {
        this.playerLane = Math.sign(this.playerLane) * 1.06;
        this.playerLatVel *= -0.25;
      }

      this.playerSteer = THREE.MathUtils.damp(this.playerSteer, steerInput, 12, dt);
      const speedLean = Math.min(1, this.playerSpeed / 24);
      this.playerLean = THREE.MathUtils.damp(
        this.playerLean,
        steerInput * 0.58 * speedLean,
        10,
        dt
      );

      // Advance player & check lap finish
      const prevS = this.playerS;
      this.playerS = (this.playerS + this.playerSpeed * dt) % totalLen;
      if (prevS > totalLen * 0.85 && this.playerS < totalLen * 0.15) {
        if (this.lap < this.stage.laps) {
          this.lap += 1;
          this.audio.playLapChime();
        } else {
          this.finishedPlayerTime = this.raceTimeSec;
          this.phase = 'finished';
          const won = this.computePosition() === 1;
          this.audio.playFinishFanfare(won);
        }
      }

      // Wheel spin & light indicators
      const wheelRot = (this.playerSpeed * dt) / 0.36;
      this.playerRig.frontWheel.rotation.x -= wheelRot;
      this.playerRig.rearWheel.rotation.x -= wheelRot;
      this.playerRig.tailLightMat.emissiveIntensity = brake ? 4.2 : 1.1;
      const flameScale = this.boosting ? 0.85 + Math.random() * 0.35 : 0.01;
      this.playerRig.nitroFlame.scale.set(flameScale, flameScale, flameScale * 1.45);

      // Check obstacle & boost pad collisions
      const roadHalfUsable = this.track.halfWidth - 1.4;
      for (const obs of this.track.obstacles) {
        const ds = Math.abs(obs.s - this.playerS);
        if (ds < 2.2) {
          const dLat = Math.abs(obs.lane * (this.track.halfWidth - 2.1) - this.playerLane * roadHalfUsable);
          if (dLat < obs.radius + 0.55) {
            if (obs.kind === 'boost') {
              if (this.boostPadCooldown <= 0.15) {
                this.boostPadCooldown = 1.05;
                this.playerNitro = Math.min(this.bike.nitroCapacity, this.playerNitro + 22);
                this.audio.playBoostPad();
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
              }
            } else if (this.hitstopTimer <= 0 && this.hitFlash < 0.2) {
              this.playerSpeed *= 0.52;
              this.hitstopTimer = 0.045; // Crisp 45ms impact hitstop
              this.shakeIntensity = 0.82;
              this.hitFlash = 0.9;
              this.audio.playImpact(0.9);
              this.emitSparks(this.playerRig.root.position, 22, 11);
            }
          }
        }
      }
    } else if (this.phase === 'finished') {
      this.playerSpeed *= Math.pow(0.45, dt);
      this.playerS = (this.playerS + this.playerSpeed * dt) % totalLen;
      this.playerLean = THREE.MathUtils.damp(this.playerLean, 0, 6, dt);
      this.playerRig.nitroFlame.scale.set(0.01, 0.01, 0.01);
    }

    // Update AI Rivals
    for (const r of this.rivals) {
      if (this.phase === 'racing' || this.phase === 'finished') {
        r.laneTimer -= dt;
        if (r.laneTimer <= 0) {
          r.laneTimer = 1.6 + Math.random() * 2.4;
          r.targetLane = (Math.random() * 2 - 1) * 0.72;
        }
        // Subtle rubber-banding so races remain exciting
        const playerProgress = (this.lap - 1) * totalLen + this.playerS;
        const rivalProgress = (r.lap - 1) * totalLen + r.s;
        const gap = playerProgress - rivalProgress;
        const rubber = THREE.MathUtils.clamp(gap / 180, -0.09, 0.14);
        const targetSpeed = r.baseSpeed * (1 + rubber);
        r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.2, dt);

        const dLane = r.targetLane - r.lane;
        r.lane += THREE.MathUtils.clamp(dLane, -0.85 * dt, 0.85 * dt);
        r.lean = THREE.MathUtils.damp(r.lean, THREE.MathUtils.clamp(dLane * 0.7, -0.45, 0.45), 6, dt);

        const prevRS = r.s;
        r.s = (r.s + r.speed * dt) % totalLen;
        if (prevRS > totalLen * 0.85 && r.s < totalLen * 0.15) {
          if (r.lap < this.stage.laps) {
            r.lap += 1;
          } else if (!r.finished) {
            r.finished = true;
            r.finishTimeSec = this.raceTimeSec;
          }
        }
        const wr = (r.speed * dt) / 0.36;
        r.rig.frontWheel.rotation.x -= wr;
        r.rig.rearWheel.rotation.x -= wr;

        // Rival-player soft bump collision
        if (this.phase === 'racing') {
          const ds = Math.abs(r.s - this.playerS);
          const roadHalfUsable = this.track.halfWidth - 1.4;
          const dLat = Math.abs((r.lane - this.playerLane) * roadHalfUsable);
          if (ds < 1.9 && dLat < 1.15) {
            const push = Math.sign(this.playerLane - r.lane) || 1;
            this.playerLatVel += push * 1.4;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.38);
            this.emitSparks(this.playerRig.root.position, 8, 7);
          }
        }
      }
    }

    // Update impact spark pool
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 22 * dt;
        p.pos.addScaledVector(p.vel, dt);
        this.sparkPositions[i * 3] = p.pos.x;
        this.sparkPositions[i * 3 + 1] = p.pos.y;
        this.sparkPositions[i * 3 + 2] = p.pos.z;
      } else {
        this.sparkPositions[i * 3 + 1] = -100;
      }
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;

    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);

    this.placeBikesOnTrack();
    this.updateWeatherParticles(dt, this.playerRig.root.position);

    const speedRatio = Math.min(1, this.playerSpeed / Math.max(1, baseMaxMs));
    const gear = Math.min(6, Math.max(1, Math.floor(speedRatio * 6) + 1));
    this.audio.updateEngine(
      speedRatio,
      gear,
      this.phase === 'racing',
      this.boosting,
      this.weather?.windSpeedKmh ?? 6
    );
  }

  private updateWeatherParticles(dt: number, anchor: THREE.Vector3) {
    if (!this.weatherPoints) return;
    const group = this.weather?.conditionGroup ?? 'clear';
    const isRain = group === 'rain' || group === 'storm';
    const isSnow = group === 'snow' || (this.stage.biome === 'himalaya' && (this.weather?.temperatureC ?? 10) <= 4);
    const fallSpeed = isRain ? 34 : isSnow ? 5.5 : 1.5;

    const attr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i) + this.windPush * 8 * dt;
      let y = attr.getY(i) - fallSpeed * dt;
      let z = attr.getZ(i);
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

    if (this.phase === 'title') {
      // Atmospheric slow scenic orbit around hero bike on Himalayan highway
      const ang = this.titlePanTime * 0.22 + 0.65;
      const dist = 5.4;
      _camDesired.set(
        bikePos.x + Math.sin(ang) * dist,
        bikePos.y + 2.15 + Math.sin(this.titlePanTime * 0.4) * 0.25,
        bikePos.z + Math.cos(ang) * dist
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
      _camLook.set(bikePos.x, bikePos.y + 1.15, bikePos.z);
      this.camera.lookAt(_camLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const backDist = this.cameraMode === 'chase' ? 6.6 : this.cameraMode === 'close' ? 4.35 : 1.1;
    const height = this.cameraMode === 'chase' ? 3.15 : this.cameraMode === 'close' ? 2.2 : 1.38;
    const lookAhead = this.cameraMode === 'low' ? 18 : 10;

    _vA.copy(_tan).multiplyScalar(-backDist);
    _camDesired.copy(bikePos).add(_vA);
    _camDesired.y += height;

    // Subtle camera shake on impact / boost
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

    const targetFov = 60 + Math.min(18, (this.playerSpeed / 62) * 14) + (this.boosting ? 9 : 0);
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
    const elev = this.weather?.elevationM ?? 1400;
    const altBonus = elev > 2000 ? 1 + Math.min(0.09, (elev - 2000) / 18000) : 1;
    const maxKmh = this.bike.topSpeedKmh * altBonus;
    const speedKmh = Math.round(this.playerSpeed * 3.6);
    const speedRatio = Math.min(1, speedKmh / Math.max(1, maxKmh));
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
      minimapDots.push({ x: pp.x, y: pp.y, isPlayer: true, color: this.bike.primaryColor });
    }

    const finishResults =
      this.phase === 'finished'
        ? [
            {
              name: `YOU (${this.bike.name})`,
              color: this.bike.primaryColor,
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

    this.onHudUpdate({
      phase: this.phase,
      countdownVal: Math.ceil(this.countdownTimer),
      speedKmh,
      gear,
      position: this.computePosition(),
      totalRacers: this.rivals.length + 1,
      lap: Math.min(this.lap, this.stage.laps),
      totalLaps: this.stage.laps,
      progressPct: Math.min(100, (playerTotalDist / totalRaceLen) * 100),
      raceTimeSec: this.phase === 'finished' ? this.finishedPlayerTime : this.raceTimeSec,
      nitroPct: Math.round((this.playerNitro / this.bike.nitroCapacity) * 100),
      boosting: this.boosting,
      drafting: this.drafting,
      crosswindPush: this.windPush,
      wetness: this.wetness,
      topSpeedReached: Math.round(this.topSpeedReached),
      cameraMode: this.cameraMode,
      minimapPath: this.track.minimapPath,
      minimapDots,
      hitFlash: this.hitFlash,
      wrongWay: false,
      finishResults,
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
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
      this.held.nitro = true;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCamera();
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.phase === 'racing' || this.phase === 'countdown' || this.phase === 'paused') {
        this.togglePause();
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
