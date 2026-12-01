import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export const SuperheroCharacterBackground: React.FC = () => {
  const { heroTheme, theme } = useTheme();

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none transition-all duration-700 ease-in-out"
    >
      {/* Dynamic ambient radial lighting aura */}
      <div className="absolute -top-32 -right-32 w-[550px] h-[550px] rounded-full blur-[140px] opacity-40 dark:opacity-60 transition-all duration-700" />

      {/* Hero Character Vector Illustration */}
      <div className="absolute top-12 right-2 sm:right-8 md:right-16 lg:right-24 xl:right-32 w-[340px] sm:w-[480px] lg:w-[620px] xl:w-[720px] h-[340px] sm:h-[480px] lg:h-[620px] xl:h-[720px] opacity-25 dark:opacity-35 transition-all duration-700 animate-hero-float">
        {heroTheme === 'doom' && <DoctorDoomCharacter theme={theme} />}
        {heroTheme === 'spiderman' && <SpiderManCharacter theme={theme} />}
        {heroTheme === 'ironman' && <IronManCharacter theme={theme} />}
        {heroTheme === 'hulk' && <HulkCharacter theme={theme} />}
        {heroTheme === 'thor' && <ThorCharacter theme={theme} />}
        {heroTheme === 'default' && <ClassicPilotCharacter theme={theme} />}
      </div>
    </div>
  );
};

/* =========================================================================
   1. DOCTOR DOOM CHARACTER ARTWORK
   Latverian Hooded Cowl, Riveted Titanium Mask, Glowing Emerald Eyes
   ========================================================================= */
const DoctorDoomCharacter: React.FC<{ theme: string }> = ({ theme }) => {
  const isDark = theme === 'dark';
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(22,163,74,0.45)]">
      <defs>
        <linearGradient id="doomHoodGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#15803d" stopOpacity={isDark ? "0.9" : "0.75"} />
          <stop offset="50%" stopColor="#166534" stopOpacity={isDark ? "0.95" : "0.85"} />
          <stop offset="100%" stopColor="#052e16" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="doomSteelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="40%" stopColor="#64748b" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="doomGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
        <filter id="doomGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="8" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Latverian Rune Ring / Mystic Portal */}
      <circle cx="250" cy="250" r="220" stroke="url(#doomGoldGrad)" strokeWidth="2.5" strokeDasharray="14 10" opacity="0.45" />
      <circle cx="250" cy="250" r="190" stroke="#16a34a" strokeWidth="1.5" opacity="0.3" />

      {/* Outer Hood Fold Left & Right */}
      <path d="M70 480 C110 320 150 160 210 90 C230 65 270 65 290 90 C350 160 390 320 430 480 C360 495 140 495 70 480 Z" fill="url(#doomHoodGrad)" />

      {/* Hood Peak & Deep Shadow */}
      <path d="M250 50 L275 85 L225 85 Z" fill="#14532d" />
      <path d="M140 220 C140 140 190 95 250 95 C310 95 360 140 360 220 C360 350 310 400 250 400 C190 400 140 350 140 220 Z" fill="#030805" opacity="0.85" />

      {/* Titanium Face Mask */}
      <path d="M165 210 C165 170 200 145 250 145 C300 145 335 170 335 210 C335 285 305 375 250 375 C195 375 165 285 165 210 Z" fill="url(#doomSteelGrad)" stroke="#cbd5e1" strokeWidth="3" />

      {/* Rivets around Face Plate */}
      <circle cx="185" cy="175" r="3.5" fill="#f8fafc" />
      <circle cx="315" cy="175" r="3.5" fill="#f8fafc" />
      <circle cx="178" cy="245" r="3.5" fill="#f8fafc" />
      <circle cx="322" cy="245" r="3.5" fill="#f8fafc" />
      <circle cx="195" cy="320" r="3.5" fill="#f8fafc" />
      <circle cx="305" cy="320" r="3.5" fill="#f8fafc" />
      <circle cx="250" cy="365" r="4" fill="url(#doomGoldGrad)" />

      {/* Angular Brow */}
      <path d="M185 195 L245 210 L255 210 L315 195 L305 185 L250 198 L195 185 Z" fill="#1e293b" />

      {/* Glowing Emerald Eye Slits */}
      <polygon points="190,215 235,225 230,238 195,230" fill="#22c55e" filter="url(#doomGlow)" />
      <polygon points="310,215 265,225 270,238 305,230" fill="#22c55e" filter="url(#doomGlow)" />
      <polygon points="195,220 230,227 227,233 200,228" fill="#ecfdf5" />
      <polygon points="305,220 270,227 273,233 300,228" fill="#ecfdf5" />

      {/* Triangular Nose Ridge */}
      <polygon points="250,225 240,270 260,270" fill="#334155" stroke="#475569" strokeWidth="1.5" />

      {/* Rectangular Mouth Grille / Grate */}
      <rect x="210" y="295" width="80" height="42" rx="4" fill="#0f172a" stroke="#475569" strokeWidth="2.5" />
      <line x1="225" y1="295" x2="225" y2="337" stroke="#94a3b8" strokeWidth="3" />
      <line x1="240" y1="295" x2="240" y2="337" stroke="#94a3b8" strokeWidth="3" />
      <line x1="250" y1="295" x2="250" y2="337" stroke="#94a3b8" strokeWidth="3" />
      <line x1="260" y1="295" x2="260" y2="337" stroke="#94a3b8" strokeWidth="3" />
      <line x1="275" y1="295" x2="275" y2="337" stroke="#94a3b8" strokeWidth="3" />

      {/* Royal Latverian Cape Clasps (Gold Medallions) */}
      <circle cx="140" cy="450" r="28" fill="url(#doomGoldGrad)" stroke="#451a03" strokeWidth="3" />
      <circle cx="140" cy="450" r="18" fill="#ca8a04" />
      <circle cx="360" cy="450" r="28" fill="url(#doomGoldGrad)" stroke="#451a03" strokeWidth="3" />
      <circle cx="360" cy="450" r="18" fill="#ca8a04" />
      <line x1="168" y1="450" x2="332" y2="450" stroke="url(#doomGoldGrad)" strokeWidth="8" strokeDasharray="10 6" />

      {/* Banner / Name Crest */}
      <text x="250" y="475" textAnchor="middle" fill="#22c55e" fontSize="16" fontWeight="bold" letterSpacing="4">
        VICTOR VON DOOM
      </text>
    </svg>
  );
};

