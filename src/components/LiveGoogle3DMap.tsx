import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Compass,
  Crosshair,
  Eye,
  Globe,
  Layers,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type EarthViewLayout = 'game' | 'split' | 'earth';
type LiveMapEngineMode = 'google' | 'streetview' | 'earth3d';
type GoogleMapStyleId = 'hybrid' | 'roadmap' | 'satellite' | 'terrain';

interface LiveGoogle3DMapProps {
  gpsLat: number;
  gpsLng: number;
  headingDeg: number;
  altitudeAglM: number;
  speedKmh: number;
  cityName: string;
  compact?: boolean;
  onExpandFull?: () => void;
  onReturnToGame?: () => void;
  onTeleportToGps?: (lat: number, lng: number, label?: string) => void;
}

interface Map3DElementLike extends HTMLElement {
  center?: { lat: number; lng: number; altitude: number };
  heading?: number;
  tilt?: number;
  range?: number;
  roll?: number;
  mode?: string;
  defaultUIHidden?: boolean;
  internalUsageAttributionIds?: string[];
}

interface Marker3DElementLike extends HTMLElement {
  position?: { lat: number; lng: number; altitude: number };
  altitudeMode?: string;
  extruded?: boolean;
  label?: string;
}

interface Maps3DLibLike {
  Map3DElement: new (opts: Record<string, unknown>) => Map3DElementLike;
  Marker3DElement?: new (opts: Record<string, unknown>) => Marker3DElementLike;
  MapMode?: { HYBRID: string; SATELLITE: string };
  AltitudeMode?: { RELATIVE_TO_GROUND: string; CLAMP_TO_GROUND: string };
}

interface StreetViewLibLike {
  StreetViewPanorama: new (
    container: HTMLElement,
    opts?: Record<string, unknown>
  ) => {
    setPano: (pano: string) => void;
    setPov: (pov: { heading: number; pitch: number }) => void;
    setVisible: (visible: boolean) => void;
  };
  StreetViewService: new () => {
    getPanorama: (
      req: Record<string, unknown>
    ) => Promise<{ data: { location?: { pano?: string; description?: string; latLng?: { lat: () => number; lng: () => number } } } }>;
  };
  StreetViewSource?: { OUTDOOR: string };
  StreetViewPreference?: { NEAREST: string };
}

const NEPAL_QUICK_JUMPS = [
  { name: 'Kathmandu Durbar Sq', lat: 27.7045, lng: 85.3077 },
  { name: 'Thamel', lat: 27.7154, lng: 85.3123 },
  { name: 'Boudhanath Stupa', lat: 27.7215, lng: 85.362 },
  { name: 'Tribhuvan Airport', lat: 27.6966, lng: 85.3591 },
  { name: 'Pokhara Lakeside', lat: 28.2096, lng: 83.9595 },
  { name: 'Bhaktapur', lat: 27.6721, lng: 85.428 },
  { name: 'Chitwan Sauraha', lat: 27.579, lng: 84.4945 },
  { name: 'Lukla Runway', lat: 27.6878, lng: 86.7314 },
];

const GOOGLE_MAPS_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

