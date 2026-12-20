"use client";

import React from "react";
import type { TelonVariant } from "./OfficialLogos";

/**
 * Moneda dorada 3D metálica con el isologo TravelApp grabado en relieve
 */
function GoldenTravelCoin({
  size = 86,
  className = "",
  floatVariant = "a",
  delay = "0s",
  blur = false,
}: {
  size?: number;
  className?: string;
  floatVariant?: "a" | "b";
  delay?: string;
  blur?: boolean;
}) {
  return (
    <div
      className={`pointer-events-none select-none ${
        floatVariant === "a" ? "telon-coin-float-a" : "telon-coin-float-b"
      } ${className}`}
      style={{
        width: size,
        height: size,
        animationDelay: delay,
        filter: blur
          ? "blur(1.2px) drop-shadow(0 10px 22px rgba(245,180,55,0.35))"
          : "drop-shadow(0 14px 28px rgba(245,180,55,0.42))",
      }}
      aria-hidden="true"
    >
      <div className="relative h-full w-full rounded-full overflow-hidden">
        <svg viewBox="0 0 120 120" className="h-full w-full" fill="none">
          <defs>
            <linearGradient id={`coinOuter-${size}`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF4B8" />
              <stop offset="28%" stopColor="#F5C34B" />
              <stop offset="68%" stopColor="#C88719" />
              <stop offset="100%" stopColor="#8C5808" />
            </linearGradient>
            <linearGradient id={`coinFace-${size}`} x1="20" y1="18" x2="100" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE996" />
              <stop offset="45%" stopColor="#E6A92E" />
              <stop offset="100%" stopColor="#A96B0F" />
            </linearGradient>
            <linearGradient id={`coinArrow-${size}`} x1="40" y1="28" x2="80" y2="92" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF8D2" />
              <stop offset="55%" stopColor="#F7C95B" />
              <stop offset="100%" stopColor="#B87612" />
            </linearGradient>
          </defs>
          {/* Outer metallic rim */}
          <circle cx="60" cy="60" r="56" fill={`url(#coinOuter-${size})`} />
          {/* Beveled inner groove */}
          <circle cx="60" cy="60" r="47" fill={`url(#coinFace-${size})`} stroke="#FFF3B0" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="60" cy="60" r="42" stroke="#8F5A0B" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Embossed TravelApp arrow */}
          <path
            d="M36 84L60 28L84 84L60 66.5L36 84Z"
            fill="#8D5608"
            fillOpacity="0.45"
            transform="translate(1.5, 2.2)"
          />
          <path
            d="M36 84L60 28L84 84L60 66.5L36 84Z"
            fill={`url(#coinArrow-${size})`}
            stroke="#FFF6C4"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
        {/* Specular shimmer sweep */}
        <div
          className="telon-coin-shimmer absolute -inset-y-4 w-8 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          style={{ animationDelay: delay }}
        />
      </div>
    </div>
  );
}

/**
 * Estrella 4 puntas dorada titilante
 */
function SparkleStar({
  size = 18,
  className = "",
  delay = "0s",
}: {
  size?: number;
  className?: string;
  delay?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`telon-twinkle pointer-events-none select-none ${className}`}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      <path
        d="M12 1.5L14.1 9.9L22.5 12L14.1 14.1L12 22.5L9.9 14.1L1.5 12L9.9 9.9L12 1.5Z"
        fill="#FFE394"
      />
    </svg>
  );
}

/**
 * 1. Fondo TravelApp — Mapa mundial + rutas orbitales + aviones animados volando
 */
function TravelAppWorldBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {/* Base deep corporate navy gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 65% at 50% 42%, #113B7B 0%, #092556 50%, #051638 100%)",
        }}
      />

      {/* Warm orange glow behind Travis bottom-right */}
      <div
        className="absolute -bottom-24 -right-16 h-[460px] w-[460px] rounded-full opacity-55 blur-[110px]"
        style={{ background: "radial-gradient(circle, #FF7A18 0%, #B44D0A 45%, transparent 72%)" }}
      />
      {/* Subtle cool blue glow top-left */}
      <div
        className="absolute -top-28 -left-24 h-[380px] w-[380px] rounded-full opacity-35 blur-[100px]"
        style={{ background: "radial-gradient(circle, #2563EB 0%, transparent 70%)" }}
      />

      {/* Stylized World Map + Animated Flight Routes & Airplanes */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          <linearGradient id="flightArcOrange" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF9436" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#FFB85C" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FF6B00" stopOpacity="0.3" />
          </linearGradient>
          <radialGradient id="nodeGlowGrad">
            <stop offset="0%" stopColor="#FFD280" stopOpacity="1" />
            <stop offset="50%" stopColor="#FF881B" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#FF881B" stopOpacity="0" />
          </radialGradient>
          <filter id="planeGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* World continents soft blueprint silhouette */}
        <g fill="#5B86C9" fillOpacity="0.14">
          {/* North America */}
          <path d="M135 165L205 142L295 148L375 182L432 225L410 278L355 318L318 355L295 395L262 390L235 348L185 305L152 248L125 205Z" />
          {/* Central America */}
          <path d="M295 395L335 412L368 448L352 465L318 438Z" />
          {/* South America */}
          <path d="M368 462L428 452L492 495L542 565L522 652L472 738L438 808L406 815L388 738L378 648L352 568L345 505Z" />
          {/* Greenland */}
          <path d="M472 95L565 78L618 118L582 175L505 168Z" />
          {/* Europe */}
          <path d="M715 158L795 128L895 135L948 182L918 242L845 268L775 282L718 258L702 205Z" />
          {/* Africa */}
          <path d="M708 322L805 302L905 322L968 388L992 458L952 548L902 648L848 702L805 688L778 588L735 498L682 425L685 362Z" />
          {/* Asia */}
          <path d="M945 148L1085 125L1255 145L1395 192L1442 268L1385 348L1295 395L1215 445L1142 428L1078 368L995 352L938 282L918 212Z" />
          {/* Southeast Asia / Islands */}
          <path d="M1225 468L1285 485L1335 518L1295 545L1235 512Z" />
          {/* Australia */}
          <path d="M1248 595L1362 578L1425 632L1412 715L1335 738L1255 702L1232 648Z" />
        </g>

        {/* Decorative subtle grid/meridian curves */}
        <g stroke="#6FA3EE" strokeOpacity="0.09" strokeWidth="1">
          <ellipse cx="800" cy="450" rx="680" ry="340" />
          <ellipse cx="800" cy="450" rx="460" ry="340" />
          <line x1="80" y1="450" x2="1520" y2="450" />
          <line x1="80" y1="290" x2="1520" y2="290" />
          <line x1="80" y1="610" x2="1520" y2="610" />
        </g>

        {/* Bottom-left orbital golden ribbon + network */}
        <g stroke="url(#flightArcOrange)" strokeWidth="1.5" opacity="0.72">
          <path d="M-40 520 C 120 620, 210 740, 265 940" />
          <path d="M-20 600 C 130 680, 225 795, 340 935" strokeOpacity="0.55" />
          <path d="M25 915 C 125 790, 215 730, 395 795" strokeOpacity="0.4" />
        </g>

        {/* Top-right orbital golden ribbon */}
        <g stroke="url(#flightArcOrange)" strokeWidth="1.5" opacity="0.68">
          <path d="M1220 -30 C 1330 140, 1465 210, 1650 250" />
          <path d="M1285 -20 C 1385 115, 1495 190, 1645 315" strokeOpacity="0.5" />
          <path d="M1380 42 C 1455 170, 1485 260, 1555 410" strokeOpacity="0.35" />
        </g>

        {/* --- Animated Flight Path 1: Tucumán -> Madrid/Europe --- */}
        <path
          id="flightPath1"
          d="M 432 668 Q 590 365 815 245"
          stroke="#FF9C3D"
          strokeOpacity="0.55"
          strokeWidth="2"
          className="telon-dash-flow"
        />

        {/* --- Animated Flight Path 2: South America -> Right Sky (Hero Plane like reference!) --- */}
        <path
          id="flightPath2"
          d="M 1185 520 Q 1215 415 1345 355"
          stroke="#FFA94D"
          strokeOpacity="0.72"
          strokeWidth="2.2"
          className="telon-dash-flow"
        />

        {/* --- Animated Flight Path 3: Americas Left Arc --- */}
        <path
          id="flightPath3"
          d="M 248 430 Q 315 390 385 452"
          stroke="#FF9C3D"
          strokeOpacity="0.52"
          strokeWidth="1.8"
          className="telon-dash-flow-slow"
        />

        {/* --- Animated Flight Path 4: Europe -> Asia --- */}
        <path
          id="flightPath4"
          d="M 815 245 Q 1085 135 1335 288"
          stroke="#FFAE52"
          strokeOpacity="0.42"
          strokeWidth="1.8"
          className="telon-dash-flow-slow"
        />

        {/* --- Animated Flight Path 5: Tucumán -> Miami/North America --- */}
        <path
          id="flightPath5"
          d="M 432 668 Q 275 510 292 328"
          stroke="#FFB866"
          strokeOpacity="0.48"
          strokeWidth="1.8"
          className="telon-dash-flow"
        />

        {/* Pulsing destination beacons */}
        {[
          { cx: 432, cy: 668, delay: "0s" },
          { cx: 248, cy: 430, delay: "0.7s" },
          { cx: 385, cy: 452, delay: "1.2s" },
          { cx: 292, cy: 328, delay: "0.4s" },
          { cx: 815, cy: 245, delay: "1.5s" },
          { cx: 1185, cy: 520, delay: "0.9s" },
          { cx: 1335, cy: 288, delay: "1.8s" },
          { cx: 175, cy: 765, delay: "0.3s" },
          { cx: 1355, cy: 138, delay: "1.1s" },
        ].map((pt, idx) => (
          <g key={idx}>
            <circle
              cx={pt.cx}
              cy={pt.cy}
              r="11"
              fill="url(#nodeGlowGrad)"
              className="telon-beacon-ring"
              style={{ animationDelay: pt.delay }}
            />
            <circle cx={pt.cx} cy={pt.cy} r="4.2" fill="#FFB347" />
            <circle cx={pt.cx} cy={pt.cy} r="2" fill="#FFF4D6" />
          </g>
        ))}

        {/* Flying Airplane 1 (Tucumán -> Europe) */}
        <g filter="url(#planeGlow)">
          <path
            d="M 10 0 L -6 -6.5 L -3.2 -1.2 L -10 -1.2 L -12 -3.8 L -13.5 -3.8 L -12.4 0 L -13.5 3.8 L -12 3.8 L -10 1.2 L -3.2 1.2 L -6 6.5 Z"
            fill="#FFB04A"
          >
            <animateMotion dur="13s" repeatCount="indefinite" rotate="auto">
              <mpath href="#flightPath1" />
            </animateMotion>
          </path>
        </g>

        {/* Flying Airplane 2 (Hero right soaring plane like telon_travelapp) */}
        <g filter="url(#planeGlow)">
          <path
            d="M 13 0 L -8 -8.5 L -4.2 -1.6 L -13 -1.6 L -15.5 -5 L -17.5 -5 L -16 0 L -17.5 5 L -15.5 5 L -13 1.6 L -4.2 1.6 L -8 8.5 Z"
            fill="#FFA73B"
          >
            <animateMotion dur="8.5s" repeatCount="indefinite" rotate="auto">
              <mpath href="#flightPath2" />
            </animateMotion>
          </path>
        </g>

        {/* Flying Airplane 3 (Europe -> Asia) */}
        <g filter="url(#planeGlow)" opacity="0.88">
          <path
            d="M 9.5 0 L -5.8 -6 L -3 -1.1 L -9.5 -1.1 L -11.4 -3.6 L -12.8 -3.6 L -11.8 0 L -12.8 3.6 L -11.4 3.6 L -9.5 1.1 L -3 1.1 L -5.8 6 Z"
            fill="#FFC16E"
          >
            <animateMotion dur="16s" begin="-4s" repeatCount="indefinite" rotate="auto">
              <mpath href="#flightPath4" />
            </animateMotion>
          </path>
        </g>

        {/* Flying Airplane 4 (Tucumán -> North America) */}
        <g filter="url(#planeGlow)" opacity="0.85">
          <path
            d="M 9.5 0 L -5.8 -6 L -3 -1.1 L -9.5 -1.1 L -11.4 -3.6 L -12.8 -3.6 L -11.8 0 L -12.8 3.6 L -11.4 3.6 L -9.5 1.1 L -3 1.1 L -5.8 6 Z"
            fill="#FF9838"
          >
            <animateMotion dur="11.5s" begin="-2.5s" repeatCount="indefinite" rotate="auto">
              <mpath href="#flightPath5" />
            </animateMotion>
          </path>
        </g>
      </svg>
    </div>
  );
}