/* =========================================================================
   2. SPIDER-MAN CHARACTER ARTWORK
   Webbed Mask, Large Angled White Lenses, Spider Insignia & Web Lines
   ========================================================================= */
const SpiderManCharacter: React.FC<{ theme: string }> = ({ theme }) => {
  const isDark = theme === 'dark';
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(239,68,68,0.45)]">
      <defs>
        <linearGradient id="spideyMaskGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f87171" stopOpacity={isDark ? "0.95" : "0.8"} />
          <stop offset="50%" stopColor="#dc2626" stopOpacity={isDark ? "0.95" : "0.85"} />
          <stop offset="100%" stopColor="#991b1b" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="spideyEyeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <filter id="spideyGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Background Web Radial Grid */}
      <g stroke="#3b82f6" strokeWidth="1.2" opacity="0.35">
        <path d="M50 50 L450 450 M450 50 L50 450 M250 20 L250 480 M20 250 L480 250" />
        <ellipse cx="250" cy="250" rx="210" ry="190" fill="none" strokeDasharray="10 8" />
        <ellipse cx="250" cy="250" rx="150" ry="135" fill="none" strokeDasharray="8 6" />
        <ellipse cx="250" cy="250" rx="90" ry="80" fill="none" />
      </g>

      {/* Head Silhouette */}
      <path
        d="M250 75 C160 75 130 160 130 255 C130 355 190 425 250 425 C310 425 370 355 370 255 C370 160 340 75 250 75 Z"
        fill="url(#spideyMaskGrad)"
        stroke="#7f1d1d"
        strokeWidth="4"
      />

      {/* Web Lines on Mask */}
      {/* Radiating Lines from Center Nose */}
      <g stroke="#000000" strokeWidth="2.5" opacity="0.75">
        <line x1="250" y1="240" x2="250" y2="78" />
        <line x1="250" y1="240" x2="200" y2="85" />
        <line x1="250" y1="240" x2="300" y2="85" />
        <line x1="250" y1="240" x2="160" y2="120" />
        <line x1="250" y1="240" x2="340" y2="120" />
        <line x1="250" y1="240" x2="135" y2="185" />
        <line x1="250" y1="240" x2="365" y2="185" />
        <line x1="250" y1="240" x2="135" y2="280" />
        <line x1="250" y1="240" x2="365" y2="280" />
        <line x1="250" y1="240" x2="160" y2="360" />
        <line x1="250" y1="240" x2="340" y2="360" />
        <line x1="250" y1="240" x2="205" y2="410" />
        <line x1="250" y1="240" x2="295" y2="410" />
        <line x1="250" y1="240" x2="250" y2="425" />

        {/* Concentric Web Arcs */}
        <path d="M190 140 Q250 170 310 140" fill="none" />
        <path d="M165 190 Q250 225 335 190" fill="none" />
        <path d="M150 250 Q250 280 350 250" fill="none" />
        <path d="M170 315 Q250 345 330 315" fill="none" />
        <path d="M200 375 Q250 395 300 375" fill="none" />
      </g>

      {/* Left Eye: Iconic Angular Spider Lens */}
      <path
        d="M160 215 C175 195 210 188 235 200 C240 230 225 285 170 295 C150 270 150 235 160 215 Z"
        fill="#090d16"
        stroke="#020617"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <path
        d="M166 218 C178 202 208 196 230 206 C234 230 220 275 176 285 C158 263 158 235 166 218 Z"
        fill="url(#spideyEyeGrad)"
      />

      {/* Right Eye: Iconic Angular Spider Lens */}
      <path
        d="M340 215 C325 195 290 188 265 200 C260 230 275 285 330 295 C350 270 350 235 340 215 Z"
        fill="#090d16"
        stroke="#020617"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <path
        d="M334 218 C322 202 292 196 270 206 C266 230 280 275 324 285 C342 263 342 235 334 218 Z"
        fill="url(#spideyEyeGrad)"
      />

      {/* Chest Spider Emblem (Bottom Center) */}
      <g transform="translate(225, 435) scale(0.65)" fill="#0f172a" stroke="#ef4444" strokeWidth="1.5">
        <ellipse cx="38" cy="40" rx="10" ry="14" />
        <circle cx="38" cy="22" r="7" />
        {/* Upper Legs */}
        <path d="M38 30 Q15 15 5 -10 M38 35 Q10 28 0 15 M38 30 Q61 15 71 -10 M38 35 Q66 28 76 15" strokeWidth="3" stroke="#0f172a" fill="none" />
        {/* Lower Legs */}
        <path d="M38 45 Q15 55 5 75 M38 48 Q20 65 15 85 M38 45 Q61 55 71 75 M38 48 Q56 65 61 85" strokeWidth="3" stroke="#0f172a" fill="none" />
      </g>

      <text x="250" y="495" textAnchor="middle" fill="#ef4444" fontSize="15" fontWeight="extrabold" letterSpacing="4">
        PETER PARKER • QUEENS
      </text>
    </svg>
  );
};