/** Syncs camera, mapTypeId, tilt, heading, zoom, and live TrafficLayer inside the real Google Map. */
function LiveGoogleMapController({
  gpsLat,
  gpsLng,
  headingDeg,
  altitudeAglM,
  mapStyleId,
  showTraffic,
  followLock,
  zoom,
}: {
  gpsLat: number;
  gpsLng: number;
  headingDeg: number;
  altitudeAglM: number;
  mapStyleId: GoogleMapStyleId;
  showTraffic: boolean;
  followLock: boolean;
  zoom: number;
}) {
  const map = useMap('live-cockpit-google-map');
  const mapsLib = useMapsLibrary('maps') as unknown as {
    TrafficLayer?: new () => { setMap: (m: unknown) => void };
  } | null;
  const trafficLayerRef = useRef<{ setMap: (m: unknown) => void } | null>(null);
  const lastSyncRef = useRef<number>(0);

  // Sync map style
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapStyleId);
  }, [map, mapStyleId]);

  // Sync Live Google Traffic Layer
  useEffect(() => {
    if (!map || !mapsLib?.TrafficLayer) return;
    if (showTraffic) {
      if (!trafficLayerRef.current) {
        trafficLayerRef.current = new mapsLib.TrafficLayer();
      }
      trafficLayerRef.current.setMap(map);
    } else if (trafficLayerRef.current) {
      trafficLayerRef.current.setMap(null);
    }
    return () => {
      trafficLayerRef.current?.setMap(null);
    };
  }, [map, mapsLib, showTraffic]);

  // Sync manual zoom when user clicks zoom buttons
  useEffect(() => {
    if (!map) return;
    map.setZoom(zoom);
  }, [map, zoom]);

  // Live follow vehicle GPS
  useEffect(() => {
    if (!map || !followLock) return;
    const now = performance.now();
    if (now - lastSyncRef.current < 120) return;
    lastSyncRef.current = now;
    const dynamicTilt = altitudeAglM > 15 ? 45 : 45;
    if (typeof (map as unknown as { moveCamera?: (opts: Record<string, unknown>) => void }).moveCamera === 'function') {
      (map as unknown as { moveCamera: (opts: Record<string, unknown>) => void }).moveCamera({
        center: { lat: gpsLat, lng: gpsLng },
        tilt: dynamicTilt,
        heading: headingDeg,
      });
    } else {
      map.panTo({ lat: gpsLat, lng: gpsLng });
    }
  }, [map, gpsLat, gpsLng, headingDeg, altitudeAglM, followLock]);

  return null;
}

/** Real 360° Google Street View synced to the player's live Nepal GPS & heading. */
function LiveGoogleStreetView({
  gpsLat,
  gpsLng,
  headingDeg,
  cityName,
  onTeleportToGps,
}: {
  gpsLat: number;
  gpsLng: number;
  headingDeg: number;
  cityName: string;
  onTeleportToGps?: (lat: number, lng: number, label?: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoRef = useRef<{
    setPano: (pano: string) => void;
    setPov: (pov: { heading: number; pitch: number }) => void;
    setVisible: (visible: boolean) => void;
  } | null>(null);
  const svLib = useMapsLibrary('streetView') as unknown as StreetViewLibLike | null;
  const lastSearchRef = useRef<{ lat: number; lng: number } | null>(null);

  const [status, setStatus] = useState<'loading' | 'ready' | 'none'>('loading');
  const [placeDesc, setPlaceDesc] = useState<string>(cityName);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !svLib?.StreetViewPanorama || !svLib?.StreetViewService) return;

    if (!panoRef.current) {
      panoRef.current = new svLib.StreetViewPanorama(el, {
        pov: { heading: headingDeg, pitch: 2 },
        zoom: 1,
        addressControl: false,
        fullscreenControl: false,
        motionTracking: false,
        linksControl: true,
        panControl: true,
      });
    }

    const prev = lastSearchRef.current;
    const movedEnough =
      !prev || Math.hypot(gpsLat - prev.lat, gpsLng - prev.lng) > 0.00045;
    if (!movedEnough) {
      panoRef.current.setPov({ heading: headingDeg, pitch: 2 });
      return;
    }

    lastSearchRef.current = { lat: gpsLat, lng: gpsLng };
    let cancelled = false;
    const svc = new svLib.StreetViewService();

    const searchRadius = async (radius: number) => {
      return svc.getPanorama({
        location: { lat: gpsLat, lng: gpsLng },
        radius,
        source: svLib.StreetViewSource?.OUTDOOR ?? 'outdoor',
        preference: svLib.StreetViewPreference?.NEAREST ?? 'nearest',
      });
    };

    searchRadius(350)
      .catch(() => searchRadius(1800))
      .then((res) => {
        if (cancelled) return;
        const panoId = res?.data?.location?.pano;
        if (panoId && panoRef.current) {
          panoRef.current.setPano(panoId);
          panoRef.current.setPov({ heading: headingDeg, pitch: 2 });
          panoRef.current.setVisible(true);
          setPlaceDesc(res.data.location?.description || cityName);
          setStatus('ready');
        } else {
          setStatus('none');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('none');
      });

    return () => {
      cancelled = true;
    };
  }, [svLib, gpsLat, gpsLng, headingDeg, cityName]);

  return (
    <div className="relative h-full w-full bg-[#0a1019]">
      <div ref={containerRef} className="h-full w-full" />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0a1019]/85">
          <div className="text-center">
            <div className="mx-auto mb-2 h-5 w-5 animate-spin rounded-full border-2 border-[#f0b43b] border-t-transparent" />
            <div className="text-[11px] font-bold text-[#dbe6f5]">
              Finding Google Street View near {cityName}...
            </div>
          </div>
        </div>
      )}
      {status === 'none' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a1019]/92 p-5 text-center">
          <Eye className="mb-2 h-6 w-6 text-[#f0b43b]" />
          <div className="text-xs font-extrabold text-white">
            No Street View Car Coverage at This Off-Road Spot
          </div>
          <p className="mt-1 max-w-xs text-[11px] text-[#9fb1c9]">
            Jump to a Street View street in Kathmandu or Pokhara to explore real 360° Nepal roads.
          </p>
          {onTeleportToGps && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={() => onTeleportToGps(27.7154, 85.3123, 'Thamel, Kathmandu')}
                className="rounded-sm border border-[#f0b43b] bg-[#291e0b] px-3 py-1.5 text-[11px] font-bold text-[#ffd978] hover:bg-[#3c2c10]"
              >
                Jump to Thamel Street View
              </button>
              <button
                type="button"
                onClick={() => onTeleportToGps(28.2096, 83.9595, 'Lakeside, Pokhara')}
                className="rounded-sm border border-[#38bdf8] bg-[#0c263d] px-3 py-1.5 text-[11px] font-bold text-[#9cd4ff] hover:bg-[#143757]"
              >
                Jump to Pokhara Lakeside
              </button>
            </div>
          )}
        </div>
      )}
      {status === 'ready' && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-sm border border-white/18 bg-[#090d14]/88 px-2.5 py-1 text-[10px] font-bold text-[#dbe6f5]">
          360° Street View · {placeDesc}
        </div>
      )}
    </div>
  );
}