/**
 * 2. Fondo Experience — Dos escenas panorámicas en Loop de Dron (NOA Montañas & NEA Cataratas)
 *    + mapa animado de Argentina (NOA ↔ NEA) con aviones y fusión azul corporativo.
 */
function ExperienceDroneBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none bg-[#061E49]" aria-hidden="true">
      {/* LEFT HALF: Montañas del Norte (NOA) — Video Loop Dron */}
      <div
        className="absolute inset-y-0 left-0 w-full md:w-[56%] overflow-hidden"
        style={{
          maskImage: "linear-gradient(to right, black 55%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to right, black 55%, transparent 100%)",
        }}
      >
        <img
          src="/assets/telon/noa-drone.jpg"
          alt=""
          className="telon-drone-noa h-full w-full object-cover object-center"
        />
        {/* Golden sunbeam atmosphere */}
        <div
          className="telon-sunbeam absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 45% at 24% 35%, rgba(255,190,110,0.28) 0%, transparent 70%)",
          }}
        />
      </div>

      {/* RIGHT HALF: Cataratas del Iguazú (NEA) — Video Loop Dron */}
      <div
        className="absolute inset-y-0 right-0 hidden md:block md:w-[56%] overflow-hidden"
        style={{
          maskImage: "linear-gradient(to left, black 55%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to left, black 55%, transparent 100%)",
        }}
      >
        <img
          src="/assets/telon/nea-drone.jpg"
          alt=""
          className="telon-drone-nea h-full w-full object-cover object-center"
        />
        {/* Rising mist over Iguazú falls */}
        <div
          className="telon-mist-rise absolute inset-x-0 bottom-0 h-[55%]"
          style={{
            background:
              "radial-gradient(ellipse 65% 50% at 62% 72%, rgba(220,245,255,0.34) 0%, transparent 72%)",
          }}
        />
      </div>

      {/* Mobile bottom NEA preview blend so mobile users also see both NOA & NEA drone loops */}
      <div
        className="absolute inset-x-0 bottom-0 h-[48%] md:hidden overflow-hidden opacity-85"
        style={{
          maskImage: "linear-gradient(to top, black 55%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to top, black 55%, transparent 100%)",
        }}
      >
        <img
          src="/assets/telon/nea-drone.jpg"
          alt=""
          className="telon-drone-nea h-full w-full object-cover object-center"
        />
      </div>

      {/* Top navy sky gradient + central readability vignette (keeps NOA & NEA edges vibrant!) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(5,26,68,0.92) 0%, rgba(7,31,78,0.52) 24%, rgba(6,24,62,0.18) 54%, rgba(4,18,46,0.56) 100%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 46% 58% at 50% 52%, rgba(6,26,68,0.84) 0%, rgba(6,26,68,0.42) 55%, rgba(6,26,68,0.04) 100%)",
        }}
      />

      {/* Top-left coral swoosh & bottom-right warm orange swoosh (exact match to telon_experience) */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          <linearGradient id="expCoralArc" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF3B30" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#FF5733" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FF5733" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="expBottomArc" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF5A19" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FF3B30" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <path
          d="M-30 220 C 190 285, 450 235, 760 88 C 520 198, 220 235, -30 190 Z"
          fill="url(#expCoralArc)"
        />
        <path
          d="M1260 900 C 1380 805, 1480 735, 1620 690 L 1620 900 Z"
          fill="url(#expBottomArc)"
          opacity="0.72"
        />
      </svg>

      {/* Stylized Northern Argentina Map (NOA ↔ NEA animated air routes) */}
      <svg
        viewBox="0 0 420 260"
        className="absolute left-1/2 top-[11%] -translate-x-1/2 w-[260px] sm:w-[320px] opacity-85"
        fill="none"
      >
        <defs>
          <filter id="expPlaneGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Silhouette of Northern Argentina (NOA + NEA) */}
        <path
          d="M150 26 L192 22 L212 42 L248 48 L286 78 L314 102 L346 112 L342 138 L318 164 L274 198 L244 242 L182 246 L142 208 L122 152 L132 82 Z"
          fill="#FF5A36"
          fillOpacity="0.14"
          stroke="#FF6B4A"
          strokeOpacity="0.58"
          strokeWidth="1.5"
        />
        {/* Subtle provincial dividers */}
        <path
          d="M168 42 L185 118 L248 124 M185 118 L156 186 M248 124 L298 118 M248 124 L232 214"
          stroke="#FF8566"
          strokeOpacity="0.28"
          strokeWidth="1"
        />

        {/* Animated route 1: Tucumán/NOA -> Iguazú/NEA */}
        <path
          id="argRoute1"
          d="M174 134 Q245 86 322 126"
          stroke="#FFA149"
          strokeWidth="2.2"
          className="telon-dash-flow"
        />
        {/* Animated route 2: Salta -> Posadas/NEA */}
        <path
          id="argRoute2"
          d="M180 78 Q258 64 322 126"
          stroke="#FF784E"
          strokeOpacity="0.7"
          strokeWidth="1.6"
          className="telon-dash-flow-slow"
        />

        {/* NOA Hub Node (Tucumán / Salta) */}
        <circle cx="174" cy="134" r="10" fill="#FF7A18" fillOpacity="0.35" className="telon-beacon-ring" />
        <circle cx="174" cy="134" r="4.5" fill="#FF9F3F" />
        <circle cx="174" cy="134" r="2" fill="#FFF3D6" />

        {/* NEA Hub Node (Posadas / Iguazú) */}
        <circle cx="322" cy="126" r="10" fill="#FF7A18" fillOpacity="0.35" className="telon-beacon-ring" style={{ animationDelay: "1.1s" }} />
        <circle cx="322" cy="126" r="4.5" fill="#FF9F3F" />
        <circle cx="322" cy="126" r="2" fill="#FFF3D6" />

        {/* Animated Airplane NOA -> NEA */}
        <g filter="url(#expPlaneGlow)">
          <path
            d="M 8 0 L -5 -5 L -2.6 -1 L -8 -1 L -9.5 -3 L -10.8 -3 L -9.8 0 L -10.8 3 L -9.5 3 L -8 1 L -2.6 1 L -5 5 Z"
            fill="#FFB65C"
          >
            <animateMotion dur="5.5s" repeatCount="indefinite" rotate="auto">
              <mpath href="#argRoute1" />
            </animateMotion>
          </path>
        </g>

        {/* Animated Airplane Salta -> NEA */}
        <g filter="url(#expPlaneGlow)" opacity="0.85">
          <path
            d="M 6.5 0 L -4 -4 L -2 -0.8 L -6.5 -0.8 L -7.6 -2.4 L -8.8 -2.4 L -8 0 L -8.8 2.4 L -7.6 2.4 L -6.5 0.8 L -2 0.8 L -4 4 Z"
            fill="#FFD08A"
          >
            <animateMotion dur="7s" begin="-2.2s" repeatCount="indefinite" rotate="auto">
              <mpath href="#argRoute2" />
            </animateMotion>
          </path>
        </g>
      </svg>
    </div>
  );
}