/* =========================================================================
   3. IRON MAN CHARACTER ARTWORK
   MK-85 Helmet, Glowing Blue/White Eyes, Arc Reactor & HUD Target Graphics
   ========================================================================= */
const IronManCharacter: React.FC<{ theme: string }> = ({ theme }) => {
  const isDark = theme === 'dark';
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(245,158,11,0.45)]">
      <defs>
        <linearGradient id="ironRed" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f43f5e" stopOpacity={isDark ? "0.95" : "0.8"} />
          <stop offset="45%" stopColor="#be123c" stopOpacity={isDark ? "0.95" : "0.85"} />
          <stop offset="100%" stopColor="#4c0519" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="ironGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="arcGlow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="50%" stopColor="#06b6d4" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <filter id="arcFilter" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="8" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Stark Tech HUD Reticle Circles */}
      <circle cx="250" cy="240" r="210" stroke="url(#arcGlow)" strokeWidth="1.5" strokeDasharray="18 12" opacity="0.4" />
      <circle cx="250" cy="240" r="180" stroke="url(#ironGold)" strokeWidth="1.5" strokeDasharray="30 4 10 4" opacity="0.35" />
      <line x1="250" y1="20" x2="250" y2="70" stroke="#06b6d4" strokeWidth="2" opacity="0.5" />
      <line x1="250" y1="410" x2="250" y2="460" stroke="#06b6d4" strokeWidth="2" opacity="0.5" />
      <line x1="30" y1="240" x2="80" y2="240" stroke="#06b6d4" strokeWidth="2" opacity="0.5" />
      <line x1="420" y1="240" x2="470" y2="240" stroke="#06b6d4" strokeWidth="2" opacity="0.5" />

      {/* Red Outer Helmet Shell */}
      <path
        d="M250 60 C170 60 140 120 140 220 C140 330 180 395 250 395 C320 395 360 330 360 220 C360 120 330 60 250 60 Z"
        fill="url(#ironRed)"
        stroke="#881337"
        strokeWidth="4"
      />

      {/* Jawline & Chin Structure */}
      <polygon points="210,360 290,360 280,395 220,395" fill="url(#ironGold)" stroke="#78350f" strokeWidth="2" />

      {/* Iconic Gold Faceplate */}
      <path
        d="M250 115 L200 145 L180 230 L205 325 L235 345 L265 345 L295 325 L320 230 L300 145 Z"
        fill="url(#ironGold)"
        stroke="#78350f"
        strokeWidth="3.5"
      />

      {/* Center Brow Plate */}
      <polygon points="230,128 270,128 260,175 240,175" fill="#e11d48" />

      {/* Left Eye: Luminous Arc Slit */}
      <polygon points="195,225 235,235 230,246 195,236" fill="#e0f2fe" filter="url(#arcFilter)" />
      <polygon points="197,227 233,235 229,243 197,235" fill="#ffffff" />
      <polygon points="190,222 238,233 241,248 190,238" stroke="#0f172a" strokeWidth="3" fill="none" />

      {/* Right Eye: Luminous Arc Slit */}
      <polygon points="305,225 265,235 270,246 305,236" fill="#e0f2fe" filter="url(#arcFilter)" />
      <polygon points="303,227 267,235 271,243 303,235" fill="#ffffff" />
      <polygon points="310,222 262,233 259,248 310,238" stroke="#0f172a" strokeWidth="3" fill="none" />

      {/* Cheekbone & Aerodynamic Flanges */}
      <line x1="200" y1="260" x2="235" y2="300" stroke="#92400e" strokeWidth="2.5" />
      <line x1="300" y1="260" x2="265" y2="300" stroke="#92400e" strokeWidth="2.5" />

      {/* Arc Reactor Heart (Bottom) */}
      <g transform="translate(250, 435) scale(0.65)" filter="url(#arcFilter)">
        <circle cx="0" cy="0" r="30" fill="#082f49" stroke="url(#arcGlow)" strokeWidth="4" />
        <polygon points="0,-20 18,12 -18,12" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="2" />
        <circle cx="0" cy="0" r="8" fill="#ffffff" />
      </g>

      <text x="250" y="490" textAnchor="middle" fill="#f59e0b" fontSize="15" fontWeight="extrabold" letterSpacing="4">
        TONY STARK • MARK LXXXV
      </text>
    </svg>
  );
};