/** Photorealistic Google 3D Earth (Map3DElement) sub-view. */
function LiveGoogle3DEarthCanvas({
  gpsLat,
  gpsLng,
  headingDeg,
  altitudeAglM,
  speedKmh,
  cityName,
  compact,
  rangeM,
  tiltDeg,
  mapStyle,
}: {
  gpsLat: number;
  gpsLng: number;
  headingDeg: number;
  altitudeAglM: number;
  speedKmh: number;
  cityName: string;
  compact: boolean;
  rangeM: number;
  tiltDeg: number;
  mapStyle: 'HYBRID' | 'SATELLITE';
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const map3dRef = useRef<Map3DElementLike | null>(null);
  const marker3dRef = useRef<Marker3DElementLike | null>(null);
  const maps3dLib = useMapsLibrary('maps3d') as unknown as Maps3DLibLike | null;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const targetRef = useRef({
    lat: gpsLat,
    lng: gpsLng,
    heading: headingDeg,
    alt: altitudeAglM,
  });
  targetRef.current = { lat: gpsLat, lng: gpsLng, heading: headingDeg, alt: altitudeAglM };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !maps3dLib?.Map3DElement) return;
    let cancelled = false;
    try {
      const Map3D = maps3dLib.Map3DElement;
      const modeVal =
        maps3dLib.MapMode?.[mapStyle] ?? (mapStyle === 'HYBRID' ? 'HYBRID' : 'SATELLITE');
      const el = new Map3D({
        center: {
          lat: targetRef.current.lat,
          lng: targetRef.current.lng,
          altitude: Math.max(8, targetRef.current.alt + 12),
        },
        range: rangeM,
        tilt: tiltDeg,
        heading: targetRef.current.heading,
        mode: modeVal,
        defaultUIHidden: true,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });
      el.setAttribute('internal-usage-attribution-ids', 'gmp_mcp_codeassist_v1_aistudio');
      el.style.display = 'block';
      el.style.width = '100%';
      el.style.height = '100%';
      host.innerHTML = '';
      host.appendChild(el);
      map3dRef.current = el;

      if (maps3dLib.Marker3DElement) {
        const marker = new maps3dLib.Marker3DElement({
          position: {
            lat: targetRef.current.lat,
            lng: targetRef.current.lng,
            altitude: Math.max(4, targetRef.current.alt + 4),
          },
          altitudeMode: maps3dLib.AltitudeMode?.RELATIVE_TO_GROUND ?? 'RELATIVE_TO_GROUND',
          extruded: true,
          label: compact ? '' : 'YOU',
        });
        el.appendChild(marker);
        marker3dRef.current = marker;
      }

      if (!cancelled) {
        setReady(true);
        setFailed(false);
      }
    } catch (err) {
      console.error('Google 3D Maps init error:', err);
      if (!cancelled) setFailed(true);
    }

    return () => {
      cancelled = true;
      map3dRef.current = null;
      marker3dRef.current = null;
      if (host) host.innerHTML = '';
    };
  }, [maps3dLib, compact]);

  useEffect(() => {
    const el = map3dRef.current;
    if (!el || !maps3dLib) return;
    el.mode = maps3dLib.MapMode?.[mapStyle] ?? mapStyle;
  }, [mapStyle, maps3dLib]);

  useEffect(() => {
    const el = map3dRef.current;
    if (!el) return;
    const alt = Math.max(8, altitudeAglM + (altitudeAglM > 8 ? 28 : 10));
    const speedZoom = Math.min(180, speedKmh * 0.65);
    const dynamicRange = Math.max(120, rangeM + speedZoom + altitudeAglM * 1.4);
    el.center = { lat: gpsLat, lng: gpsLng, altitude: alt };
    el.heading = headingDeg;
    el.tilt = altitudeAglM > 15 ? Math.max(52, tiltDeg - 8) : tiltDeg;
    el.range = dynamicRange;

    if (marker3dRef.current) {
      marker3dRef.current.position = {
        lat: gpsLat,
        lng: gpsLng,
        altitude: Math.max(3, altitudeAglM + 3),
      };
    }
  }, [gpsLat, gpsLng, headingDeg, altitudeAglM, speedKmh, rangeM, tiltDeg]);

  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#0c131d] p-4 text-center">
        <Compass className="mb-2 h-6 w-6 text-[#f0b43b]" />
        <div className="text-xs font-bold text-white">3D Earth View Unavailable Here</div>
        <div className="mt-1 text-[11px] text-[#9fb1c9]">
          Switch to Google Map or Street View above for crisp real Nepal imagery.
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-[#0a1019]">
      <div ref={hostRef} className="h-full w-full" />
      {!ready && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0a1019]/85">
          <div className="text-center">
            <div className="mx-auto mb-2 h-5 w-5 animate-spin rounded-full border-2 border-[#f0b43b] border-t-transparent" />
            <div className="text-[11px] font-bold text-[#dbe6f5]">
              Loading Google 3D Earth ({cityName})...
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Multi-mode Real Google Maps Live Cockpit synchronized in real time with the player's
 * Nepal GPS coordinates, heading, speed, and flight altitude:
 * 1) Real Google Map (Hybrid / Satellite / Roadmap / Terrain + Live Traffic + Click-to-Drive Teleport)
 * 2) Real 360° Google Street View
 * 3) Google Photorealistic 3D Earth
 */
