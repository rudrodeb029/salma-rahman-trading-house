import { useId } from "react";
import { Handshake, Users } from "lucide-react";

interface LogoMarkProps {
  className?: string;
}

/**
 * Intertwined metallic-gold serif "SR" monogram on a transparent background.
 */
export function SalmaTradersLogoMark({ className = "h-14 w-14" }: LogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const goldGradId = `sr-gold-${uid}`;
  const goldDiagId = `sr-gold-diag-${uid}`;
  const glowId = `sr-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldGradId} x1="18" y1="10" x2="86" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d49e35" />
          <stop offset="28%" stopColor="#f9e69b" />
          <stop offset="50%" stopColor="#fff7cf" />
          <stop offset="72%" stopColor="#d6a139" />
          <stop offset="100%" stopColor="#9e6d18" />
        </linearGradient>
        <linearGradient id={goldDiagId} x1="25" y1="22" x2="72" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f7e296" />
          <stop offset="48%" stopColor="#fff6cc" />
          <stop offset="100%" stopColor="#b88322" />
        </linearGradient>
        <filter id={glowId} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.45" />
        </filter>
      </defs>

      <g filter={`url(#${glowId})`}>
        {/* R: Top horizontal serif bar, bowl, and sweeping right leg */}
        <path
          d="M28 14 H52 C66 14 75 21 75 32.5 C75 42.5 67 48.5 55.5 50.5 L77.5 73 C83 78.5 87.5 81 92 81.2 C86.5 84.2 79 84.5 72.5 80 C68 76.8 62.5 70.2 50 54.5 L42.5 47.5 H48.5 C60 47.5 67 42 67 32.5 C67 23 60 18.5 49.5 18.5 H42 V24 H37 V18.5 C34.5 17 31 15.6 28 14 Z"
          fill={`url(#${goldGradId})`}
        />

        {/* R: Vertical stem (passes behind top of S and above lower curve of S) */}
        <path
          d="M36 28.5 H42.5 V68.5 C45 69.2 47.5 70 50 71 H29 C31.5 70 34 69.2 36 68.5 V28.5 Z"
          fill={`url(#${goldGradId})`}
        />

        {/* S: Upper curve, crisp central diagonal crossing over R's stem, and lower curl */}
        <path
          d="M49 23.5 C46.5 22.8 44 22.5 41 22.5 C30 22.5 23 28.5 23 36.5 C23 44 28.5 48.5 36.5 53.8 C44.5 59 51.5 63.5 51.5 71.5 C51.5 79.5 44.5 85 34.5 85 C23.5 85 16 78 16 67 C16 63.5 17 60.5 18.5 58 C17.8 61 17.6 63.8 18.2 66.5 C20 74.5 26.5 80 34.5 80 C42.5 80 47 75.5 47 69.5 C47 63.5 41.5 59.5 34 54.2 C25.5 48.2 18.5 43.2 18.5 34.8 C18.5 25.8 26.5 19.5 38.5 19.5 C42.5 19.5 46 20.2 49 21.5 V23.5 Z"
          fill={`url(#${goldDiagId})`}
          stroke="#051d4d"
          strokeOpacity="0.35"
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export interface GlobeHeroVisualProps {
  className?: string;
  typedTagline?: string;
  onAdminClick?: () => void;
}

const WORLD_MAP_TILE = (
  <>
    {/* Subtle latitude & longitude grid lines for unmistakable 3D spin */}
    <g stroke="rgba(186, 230, 253, 0.25)" strokeWidth="0.6" fill="none">
      <line x1="0" y1="45" x2="240" y2="45" />
      <line x1="0" y1="85" x2="240" y2="85" />
      <line x1="0" y1="125" x2="240" y2="125" />
      <line x1="30" y1="0" x2="30" y2="172" />
      <line x1="90" y1="0" x2="90" y2="172" />
      <line x1="150" y1="0" x2="150" y2="172" />
      <line x1="210" y1="0" x2="210" y2="172" />
    </g>
    {/* North America */}
    <path d="M10 34 C16 24, 34 18, 48 22 C58 25, 62 34, 54 44 C49 50, 44 54, 42 61 C40 66, 44 70, 39 74 C34 75, 29 69, 25 63 C18 55, 7 44, 10 34 Z" />
    {/* Greenland */}
    <path d="M56 14 C65 11, 74 15, 72 22 C70 28, 60 29, 56 24 C53 20, 53 16, 56 14 Z" />
    {/* South America */}
    <path d="M44 77 C54 74, 65 81, 68 92 C71 102, 64 115, 57 128 C52 137, 46 141, 43 135 C41 127, 43 114, 39 102 C36 92, 37 80, 44 77 Z" />
    {/* UK & Europe */}
    <path d="M98 28 C108 22, 124 23, 130 30 C133 35, 128 42, 122 45 C115 47, 108 46, 103 42 C97 38, 94 32, 98 28 Z" />
    {/* Africa */}
    <path d="M100 50 C112 46, 128 50, 134 60 C138 68, 133 77, 130 87 C127 98, 120 115, 113 114 C107 113, 105 97, 101 86 C97 76, 92 66, 95 57 C96 53, 98 51, 100 50 Z" />
    {/* Middle East & Asia */}
    <path d="M134 25 C154 18, 186 22, 202 36 C210 44, 206 58, 196 66 C188 72, 178 70, 170 74 C162 78, 155 72, 149 64 C143 56, 132 45, 132 34 C132 29, 132 27, 134 25 Z" />
    {/* SE Asia Islands */}
    <path d="M178 78 C186 75, 196 79, 195 86 C193 90, 184 91, 179 86 C176 83, 176 79, 178 78 Z" />
    {/* Australia */}
    <path d="M182 97 C194 93, 208 99, 206 111 C204 120, 190 123, 181 117 C176 112, 177 100, 182 97 Z" />
  </>
);

const CRM_BARS = [
  { heightClass: "h-12 sm:h-16 md:h-20", delay: "0.08s" },
  { heightClass: "h-20 sm:h-24 md:h-28", delay: "0.18s" },
  { heightClass: "h-28 sm:h-34 md:h-38", delay: "0.28s" },
  { heightClass: "h-36 sm:h-44 md:h-48", delay: "0.38s" },
];

/**
 * Full-screen luxury obsidian & brushed-gold Salma Traders CRM hero scene.
 */
export function GlobeHeroVisual({
  className = "",
  typedTagline = "Grow Together, Trade Better",
  onAdminClick,
}: GlobeHeroVisualProps) {
  const uid = useId().replace(/:/g, "");
  const globeClipId = `globe-clip-${uid}`;
  const oceanGradId = `globe-ocean-${uid}`;
  const sphereShadeId = `globe-shade-${uid}`;
  const rimGlowId = `globe-rim-${uid}`;
  const arrowGradId = `crm-arrow-${uid}`;
  const arrowGlowId = `crm-arrow-glow-${uid}`;
  const skylineGradId = `skyline-${uid}`;
  const pedSideId = `ped-side-${uid}`;
  const pedTopId = `ped-top-${uid}`;

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden select-none bg-[#070503] text-white ${className}`}
    >
      {/* 1. Deep obsidian-to-amber luxury sky & radial champagne-gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 48% 45%, rgba(245,158,11,0.34) 0%, rgba(180,83,9,0.44) 30%, rgba(44,27,7,0.9) 62%, #070503 100%)",
        }}
      />

      {/* Volumetric warm gold light rays fanning from behind the globe */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[44%] h-[130vh] w-[130vw] -translate-x-1/2 -translate-y-1/2 opacity-35"
        style={{
          background:
            "conic-gradient(from 210deg at 50% 50%, transparent 0deg, rgba(252,211,77,0.24) 22deg, transparent 48deg, rgba(245,158,11,0.18) 84deg, transparent 120deg, rgba(254,240,138,0.22) 156deg, transparent 195deg, rgba(217,119,6,0.16) 250deg, transparent 360deg)",
          filter: "blur(18px)",
        }}
      />

      {/* 3. Continuously sliding glowing gold city skyline silhouette along the horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[22%] h-24 overflow-hidden opacity-60 sm:h-32"
      >
        <div className="animate-skyline-slide h-full">
          {[0, 1].map((tile) => (
            <svg
              key={tile}
              viewBox="0 0 1440 180"
              preserveAspectRatio="none"
              className="h-full w-1/2 shrink-0"
            >
              <defs>
                <linearGradient id={`${skylineGradId}-${tile}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fde68a" stopOpacity="0.48" />
                  <stop offset="55%" stopColor="#b45309" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#140c03" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <path
                d="M0 180 V130 H32 V96 H64 V136 H94 V72 H130 V118 H162 V58 H198 V112 H234 V84 H270 V128 H312 V62 H348 V108 H386 V44 H422 V120 H464 V88 H504 V134 H544 V66 H584 V110 H626 V38 H664 V104 H706 V78 H746 V126 H790 V52 H830 V106 H872 V74 H912 V128 H956 V48 H996 V102 H1038 V68 H1080 V122 H1124 V56 H1164 V112 H1206 V82 H1246 V132 H1288 V64 H1328 V116 H1372 V88 H1410 V124 H1440 V180 Z"
                fill={`url(#${skylineGradId}-${tile})`}
                stroke="rgba(252,211,77,0.42)"
                strokeWidth="1.2"
              />
            </svg>
          ))}
        </div>
      </div>

      {/* 4. Glossy obsidian & gold reflective floor in the bottom ~22% */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[22%]"
        style={{
          background:
            "linear-gradient(180deg, rgba(217,119,6,0.28) 0%, rgba(69,41,8,0.84) 18%, rgba(8,6,3,0.98) 100%)",
        }}
      >
        {/* Horizon gold glow line */}
        <div className="h-[2px] w-full bg-gradient-to-r from-amber-500/20 via-amber-200/90 to-amber-500/20 shadow-[0_0_24px_rgba(251,191,36,0.9)]" />
        {/* Soft vertical mirror reflections under Globe & CRM pedestals */}
        <div className="mx-auto flex h-full max-w-7xl items-start justify-around px-8 pt-2">
          <div className="hidden h-24 w-40 rounded-full bg-amber-400/10 blur-2xl lg:block" />
          <div className="h-28 w-72 rounded-full bg-amber-300/25 blur-2xl" />
          <div className="h-28 w-64 rounded-full bg-yellow-300/20 blur-2xl" />
        </div>
      </div>

      {/* 5. Top-Right Brand Lockup (discreet clickable link to /admin) */}
      <a
        href="/admin"
        onClick={(e) => {
          if (onAdminClick) {
            e.preventDefault();
            onAdminClick();
          }
        }}
        aria-label="Salma Trading Company — Open Admin Portal"
        className="group absolute right-5 top-5 z-30 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl px-3 py-2 transition-all duration-300 hover:bg-amber-200/10 focus-visible:outline-2 focus-visible:outline-amber-300 sm:right-10 sm:top-7 sm:gap-4 lg:right-14"
      >
        <SalmaTradersLogoMark className="h-12 w-12 shrink-0 transition-transform duration-300 group-hover:scale-105 sm:h-16 sm:w-16" />

        {/* Thin vertical champagne-gold divider */}
        <span aria-hidden="true" className="h-12 w-px shrink-0 bg-amber-200/75 sm:h-14" />

        <div className="flex min-w-0 flex-col">
          <span className="whitespace-nowrap bg-gradient-to-r from-white via-amber-100 to-amber-300 bg-clip-text text-lg font-extrabold leading-none tracking-tight text-transparent drop-shadow-[0_2px_10px_rgba(245,158,11,0.4)] sm:text-2xl">
            Salma Trading
          </span>

          {/* ——— C O M P A N Y ——— */}
          <div className="mt-1 flex items-center gap-2">
            <span className="h-px flex-1 bg-amber-200/70" />
            <span className="text-[9px] font-bold tracking-[0.34em] text-amber-100/95 uppercase sm:text-[10px]">
              COMPANY
            </span>
            <span className="h-px flex-1 bg-amber-200/70" />
          </div>

          {/* Continuous typing tagline */}
          <div className="mt-1 min-h-[18px] text-[11px] font-medium italic tracking-wide text-amber-200/95 sm:text-xs">
            <span>{typedTagline}</span>
            <span
              aria-hidden="true"
              className="animate-caret-blink ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-amber-300 align-baseline"
            />
          </div>
        </div>
      </a>

      {/* 6. Main Full-Viewport Hero Stage */}
      <div className="relative z-10 mx-auto flex h-full w-full max-w-[1440px] flex-col items-center justify-center px-4 pb-[10vh] pt-20 sm:px-8 lg:grid lg:grid-cols-[200px_1fr_380px] lg:items-end lg:gap-4 lg:pb-[15vh] xl:grid-cols-[240px_1fr_430px] xl:px-14">
        {/* LEFT: 3 angled/tilted translucent smoked-gold glass cards */}
        <div className="mb-4 flex flex-row items-center justify-center gap-3 sm:gap-5 lg:mb-14 lg:flex-col lg:items-end lg:justify-end lg:gap-5">
          {/* Card 1: Users */}
          <div className="relative">
            <div className="flex h-16 w-16 -rotate-6 items-center justify-center rounded-2xl border border-amber-200/45 bg-amber-400/12 shadow-[0_12px_32px_rgba(245,158,11,0.28),inset_0_1px_1px_rgba(255,248,225,0.45)] backdrop-blur-md sm:h-20 sm:w-20">
              <Users className="h-8 w-8 text-amber-50 drop-shadow-[0_0_10px_rgba(252,211,77,0.85)] sm:h-9 sm:w-9" />
            </div>
          </div>

          {/* Card 2: Handshake */}
          <div className="relative lg:-translate-x-8">
            <div className="flex h-16 w-16 rotate-3 items-center justify-center rounded-2xl border border-amber-200/45 bg-amber-400/12 shadow-[0_12px_32px_rgba(245,158,11,0.28),inset_0_1px_1px_rgba(255,248,225,0.45)] backdrop-blur-md sm:h-20 sm:w-20">
              <Handshake className="h-8 w-8 text-amber-50 drop-shadow-[0_0_10px_rgba(252,211,77,0.85)] sm:h-9 sm:w-9" />
            </div>
          </div>

          {/* Card 3: Ascending Bar Chart + Arrow SVG */}
          <div className="relative lg:translate-x-2">
            <div className="flex h-16 w-16 -rotate-3 items-center justify-center rounded-2xl border border-amber-200/45 bg-amber-400/12 shadow-[0_12px_32px_rgba(245,158,11,0.28),inset_0_1px_1px_rgba(255,248,225,0.45)] backdrop-blur-md sm:h-20 sm:w-20">
              <svg
                viewBox="0 0 48 48"
                className="h-9 w-9 drop-shadow-[0_0_10px_rgba(252,211,77,0.85)] sm:h-10 sm:w-10"
                fill="none"
                aria-hidden="true"
              >
                <rect x="8" y="28" width="6" height="12" rx="1.5" fill="#fef3c7" />
                <rect x="17" y="22" width="6" height="18" rx="1.5" fill="#fde68a" />
                <rect x="26" y="16" width="6" height="24" rx="1.5" fill="#fcd34d" />
                <rect x="35" y="10" width="6" height="30" rx="1.5" fill="#ffffff" />
                <path
                  d="M7 22 C17 19, 27 13, 38 6"
                  stroke="#fcd34d"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <path
                  d="M32 6 H39 V13"
                  stroke="#fcd34d"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* CENTER: Continuously rotating 3D-style glossy gold Earth Globe on 3-tier pedestal */}
        <div className="relative flex flex-col items-center justify-end">
          {/* Intense warm gold halo behind globe */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[44%] h-72 w-72 -translate-y-1/2 rounded-full bg-amber-400/30 blur-3xl sm:h-96 sm:w-96 lg:h-[440px] lg:w-[440px]"
          />

          <div className="relative -mb-4 flex h-64 w-64 items-center justify-center sm:-mb-5 sm:h-80 sm:w-80 lg:-mb-6 lg:h-[380px] lg:w-[380px] xl:h-[430px] xl:w-[430px]">
            {/* Orbital Ring 1 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ transform: "rotate(-18deg)" }}
            >
              <svg viewBox="0 0 360 360" className="animate-orbit-slow h-full w-full overflow-visible">
                <ellipse
                  cx="180"
                  cy="180"
                  rx="174"
                  ry="62"
                  fill="none"
                  stroke="rgba(254,243,199,0.88)"
                  strokeWidth="2"
                />
                <circle cx="354" cy="180" r="6" fill="#fffbeb" />
                <circle cx="354" cy="180" r="14" fill="rgba(251,191,36,0.62)" />
                <circle cx="6" cy="180" r="4.5" fill="#fde68a" />
                <circle cx="6" cy="180" r="10" fill="rgba(245,158,11,0.4)" />
              </svg>
            </div>

            {/* Orbital Ring 2 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ transform: "rotate(22deg)" }}
            >
              <svg viewBox="0 0 360 360" className="animate-orbit-reverse h-full w-full overflow-visible">
                <ellipse
                  cx="180"
                  cy="180"
                  rx="164"
                  ry="52"
                  fill="none"
                  stroke="rgba(252,211,77,0.72)"
                  strokeWidth="1.6"
                  strokeDasharray="12 6"
                />
                <circle cx="180" cy="128" r="5.5" fill="#fffbeb" />
                <circle cx="180" cy="128" r="12" fill="rgba(251,191,36,0.55)" />
                <circle cx="180" cy="232" r="4" fill="#fcd34d" />
              </svg>
            </div>

            {/* 3D-style glossy gold Earth Globe */}
            <svg
              viewBox="0 0 200 200"
              className="relative z-10 h-60 w-60 drop-shadow-[0_0_48px_rgba(245,158,11,0.62)] sm:h-76 sm:w-76 lg:h-[340px] lg:w-[340px] xl:h-[385px] xl:w-[385px]"
              role="img"
              aria-label="Continuously rotating 3D-style Earth globe"
            >
              <defs>
                <clipPath id={globeClipId}>
                  <circle cx="100" cy="100" r="88" />
                </clipPath>
                <radialGradient id={oceanGradId} cx="34%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#fcd34d" />
                  <stop offset="35%" stopColor="#d97706" />
                  <stop offset="72%" stopColor="#78350f" />
                  <stop offset="100%" stopColor="#1c1104" />
                </radialGradient>
                <radialGradient id={sphereShadeId} cx="30%" cy="26%" r="72%">
                  <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.46" />
                  <stop offset="28%" stopColor="#fde68a" stopOpacity="0.12" />
                  <stop offset="76%" stopColor="#090602" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#090602" stopOpacity="0.76" />
                </radialGradient>
                <radialGradient id={rimGlowId} cx="50%" cy="50%" r="50%">
                  <stop offset="82%" stopColor="#f59e0b" stopOpacity="0" />
                  <stop offset="96%" stopColor="#fde68a" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#fffbeb" stopOpacity="0.92" />
                </radialGradient>
              </defs>

              <circle cx="100" cy="100" r="88" fill={`url(#${oceanGradId})`} />

              {/* Seamless scrolling world map continents (240px tile) */}
              <g clipPath={`url(#${globeClipId})`}>
                <g className="animate-globe-spin">
                  <g
                    transform="translate(0, 14)"
                    fill="rgba(255, 249, 228, 0.94)"
                    stroke="rgba(253, 230, 138, 0.6)"
                    strokeWidth="0.6"
                  >
                    {WORLD_MAP_TILE}
                  </g>
                  <g
                    transform="translate(240, 14)"
                    fill="rgba(255, 249, 228, 0.94)"
                    stroke="rgba(253, 230, 138, 0.6)"
                    strokeWidth="0.6"
                  >
                    {WORLD_MAP_TILE}
                  </g>
                </g>
              </g>

              {/* Glossy 3D shading & Fresnel rim */}
              <circle cx="100" cy="100" r="88" fill={`url(#${sphereShadeId})`} />
              <circle cx="100" cy="100" r="88" fill={`url(#${rimGlowId})`} />
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="none"
                stroke="rgba(254,243,199,0.88)"
                strokeWidth="1.5"
              />
            </svg>
          </div>

          {/* 3-Tier 3D Cylindrical Metallic-Gold Pedestal under Globe */}
          <svg
            aria-hidden="true"
            viewBox="0 0 380 110"
            className="relative -mt-6 h-20 w-72 overflow-visible drop-shadow-[0_14px_32px_rgba(245,158,11,0.5)] sm:h-24 sm:w-88 lg:w-96"
          >
            <defs>
              <linearGradient id={pedSideId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#140c03" />
                <stop offset="22%" stopColor="#92400e" />
                <stop offset="50%" stopColor="#fcd34d" />
                <stop offset="78%" stopColor="#78350f" />
                <stop offset="100%" stopColor="#120b03" />
              </linearGradient>
              <linearGradient id={pedTopId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#b45309" />
                <stop offset="100%" stopColor="#261605" />
              </linearGradient>
            </defs>

            {/* Tier 3 (Bottom widest 3D cylinder) */}
            <ellipse cx="190" cy="84" rx="176" ry="20" fill="rgba(245,158,11,0.22)" />
            <path d="M22 68 V80 A168 18 0 0 0 358 80 V68 Z" fill={`url(#${pedSideId})`} />
            <ellipse cx="190" cy="80" rx="168" ry="18" fill="none" stroke="rgba(252,211,77,0.88)" strokeWidth="2" />
            <ellipse cx="190" cy="68" rx="168" ry="18" fill={`url(#${pedTopId})`} stroke="rgba(253,230,138,0.75)" strokeWidth="1.5" />

            {/* Tier 2 (Middle 3D cylinder) */}
            <path d="M52 48 V61 A138 15 0 0 0 328 61 V48 Z" fill={`url(#${pedSideId})`} />
            <ellipse cx="190" cy="61" rx="138" ry="15" fill="none" stroke="rgba(252,211,77,0.9)" strokeWidth="2" />
            <ellipse cx="190" cy="48" rx="138" ry="15" fill={`url(#${pedTopId})`} stroke="rgba(254,240,138,0.8)" strokeWidth="1.5" />

            {/* Tier 1 (Top 3D cylinder) */}
            <path d="M84 26 V40 A106 12 0 0 0 296 40 V26 Z" fill={`url(#${pedSideId})`} />
            <ellipse cx="190" cy="40" rx="106" ry="12" fill="none" stroke="rgba(254,243,199,0.95)" strokeWidth="2" />
            <ellipse cx="190" cy="26" rx="106" ry="12" fill="rgba(251,191,36,0.32)" stroke="#fffbeb" strokeWidth="2" />
          </svg>
        </div>

        {/* RIGHT: Bold 3D-extruded CRM + 4 ascending glowing gold bars + curved upward arrow on pedestal */}
        <div className="relative mt-4 flex flex-col items-center justify-end lg:mt-0">
          <div className="relative flex items-end gap-4 px-2 pb-1 sm:gap-5">
            {/* Bold 3D-extruded champagne-gold CRM letters */}
            <div className="relative mb-2 select-none">
              <span
                aria-hidden="true"
                className="block text-5xl font-black tracking-tight text-amber-950 sm:text-6xl xl:text-7xl"
                style={{ transform: "translate(5px, 5px)" }}
              >
                CRM
              </span>
              <span
                aria-hidden="true"
                className="absolute inset-0 block text-5xl font-black tracking-tight text-amber-700 sm:text-6xl xl:text-7xl"
                style={{ transform: "translate(2.5px, 2.5px)" }}
              >
                CRM
              </span>
              <span className="absolute inset-0 block bg-gradient-to-b from-white via-amber-100 to-amber-300 bg-clip-text text-5xl font-black tracking-tight text-transparent drop-shadow-[0_0_22px_rgba(251,191,36,0.75)] sm:text-6xl xl:text-7xl">
                CRM
              </span>
            </div>

            {/* 4 Ascending 3D glowing gold bars + curved upward growth arrow */}
            <div className="relative flex h-40 items-end gap-2.5 sm:h-48 sm:gap-3 xl:h-52">
              {CRM_BARS.map((bar, idx) => (
                <div
                  key={idx}
                  style={{ animationDelay: bar.delay }}
                  className={`animate-bar-y relative w-7 rounded-t-sm border border-amber-200/80 bg-gradient-to-b from-amber-200 via-amber-500 to-amber-900 shadow-[0_0_22px_rgba(245,158,11,0.55),inset_0_1px_1px_rgba(255,251,235,0.8)] sm:w-8 ${bar.heightClass}`}
                >
                  {/* 3D right bevel */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 -right-1.5 w-1.5 bg-amber-950/85"
                  />
                  {/* Glowing top cap */}
                  <div className="h-1.5 w-full bg-amber-50/90" />
                </div>
              ))}

              {/* Curved white-to-gold upward growth arrow sweeping above the bars */}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 180"
                className="pointer-events-none absolute -left-8 -top-4 h-[115%] w-[145%] overflow-visible"
              >
                <defs>
                  <linearGradient id={arrowGradId} x1="12" y1="150" x2="198" y2="18" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fcd34d" />
                    <stop offset="45%" stopColor="#fef3c7" />
                    <stop offset="100%" stopColor="#ffffff" />
                  </linearGradient>
                  <filter id={arrowGlowId} x="-25%" y="-25%" width="150%" height="150%">
                    <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#f59e0b" floodOpacity="0.95" />
                  </filter>
                </defs>
                <g filter={`url(#${arrowGlowId})`}>
                  <path
                    d="M14 146 C72 132, 134 94, 188 22"
                    fill="none"
                    stroke={`url(#${arrowGradId})`}
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <path
                    d="M167 22 L193 16 L189 43"
                    fill="none"
                    stroke="#fffbeb"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </svg>
            </div>
          </div>

          {/* Wide 3D Cylindrical Metallic-Gold Platform under CRM + Bars */}
          <svg
            aria-hidden="true"
            viewBox="0 0 420 76"
            className="relative -mt-2 h-14 w-80 overflow-visible drop-shadow-[0_14px_32px_rgba(245,158,11,0.48)] sm:h-16 sm:w-96 xl:w-[420px]"
          >
            <ellipse cx="210" cy="52" rx="204" ry="18" fill="rgba(245,158,11,0.22)" />
            <path d="M16 28 V46 A194 17 0 0 0 404 46 V28 Z" fill={`url(#${pedSideId})`} />
            <ellipse cx="210" cy="46" rx="194" ry="17" fill="none" stroke="rgba(252,211,77,0.9)" strokeWidth="2.2" />
            <ellipse cx="210" cy="28" rx="194" ry="17" fill={`url(#${pedTopId})`} stroke="#fde68a" strokeWidth="2" />
            <ellipse cx="210" cy="28" rx="176" ry="13" fill="rgba(251,191,36,0.18)" stroke="rgba(254,243,199,0.5)" strokeWidth="1" />
          </svg>
        </div>
      </div>
    </div>
  );
}
