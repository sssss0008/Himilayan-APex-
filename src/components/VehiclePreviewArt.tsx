import type { BikeLivery, BikeSpec } from '../data/nepalCities';

interface VehiclePreviewArtProps {
  spec: BikeSpec;
  livery: BikeLivery;
  className?: string;
}

/**
 * Custom live-colored side-profile vector preview for every vehicle class & body style
 * (ADV bike, sportbike, scrambler, cruiser, enduro, tourer, supercar, rally coupe,
 *  SUV, Dakar truck, tourist coach bus, seaplane, Twin Otter, helicopters & F-16 fighter jet).
 */
export function VehiclePreviewArt({ spec, livery, className = 'h-12 w-full' }: VehiclePreviewArtProps) {
  const p = livery.primaryColor || spec.primaryColor;
  const a = livery.accentColor || spec.accentColor;
  const f = livery.frameColor || spec.frameColor;
  const r = livery.rimColor || '#aeb6c4';
  const g =
    livery.visorTint === 'gold'
      ? '#c9932e'
      : livery.visorTint === 'glacier'
      ? '#4b8fb8'
      : livery.visorTint === 'clear'
      ? '#9fb6cc'
      : '#1a2533';

  const wheel = (cx: number, cy: number, rad: number) => (
    <g key={`${cx}-${cy}`}>
      <circle cx={cx} cy={cy} r={rad} fill="#141820" stroke="#2c3442" strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={rad * 0.6} fill="none" stroke={r} strokeWidth="2.2" />
      <circle cx={cx} cy={cy} r={rad * 0.2} fill={r} />
    </g>
  );

  const renderShape = () => {
    switch (spec.style) {
      case 'tempo':
      case 'rickshaw':
        return (
          <g>
            {/* Roof canopy */}
            <path d="M28,12 L102,12 Q108,12 110,20 L28,20 Z" fill={a} stroke={f} strokeWidth="0.9" />
            {/* Pillars */}
            <line x1="34" y1="20" x2="34" y2="33" stroke={f} strokeWidth="2" />
            <line x1="68" y1="20" x2="68" y2="33" stroke={f} strokeWidth="1.6" />
            <line x1="100" y1="20" x2="104" y2="32" stroke={f} strokeWidth="2" />
            {/* Windshield */}
            <polygon points="94,16 106,16 112,26 98,26" fill={g} opacity="0.85" />
            {/* Body tub + curved 3-wheeler snout */}
            <path d="M26,26 L114,26 Q120,28 120,36 L26,36 Z" fill={p} />
            <rect x="26" y="28" width="90" height="3.2" fill={a} opacity="0.92" />
            {/* Headlight */}
            <circle cx="119" cy="30" r="2.2" fill="#fff3c4" />
            {wheel(44, 37, 6.2)}
            {wheel(106, 37, 5.8)}
          </g>
        );
      case 'cycle':
        return (
          <g>
            {/* MTB Diamond tubular frame */}
            <line x1="38" y1="34" x2="64" y2="34" stroke={f} strokeWidth="2" />
            <line x1="64" y1="34" x2="54" y2="17" stroke={p} strokeWidth="2.4" />
            <line x1="38" y1="34" x2="54" y2="17" stroke={p} strokeWidth="1.8" />
            <line x1="54" y1="17" x2="88" y2="15" stroke={p} strokeWidth="2.4" />
            <line x1="64" y1="34" x2="88" y2="17" stroke={p} strokeWidth="2.6" />
            {/* Front fork & handlebar */}
            <line x1="87" y1="12" x2="102" y2="34" stroke={f} strokeWidth="2.2" />
            <line x1="84" y1="12" x2="94" y2="11" stroke={a} strokeWidth="2.4" strokeLinecap="round" />
            {/* Saddle */}
            <line x1="48" y1="15" x2="59" y2="15" stroke={f} strokeWidth="2.6" strokeLinecap="round" />
            {/* Spoked MTB wheels */}
            {wheel(38, 34, 9.5)}
            {wheel(102, 34, 9.5)}
          </g>
        );
      case 'jet':
        return (
          <g>
            {/* Supersonic afterburner glow */}
            <polygon points="10,28 24,25 24,31" fill="#ff9f28" opacity="0.85" />
            {/* Vertical tail fin */}
            <polygon points="28,24 38,8 50,8 46,24" fill={p} stroke={a} strokeWidth="1" />
            <line x1="36" y1="12" x2="48" y2="12" stroke={a} strokeWidth="2" />
            {/* Swept delta wing & fuselage */}
            <polygon points="22,25 112,26 126,28 112,31 24,32" fill={p} />
            <polygon points="24,27 110,27 104,29 24,29" fill={a} opacity="0.8" />
            {/* Razor nose cone */}
            <polygon points="110,26 132,28 110,31" fill={f} />
            {/* Gold bubble canopy */}
            <path d="M84,26 Q95,18 106,26 Z" fill={g} stroke="#e2e8f0" strokeWidth="0.6" />
            {/* Wing + intake + sidewinder */}
            <polygon points="48,29 76,29 66,35 42,35" fill={f} opacity="0.9" />
            <line x1="56" y1="36" x2="86" y2="36" stroke="#e2e8f0" strokeWidth="1.5" />
          </g>
        );
      case 'heli': {
        const isHeavy = spec.id === 'annapurna-mi17-heli';
        return (
          <g>
            {/* Main rotor blur & blades */}
            <rect x="20" y="7" width="96" height="2" rx="1" fill="#cbd5e1" opacity="0.7" />
            <rect x="65" y="7" width="4" height="10" fill={f} />
            {/* Tail rotor */}
            <circle cx="18" cy="20" r="6" fill="none" stroke="#cbd5e1" strokeWidth="1.4" opacity="0.75" />
            {/* Tail boom & fin */}
            <polygon points="18,19 52,22 52,28 18,24" fill={p} />
            <polygon points="16,14 25,14 24,26 18,26" fill={a} />
            {/* Rounded cabin fuselage */}
            <path
              d={
                isHeavy
                  ? 'M46,18 Q50,14 82,14 Q108,14 114,27 Q114,34 94,35 L50,35 Q44,32 46,18 Z'
                  : 'M52,18 Q58,14 80,14 Q102,15 110,27 Q108,33 90,34 L56,34 Q49,30 52,18 Z'
              }
              fill={p}
            />
            {/* Rescue / Army accent stripe */}
            <rect x="52" y="27" width="54" height="4" rx="1" fill={a} />
            {/* Panoramic wrap cockpit glass */}
            <path d="M84,16 Q102,16 108,26 L86,26 Z" fill={g} />
            {/* Landing skids */}
            <line x1="58" y1="34" x2="54" y2="41" stroke={f} strokeWidth="2" />
            <line x1="90" y1="34" x2="94" y2="41" stroke={f} strokeWidth="2" />
            <path d="M46,41 L104,41 Q109,41 112,37" fill="none" stroke={f} strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      }
      case 'plane': {
        const isFloat = spec.id === 'phewa-seaplane';
        return (
          <g>
            {/* High STOL wing & strut */}
            <rect x="44" y="13" width="50" height="4" rx="1.5" fill={p} stroke={a} strokeWidth="0.6" />
            <line x1="68" y1="17" x2="74" y2="30" stroke={f} strokeWidth="1.5" />
            {/* Tail fin */}
            <polygon points="18,26 24,10 38,10 34,26" fill={p} />
            <polygon points="22,18 36,14 34,20 20,24" fill={a} />
            {/* Fuselage */}
            <path d="M20,26 L98,21 Q116,21 122,28 L116,33 L24,31 Z" fill={p} />
            <rect x="26" y="27" width="84" height="3" fill={a} />
            {/* Cockpit & cabin windows */}
            <polygon points="94,22 108,23 111,27 94,27" fill={g} />
            {[46, 56, 66, 76, 86].map((wx) => (
              <rect key={wx} x={wx} y="23" width="6" height="4" rx="1" fill={g} />
            ))}
            {/* Spinning nose propeller */}
            <rect x="122" y="17" width="2.2" height="22" rx="1" fill="#e2e8f0" opacity="0.8" />
            {/* Floats (hydroplane) OR fixed gear */}
            {isFloat ? (
              <g>
                <line x1="58" y1="31" x2="54" y2="39" stroke={f} strokeWidth="1.6" />
                <line x1="88" y1="31" x2="92" y2="39" stroke={f} strokeWidth="1.6" />
                <path d="M40,40 L108,39 Q116,39 118,36 L44,37 Z" fill="#f0b43b" stroke={f} strokeWidth="0.9" />
              </g>
            ) : (
              <g>
                {wheel(62, 37, 4.5)}
                {wheel(106, 37, 3.8)}
              </g>
            )}
          </g>
        );
      }
      case 'bus':
        return (
          <g>
            <rect x="12" y="12" width="114" height="25" rx="4" fill={p} />
            <rect x="12" y="27" width="114" height="7" fill={a} />
            <rect x="16" y="15" width="106" height="10" rx="1.5" fill={g} />
            {[34, 52, 70, 88, 106].map((px) => (
              <line key={px} x1={px} y1="15" x2={px} y2="25" stroke={f} strokeWidth="1.5" />
            ))}
            {/* Roof AC pod & luggage */}
            <rect x="28" y="8" width="26" height="4" rx="1" fill={f} />
            <rect x="64" y="9" width="36" height="3" rx="1" fill="#b4bcc8" />
            {wheel(34, 38, 6.2)}
            {wheel(98, 38, 6.2)}
          </g>
        );
      case 'truck':
        return (
          <g>
            {/* Dakar cargo body */}
            <path d="M16,13 L78,13 L84,33 L16,33 Z" fill={p} />
            <polygon points="24,33 38,13 54,13 40,33" fill={a} />
            {/* Forward cab */}
            <path d="M86,15 L112,15 L120,25 L120,33 L86,33 Z" fill={p} />
            <polygon points="96,17 111,17 117,24 96,24" fill={g} />
            <rect x="18" y="31" width="102" height="5" fill={f} />
            {wheel(30, 37, 7.6)}
            {wheel(48, 37, 7.6)}
            {wheel(104, 37, 7.6)}
          </g>
        );
      case 'suv':
        return (
          <g>
            {/* Roof rack */}
            <rect x="30" y="10" width="46" height="3" rx="1" fill={f} />
            <rect x="40" y="7" width="20" height="3.5" rx="1" fill={a} />
            {/* Boxy 4x4 body */}
            <path d="M20,24 L26,13 L78,13 L92,23 L118,24 L120,34 L20,34 Z" fill={p} />
            <rect x="20" y="29" width="100" height="4" fill={f} />
            <polygon points="30,15 76,15 86,22 30,22" fill={g} />
            <line x1="56" y1="15" x2="56" y2="22" stroke={f} strokeWidth="2" />
            {/* Rear spare */}
            <rect x="15" y="21" width="5" height="11" rx="2" fill="#181c22" />
            {wheel(38, 36, 7.2)}
            {wheel(100, 36, 7.2)}
          </g>
        );
      case 'rallycar':
      case 'supercar': {
        const isRally = spec.style === 'rallycar';
        return (
          <g>
            {/* Rear GT wing */}
            <path d="M18,23 L22,15 L30,15 L26,23" fill={f} />
            <rect x="14" y="13" width="18" height="3" rx="1" fill={a} />
            {/* Low aero silhouette */}
            <path
              d={
                isRally
                  ? 'M18,32 L22,23 L42,16 L76,16 L96,24 L122,26 L122,34 L18,34 Z'
                  : 'M16,32 L20,25 L48,17 L82,17 L106,25 L124,28 L122,34 L16,34 Z'
              }
              fill={p}
            />
            {/* Accent skirt & stripe */}
            <rect x="20" y="31" width="100" height="3" fill={a} />
            {/* Smoked canopy */}
            <path d="M46,18 L76,18 L92,24 L42,24 Z" fill={g} />
            {/* Headlight & DRL */}
            <polygon points="112,27 122,28 122,30 112,30" fill="#fff5cc" />
            {wheel(38, 35, 6.8)}
            {wheel(100, 35, 6.8)}
          </g>
        );
      }
      default: {
        // Distinct motorcycle silhouettes per bike style!
        const isSport = spec.style === 'sport' || spec.style === 'tourer';
        const isAdv = spec.style === 'adv' || spec.style === 'enduro';
        const isCruiser = spec.style === 'cruiser';
        return (
          <g>
            {/* Exhaust pipe */}
            <path d="M46,31 L22,26" stroke={r} strokeWidth="3.2" strokeLinecap="round" />
            {/* Trellis frame */}
            <path d="M42,28 L66,20 L86,20 L98,35" fill="none" stroke={f} strokeWidth="3" strokeLinejoin="round" />
            {/* Tank & fairing */}
            <path
              d={
                isSport
                  ? 'M32,22 L54,23 L70,17 L90,15 L100,24 L84,30 L58,28 Z'
                  : isCruiser
                  ? 'M32,26 L56,26 L70,21 L86,22 L92,27 L64,31 Z'
                  : 'M34,21 L56,22 L70,16 L88,16 L96,24 L74,29 L52,27 Z'
              }
              fill={p}
            />
            {/* Accent decal */}
            <line x1="62" y1="19" x2="88" y2="21" stroke={a} strokeWidth="2.4" strokeLinecap="round" />
            {/* Tall ADV windscreen / sport cowl */}
            {isAdv && <path d="M84,15 L92,7 L96,17" fill={g} opacity="0.8" />}
            {isSport && <path d="M86,15 L96,10 L100,21" fill={g} opacity="0.8" />}
            {/* Optional touring pannier */}
            {livery.panniers && (
              <rect x="24" y="19" width="16" height="12" rx="1.5" fill={f} stroke={r} strokeWidth="0.9" />
            )}
            {/* Seat */}
            <path d="M44,22 L62,22 L66,25 L44,25 Z" fill="#181c22" />
            {/* Front fork */}
            <line x1="88" y1="16" x2="100" y2="35" stroke={r} strokeWidth="2.6" strokeLinecap="round" />
            {/* Rider bars */}
            <line x1="80" y1="14" x2="88" y2="16" stroke={f} strokeWidth="2.5" strokeLinecap="round" />
            {wheel(38, 35, 8.2)}
            {wheel(100, 35, 8.2)}
          </g>
        );
      }
    }
  };

  return (
    <svg
      viewBox="0 0 140 46"
      className={className}
      aria-label={`${spec.name} preview`}
    >
      <ellipse cx="70" cy="43" rx="54" ry="2.2" fill="rgba(0,0,0,0.45)" />
      {renderShape()}
    </svg>
  );
}