/**
 * 3. Fondo Rewards — Constelación dorada + Monedas 3D TravelApp flotantes + estrellas brillantes
 */
function RewardsMagicBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {/* Deep navy radial */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 68% at 50% 42%, #0E336E 0%, #072152 52%, #031234 100%)",
        }}
      />

      {/* Warm golden aura behind Travis right */}
      <div
        className="absolute -bottom-20 right-[-60px] h-[480px] w-[480px] rounded-full opacity-55 blur-[110px]"
        style={{ background: "radial-gradient(circle, #F5B942 0%, #B37414 48%, transparent 74%)" }}
      />
      {/* Subtle gold glow bottom-left */}
      <div
        className="absolute -bottom-24 -left-24 h-[340px] w-[340px] rounded-full opacity-35 blur-[95px]"
        style={{ background: "radial-gradient(circle, #E5A93B 0%, transparent 70%)" }}
      />

      {/* Golden geometric constellation mesh */}
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none">
        {/* Bottom-left golden network */}
        <g stroke="#F0BD59" strokeOpacity="0.28" strokeWidth="1.2">
          <line x1="25" y1="680" x2="145" y2="790" />
          <line x1="145" y1="790" x2="295" y2="755" />
          <line x1="145" y1="790" x2="310" y2="625" />
          <line x1="145" y1="790" x2="88" y2="910" />
          <line x1="145" y1="790" x2="430" y2="875" />
          <line x1="295" y1="755" x2="465" y2="900" />
          <line x1="310" y1="625" x2="295" y2="755" />
        </g>
        {/* Traveling golden signal pulse bottom-left */}
        <path
          d="M25 680 L145 790 L295 755 L465 900"
          stroke="#FFE399"
          strokeWidth="2"
          className="telon-signal-line"
        />

        {/* Top-right golden network */}
        <g stroke="#F0BD59" strokeOpacity="0.28" strokeWidth="1.2">
          <line x1="1265" y1="-10" x2="1365" y2="115" />
          <line x1="1365" y1="115" x2="1520" y2="82" />
          <line x1="1365" y1="115" x2="1475" y2="235" />
          <line x1="1475" y1="235" x2="1610" y2="175" />
          <line x1="1475" y1="235" x2="1540" y2="368" />
          <line x1="1540" y1="368" x2="1620" y2="480" />
          <line x1="1520" y1="82" x2="1610" y2="175" />
        </g>
        <path
          d="M1265 -10 L1365 115 L1475 235 L1540 368 L1620 480"
          stroke="#FFE399"
          strokeWidth="2"
          className="telon-signal-line"
          style={{ animationDelay: "-2.4s" }}
        />

        {/* Glowing gold constellation vertices */}
        {[
          [145, 790], [295, 755], [310, 625], [1365, 115], [1475, 235], [1520, 82], [1540, 368],
        ].map(([cx, cy], i) => (
          <g key={i} className="telon-node-glow" style={{ animationDelay: `${i * 0.45}s` }}>
            <circle cx={cx} cy={cy} r="7" fill="#FFD97D" fillOpacity="0.32" />
            <circle cx={cx} cy={cy} r="3" fill="#FFF1BD" />
          </g>
        ))}
      </svg>

      {/* Floating 3D Metallic Gold TravelApp Coins (exact placements from telon_rewards) */}
      <GoldenTravelCoin
        size={92}
        className="hidden sm:block absolute left-[2.5%] top-[61%]"
        floatVariant="a"
        delay="0s"
      />
      <GoldenTravelCoin
        size={78}
        className="hidden md:block absolute left-[15%] bottom-[12%]"
        floatVariant="b"
        delay="-1.8s"
      />
      <GoldenTravelCoin
        size={46}
        className="hidden lg:block absolute left-[13%] top-[68%]"
        floatVariant="a"
        delay="-3.2s"
        blur
      />
      <GoldenTravelCoin
        size={72}
        className="hidden sm:block absolute right-[3.5%] top-[20%]"
        floatVariant="b"
        delay="-1.2s"
      />
      <GoldenTravelCoin
        size={44}
        className="hidden xl:block absolute right-[20%] top-[16%]"
        floatVariant="a"
        delay="-2.6s"
        blur
      />

      {/* Twinkling golden sparkle stars */}
      <SparkleStar size={20} className="absolute right-[22%] top-[48%] hidden md:block" delay="0.2s" />
      <SparkleStar size={14} className="absolute right-[26%] top-[61%] hidden md:block" delay="1.4s" />
      <SparkleStar size={18} className="absolute right-[5%] top-[53%] hidden lg:block" delay="0.8s" />
      <SparkleStar size={13} className="absolute left-[22%] top-[27%] hidden md:block" delay="1.9s" />
      <SparkleStar size={15} className="absolute left-[8%] top-[44%] hidden md:block" delay="0.5s" />
    </div>
  );
}

