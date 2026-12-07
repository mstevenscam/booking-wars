/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * High-Fidelity Procedural CCG Card Art Engine (Stage V1)
 *
 * Provides category- and department-specific layered fantasy broadcast studio artwork
 * for cards without static image files. Features multi-layered SVG compositions with
 * dramatic rim lighting, metallic textures, glowing vacuum tubes, optical lenses,
 * patch cables, holographic telemetry, and atmospheric studio particles.
 */

import React from 'react';
import { CardType, Department, CardRarity } from '../types';
import { isSupervisorCard } from '../archive/cardAccessors';

interface CardArtFallbackProps {
  cardType: CardType;
  department: Department;
  rarity: CardRarity;
  cardName: string;
  iconName?: string;
  size?: 'compact' | 'standard' | 'large' | 'board';
}

export const CardArtFallback: React.FC<CardArtFallbackProps> = ({
  cardType,
  department,
  rarity,
  cardName,
  size = 'standard'
}) => {
  const isSupervisor = isSupervisorCard({ rarity });

  // Department-themed chromatic palettes
  const palette = (() => {
    switch (department) {
      case 'TECH':
        return {
          glow: '#f59e0b',
          glowSecondary: '#fbbf24',
          ambientDeep: '#1c1308',
          accent: '#d97706',
          highlight: '#fef3c7',
          circuit: '#fef08a'
        };
      case 'ADMIN':
        return {
          glow: '#f43f5e',
          glowSecondary: '#fb7185',
          ambientDeep: '#1e0a11',
          accent: '#be123c',
          highlight: '#ffe4e6',
          circuit: '#fda4af'
        };
      case 'FACILITIES':
        return {
          glow: '#10b981',
          glowSecondary: '#34d399',
          ambientDeep: '#061a12',
          accent: '#059669',
          highlight: '#d1fae5',
          circuit: '#6ee7b7'
        };
      case 'BOOKING':
        return {
          glow: '#06b6d4',
          glowSecondary: '#22d3ee',
          ambientDeep: '#081721',
          accent: '#0891b2',
          highlight: '#cffafe',
          circuit: '#67e8f9'
        };
      case 'CHAOS':
      default:
        return {
          glow: '#a855f7',
          glowSecondary: '#c084fc',
          ambientDeep: '#180826',
          accent: '#7e22ce',
          highlight: '#f3e8ff',
          circuit: '#e9d5ff'
        };
    }
  })();

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-slate-950 flex items-center justify-center">
      {/* 1. Deep Atmospheric Vignette Background */}
      <div 
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${palette.glow}25 0%, ${palette.ambientDeep} 60%, #030712 100%)`
        }}
      />

      {/* 2. Procedural Layered Studio Art SVG */}
      <svg
        className="relative z-10 w-full h-full object-cover"
        viewBox="0 0 200 200"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={`glow-${department}`} cx="50%" cy="40%" r="50%">
            <stop offset="0%" stopColor={palette.glowSecondary} stopOpacity="0.8" />
            <stop offset="50%" stopColor={palette.glow} stopOpacity="0.3" />
            <stop offset="100%" stopColor={palette.glow} stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`beam-${department}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.highlight} stopOpacity="0.5" />
            <stop offset="40%" stopColor={palette.glow} stopOpacity="0.2" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </linearGradient>

          <filter id={`bloom-${department}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Studio Lighting Truss & Background Depth Lines */}
        <g opacity="0.35" stroke="#334155" strokeWidth="0.8">
          <line x1="10" y1="20" x2="190" y2="20" strokeWidth="1.5" stroke="#475569" />
          <line x1="20" y1="20" x2="35" y2="70" />
          <line x1="60" y1="20" x2="65" y2="70" />
          <line x1="100" y1="20" x2="100" y2="70" />
          <line x1="140" y1="20" x2="135" y2="70" />
          <line x1="180" y1="20" x2="165" y2="70" />
          <line x1="10" y1="70" x2="190" y2="70" strokeWidth="1.2" />
        </g>

        {/* Ambient Stage Fresnel Spotlight Beams */}
        <polygon points="40,20 0,200 80,200" fill={`url(#beam-${department})`} opacity="0.4" />
        <polygon points="160,20 120,200 200,200" fill={`url(#beam-${department})`} opacity="0.4" />

        {/* Central Thematic Subject based on Card Type */}
        {cardType === 'CHARACTER' && (
          <g transform="translate(100, 110)">
            {/* Energy Aura halo behind character figure */}
            <circle cx="0" cy="-15" r="45" fill={`url(#glow-${department})`} filter={`url(#bloom-${department})`} />

            {/* Heroic Character Silhouette & Broadcast Rig */}
            {isSupervisor ? (
              // Crowned Supervisor Silhouette with Golden Headset & Authority Collar
              <g>
                <path d="M-28,45 C-28,15 -18,-5 0,-5 C18,-5 28,15 28,45 Z" fill="#0f172a" stroke={palette.glow} strokeWidth="2" />
                <circle cx="0" cy="-22" r="18" fill="#1e293b" stroke={palette.glowSecondary} strokeWidth="1.5" />
                {/* Crown / Golden Crest */}
                <path d="M-14,-38 L-7,-28 L0,-42 L7,-28 L14,-38 L10,-24 L-10,-24 Z" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />
                {/* Pro Broadcast Boom Mic */}
                <path d="M-15,-20 C-22,-15 -20,-5 -8,-5" fill="none" stroke="#94a3b8" strokeWidth="1.8" />
                <circle cx="-7" cy="-5" r="2.5" fill={palette.glow} />
                {/* Tactical Studio Badge Lanyard */}
                <path d="M-8,12 L0,22 L8,12" fill="none" stroke="#64748b" strokeWidth="1.2" />
                <rect x="-5" y="22" width="10" height="13" rx="1.5" fill="#f8fafc" stroke="#334155" strokeWidth="1" />
              </g>
            ) : (
              // Work Study Specialist / Technician Figure
              <g>
                <path d="M-26,45 C-26,20 -15,0 0,0 C15,0 26,20 26,45 Z" fill="#0f172a" stroke={palette.glow} strokeWidth="1.5" />
                <circle cx="0" cy="-18" r="16" fill="#1e293b" stroke={palette.glowSecondary} strokeWidth="1.2" />
                {/* Over-Ear Studio Monitor Headphones */}
                <path d="M-16,-22 C-16,-34 16,-34 16,-22" fill="none" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
                <ellipse cx="-16" cy="-18" rx="3.5" ry="6" fill="#475569" stroke={palette.glow} strokeWidth="1" />
                <ellipse cx="16" cy="-18" rx="3.5" ry="6" fill="#475569" stroke={palette.glow} strokeWidth="1" />
                {/* Coiled Cable over Shoulder */}
                <path d="M-12,5 Q-18,20 -6,30 Q6,40 18,25" fill="none" stroke={palette.glow} strokeWidth="2" strokeDasharray="3,1" />
              </g>
            )}
          </g>
        )}

        {cardType === 'EQUIPMENT' && (
          <g transform="translate(100, 105)">
            {/* Blueprint Grid Reticle Ring */}
            <circle cx="0" cy="0" r="48" fill="none" stroke={palette.glow} strokeWidth="1" strokeDasharray="6,3" opacity="0.6" />
            <circle cx="0" cy="0" r="38" fill={`url(#glow-${department})`} opacity="0.7" />

            {/* Industrial Production Gear Mount & Housing */}
            <rect x="-32" y="-24" width="64" height="48" rx="6" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
            <rect x="-26" y="-18" width="52" height="36" rx="3" fill="#1e293b" stroke={palette.glow} strokeWidth="1.2" />
            
            {/* Optical Glass Lens or Audio VU Cluster */}
            <circle cx="0" cy="0" r="14" fill="#030712" stroke={palette.highlight} strokeWidth="1.5" />
            <circle cx="0" cy="0" r="10" fill={palette.glow} opacity="0.6" filter={`url(#bloom-${department})`} />
            <circle cx="-3" cy="-3" r="3" fill="#ffffff" opacity="0.8" />

            {/* Tactical Mounting Latches and Chrome Bolts */}
            <circle cx="-24" cy="-16" r="2" fill="#cbd5e1" />
            <circle cx="24" cy="-16" r="2" fill="#cbd5e1" />
            <circle cx="-24" cy="16" r="2" fill="#cbd5e1" />
            <circle cx="24" cy="16" r="2" fill="#cbd5e1" />
          </g>
        )}

        {cardType === 'INCIDENT' && (
          <g transform="translate(100, 105)">
            {/* Burst Hazard Shockwave */}
            <polygon 
              points="0,-48 14,-20 45,-30 25,0 48,22 18,25 0,50 -18,25 -48,22 -25,0 -45,-30 -14,-20" 
              fill={palette.glow} 
              opacity="0.3" 
              filter={`url(#bloom-${department})`} 
            />
            {/* Triangle Caution Frame */}
            <polygon points="0,-36 38,30 -38,30" fill="#0f172a" stroke="#e11d48" strokeWidth="3" />
            <polygon points="0,-28 30,24 -30,24" fill="#881337" opacity="0.8" />

            {/* Dynamic Hazard Rune / Exclamation Mark */}
            <rect x="-3" y="-14" width="6" height="22" rx="3" fill="#fef08a" />
            <circle cx="0" cy="16" r="3.5" fill="#fef08a" />

            {/* Crackling Electricity Arcs */}
            <path d="M-25,-10 L-10,-5 L-18,12 L-5,16" fill="none" stroke="#fbbf24" strokeWidth="1.8" />
            <path d="M25,-12 L12,-2 L20,10 L8,18" fill="none" stroke="#fbbf24" strokeWidth="1.8" />
          </g>
        )}

        {cardType === 'POLICY' && (
          <g transform="translate(100, 105)">
            {/* Glowing Administrative Seal Halo */}
            <circle cx="0" cy="0" r="46" fill={`url(#glow-${department})`} opacity="0.5" />

            {/* Heavy Archival Parchment Docket */}
            <rect x="-34" y="-42" width="68" height="84" rx="4" fill="#fef3c7" stroke="#b45309" strokeWidth="2" transform="rotate(-3)" />
            <rect x="-30" y="-38" width="60" height="76" rx="2" fill="#fffbeb" stroke="#d97706" strokeWidth="0.8" transform="rotate(-3)" />

            {/* Official Gilded College Wax Seal */}
            <circle cx="16" cy="22" r="14" fill="#dc2626" stroke="#fbbf24" strokeWidth="1.5" />
            <circle cx="16" cy="22" r="10" fill="#991b1b" />
            <path d="M12,18 L20,18 L16,26 Z" fill="#fbbf24" />

            {/* Formal Docket Text Lines */}
            <g opacity="0.6" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" transform="rotate(-3)">
              <line x1="-22" y1="-26" x2="15" y2="-26" strokeWidth="2.5" />
              <line x1="-22" y1="-18" x2="20" y2="-18" />
              <line x1="-22" y1="-11" x2="18" y2="-11" />
              <line x1="-22" y1="-4" x2="22" y2="-4" />
              <line x1="-22" y1="3" x2="8" y2="3" />
            </g>
          </g>
        )}

        {/* 3. Floating Studio Light Dust Particles */}
        <g opacity="0.6" fill={palette.highlight}>
          <circle cx="35" cy="85" r="1.2" />
          <circle cx="165" cy="75" r="1.5" />
          <circle cx="55" cy="145" r="0.8" />
          <circle cx="145" cy="135" r="1.0" />
          <circle cx="85" cy="45" r="1.4" />
          <circle cx="115" cy="165" r="0.9" />
        </g>

        {/* 4. Foreground Edge Vignette Ring */}
        <rect x="0" y="0" width="200" height="200" fill="none" stroke="#000000" strokeWidth="10" opacity="0.75" />
      </svg>
    </div>
  );
};