export function LiveGoogle3DMap({
  gpsLat,
  gpsLng,
  headingDeg,
  altitudeAglM,
  speedKmh,
  cityName,
  compact = false,
  onExpandFull,
  onReturnToGame,
  onTeleportToGps,
}: LiveGoogle3DMapProps) {
  const [engineMode, setEngineMode] = useState<LiveMapEngineMode>('google');
  const [googleStyle, setGoogleStyle] = useState<GoogleMapStyleId>('hybrid');
  const [showTraffic, setShowTraffic] = useState<boolean>(true);
  const [followLock, setFollowLock] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(compact ? 16 : 17);
  const [clickedPin, setClickedPin] = useState<{ lat: number; lng: number } | null>(null);

  // 3D Earth specific parameters
  const [rangeM, setRangeM] = useState<number>(compact ? 380 : 280);
  const [tiltDeg, setTiltDeg] = useState<number>(compact ? 64 : 68);
  const [earth3dStyle, setEarth3dStyle] = useState<'HYBRID' | 'SATELLITE'>('HYBRID');

  if (!GOOGLE_MAPS_KEY) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0a1019] p-4 text-center text-xs text-[#9fb1c9]">
        Live Google Maps requires VITE_GOOGLE_MAPS_API_KEY.
      </div>
    );
  }

  const cycleGoogleStyle = () => {
    setGoogleStyle((prev) =>
      prev === 'hybrid'
        ? 'roadmap'
        : prev === 'roadmap'
        ? 'satellite'
        : prev === 'satellite'
        ? 'terrain'
        : 'hybrid'
    );
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0a1019]">
      {/* 1. REAL GOOGLE MAPS (HYBRID / ROADMAP / SATELLITE / TERRAIN + TRAFFIC + TELEPORT) */}
      {engineMode === 'google' && (
        <GoogleMap
          id="live-cockpit-google-map"
          mapId="DEMO_MAP_ID"
          defaultMapTypeId={googleStyle}
          defaultCenter={{ lat: gpsLat, lng: gpsLng }}
          defaultZoom={zoom}
          gestureHandling="greedy"
          disableDefaultUI={true}
          clickableIcons={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onDragstart={() => setFollowLock(false)}
          onClick={(ev) => {
            const ll = ev.detail?.latLng;
            if (!ll) return;
            setClickedPin({ lat: ll.lat, lng: ll.lng });
          }}
        >
          <LiveGoogleMapController
            gpsLat={gpsLat}
            gpsLng={gpsLng}
            headingDeg={headingDeg}
            altitudeAglM={altitudeAglM}
            mapStyleId={googleStyle}
            showTraffic={showTraffic}
            followLock={followLock}
            zoom={zoom}
          />

          {/* Live Player Vehicle Arrow on Real Google Maps */}
          <AdvancedMarker
            position={{ lat: gpsLat, lng: gpsLng }}
            title={`Your Vehicle (${gpsLat.toFixed(4)}°N, ${gpsLng.toFixed(4)}°E)`}
            zIndex={90}
          >
            <div className="relative flex items-center justify-center">
              <div className="absolute h-8 w-8 animate-ping rounded-full bg-[#22c55e]/35" />
              <div
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#15803d] text-white shadow-[0_0_16px_rgba(34,197,94,0.9)]"
                style={{ transform: `rotate(${headingDeg}deg)` }}
              >
                <span className="text-[11px] font-black leading-none">▲</span>
              </div>
            </div>
          </AdvancedMarker>

          {/* User Clicked Custom Nepal Destination Pin */}
          {clickedPin && (
            <AdvancedMarker position={clickedPin} zIndex={100} title="Selected Nepal Spot">
              <div className="flex flex-col items-center">
                <div className="rounded-sm border border-[#f0b43b] bg-[#16120a]/95 px-2 py-0.5 text-[10px] font-black text-[#ffd978] shadow-xl">
                  {clickedPin.lat.toFixed(4)}°N, {clickedPin.lng.toFixed(4)}°E
                </div>
                <div className="mt-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#e6392e] shadow-lg" />
              </div>
            </AdvancedMarker>
          )}
        </GoogleMap>
      )}

      {/* 2. REAL 360° GOOGLE STREET VIEW */}
      {engineMode === 'streetview' && (
        <LiveGoogleStreetView
          gpsLat={gpsLat}
          gpsLng={gpsLng}
          headingDeg={headingDeg}
          cityName={cityName}
          onTeleportToGps={onTeleportToGps}
        />
      )}

      {/* 3. REAL GOOGLE PHOTOREALISTIC 3D EARTH */}
      {engineMode === 'earth3d' && (
        <LiveGoogle3DEarthCanvas
          gpsLat={gpsLat}
          gpsLng={gpsLng}
          headingDeg={headingDeg}
          altitudeAglM={altitudeAglM}
          speedKmh={speedKmh}
          cityName={cityName}
          compact={compact}
          rangeM={rangeM}
          tiltDeg={tiltDeg}
          mapStyle={earth3dStyle}
        />
      )}

      {/* Top-Left: Mode Switcher (Google Map / Street View / 3D Earth) */}
      <div className="pointer-events-auto absolute left-2 top-2 z-10 flex flex-wrap items-center gap-1.5">
        <div className="flex items-center rounded-sm border border-white/18 bg-[#090d14]/92 p-0.5 shadow-xl">
          <button
            type="button"
            onClick={() => setEngineMode('google')}
            className={`flex items-center gap-1 rounded-[2px] px-2 py-1 text-[10px] font-extrabold transition ${
              engineMode === 'google'
                ? 'bg-[#22c55e] text-[#07150c]'
                : 'text-[#cbd6e6] hover:text-white'
            }`}
          >
            <Navigation className="h-3 w-3" />
            Google Map
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('streetview')}
            className={`flex items-center gap-1 rounded-[2px] px-2 py-1 text-[10px] font-extrabold transition ${
              engineMode === 'streetview'
                ? 'bg-[#f0b43b] text-[#141008]'
                : 'text-[#cbd6e6] hover:text-white'
            }`}
          >
            <Eye className="h-3 w-3" />
            Street View
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('earth3d')}
            className={`flex items-center gap-1 rounded-[2px] px-2 py-1 text-[10px] font-extrabold transition ${
              engineMode === 'earth3d'
                ? 'bg-[#38bdf8] text-[#061826]'
                : 'text-[#cbd6e6] hover:text-white'
            }`}
          >
            <Globe className="h-3 w-3" />
            3D Earth
          </button>
        </div>

        {!compact && (
          <div className="hidden items-center gap-1.5 rounded-sm border border-white/12 bg-[#090d14]/86 px-2.5 py-1 font-mono-num text-[10px] text-[#cfe0f5] md:flex">
            <span className="font-bold text-white">{cityName}</span>
            <span className="text-white/30">·</span>
            <span>{gpsLat.toFixed(4)}°N</span>
            <span>{gpsLng.toFixed(4)}°E</span>
            <span className="text-white/30">·</span>
            <span>HDG {headingDeg}°</span>
          </div>
        )}
      </div>

      {/* Top-Right: Map Controls (Layer, Traffic, Follow Lock, Zoom, Expand/Return) */}
      <div className="pointer-events-auto absolute right-2 top-2 z-10 flex items-center gap-1">
        {engineMode === 'google' && (
          <>
            <button
              type="button"
              onClick={cycleGoogleStyle}
              title="Switch Real Google Map Style (Hybrid / Roadmap / Satellite / Terrain)"
              className="flex h-7 items-center gap-1 rounded-sm border border-white/18 bg-[#090d14]/92 px-2 text-[10px] font-bold capitalize text-[#dbe6f5] hover:border-[#f0b43b]"
            >
              <Layers className="h-3 w-3 text-[#f0b43b]" />
              {googleStyle}
            </button>
            <button
              type="button"
              onClick={() => setShowTraffic((t) => !t)}
              title="Toggle Real-Time Google Maps Traffic"
              className={`flex h-7 items-center gap-1 rounded-sm border px-2 text-[10px] font-bold transition ${
                showTraffic
                  ? 'border-[#22c55e]/70 bg-[#0d2617]/94 text-[#86efac]'
                  : 'border-white/18 bg-[#090d14]/92 text-[#9fb1c9] hover:text-white'
              }`}
            >
              <Car className="h-3 w-3" />
              {!compact && 'Traffic'}
            </button>
            <button
              type="button"
              onClick={() => setFollowLock((l) => !l)}
              title={followLock ? 'GPS Auto-Follow Locked (Click to pan freely)' : 'Recenter & Lock on Vehicle'}
              className={`flex h-7 items-center gap-1 rounded-sm border px-2 text-[10px] font-bold transition ${
                followLock
                  ? 'border-[#38bdf8]/70 bg-[#0c263d]/94 text-[#9cd4ff]'
                  : 'border-white/18 bg-[#090d14]/92 text-[#cbd6e6] hover:border-[#38bdf8]'
              }`}
            >
              {followLock ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {!compact && (followLock ? 'Locked' : 'Free Pan')}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(20, z + 1))}
              title="Zoom In Google Map"
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-white/18 bg-[#090d14]/92 text-white hover:border-[#f0b43b]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(7, z - 1))}
              title="Zoom Out Google Map"
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-white/18 bg-[#090d14]/92 text-white hover:border-[#f0b43b]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {engineMode === 'earth3d' && (
          <>
            <button
              type="button"
              onClick={() =>
                setEarth3dStyle((m) => (m === 'HYBRID' ? 'SATELLITE' : 'HYBRID'))
              }
              title="Toggle Labels (Hybrid / Pure Satellite)"
              className="flex h-7 items-center gap-1 rounded-sm border border-white/18 bg-[#090d14]/92 px-2 text-[10px] font-bold text-[#dbe6f5] hover:border-[#f0b43b]"
            >
              <Layers className="h-3 w-3 text-[#f0b43b]" />
              {!compact && (earth3dStyle === 'HYBRID' ? 'Hybrid' : 'Satellite')}
            </button>
            <button
              type="button"
              onClick={() => setRangeM((r) => Math.max(120, r - 110))}
              title="Zoom In 3D Camera"
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-white/18 bg-[#090d14]/92 text-white hover:border-[#f0b43b]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRangeM((r) => Math.min(2600, r + 160))}
              title="Zoom Out 3D Camera"
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-white/18 bg-[#090d14]/92 text-white hover:border-[#f0b43b]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            {!compact && (
              <button
                type="button"
                onClick={() => setTiltDeg((t) => (t >= 72 ? 48 : t + 12))}
                title="Cycle 3D Horizon Tilt"
                className="flex h-7 items-center rounded-sm border border-white/18 bg-[#090d14]/92 px-2 text-[10px] font-bold text-[#dbe6f5] hover:border-[#f0b43b]"
              >
                {tiltDeg}°
              </button>
            )}
          </>
        )}

        {compact && onExpandFull && (
          <button
            type="button"
            onClick={onExpandFull}
            title="Expand Full-Screen Real Google Map"
            className="flex h-7 w-7 items-center justify-center rounded-sm border border-[#f0b43b]/60 bg-[#261c0b]/94 text-[#ffd466] hover:bg-[#3a2a10]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
        {onReturnToGame && (
          <button
            type="button"
            onClick={onReturnToGame}
            title={compact ? 'Close Split Map' : 'Back to 3D Vehicle View'}
            className="flex h-7 items-center gap-1 rounded-sm border border-[#f0b43b]/70 bg-[#261c0b]/94 px-2 text-[10px] font-bold text-[#ffd466] hover:bg-[#3a2a10]"
          >
            <Minimize2 className="h-3 w-3" />
            {!compact && '3D Game'}
          </button>
        )}
      </div>

      {/* Bottom Teleport Action Banner when User Clicks Anywhere on the Real Google Map */}
      {engineMode === 'google' && clickedPin && onTeleportToGps && (
        <div className="pointer-events-auto absolute bottom-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-sm border border-[#f0b43b] bg-[#141008]/95 px-3 py-2 shadow-2xl">
          <MapPin className="h-4 w-4 shrink-0 text-[#f0b43b]" />
          <div className="text-[11px] leading-tight">
            <div className="font-extrabold text-white">Selected Nepal Location</div>
            <div className="font-mono-num text-[10px] text-[#cfd8e6]">
              {clickedPin.lat.toFixed(4)}°N, {clickedPin.lng.toFixed(4)}°E
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onTeleportToGps(clickedPin.lat, clickedPin.lng);
              setFollowLock(true);
              setClickedPin(null);
            }}
            className="ml-1 rounded-sm bg-[#e6392e] px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white hover:bg-[#f2473c]"
          >
            Drive Here
          </button>
          <button
            type="button"
            onClick={() => setClickedPin(null)}
            className="rounded-sm border border-white/15 px-2 py-1 text-[10px] font-bold text-white/75 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Quick Famous Nepal Places Jump Bar (Bottom Left) */}
      {engineMode === 'google' && onTeleportToGps && (
        <div className="pointer-events-auto apex-scroll absolute bottom-2 left-2 right-2 z-10 flex items-center gap-1 overflow-x-auto pb-0.5">
          <span className="flex shrink-0 items-center gap-1 rounded-sm border border-white/15 bg-[#090d14]/90 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-[#f0b43b]">
            <Crosshair className="h-3 w-3" />
            Click Map or Jump:
          </span>
          {NEPAL_QUICK_JUMPS.map((spot) => (
            <button
              key={spot.name}
              type="button"
              onClick={() => {
                onTeleportToGps(spot.lat, spot.lng, spot.name);
                setFollowLock(true);
                setClickedPin(null);
              }}
              className="shrink-0 rounded-sm border border-white/15 bg-[#090d14]/88 px-2 py-1 text-[10px] font-bold text-[#dce6f5] transition hover:border-[#f0b43b] hover:text-[#ffd978]"
            >
              {spot.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