/* =========================================================================
   4. THE INCREDIBLE HULK CHARACTER ARTWORK
   Gamma Goliath, Roaring Jaw, Massive Muscle Contours & Cracking Gamma Ground
   ========================================================================= */
const HulkCharacter: React.FC<{ theme: string }> = ({ theme }) => {
  const isDark = theme === 'dark';
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(34,197,94,0.45)]">
      <defs>
        <linearGradient id="hulkSkinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4ade80" stopOpacity={isDark ? "0.95" : "0.8"} />
          <stop offset="50%" stopColor="#16a34a" stopOpacity={isDark ? "0.95" : "0.85"} />
          <stop offset="100%" stopColor="#14532d" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="hulkPurpleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="60%" stopColor="#9333ea" />
          <stop offset="100%" stopColor="#581c87" />
        </linearGradient>
        <filter id="gammaGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="8" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Radiating Gamma Blast Lines & Shockwave Rings */}
      <circle cx="250" cy="240" r="215" stroke="#22c55e" strokeWidth="2" strokeDasharray="16 10" opacity="0.35" />
      <circle cx="250" cy="240" r="170" stroke="url(#hulkPurpleGrad)" strokeWidth="1.5" strokeDasharray="24 6" opacity="0.4" />

      {/* Massive Trapezius & Shoulders */}
      <path d="M60 480 C110 320 160 260 210 240 C240 240 260 240 290 240 C340 260 390 320 440 480 Z" fill="#14532d" opacity="0.85" />

      {/* Heavy Brutal Head & Jawline */}
      <path
        d="M250 85 C170 85 145 130 145 220 C145 320 185 375 250 375 C315 375 355 320 355 220 C355 130 330 85 250 85 Z"
        fill="url(#hulkSkinGrad)"
        stroke="#052e16"
        strokeWidth="4"
      />

      {/* Thick Disheveled Hair */}
      <path
        d="M165 140 C175 95 210 70 250 70 C290 70 325 95 335 140 C310 115 285 135 270 120 C250 135 230 115 205 135 C185 125 175 135 165 140 Z"
        fill="#0f172a"
      />

      {/* Heavy Furrowed Brow */}
      <path d="M175 180 C210 200 240 200 250 195 C260 200 290 200 325 180 C300 210 265 215 250 210 C235 215 200 210 175 180 Z" fill="#0f172a" />

      {/* Piercing Gamma Eyes */}
      <ellipse cx="205" cy="215" rx="14" ry="9" fill="#22c55e" filter="url(#gammaGlow)" />
      <ellipse cx="295" cy="215" rx="14" ry="9" fill="#22c55e" filter="url(#gammaGlow)" />
      <circle cx="205" cy="215" r="5" fill="#f0fdf4" />
      <circle cx="295" cy="215" r="5" fill="#f0fdf4" />

      {/* Flared Broad Nose */}
      <polygon points="250,220 235,260 265,260" fill="#15803d" />
      <circle cx="240" cy="265" r="4" fill="#052e16" />
      <circle cx="260" cy="265" r="4" fill="#052e16" />

      {/* Roaring Monster Mouth & Gritted Teeth */}
      <path d="M190 295 C220 285 280 285 310 295 C320 345 295 355 250 355 C205 355 180 345 190 295 Z" fill="#022c22" stroke="#052e16" strokeWidth="2.5" />
      {/* Upper Teeth */}
      <path d="M198 296 L205 310 L215 296 L225 312 L235 296 L250 312 L265 296 L275 312 L285 296 L295 310 L302 296" fill="#f8fafc" stroke="#64748b" strokeWidth="1" />
      {/* Lower Teeth */}
      <path d="M205 348 L212 332 L225 348 L235 330 L250 348 L265 330 L275 348 L288 332 L295 348" fill="#f8fafc" stroke="#64748b" strokeWidth="1" />

      {/* Clenched Smash Fist Silhouette (Bottom Left) */}
      <g transform="translate(195, 415) scale(0.65)" fill="url(#hulkSkinGrad)" stroke="#052e16" strokeWidth="3">
        <rect x="0" y="0" width="30" height="45" rx="8" />
        <rect x="25" y="-6" width="30" height="52" rx="8" />
        <rect x="55" y="-10" width="30" height="56" rx="8" />
        <rect x="85" y="-2" width="28" height="48" rx="8" />
        <path d="M-15 25 Q15 65 70 65 Q115 65 125 25 Z" fill="#14532d" />
      </g>

      <text x="250" y="495" textAnchor="middle" fill="#22c55e" fontSize="15" fontWeight="extrabold" letterSpacing="4">
        BRUCE BANNER • INCREDIBLE HULK
      </text>
    </svg>
  );
};