/**
 * 4. Fondo Afiliados — Red dorada de embajadores y partners interconectados con pulsos en tiempo real
 */
function AfiliadosNetworkBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none" aria-hidden="true">
      {/* Deep royal navy gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 68% at 48% 42%, #0E316A 0%, #06204E 54%, #031230 100%)",
        }}
      />

      {/* Warm golden spotlight behind Travis right (exact match to telon_afiliados) */}
      <div
        className="absolute -bottom-16 -right-12 h-[540px] w-[540px] rounded-full opacity-58 blur-[115px]"
        style={{ background: "radial-gradient(circle, #EBB03E 0%, #9E6812 46%, transparent 74%)" }}
      />
      {/* Subtle amber glow bottom-left */}
      <div
        className="absolute -bottom-24 -left-24 h-[360px] w-[360px] rounded-full opacity-30 blur-[100px]"
        style={{ background: "radial-gradient(circle, #D99B2E 0%, transparent 70%)" }}
      />

      {/* Rich Golden Affiliate Mesh Graph (bottom-left & top-right like telon_afiliados) */}
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none">
        {/* Bottom-left dense affiliate constellation */}
        <g stroke="#E9B44C" strokeOpacity="0.34" strokeWidth="1.25">
          <line x1="-15" y1="450" x2="78" y2="572" />
          <line x1="78" y1="572" x2="148" y2="478" />
          <line x1="78" y1="572" x2="215" y2="624" />
          <line x1="78" y1="572" x2="96" y2="735" />
          <line x1="78" y1="572" x2="-10" y2="682" />
          <line x1="148" y1="478" x2="256" y2="582" />
          <line x1="215" y1="624" x2="256" y2="582" />
          <line x1="215" y1="624" x2="328" y2="718" />
          <line x1="215" y1="624" x2="142" y2="784" />
          <line x1="96" y1="735" x2="142" y2="784" />
          <line x1="96" y1="735" x2="22" y2="852" />
          <line x1="142" y1="784" x2="328" y2="718" />
          <line x1="142" y1="784" x2="255" y2="876" />
          <line x1="142" y1="784" x2="92" y2="915" />
          <line x1="328" y1="718" x2="435" y2="848" />
          <line x1="255" y1="876" x2="435" y2="848" />
          <line x1="256" y1="582" x2="365" y2="642" />
          <line x1="365" y1="642" x2="328" y2="718" />
        </g>

        {/* Animated commission/referral pulses bottom-left */}
        <path
          d="M -15 450 L 78 572 L 215 624 L 328 718 L 435 848"
          stroke="#FFE49E"
          strokeWidth="2.1"
          className="telon-signal-line"
        />
        <path
          d="M 22 852 L 142 784 L 215 624 L 256 582 L 365 642"
          stroke="#FFD26E"
          strokeWidth="1.8"
          className="telon-signal-line"
          style={{ animationDelay: "-2.8s" }}
        />

        {/* Top-right dense affiliate constellation */}
        <g stroke="#E9B44C" strokeOpacity="0.34" strokeWidth="1.25">
          <line x1="1175" y1="-20" x2="1285" y2="84" />
          <line x1="1285" y1="84" x2="1415" y2="52" />
          <line x1="1285" y1="84" x2="1378" y2="195" />
          <line x1="1285" y1="84" x2="1195" y2="165" />
          <line x1="1415" y1="52" x2="1565" y2="-10" />
          <line x1="1415" y1="52" x2="1498" y2="215" />
          <line x1="1378" y1="195" x2="1498" y2="215" />
          <line x1="1378" y1="195" x2="1445" y2="338" />
          <line x1="1498" y1="215" x2="1620" y2="165" />
          <line x1="1498" y1="215" x2="1588" y2="325" />
          <line x1="1445" y1="338" x2="1588" y2="325" />
          <line x1="1445" y1="338" x2="1520" y2="455" />
          <line x1="1588" y1="325" x2="1625" y2="448" />
        </g>

        {/* Animated pulses top-right */}
        <path
          d="M 1175 -20 L 1285 84 L 1378 195 L 1498 215 L 1588 325"
          stroke="#FFE49E"
          strokeWidth="2.1"
          className="telon-signal-line"
          style={{ animationDelay: "-1.5s" }}
        />

        {/* Affiliate Hub Nodes */}
        {[
          { x: 78, y: 572, r: 5 },
          { x: 148, y: 478, r: 3.5 },
          { x: 215, y: 624, r: 4.5 },
          { x: 96, y: 735, r: 3.8 },
          { x: 142, y: 784, r: 6 },
          { x: 328, y: 718, r: 4.5 },
          { x: 256, y: 582, r: 3.5 },
          { x: 255, y: 876, r: 4 },
          { x: 435, y: 848, r: 3.5 },
          { x: 1285, y: 84, r: 5.5 },
          { x: 1415, y: 52, r: 4.2 },
          { x: 1378, y: 195, r: 4.8 },
          { x: 1498, y: 215, r: 6.2 },
          { x: 1445, y: 338, r: 4 },
          { x: 1588, y: 325, r: 4.5 },
        ].map((node, i) => (
          <g key={i} className="telon-node-glow" style={{ animationDelay: `${(i * 0.35) % 3.5}s` }}>
            <circle cx={node.x} cy={node.y} r={node.r * 2.5} fill="#F5C04F" fillOpacity="0.26" />
            <circle cx={node.x} cy={node.y} r={node.r} fill="#FFE28F" />
          </g>
        ))}
      </svg>

      {/* Subtle golden sparkles */}
      <SparkleStar size={16} className="absolute right-[24%] top-[28%] hidden md:block" delay="0.4s" />
      <SparkleStar size={14} className="absolute left-[18%] top-[36%] hidden md:block" delay="1.6s" />
    </div>
  );
}

export function TelonBackground({ variant }: { variant: TelonVariant }) {
  switch (variant) {
    case "travelapp":
      return <TravelAppWorldBackground />;
    case "experience":
      return <ExperienceDroneBackground />;
    case "rewards":
      return <RewardsMagicBackground />;
    case "afiliados":
      return <AfiliadosNetworkBackground />;
  }
}