/* =========================================================================
   5. THOR CHARACTER ARTWORK
   Winged Asgardian Helmet, Mjolnir Hammer, Celestial Lightning Thunderbolts
   ========================================================================= */
const ThorCharacter: React.FC<{ theme: string }> = () => {
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(2,132,199,0.45)]">
      <defs>
        <linearGradient id="thorSteelGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="thorGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
        <linearGradient id="lightningGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <filter id="lightningGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="7" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Bifrost Constellation Ring */}
      <circle cx="250" cy="245" r="220" stroke="url(#thorGoldGrad)" strokeWidth="2" strokeDasharray="14 10" opacity="0.4" />
      <circle cx="250" cy="245" r="175" stroke="#38bdf8" strokeWidth="1.5" opacity="0.35" />

      {/* Crackling Lightning Bolts */}
      <g stroke="url(#lightningGrad)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" filter="url(#lightningGlow)">
        <polyline points="70,90 120,150 100,190 160,250" />
        <polyline points="430,90 380,150 400,190 340,250" />
        <polyline points="250,20 270,70 240,110" />
      </g>

      {/* Asgardian Winged Helmet: Left Wing */}
      <path
        d="M170 180 C120 130 90 60 70 10 C110 50 145 90 180 145 Z"
        fill="url(#thorSteelGrad)"
        stroke="#e2e8f0"
        strokeWidth="2.5"
      />
      <path d="M165 190 C125 150 100 100 85 50 C120 90 145 130 175 165 Z" fill="#cbd5e1" opacity="0.6" />

      {/* Asgardian Winged Helmet: Right Wing */}
      <path
        d="M330 180 C380 130 410 60 430 10 C390 50 355 90 320 145 Z"
        fill="url(#thorSteelGrad)"
        stroke="#e2e8f0"
        strokeWidth="2.5"
      />
      <path d="M335 190 C375 150 400 100 415 50 C380 90 355 130 325 165 Z" fill="#cbd5e1" opacity="0.6" />

      {/* Center Dome of the Helmet */}
      <path
        d="M250 85 C185 85 160 145 160 230 C160 305 195 365 250 365 C305 365 340 305 340 230 C340 145 315 85 250 85 Z"
        fill="url(#thorSteelGrad)"
        stroke="#cbd5e1"
        strokeWidth="3.5"
      />

      {/* Golden Nose Guard & Brow Inlay */}
      <polygon points="250,110 220,150 280,150" fill="url(#thorGoldGrad)" />
      <path d="M195 190 Q250 210 305 190 L300 215 L250 225 L200 215 Z" fill="url(#thorGoldGrad)" stroke="#78350f" strokeWidth="1.5" />
      <polygon points="250,225 240,285 260,285" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />

      {/* Lightning Blue Eyes */}
      <ellipse cx="215" cy="235" rx="14" ry="7" fill="#38bdf8" filter="url(#lightningGlow)" />
      <ellipse cx="285" cy="235" rx="14" ry="7" fill="#38bdf8" filter="url(#lightningGlow)" />
      <circle cx="215" cy="235" r="4" fill="#ffffff" />
      <circle cx="285" cy="235" r="4" fill="#ffffff" />

      {/* Thor's Golden Mane (Beard & Hair Flow) */}
      <path
        d="M170 290 C150 370 210 435 250 445 C290 435 350 370 330 290 C305 345 280 340 250 345 C220 340 195 345 170 290 Z"
        fill="url(#thorGoldGrad)"
        stroke="#78350f"
        strokeWidth="2.5"
      />

      {/* Mjolnir Hammer (Held at Bottom Center) */}
      <g transform="translate(250, 420) scale(0.65)" stroke="#1e293b" strokeWidth="3">
        {/* Stone Head */}
        <rect x="-45" y="-25" width="90" height="50" rx="6" fill="url(#thorSteelGrad)" />
        {/* Nordic Triskelion Rune */}
        <circle cx="0" cy="0" r="14" fill="none" stroke="url(#lightningGrad)" strokeWidth="3" filter="url(#lightningGlow)" />
        {/* Leather-wrapped Handle */}
        <rect x="-8" y="25" width="16" height="55" fill="#78350f" stroke="#451a03" strokeWidth="2" />
        <line x1="-8" y1="38" x2="8" y2="44" stroke="#fde047" strokeWidth="2" />
        <line x1="-8" y1="52" x2="8" y2="58" stroke="#fde047" strokeWidth="2" />
      </g>

      <text x="250" y="495" textAnchor="middle" fill="#38bdf8" fontSize="15" fontWeight="extrabold" letterSpacing="4">
        THOR ODINSON • GOD OF THUNDER
      </text>
    </svg>
  );
};

/* =========================================================================
   6. POCKETPILOT CLASSIC ARTWORK
   Supersonic Jet Wings, Compass Rings & Allowance Pilot Insignia
   ========================================================================= */
const ClassicPilotCharacter: React.FC<{ theme: string }> = ({ theme }) => {
  const isDark = theme === 'dark';
  return (
    <svg viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-[0_0_35px_rgba(99,102,241,0.35)]">
      <defs>
        <linearGradient id="pilotGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity={isDark ? "0.85" : "0.7"} />
          <stop offset="50%" stopColor="#6366f1" stopOpacity={isDark ? "0.9" : "0.8"} />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Navigation Altitude Compass Rings */}
      <circle cx="250" cy="250" r="210" stroke="url(#pilotGrad)" strokeWidth="2" strokeDasharray="16 10" opacity="0.35" />
      <circle cx="250" cy="250" r="160" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="30 4" opacity="0.3" />
      <circle cx="250" cy="250" r="100" stroke="#6366f1" strokeWidth="1" opacity="0.25" />

      {/* Supersonic Jet Wings */}
      <path
        d="M250 80 L285 220 L440 310 L285 320 L270 410 L250 435 L230 410 L215 320 L60 310 L215 220 Z"
        fill="url(#pilotGrad)"
        stroke="#4f46e5"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Cockpit Canopy */}
      <ellipse cx="250" cy="205" rx="18" ry="42" fill="#e0f2fe" opacity="0.9" stroke="#38bdf8" strokeWidth="2" />

      <text x="250" y="475" textAnchor="middle" fill="#6366f1" fontSize="15" fontWeight="extrabold" letterSpacing="4">
        POCKETPILOT • STANDARD WINGS
      </text>
    </svg>
  );
};
